from __future__ import annotations

import calendar
import re
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from typing import Sequence

from fastapi import HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import CreditNote, Invoice, Payment
from app.services.ai_client import call_gemini_json
from app.services.ai_reminders import format_amount
from app.services.finance import ZERO, money

MONTH_PATTERN = re.compile(r'^(\d{4})-(0[1-9]|1[0-2])$')


class CollectionsSummary(BaseModel):
    summary: str = Field(min_length=1, max_length=1000)

    @field_validator('summary')
    @classmethod
    def non_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError('Must not be blank')
        return cleaned


def parse_month(month: str, as_of: date) -> tuple[date, date]:
    match = MONTH_PATTERN.match(month.strip())
    if not match:
        raise HTTPException(422, 'Month must be in YYYY-MM format')
    year, month_num = int(match.group(1)), int(match.group(2))
    if (year, month_num) > (as_of.year, as_of.month):
        raise HTTPException(422, 'Cannot generate summary for a future month')
    last_day = calendar.monthrange(year, month_num)[1]
    return date(year, month_num, 1), date(year, month_num, last_day)


def format_month_label(start: date) -> str:
    return start.strftime('%B %Y')


def compute_collections_summary(
    *,
    month: str,
    invoices: Sequence[Invoice],
    payments: Sequence[Payment],
    credits: Sequence[CreditNote],
    as_of: date,
    currency: str = 'USD',
) -> dict:
    start, end = parse_month(month, as_of)

    issued_in_month = [
        inv for inv in invoices if inv.status == 'Sent' and start <= inv.issue_date <= end
    ]
    month_invoice_ids = {inv.id for inv in issued_in_month}

    confirmed_payments = [p for p in payments if p.status == 'Confirmed']
    applied_credits = [c for c in credits if c.status == 'Applied']

    payments_by_invoice: dict[str, Decimal] = {}
    for p in confirmed_payments:
        payments_by_invoice[p.invoice_id] = money(
            payments_by_invoice.get(p.invoice_id, ZERO) + p.amount
        )

    credits_by_invoice: dict[str, Decimal] = {}
    for c in applied_credits:
        credits_by_invoice[c.invoice_id] = money(
            credits_by_invoice.get(c.invoice_id, ZERO) + c.amount
        )

    amount_invoiced = money(sum((inv.total for inv in issued_in_month), ZERO))

    payments_in_month = [p for p in confirmed_payments if start <= p.payment_date <= end]
    amount_collected = money(sum((p.amount for p in payments_in_month), ZERO))

    collected_on_month_invoices = money(
        sum((payments_by_invoice.get(inv_id, ZERO) for inv_id in month_invoice_ids), ZERO)
    )

    credits_in_month = [
        c for c in applied_credits if c.applied_date and start <= c.applied_date <= end
    ]
    credits_applied = money(sum((c.amount for c in credits_in_month), ZERO))

    outstanding = ZERO
    overdue = ZERO
    overdue_count = 0
    for inv in issued_in_month:
        paid = payments_by_invoice.get(inv.id, ZERO)
        credit = credits_by_invoice.get(inv.id, ZERO)
        balance = money(inv.total - paid - credit)
        if balance > ZERO:
            outstanding = money(outstanding + balance)
            if inv.due_date < as_of:
                overdue = money(overdue + balance)
                overdue_count += 1

    if amount_invoiced > ZERO:
        rate = (collected_on_month_invoices * Decimal('100') / amount_invoiced).quantize(
            Decimal('0.1'), rounding=ROUND_HALF_UP
        )
        collection_rate: float | None = float(rate)
    else:
        collection_rate = None

    return {
        'month': f'{start.year:04d}-{start.month:02d}',
        'monthLabel': format_month_label(start),
        'start': start.isoformat(),
        'end': end.isoformat(),
        'asOf': as_of.isoformat(),
        'currency': currency,
        'amountInvoiced': float(amount_invoiced),
        'invoiceCount': len(issued_in_month),
        'amountCollected': float(amount_collected),
        'paymentCount': len(payments_in_month),
        'collectedOnMonthInvoices': float(collected_on_month_invoices),
        'creditsApplied': float(credits_applied),
        'outstanding': float(outstanding),
        'overdue': float(overdue),
        'overdueCount': overdue_count,
        'collectionRate': collection_rate,
    }


