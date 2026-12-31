from datetime import date
from decimal import Decimal
from types import SimpleNamespace

import httpx
import pytest
from fastapi import HTTPException
from google.genai import errors
from sqlalchemy import select

from app.core.config import today
from app.services import ai_summaries
from app.services.ai_summaries import (
    CollectionsSummary,
    build_summary_system_instruction,
    build_summary_user_prompt,
    compute_collections_summary,
    generate_collections_summary,
    parse_month,
)

API = '/api/v1'
AS_OF = date(2026, 12, 30)


def _inv(inv_id, total, issue_date, due_date, status='Sent', client_name='Secret Corp', invoice_number='INV-SECRET-1'):
    return SimpleNamespace(
        id=inv_id,
        total=Decimal(str(total)),
        issue_date=issue_date,
        due_date=due_date,
        status=status,
        currency='USD',
        invoice_number=invoice_number,
        client=SimpleNamespace(company=client_name, name='Hidden Contact', email='secret@example.com'),
    )


def _pay(inv_id, amount, payment_date, status='Confirmed'):
    return SimpleNamespace(
        invoice_id=inv_id,
        amount=Decimal(str(amount)),
        payment_date=payment_date,
        status=status,
    )


def _cn(inv_id, amount, applied_date, status='Applied'):
    return SimpleNamespace(
        invoice_id=inv_id,
        amount=Decimal(str(amount)),
        applied_date=applied_date,
        status=status,
    )


def _configure_llm(monkeypatch, api_key='test-key', model='gemini-3.8-flash', timeout=15.0):
    monkeypatch.setattr(
        ai_summaries,
        'get_settings',
        lambda: SimpleNamespace(
            llm_api_key=api_key,
            llm_model=model,
            llm_timeout_seconds=timeout,
        ),
    )


def test_parse_month_valid_and_invalid():
    assert parse_month('2026-11', AS_OF) == (date(2026, 11, 1), date(2026, 11, 30))
    assert parse_month('2024-02', AS_OF) == (date(2024, 2, 1), date(2024, 2, 29))

    for bad in ('2026-13', '2026-00', '26-11', 'not-a-month', '2027-01'):
        with pytest.raises(HTTPException) as exc:
            parse_month(bad, AS_OF)
        assert exc.value.status_code == 422


def test_compute_collections_summary_definitions():
    # Previous month invoice paid in Nov -> counts in Nov cash collected, NOT in Nov collectionRate
    prev_inv = _inv('prev', 400, date(2026, 10, 15), date(2026, 10, 30))
    # Nov invoices: 1000 issued in Nov (paid 600 in Nov + 200 in Dec = 800 to date, 200 overdue)
    nov_1 = _inv('nov-1', 1000, date(2026, 11, 5), date(2026, 11, 20))
    # Nov invoice: 500 issued in Nov (100 credit applied, 400 still due in future -> outstanding, not overdue)
    nov_2 = _inv('nov-2', 500, date(2026, 11, 25), date(2027, 1, 10))
    # Draft in Nov -> ignored
    draft_nov = _inv('draft', 9999, date(2026, 11, 10), date(2026, 11, 25), status='Draft')

    payments = [
        _pay('prev', 400, date(2026, 11, 2)),     # cash collected in Nov
        _pay('nov-1', 600, date(2026, 11, 12)),   # cash collected in Nov & paid on Nov invoice
        _pay('nov-1', 200, date(2026, 12, 5)),    # NOT Nov cash, YES paid to date on Nov invoice
        _pay('nov-2', 500, date(2026, 11, 28), status='Pending'),  # ignored
    ]
    credits = [
        _cn('nov-2', 100, date(2026, 11, 26), status='Applied'),
        _cn('nov-2', 200, None, status='Issued'),  # ignored
    ]

    metrics = compute_collections_summary(
        month='2026-11',
        invoices=[prev_inv, nov_1, nov_2, draft_nov],
        payments=payments,
        credits=credits,
        as_of=AS_OF,
    )
    assert metrics['amountInvoiced'] == 1500.0
    assert metrics['invoiceCount'] == 2
    assert metrics['amountCollected'] == 1000.0      # 400 + 600 received during Nov
    assert metrics['paymentCount'] == 2
    assert metrics['collectedOnMonthInvoices'] == 800.0  # 600 + 200 paid to date on Nov invoices
    assert metrics['creditsApplied'] == 100.0
    assert metrics['outstanding'] == 600.0           # 200 (nov-1) + 400 (nov-2)
    assert metrics['overdue'] == 200.0               # only nov-1 is past due as of Dec 30
    assert metrics['overdueCount'] == 1
    assert metrics['collectionRate'] == 53.3         # 800 / 1500 * 100 = 53.33 -> 53.3


def test_compute_collections_summary_zero_invoiced():
    metrics = compute_collections_summary(
        month='2026-11',
        invoices=[],
        payments=[_pay('old', 300, date(2026, 11, 10))],
        credits=[],
        as_of=AS_OF,
    )
    assert metrics['amountInvoiced'] == 0.0
    assert metrics['amountCollected'] == 300.0
    assert metrics['outstanding'] == 0.0
    assert metrics['overdue'] == 0.0
    assert metrics['collectionRate'] is None


