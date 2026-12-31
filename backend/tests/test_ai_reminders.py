from datetime import date, timedelta
from decimal import Decimal
from types import SimpleNamespace

import httpx
import pytest
from fastapi import HTTPException
from google.genai import errors
from sqlalchemy import select

from app.core.config import today
from app.services import ai_reminders
from app.services.ai_reminders import (
    ReminderDraft,
    build_system_instruction,
    choose_tone,
    draft_reminder,
    timing_status,
)

API = '/api/v1'


def _configure_llm(monkeypatch, api_key='test-key', model='gemini-3.8-flash', timeout=15.0):
    monkeypatch.setattr(
        ai_reminders,
        'get_settings',
        lambda: SimpleNamespace(
            llm_api_key=api_key,
            llm_model=model,
            llm_timeout_seconds=timeout,
        ),
    )


def _sample_kwargs(**overrides):
    base = dict(
        company_name='Qwerty Nova',
        client_company='Acme Corp',
        client_contact='Jane Doe',
        invoice_number='INV-0421',
        currency='USD',
        balance=Decimal('1250.50'),
        due_date=date(2026, 12, 1),
        days_overdue=29,
        as_of=date(2026, 12, 30),
    )
    base.update(overrides)
    return base


@pytest.mark.parametrize(
    'days,expected',
    [
        (0, 'friendly'),
        (1, 'friendly'),
        (14, 'friendly'),
        (15, 'firm'),
        (30, 'firm'),
        (45, 'firm'),
        (46, 'final'),
        (90, 'final'),
    ],
)
def test_choose_tone_thresholds(days, expected):
    assert choose_tone(days) == expected


def test_timing_status():
    as_of = date(2026, 12, 30)
    assert timing_status(date(2027, 1, 5), as_of) == 'upcoming'
    assert timing_status(as_of, as_of) == 'due_today'
    assert timing_status(date(2026, 12, 29), as_of) == 'overdue'


def test_prompt_guardrails():
    upcoming = build_system_instruction('friendly', 'upcoming').lower()
    assert 'not yet due' in upcoming
    assert 'never say or imply that the invoice is overdue' in upcoming

    due_today = build_system_instruction('friendly', 'due_today').lower()
    assert 'due today' in due_today
    assert 'never say or imply that the invoice is overdue' in due_today

    final = build_system_instruction('final', 'overdue').lower()
    assert 'do not threaten legal action' in final
    assert 'late fees' in final
    assert 'penalties' in final
    assert 'do not invent payment details' in final


def test_draft_reminder_success(monkeypatch):
    _configure_llm(monkeypatch)
    captured = {}

    def fake_generate(**kwargs):
        captured.update(kwargs)
        return '{"subject": "Reminder: INV-0421", "message": "Hello Jane, please remit $1,250.50."}'

    monkeypatch.setattr(ai_reminders, '_generate_content', fake_generate)

    result = draft_reminder(**_sample_kwargs())
    assert result == ReminderDraft(
        subject='Reminder: INV-0421',
        message='Hello Jane, please remit $1,250.50.',
    )
    assert captured['model'] == 'gemini-3.8-flash'
    assert captured['timeout_seconds'] == 15.0
    assert 'Acme Corp' in captured['prompt']
    assert 'INV-0421' in captured['prompt']
    assert '$1,250.50' in captured['prompt']
    assert 'Dec 1, 2026' in captured['prompt']
    assert 'Days overdue: 29' in captured['prompt']
    assert 'Requested tone: firm' in captured['prompt']


@pytest.mark.parametrize('api_key,model', [(None, 'gemini-3.8-flash'), ('REPLACE_ME', 'gemini-3.8-flash'), ('key', None), ('', '')])
def test_draft_reminder_unconfigured(monkeypatch, api_key, model):
    _configure_llm(monkeypatch, api_key=api_key, model=model)
    with pytest.raises(HTTPException) as exc:
        draft_reminder(**_sample_kwargs())
    assert exc.value.status_code == 503


def test_draft_reminder_timeout(monkeypatch):
    _configure_llm(monkeypatch)

    def raise_timeout(**kwargs):
        raise httpx.ReadTimeout('timed out')

    monkeypatch.setattr(ai_reminders, '_generate_content', raise_timeout)
    with pytest.raises(HTTPException) as exc:
        draft_reminder(**_sample_kwargs())
    assert exc.value.status_code == 504


def test_draft_reminder_rate_limit(monkeypatch):
    _configure_llm(monkeypatch)

    def raise_429(**kwargs):
        raise errors.APIError(429, {'error': {'message': 'quota exceeded'}})

    monkeypatch.setattr(ai_reminders, '_generate_content', raise_429)
    with pytest.raises(HTTPException) as exc:
        draft_reminder(**_sample_kwargs())
    assert exc.value.status_code == 429


def test_draft_reminder_upstream_error(monkeypatch):
    _configure_llm(monkeypatch)

    def raise_500(**kwargs):
        raise errors.APIError(500, {'error': {'message': 'secret key? never leak'}})

    monkeypatch.setattr(ai_reminders, '_generate_content', raise_500)
    with pytest.raises(HTTPException) as exc:
        draft_reminder(**_sample_kwargs())
    assert exc.value.status_code == 502
    assert 'secret' not in exc.value.detail


