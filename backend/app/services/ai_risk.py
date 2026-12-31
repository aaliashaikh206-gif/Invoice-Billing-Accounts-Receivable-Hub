from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Literal, Sequence

from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Client, CreditNote, Invoice, Payment
from app.services.ai_client import call_gemini_json
from app.services.ai_reminders import format_amount
from app.services.finance import ZERO, money

RiskLevel = Literal['Insufficient History', 'Low', 'Medium', 'High']

MIN_HISTORY_INVOICES = 2
HIGH_OVERDUE_COUNT = 2
HIGH_AVG_DAYS_LATE = 30
HIGH_OVERDUE_BALANCE = Decimal('5000.00')
HIGH_MAX_DAYS_OVERDUE = 60
MEDIUM_OVERDUE_COUNT = 1
MEDIUM_AVG_DAYS_LATE = 7


class RiskExplanation(BaseModel):
    explanation: str = Field(min_length=1, max_length=600)

    @field_validator('explanation')
    @classmethod
    def non_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError('Must not be blank')
        return cleaned


def classify_risk(
    *,
    history_invoice_count: int,
    overdue_invoice_count: int,
    average_days_late: float | None,
    overdue_balance: Decimal,
    max_days_overdue: int,
) -> tuple[RiskLevel, str, bool]:
    if history_invoice_count < MIN_HISTORY_INVOICES and overdue_invoice_count == 0:
        return 'Insufficient History', 'Not enough history', False

    if (
        overdue_invoice_count >= HIGH_OVERDUE_COUNT
        or (average_days_late is not None and average_days_late > HIGH_AVG_DAYS_LATE)
        or overdue_balance >= HIGH_OVERDUE_BALANCE
        or max_days_overdue > HIGH_MAX_DAYS_OVERDUE
    ):
        return 'High', 'High', True

    if (
        overdue_invoice_count >= MEDIUM_OVERDUE_COUNT
        or (average_days_late is not None and average_days_late > MEDIUM_AVG_DAYS_LATE)
        or overdue_balance > ZERO
    ):
        return 'Medium', 'Medium', True

    return 'Low', 'Low', True


def compute_client_risk(
    *,
    client_id: str,
    invoices: Sequence[Invoice],
    payments: Sequence[Payment],
    credits: Sequence[CreditNote],
    as_of: date,
    currency: str = 'USD',
) -> dict:
    payments_by_invoice: dict[str, list[Payment]] = {}
    for p in payments:
        if p.status == 'Confirmed':
            payments_by_invoice.setdefault(p.invoice_id, []).append(p)

    credits_by_invoice: dict[str, Decimal] = {}
    for c in credits:
        if c.status == 'Applied':
            credits_by_invoice[c.invoice_id] = money(
                credits_by_invoice.get(c.invoice_id, ZERO) + c.amount
            )

    late_days_samples: list[int] = []
    settled_count = 0
    overdue_count = 0
    overdue_balance = ZERO
    max_days_overdue = 0

    for inv in invoices:
        if inv.status != 'Sent':
            continue
        inv_payments = payments_by_invoice.get(inv.id, [])
        paid = money(sum((p.amount for p in inv_payments), ZERO))
        credit = credits_by_invoice.get(inv.id, ZERO)
        balance = money(inv.total - paid - credit)

        if balance > ZERO and inv.due_date < as_of:
            days_late = (as_of - inv.due_date).days
            overdue_count += 1
            overdue_balance = money(overdue_balance + balance)
            max_days_overdue = max(max_days_overdue, days_late)
            late_days_samples.append(days_late)
        elif balance == ZERO and inv_payments:
            settled_date = max(p.payment_date for p in inv_payments)
            days_late = max(0, (settled_date - inv.due_date).days)
            settled_count += 1
            late_days_samples.append(days_late)

    history_count = len(late_days_samples)
    avg_days_late = round(sum(late_days_samples) / history_count, 1) if history_count else None
    level, label, sufficient = classify_risk(
        history_invoice_count=history_count,
        overdue_invoice_count=overdue_count,
        average_days_late=avg_days_late,
        overdue_balance=overdue_balance,
        max_days_overdue=max_days_overdue,
    )

    return {
        'clientId': client_id,
        'riskLevel': level,
        'label': label,
        'sufficientHistory': sufficient,
        'historyInvoiceCount': history_count,
        'settledInvoiceCount': settled_count,
        'overdueInvoiceCount': overdue_count,
        'averageDaysLate': avg_days_late,
        'maxDaysOverdue': max_days_overdue,
        'overdueBalance': float(overdue_balance),
        'currency': currency,
        'calculatedAt': as_of.isoformat(),
    }


