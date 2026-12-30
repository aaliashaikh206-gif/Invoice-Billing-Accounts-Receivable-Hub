from datetime import date, timedelta
from decimal import Decimal
from types import SimpleNamespace

import httpx
import pytest
from fastapi import HTTPException
from google.genai import errors
from sqlalchemy import select

from app.core.config import today
from app.services import ai_risk
from app.services.ai_risk import (
    RiskExplanation,
    build_risk_system_instruction,
    build_risk_user_prompt,
    classify_risk,
    compute_client_risk,
    explain_risk,
)

API = '/api/v1'
AS_OF = date(2026, 12, 30)


def _inv(inv_id, total, due_date, status='Sent', currency='USD'):
    return SimpleNamespace(
        id=inv_id,
        client_id='cli-1',
        total=Decimal(str(total)),
        due_date=due_date,
        status=status,
        currency=currency,
    )


def _pay(inv_id, amount, payment_date, status='Confirmed'):
    return SimpleNamespace(
        invoice_id=inv_id,
        amount=Decimal(str(amount)),
        payment_date=payment_date,
        status=status,
    )


def _cn(inv_id, amount, status='Applied'):
    return SimpleNamespace(
        invoice_id=inv_id,
        amount=Decimal(str(amount)),
        status=status,
    )


def _configure_llm(monkeypatch, api_key='test-key', model='gemini-3.8-flash', timeout=15.0):
    monkeypatch.setattr(
        ai_risk,
        'get_settings',
        lambda: SimpleNamespace(
            llm_api_key=api_key,
            llm_model=model,
            llm_timeout_seconds=timeout,
        ),
    )


def test_classify_insufficient_history_only_with_zero_overdue():
    assert classify_risk(
        history_invoice_count=0,
        overdue_invoice_count=0,
        average_days_late=None,
        overdue_balance=Decimal('0'),
        max_days_overdue=0,
    ) == ('Insufficient History', 'Not enough history', False)

    assert classify_risk(
        history_invoice_count=1,
        overdue_invoice_count=0,
        average_days_late=5.0,
        overdue_balance=Decimal('0'),
        max_days_overdue=0,
    ) == ('Insufficient History', 'Not enough history', False)

    # Even 1 history invoice gets Medium (not Insufficient History) when overdue
    assert classify_risk(
        history_invoice_count=1,
        overdue_invoice_count=1,
        average_days_late=5.0,
        overdue_balance=Decimal('200.00'),
        max_days_overdue=5,
    ) == ('Medium', 'Medium', True)


def test_classify_high_rules():
    # >= 2 overdue invoices
    assert classify_risk(
        history_invoice_count=2,
        overdue_invoice_count=2,
        average_days_late=5.0,
        overdue_balance=Decimal('100.00'),
        max_days_overdue=5,
    )[0] == 'High'

    # avg days late > 30
    assert classify_risk(
        history_invoice_count=2,
        overdue_invoice_count=0,
        average_days_late=30.1,
        overdue_balance=Decimal('0'),
        max_days_overdue=0,
    )[0] == 'High'

    # overdue balance >= 5000
    assert classify_risk(
        history_invoice_count=1,
        overdue_invoice_count=1,
        average_days_late=2.0,
        overdue_balance=Decimal('5000.00'),
        max_days_overdue=2,
    )[0] == 'High'

    # any single invoice > 60 days overdue even if avg <= 30 and balance < 5000
    assert classify_risk(
        history_invoice_count=6,
        overdue_invoice_count=1,
        average_days_late=10.2,
        overdue_balance=Decimal('100.00'),
        max_days_overdue=61,
    )[0] == 'High'


def test_classify_medium_and_low():
    assert classify_risk(
        history_invoice_count=2,
        overdue_invoice_count=0,
        average_days_late=7.1,
        overdue_balance=Decimal('0'),
        max_days_overdue=0,
    )[0] == 'Medium'

    assert classify_risk(
        history_invoice_count=2,
        overdue_invoice_count=0,
        average_days_late=7.0,
        overdue_balance=Decimal('0'),
        max_days_overdue=0,
    )[0] == 'Low'