def calculate_collections_summary(
    db: Session,
    *,
    month: str,
    as_of: date,
    currency: str = 'USD',
) -> dict:
    parse_month(month, as_of)
    invoices = list(db.scalars(select(Invoice).where(Invoice.status == 'Sent')))
    payments = list(db.scalars(select(Payment).where(Payment.status == 'Confirmed')))
    credits = list(db.scalars(select(CreditNote).where(CreditNote.status == 'Applied')))
    return compute_collections_summary(
        month=month,
        invoices=invoices,
        payments=payments,
        credits=credits,
        as_of=as_of,
        currency=currency,
    )


def build_summary_system_instruction() -> str:
    return (
        'You write short, plain-English monthly accounts-receivable collections summaries for internal finance staff.\n'
        'Strict rules:\n'
        '- Write 3 to 4 simple, natural sentences summarizing the month.\n'
        '- Use ONLY the exact aggregate numbers provided. Do NOT calculate, round, modify, or invent any numbers or dates.\n'
        '- Do NOT mention any client names, contacts, emails, or invoice numbers (none are provided).\n'
        '- Keep the distinction clear between cash received during the selected month and collection rate '
        '(confirmed payments received to date on invoices issued in the selected month).\n'
        '- Note that outstanding and overdue totals reflect invoices issued in the selected month as of today.\n'
        '- If collection rate is N/A, state that nothing was invoiced during the month instead of inventing a percentage.\n'
        '- Return a JSON object with exactly one string field: "summary". Plain text only, no markdown.'
    )


def build_summary_user_prompt(metrics: dict) -> str:
    cur = metrics['currency']
    rate_text = 'N/A (nothing invoiced)' if metrics['collectionRate'] is None else f"{metrics['collectionRate']}%"
    return (
        f"Summarize collections for {metrics['monthLabel']} (as of {metrics['asOf']}):\n"
        f"- Amount invoiced in {metrics['monthLabel']}: {format_amount(Decimal(str(metrics['amountInvoiced'])), cur)} "
        f"({metrics['invoiceCount']} issued invoices)\n"
        f"- Cash collected during {metrics['monthLabel']}: {format_amount(Decimal(str(metrics['amountCollected'])), cur)} "
        f"({metrics['paymentCount']} confirmed payments)\n"
        f"- Paid to date on {metrics['monthLabel']} invoices: "
        f"{format_amount(Decimal(str(metrics['collectedOnMonthInvoices'])), cur)}\n"
        f"- Credits applied during {metrics['monthLabel']}: "
        f"{format_amount(Decimal(str(metrics['creditsApplied'])), cur)}\n"
        f"- Collection rate on {metrics['monthLabel']} invoices: {rate_text}\n"
        f"- Outstanding balance on {metrics['monthLabel']} invoices (as of today): "
        f"{format_amount(Decimal(str(metrics['outstanding'])), cur)}\n"
        f"- Overdue balance on {metrics['monthLabel']} invoices (as of today): "
        f"{format_amount(Decimal(str(metrics['overdue'])), cur)} ({metrics['overdueCount']} overdue invoices)\n"
    )


def generate_collections_summary(metrics: dict) -> CollectionsSummary:
    return call_gemini_json(
        system_instruction=build_summary_system_instruction(),
        prompt=build_summary_user_prompt(metrics),
        response_schema=CollectionsSummary,
        temperature=0.2,
        feature_name='collections summary',
        settings_getter=get_settings,
    )