def calculate_risk_for_client(db: Session, client_id: str, as_of: date, currency: str = 'USD') -> dict:
    invoices = list(db.scalars(select(Invoice).where(Invoice.client_id == client_id, Invoice.status == 'Sent')))
    if not invoices:
        return compute_client_risk(
            client_id=client_id,
            invoices=[],
            payments=[],
            credits=[],
            as_of=as_of,
            currency=currency,
        )
    inv_ids = [inv.id for inv in invoices]
    payments = list(db.scalars(select(Payment).where(Payment.invoice_id.in_(inv_ids), Payment.status == 'Confirmed')))
    credits = list(db.scalars(select(CreditNote).where(CreditNote.invoice_id.in_(inv_ids), CreditNote.status == 'Applied')))
    return compute_client_risk(
        client_id=client_id,
        invoices=invoices,
        payments=payments,
        credits=credits,
        as_of=as_of,
        currency=invoices[0].currency or currency,
    )


def calculate_risk_flags(db: Session, as_of: date, currency: str = 'USD') -> list[dict]:
    clients = list(db.scalars(select(Client).order_by(Client.company)))
    invoices = list(db.scalars(select(Invoice).where(Invoice.status == 'Sent')))
    payments = list(db.scalars(select(Payment).where(Payment.status == 'Confirmed')))
    credits = list(db.scalars(select(CreditNote).where(CreditNote.status == 'Applied')))

    invs_by_client: dict[str, list[Invoice]] = {}
    for inv in invoices:
        invs_by_client.setdefault(inv.client_id, []).append(inv)

    results = []
    for client in clients:
        c_invs = invs_by_client.get(client.id, [])
        c_inv_ids = {inv.id for inv in c_invs}
        results.append(
            compute_client_risk(
                client_id=client.id,
                invoices=c_invs,
                payments=[p for p in payments if p.invoice_id in c_inv_ids],
                credits=[c for c in credits if c.invoice_id in c_inv_ids],
                as_of=as_of,
                currency=c_invs[0].currency if c_invs else currency,
            )
        )
    return results


def build_risk_system_instruction() -> str:
    return (
        'You explain accounts-receivable late-payment risk ratings in natural, simple English for internal finance staff.\n'
        'Strict rules:\n'
        '- Write 1 to 2 short, plain-English sentences explaining the main reason for the provided risk level.\n'
        '- Sound natural and direct. Do NOT use awkward phrases like "history invoice evaluated" or robotically list every number.\n'
        '- Only mention the key fact(s) that drive the rating (such as overdue invoices, overdue balance, or late payment timing).\n'
        '- Use ONLY the exact risk level and numbers you reference from the provided data.\n'
        '- Do NOT decide, change, override, or question the risk level.\n'
        '- Do NOT calculate, round, modify, or invent any numbers, amounts, dates, or payment details.\n'
        '- Do NOT recommend legal action, collections agencies, late fees, or penalties.\n'
        '- Return a JSON object with exactly one string field: "explanation". Plain text only, no markdown.'
    )


def build_risk_user_prompt(risk: dict) -> str:
    formatted_balance = format_amount(Decimal(str(risk['overdueBalance'])), risk['currency'])
    avg_text = 'N/A' if risk['averageDaysLate'] is None else f"{risk['averageDaysLate']} days"
    return (
        'Explain this pre-calculated client late-payment risk rating:\n'
        f"- Assigned risk level: {risk['riskLevel']}\n"
        f"- History invoices evaluated: {risk['historyInvoiceCount']}\n"
        f"- Settled invoices (with confirmed payment): {risk['settledInvoiceCount']}\n"
        f"- Currently overdue invoices: {risk['overdueInvoiceCount']}\n"
        f'- Average days late: {avg_text}\n'
        f"- Oldest currently overdue invoice: {risk['maxDaysOverdue']} days\n"
        f'- Overdue balance: {formatted_balance}\n'
    )


def explain_risk(risk: dict) -> RiskExplanation:
    return call_gemini_json(
        system_instruction=build_risk_system_instruction(),
        prompt=build_risk_user_prompt(risk),
        response_schema=RiskExplanation,
        temperature=0.2,
        feature_name='risk explanation',
        settings_getter=get_settings,
    )