def test_compute_client_risk_ignores_drafts_pending_and_upcoming():
    invs = [
        _inv('draft', 9999, AS_OF - timedelta(days=90), status='Draft'),
        _inv('upcoming', 4000, AS_OF + timedelta(days=10)),
        _inv('settled-early', 500, AS_OF - timedelta(days=20)),
        _inv('settled-late', 500, AS_OF - timedelta(days=10)),
    ]
    pays = [
        _pay('settled-early', 500, AS_OF - timedelta(days=25)),  # 5 days early -> 0 late
        _pay('settled-late', 500, AS_OF - timedelta(days=4)),    # 6 days late
        _pay('upcoming', 4000, AS_OF, status='Pending'),         # ignored
    ]
    risk = compute_client_risk(
        client_id='cli-1',
        invoices=invs,
        payments=pays,
        credits=[],
        as_of=AS_OF,
    )
    assert risk['historyInvoiceCount'] == 2
    assert risk['settledInvoiceCount'] == 2
    assert risk['overdueInvoiceCount'] == 0
    assert risk['overdueBalance'] == 0.0
    assert risk['averageDaysLate'] == 3.0
    assert risk['riskLevel'] == 'Low'


def test_compute_client_risk_applies_credits_to_overdue_balance():
    invs = [_inv('ov', 1000, AS_OF - timedelta(days=61))]
    pays = [_pay('ov', 300, AS_OF - timedelta(days=10))]
    credits = [_cn('ov', 200, status='Applied'), _cn('ov', 500, status='Issued')]
    risk = compute_client_risk(
        client_id='cli-1',
        invoices=invs,
        payments=pays,
        credits=credits,
        as_of=AS_OF,
    )
    assert risk['overdueInvoiceCount'] == 1
    assert risk['overdueBalance'] == 500.0
    assert risk['maxDaysOverdue'] == 61
    assert risk['riskLevel'] == 'High'
    assert risk['sufficientHistory'] is True


def test_risk_prompt_has_no_pii_and_forbids_deciding_level():
    risk = {
        'clientId': 'cli-1',
        'riskLevel': 'High',
        'label': 'High',
        'sufficientHistory': True,
        'historyInvoiceCount': 3,
        'settledInvoiceCount': 1,
        'overdueInvoiceCount': 2,
        'averageDaysLate': 25.0,
        'maxDaysOverdue': 40,
        'overdueBalance': 6200.0,
        'currency': 'USD',
    }
    sys_prompt = build_risk_system_instruction().lower()
    assert '1 to 2 short, plain-english sentences' in sys_prompt
    assert 'history invoice evaluated' in sys_prompt
    assert 'do not decide' in sys_prompt
    assert 'do not calculate' in sys_prompt
    user_prompt = build_risk_user_prompt(risk)
    assert 'Assigned risk level: High' in user_prompt
    assert '$6,200.00' in user_prompt
    assert '40 days' in user_prompt


def test_explain_risk_success_and_errors(monkeypatch):
    _configure_llm(monkeypatch)
    risk = {
        'riskLevel': 'Medium',
        'historyInvoiceCount': 2,
        'settledInvoiceCount': 1,
        'overdueInvoiceCount': 1,
        'averageDaysLate': 10.0,
        'maxDaysOverdue': 10,
        'overdueBalance': 500.0,
        'currency': 'USD',
    }

    monkeypatch.setattr(
        'app.services.ai_client.generate_json_text',
        lambda **kwargs: '{"explanation": "This client is rated Medium due to 1 overdue invoice of $500.00."}',
    )
    res = explain_risk(risk)
    assert res == RiskExplanation(explanation='This client is rated Medium due to 1 overdue invoice of $500.00.')

    def raise_timeout(**kwargs):
        raise httpx.ReadTimeout('timeout')

    monkeypatch.setattr('app.services.ai_client.generate_json_text', raise_timeout)
    with pytest.raises(HTTPException) as exc:
        explain_risk(risk)
    assert exc.value.status_code == 504

    def raise_429(**kwargs):
        raise errors.APIError(429, {'error': {'message': 'quota'}})

    monkeypatch.setattr('app.services.ai_client.generate_json_text', raise_429)
    with pytest.raises(HTTPException) as exc:
        explain_risk(risk)
    assert exc.value.status_code == 429


