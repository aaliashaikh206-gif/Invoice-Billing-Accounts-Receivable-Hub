from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.config import today
from app.core.security import require_staff
from app.db.session import get_db
from app.models import Client, User
from app.schema_base import Id, Input
from app.services.ai_reminders import draft_reminder
from app.services.ai_risk import calculate_risk_flags, calculate_risk_for_client, explain_risk
from app.services.ai_summaries import calculate_collections_summary, generate_collections_summary
from app.services.finance import amounts, audit, derive_status, invoice_for, settings

router = APIRouter(prefix='/ai', tags=['AI'])


class ReminderDraftRequest(Input):
    invoice_id: Id


class CollectionsSummaryRequest(Input):
    month: str


@router.post('/reminder-draft')
def create_reminder_draft(
    body: ReminderDraftRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    inv = invoice_for(db, body.invoice_id, user)
    paid, credit, balance = amounts(db, inv)
    if inv.status != 'Sent' or balance <= 0:
        raise HTTPException(409, 'Reminder draft requires an open issued invoice')

    as_of = today()
    _, _, days_overdue = derive_status(inv, balance, paid, credit, as_of)
    company = settings(db)

    draft = draft_reminder(
        company_name=company.company_name,
        client_company=inv.client.company,
        client_contact=inv.client.name,
        invoice_number=inv.invoice_number,
        currency=inv.currency,
        balance=balance,
        due_date=inv.due_date,
        days_overdue=days_overdue,
        as_of=as_of,
    )
    audit(db, user, 'ai.reminder_draft', inv.id)
    db.commit()
    return draft.model_dump()


@router.get('/clients/risk-flags')
def list_client_risk_flags(
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    company = settings(db)
    return calculate_risk_flags(db, as_of=today(), currency=company.currency)


@router.post('/clients/{id}/risk-explanation')
def create_client_risk_explanation(
    id: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    if not db.get(Client, id):
        raise HTTPException(404, 'Client not found')

    company = settings(db)
    risk = calculate_risk_for_client(db, client_id=id, as_of=today(), currency=company.currency)
    if not risk['sufficientHistory']:
        raise HTTPException(409, 'Not enough payment history to explain risk')

    result = explain_risk(risk)
    audit(db, user, 'ai.client_risk_explanation', id)
    db.commit()
    return {'explanation': result.explanation, 'risk': risk}


@router.get('/collections-summary')
def get_collections_summary(
    month: str = Query(..., min_length=7, max_length=7),
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    company = settings(db)
    return calculate_collections_summary(
        db,
        month=month,
        as_of=today(),
        currency=company.currency,
    )


@router.post('/collections-summary')
def create_collections_summary(
    body: CollectionsSummaryRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    company = settings(db)
    metrics = calculate_collections_summary(
        db,
        month=body.month,
        as_of=today(),
        currency=company.currency,
    )
    result = generate_collections_summary(metrics)
    audit(db, user, 'ai.collections_summary', metrics['month'])
    db.commit()
    return {'metrics': metrics, 'summary': result.summary}