def test_summary_prompt_excludes_client_pii():
    metrics = compute_collections_summary(
        month='2026-11',
        invoices=[_inv('nov-1', 1000, date(2026, 11, 5), date(2026, 11, 20), client_name='Secret Corp', invoice_number='INV-SECRET-1')],
        payments=[_pay('nov-1', 250, date(2026, 11, 12))],
        credits=[],
        as_of=AS_OF,
    )
    sys_prompt = build_summary_system_instruction().lower()
    assert 'do not mention any client names' in sys_prompt
    user_prompt = build_summary_user_prompt(metrics)
    assert 'Secret Corp' not in user_prompt
    assert 'Hidden Contact' not in user_prompt
    assert 'secret@example.com' not in user_prompt
    assert 'INV-SECRET-1' not in user_prompt
    assert 'November 2026' in user_prompt
    assert '$1,000.00' in user_prompt
    assert '25.0%' in user_prompt


def test_generate_collections_summary_success_and_errors(monkeypatch):
    _configure_llm(monkeypatch)
    metrics = compute_collections_summary(
        month='2026-11',
        invoices=[],
        payments=[],
        credits=[],
        as_of=AS_OF,
    )

    monkeypatch.setattr(
        'app.services.ai_client.generate_json_text',
        lambda **kwargs: '{"summary": "Nothing was invoiced in November 2026, and no cash was collected."}',
    )
    res = generate_collections_summary(metrics)
    assert res == CollectionsSummary(summary='Nothing was invoiced in November 2026, and no cash was collected.')

    def raise_timeout(**kwargs):
        raise httpx.ReadTimeout('timeout')

    monkeypatch.setattr('app.services.ai_client.generate_json_text', raise_timeout)
    with pytest.raises(HTTPException) as exc:
        generate_collections_summary(metrics)
    assert exc.value.status_code == 504

    def raise_429(**kwargs):
        raise errors.APIError(429, {'error': {'message': 'quota'}})

    monkeypatch.setattr('app.services.ai_client.generate_json_text', raise_429)
    with pytest.raises(HTTPException) as exc:
        generate_collections_summary(metrics)
    assert exc.value.status_code == 429


def test_collections_summary_endpoints_auth_validation_and_audit(api, admin, monkeypatch):
    from app.db.session import SessionLocal
    from app.models import AuditLog

    month = f'{today().year:04d}-{today().month:02d}'

    client_id = api.post(API + '/clients', headers=admin, json={
        'name': 'Private Person', 'company': 'Private Co', 'email': 'private@example.com'
    }).json()['id']

    # Unauthenticated -> 401
    assert api.get(API + f'/ai/collections-summary?month={month}').status_code == 401
    assert api.post(API + '/ai/collections-summary', json={'month': month}).status_code == 401

    # Client user -> 403
    api.post(API + '/auth/users', headers=admin, json={
        'fullName': 'Portal User', 'email': 'portal2@example.com', 'role': 'user',
        'clientId': client_id, 'password': 'Test-only-password-123',
    })
    token = api.post(API + '/auth/login', json={
        'email': 'portal2@example.com', 'password': 'Test-only-password-123'
    }).json()['access_token']
    user_headers = {'Authorization': 'Bearer ' + token}
    assert api.get(API + f'/ai/collections-summary?month={month}', headers=user_headers).status_code == 403
    assert api.post(API + '/ai/collections-summary', headers=user_headers, json={'month': month}).status_code == 403

    # Invalid month -> 422
    assert api.get(API + '/ai/collections-summary?month=2099-01', headers=admin).status_code == 422

    # Create invoice and partial payment in current month
    inv = api.post(API + '/invoices', headers=admin, json={
        'clientId': client_id,
        'issueDate': str(today()),
        'dueDate': str(today()),
        'items': [{'name': 'Retainer', 'quantity': 1, 'unitPrice': 1000}],
        'taxRate': 0,
        'status': 'Sent',
    }).json()
    api.post(API + '/payments', headers=admin, json={
        'invoiceId': inv['id'],
        'amount': 400,
        'paymentDate': str(today()),
        'method': 'Bank Transfer',
        'reference': 'SUM-1',
    })

    # GET deterministic metrics
    g = api.get(API + f'/ai/collections-summary?month={month}', headers=admin)
    assert g.status_code == 200
    assert g.json()['amountInvoiced'] == 1000.0
    assert g.json()['amountCollected'] == 400.0
    assert g.json()['collectedOnMonthInvoices'] == 400.0
    assert g.json()['outstanding'] == 600.0
    assert g.json()['collectionRate'] == 40.0

    # POST AI summary -> 200 + audit committed + no PII in prompt
    _configure_llm(monkeypatch)
    seen = {}

    def fake_generate(**kwargs):
        seen.update(kwargs)
        return '{"summary": "Invoiced $1,000.00 this month with 40.0% collected to date."}'

    monkeypatch.setattr('app.services.ai_client.generate_json_text', fake_generate)
    p = api.post(API + '/ai/collections-summary', headers=admin, json={'month': month})
    assert p.status_code == 200
    assert p.json()['summary'] == 'Invoiced $1,000.00 this month with 40.0% collected to date.'
    assert 'Private Co' not in seen['prompt']
    assert 'Private Person' not in seen['prompt']
    assert 'private@example.com' not in seen['prompt']

    with SessionLocal() as db:
        logs = list(db.scalars(select(AuditLog).where(
            AuditLog.action == 'ai.collections_summary',
            AuditLog.entity_id == month,
        )))
        assert len(logs) == 1
