from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.core.config import get_settings
from app.services.ai_client import call_gemini_json, generate_json_text

Tone = Literal['friendly', 'firm', 'final']
TimingStatus = Literal['upcoming', 'due_today', 'overdue']


class ReminderDraft(BaseModel):
    subject: str = Field(min_length=1, max_length=200)
    message: str = Field(min_length=1, max_length=5000)

    @field_validator('subject', 'message')
    @classmethod
    def non_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError('Must not be blank')
        return cleaned


def choose_tone(days_overdue: int) -> Tone:
    if days_overdue <= 14:
        return 'friendly'
    if days_overdue <= 45:
        return 'firm'
    return 'final'


def timing_status(due_date: date, as_of: date) -> TimingStatus:
    if due_date > as_of:
        return 'upcoming'
    if due_date == as_of:
        return 'due_today'
    return 'overdue'


def format_amount(amount: Decimal, currency: str) -> str:
    if currency.upper() == 'USD':
        return f'${amount:,.2f}'
    return f'{currency.upper()} {amount:,.2f}'


def format_due_date(value: date) -> str:
    return f'{value.strftime("%b")} {value.day}, {value.year}'


def build_system_instruction(tone: Tone, timing: TimingStatus) -> str:
    tone_guidance = {
        'friendly': 'Use a warm, polite, collaborative tone.',
        'firm': 'Use a clear, professional, and firm tone requesting prompt payment or a scheduled payment date.',
        'final': (
            'Use a serious, direct, and professional final-reminder tone requesting immediate confirmation '
            'or a payment date. Do NOT threaten legal action, collection agencies, late fees, interest, or penalties.'
        ),
    }[tone]

    timing_guidance = {
        'upcoming': (
            'This invoice is NOT yet due. Write an upcoming payment reminder. '
            'Never say or imply that the invoice is overdue, past due, or late.'
        ),
        'due_today': (
            'This invoice is due today. Write a polite due-today payment reminder. '
            'Never say or imply that the invoice is overdue, past due, or late.'
        ),
        'overdue': (
            'This invoice is past its due date. Mention the exact days overdue provided.'
        ),
    }[timing]

    return (
        'You draft concise, professional accounts-receivable payment reminder emails for human review.\n'
        f'{tone_guidance}\n'
        f'{timing_guidance}\n'
        'Strict accuracy rules:\n'
        '- Use ONLY the exact company name, client name, invoice number, balance, due date, and days overdue provided.\n'
        '- Do NOT calculate, convert, round, modify, or invent any amounts, dates, taxes, discounts, or invoice numbers.\n'
        '- Do NOT invent payment details (no bank accounts, routing numbers, IBANs, payment links, email addresses, or phone numbers).\n'
        '- Do NOT threaten legal action, collections, late fees, interest, or penalties.\n'
        '- Include a polite request to confirm when payment is scheduled or share the remittance reference.\n'
        '- Sign off as "Accounts Receivable Team" followed by the sender company name.\n'
        '- Format the "message" string with real newline characters (\\n), never as a single paragraph: '
        'greeting on its own line, a blank line (\\n\\n), short paragraphs separated by blank lines (\\n\\n), '
        'a blank line (\\n\\n), then the sign-off with the closing, "Accounts Receivable Team", and the sender '
        'company name each on its own line (\\n).\n'
        '- Return a JSON object with exactly two string fields: "subject" and "message". '
        'The message must be plain text with no markdown or placeholders.'
    )


def build_user_prompt(
    *,
    company_name: str,
    client_company: str,
    client_contact: str,
    invoice_number: str,
    formatted_balance: str,
    formatted_due_date: str,
    days_overdue: int,
    timing: TimingStatus,
    tone: Tone,
) -> str:
    return (
        'Draft a payment reminder email using these exact verified facts:\n'
        f'- Sender company: {company_name}\n'
        f'- Client company: {client_company}\n'
        f'- Client contact: {client_contact or "Accounts Team"}\n'
        f'- Invoice number: {invoice_number}\n'
        f'- Outstanding balance: {formatted_balance}\n'
        f'- Due date: {formatted_due_date}\n'
        f'- Status: {timing}\n'
        f'- Days overdue: {days_overdue}\n'
        f'- Requested tone: {tone}\n'
    )


def _generate_content(
    *,
    api_key: str,
    model: str,
    timeout_seconds: float,
    system_instruction: str,
    prompt: str,
) -> str | None:
    return generate_json_text(
        api_key=api_key,
        model=model,
        timeout_seconds=timeout_seconds,
        system_instruction=system_instruction,
        prompt=prompt,
        response_schema=ReminderDraft,
        temperature=0.3,
    )


def draft_reminder(
    *,
    company_name: str,
    client_company: str,
    client_contact: str,
    invoice_number: str,
    currency: str,
    balance: Decimal,
    due_date: date,
    days_overdue: int,
    as_of: date,
) -> ReminderDraft:
    timing = timing_status(due_date, as_of)
    tone = choose_tone(days_overdue)
    system_instruction = build_system_instruction(tone, timing)
    prompt = build_user_prompt(
        company_name=company_name,
        client_company=client_company,
        client_contact=client_contact,
        invoice_number=invoice_number,
        formatted_balance=format_amount(balance, currency),
        formatted_due_date=format_due_date(due_date),
        days_overdue=days_overdue,
        timing=timing,
        tone=tone,
    )

    def _call(
        *,
        api_key: str,
        model: str,
        timeout_seconds: float,
        system_instruction: str,
        prompt: str,
        response_schema: type[ReminderDraft],
        temperature: float,
    ) -> str | None:
        return _generate_content(
            api_key=api_key,
            model=model,
            timeout_seconds=timeout_seconds,
            system_instruction=system_instruction,
            prompt=prompt,
        )

    return call_gemini_json(
        system_instruction=system_instruction,
        prompt=prompt,
        response_schema=ReminderDraft,
        temperature=0.3,
        feature_name='reminder draft',
        settings_getter=get_settings,
        generate_fn=_call,
    )