@pytest.mark.parametrize('bad_output', ['', 'not json', '{"subject": "Only subject"}', '{"subject": " ", "message": "Hi"}'])
def test_draft_reminder_invalid_output(monkeypatch, bad_output):
    _configure_llm(monkeypatch)
    monkeypatch.setattr(ai_reminders, '_generate_content', lambda **kwargs: bad_output)
    with pytest.raises(HTTPException) as exc:
        draft_reminder(**_sample_kwargs())
    assert exc.value.status_code == 502


def test_reminder_draft_api_auth_validation_and_audit(api, admin, monkeypatch):
    from app.db.session import SessionLocal
    from app.models import AuditLog

    c = api.post(API + '/clients', headers=admin, json={'name': 'Alice', 'company': 'Acme', 'email': 'alice@example.com'})
    assert c.status_code == 201
    client_id = c.json()['id']

    # Overdue issued invoice
    issue = today() - timedelta(days=50)
    due = today() - timedelta(days=20)
    inv_resp = api.post(API + '/invoices', headers=admin, json={
        'clientId': client_id,
        'issueDate': str(issue),
        'dueDate': str(due),
        'items': [{'name': 'Retainer', 'quantity': 1, 'unitPrice': 250}],
        'taxRate': 0,
        'status': 'Sent',
    })
    assert inv_resp.status_code == 201
    inv = inv_resp.json()

    # Draft invoice
    draft_inv = api.post(API + '/invoices', headers=admin, json={
        'clientId': client_id,
        'issueDate': str(today()),
        'dueDate': str(today() + timedelta(days=10)),
        'items': [{'name': 'Draft Item', 'quantity': 1, 'unitPrice': 50}],
        'taxRate': 0,
        'status': 'Draft',
    }).json()

    # Upcoming issued invoice
    upcoming_inv = api.post(API + '/invoices', headers=admin, json={
        'clientId': client_id,
        'issueDate': str(today()),
        'dueDate': str(today() + timedelta(days=7)),
        'items': [{'name': 'Future Due', 'quantity': 1, 'unitPrice': 100}],
        'taxRate': 0,
        'status': 'Sent',
    }).json()

    # Unauthenticated -> 401
    assert api.post(API + '/ai/reminder-draft', json={'invoiceId': inv['id']}).status_code == 401

    # Client user -> 403
    user_resp = api.post(API + '/auth/users', headers=admin, json={
        'fullName': 'Client User',
        'email': 'clientuser@example.com',
        'role': 'user',
        'clientId': client_id,
        'password': 'Test-only-password-123',
    })
    assert user_resp.status_code == 201
    login_resp = api.post(API + '/auth/login', json={'email': 'clientuser@example.com', 'password': 'Test-only-password-123'})
    user_headers = {'Authorization': 'Bearer ' + login_resp.json()['access_token']}
    assert api.post(API + '/ai/reminder-draft', headers=user_headers, json={'invoiceId': inv['id']}).status_code == 403

    # Missing invoice -> 404
    assert api.post(API + '/ai/reminder-draft', headers=admin, json={'invoiceId': 'missing'}).status_code == 404

    # Draft invoice -> 409
    assert api.post(API + '/ai/reminder-draft', headers=admin, json={'invoiceId': draft_inv['id']}).status_code == 409

    # Mock Gemini call
    _configure_llm(monkeypatch)
    seen_prompts = []

    def fake_generate(**kwargs):
        seen_prompts.append(kwargs)
        return '{"subject": "Payment Reminder", "message": "Please review your invoice."}'

    monkeypatch.setattr(ai_reminders, '_generate_content', fake_generate)

    # Overdue invoice -> 200 + audit log committed
    r = api.post(API + '/ai/reminder-draft', headers=admin, json={'invoiceId': inv['id']})
    assert r.status_code == 200, r.text
    assert r.json() == {'subject': 'Payment Reminder', 'message': 'Please review your invoice.'}
    assert 'Days overdue: 20' in seen_prompts[-1]['prompt']
    assert 'Requested tone: firm' in seen_prompts[-1]['prompt']

    with SessionLocal() as db:
        logs = list(db.scalars(select(AuditLog).where(AuditLog.action == 'ai.reminder_draft', AuditLog.entity_id == inv['id'])))
        assert len(logs) == 1

    # Upcoming invoice -> 200 with upcoming timing
    r_up = api.post(API + '/ai/reminder-draft', headers=admin, json={'invoiceId': upcoming_inv['id']})
    assert r_up.status_code == 200, r_up.text
    assert 'Status: upcoming' in seen_prompts[-1]['prompt']
    assert 'Days overdue: 0' in seen_prompts[-1]['prompt']

    # Settled invoice -> 409
    pay = api.post(API + '/payments', headers=admin, json={
        'invoiceId': upcoming_inv['id'],
        'amount': 100,
        'paymentDate': str(today()),
        'method': 'Bank Transfer',
        'reference': 'SETTLE-1',
    })
    assert pay.status_code == 201
    assert api.post(API + '/ai/reminder-draft', headers=admin, json={'invoiceId': upcoming_inv['id']}).status_code == 409