def test_risk_endpoints_auth_insufficient_history_and_audit(api, admin, monkeypatch):
    from app.db.session import SessionLocal
    from app.models import AuditLog

    new_client_id = api.post(API + '/clients', headers=admin, json={
        'name': 'New Co', 'company': 'New Co LLC', 'email': 'new@example.com'
    }).json()['id']

    risky_client_id = api.post(API + '/clients', headers=admin, json={
        'name': 'Late Co', 'company': 'Late Co LLC', 'email': 'late@example.com'
    }).json()['id']

    # Unauthenticated -> 401
    assert api.get(API + '/ai/clients/risk-flags').status_code == 401
    assert api.post(API + f'/ai/clients/{risky_client_id}/risk-explanation').status_code == 401

    # Client user -> 403
    api.post(API + '/auth/users', headers=admin, json={
        'fullName': 'Portal User', 'email': 'portal@example.com', 'role': 'user',
        'clientId': new_client_id, 'password': 'Test-only-password-123',
    })
    token = api.post(API + '/auth/login', json={
        'email': 'portal@example.com', 'password': 'Test-only-password-123'
    }).json()['access_token']
    user_headers = {'Authorization': 'Bearer ' + token}
    assert api.get(API + '/ai/clients/risk-flags', headers=user_headers).status_code == 403
    assert api.post(API + f'/ai/clients/{risky_client_id}/risk-explanation', headers=user_headers).status_code == 403

    # Missing client -> 404
    assert api.post(API + '/ai/clients/missing/risk-explanation', headers=admin).status_code == 404

    # Create overdue invoice (> 60 days) for risky client
    api.post(API + '/invoices', headers=admin, json={
        'clientId': risky_client_id,
        'issueDate': str(today() - timedelta(days=90)),
        'dueDate': str(today() - timedelta(days=65)),
        'items': [{'name': 'Service', 'quantity': 1, 'unitPrice': 300}],
        'taxRate': 0,
        'status': 'Sent',
    })

    flags = api.get(API + '/ai/clients/risk-flags', headers=admin)
    assert flags.status_code == 200
    by_id = {row['clientId']: row for row in flags.json()}
    assert by_id[new_client_id]['label'] == 'Not enough history'
    assert by_id[risky_client_id]['riskLevel'] == 'High'
    assert by_id[risky_client_id]['maxDaysOverdue'] == 65

    # Insufficient history -> 409
    assert api.post(API + f'/ai/clients/{new_client_id}/risk-explanation', headers=admin).status_code == 409

    # Valid AI explanation -> 200 + audit committed
    _configure_llm(monkeypatch)
    monkeypatch.setattr(
        'app.services.ai_client.generate_json_text',
        lambda **kwargs: '{"explanation": "High risk because one invoice is 65 days overdue."}',
    )
    res = api.post(API + f'/ai/clients/{risky_client_id}/risk-explanation', headers=admin)
    assert res.status_code == 200
    assert res.json()['explanation'] == 'High risk because one invoice is 65 days overdue.'
    assert res.json()['risk']['riskLevel'] == 'High'

    with SessionLocal() as db:
        logs = list(db.scalars(select(AuditLog).where(
            AuditLog.action == 'ai.client_risk_explanation',
            AuditLog.entity_id == risky_client_id,
        )))
        assert len(logs) == 1
