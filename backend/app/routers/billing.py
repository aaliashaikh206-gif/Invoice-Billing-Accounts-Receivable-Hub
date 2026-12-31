from datetime import date
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException
from pydantic.alias_generators import to_camel
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.config import today
from app.core.security import get_current_user, require_admin, require_staff
from app.db.session import get_db
from app.models import (Client, Invoice, InvoiceItem, Payment, CreditNote, Reminder,
                        User, invoice_seq, credit_seq)
from app.schemas import (ClientInput, InvoiceInput, InvoiceStatus, PaymentInput,
                         CreditInput, ReminderInput, ReminderStatus, SettingsInput)
from app.services.finance import (audit, amounts, calculate_totals, invoice_for, invoice_view,
                                  metrics_for, require_available, settings)

router = APIRouter(tags=['Billing'])


def view(obj):
    result = {}
    for col in obj.__table__.columns:
        val = getattr(obj, col.key)
        result[to_camel(col.key)] = float(val) if isinstance(val, Decimal) else val
    return result


def invoices_for(db, user):
    stmt = select(Invoice).order_by(Invoice.issue_date.desc(), Invoice.id)
    if user.role == 'user':
        stmt = stmt.where(Invoice.client_id == user.client_id, Invoice.status == 'Sent')
    return list(db.scalars(stmt))


def clients_for(db, user):
    stmt = select(Client).order_by(Client.company)
    if user.role == 'user':
        stmt = stmt.where(Client.id == user.client_id)
    return list(db.scalars(stmt))


def child_records(db, model, user):
    stmt = select(model).join(Invoice, Invoice.id == model.invoice_id)
    if user.role == 'user':
        stmt = stmt.where(Invoice.client_id == user.client_id, Invoice.status == 'Sent')
    return list(db.scalars(stmt))


def client_view(db, client, invoices):
    issued = [i for i in invoices if i.client_id == client.id and i.status == 'Sent']
    m = metrics_for(db, issued)
    return {**view(client), 'invoiceCount': len(issued), 'totalInvoiced': m['totalInvoiced'],
            'totalPaid': m['totalReceived'], 'totalCredits': m['totalCredits'], 'outstanding': m['totalOutstanding']}


@router.get('/clients')
def list_clients(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    invoices = invoices_for(db, user)
    return [client_view(db, c, invoices) for c in clients_for(db, user)]


@router.get('/clients/{id}')
def get_client(id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if user.role == 'user' and user.client_id != id:
        raise HTTPException(404, 'Client not found')
    client = db.get(Client, id)
    if not client:
        raise HTTPException(404, 'Client not found')
    return client_view(db, client, invoices_for(db, user))


@router.post('/clients', status_code=201)
def create_client(body: ClientInput, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    data = body.model_dump()
    data['email'] = str(body.email).lower()
    client = Client(**data)
    db.add(client)
    db.flush()
    audit(db, user, 'client.create', client.id)
    db.commit()
    return view(client)


@router.put('/clients/{id}')
def update_client(id: str, body: ClientInput, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    client = db.get(Client, id)
    if not client:
        raise HTTPException(404, 'Client not found')
    for key, value in body.model_dump().items():
        setattr(client, key, str(value).lower() if key == 'email' else value)
    audit(db, user, 'client.update', id)
    db.commit()
    return view(client)


@router.get('/invoices')
def list_invoices(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return [invoice_view(db, i) for i in invoices_for(db, user)]


@router.get('/invoices/{id}')
def get_invoice(id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return invoice_view(db, invoice_for(db, id, user))


def validate_invoice(db, body):
    if not db.get(Client, body.client_id):
        raise HTTPException(404, 'Client not found')
    if body.status == 'Sent' and body.issue_date > today():
        raise HTTPException(422, 'Cannot issue a future-dated invoice')
    return calculate_totals(body.items, body.discount_type, body.discount_value, body.tax_rate)


def invoice_items(body):
    return [InvoiceItem(position=index, **item.model_dump()) for index, item in enumerate(body.items)]


@router.post('/invoices', status_code=201)
def create_invoice(body: InvoiceInput, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    totals = validate_invoice(db, body)
    config = settings(db)
    number = db.scalar(select(invoice_seq.next_value()))
    inv = Invoice(**body.model_dump(exclude={'items'}), **totals,
                  invoice_number=f'{config.invoice_prefix}{number:04d}', currency=config.currency,
                  items=invoice_items(body))
    db.add(inv)
    db.flush()
    audit(db, user, 'invoice.create', inv.id)
    db.commit()
    return invoice_view(db, inv)


@router.put('/invoices/{id}')
def edit_invoice(id: str, body: InvoiceInput, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    inv = invoice_for(db, id, user, lock=True)
    if inv.status != 'Draft':
        raise HTTPException(409, 'Issued invoices cannot be edited')
    values = validate_invoice(db, body)
    for key, value in {**body.model_dump(exclude={'items'}), **values}.items():
        setattr(inv, key, value)
    inv.items.clear()
    db.flush()  # Delete previous rows before reusing their position values.
    inv.items = invoice_items(body)
    audit(db, user, 'invoice.edit', inv.id)
    db.commit()
    db.refresh(inv)
    return invoice_view(db, inv)


@router.patch('/invoices/{id}/status')
def issue_invoice(id: str, body: InvoiceStatus, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    inv = invoice_for(db, id, user, lock=True)
    if inv.status == 'Draft':
        if inv.issue_date > today():
            raise HTTPException(422, 'Cannot issue a future-dated invoice')
        inv.status = body.status
        audit(db, user, 'invoice.issue', id)
    db.commit()
    return invoice_view(db, inv)


@router.delete('/invoices/{id}', status_code=204)
def delete_draft(id: str, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    inv = invoice_for(db, id, user, lock=True)
    if inv.status != 'Draft':
        raise HTTPException(409, 'Only drafts may be deleted')
    audit(db, user, 'invoice.delete_draft', id)
    db.delete(inv)
    db.commit()


@router.get('/payments')
def list_payments(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return [view(p) for p in child_records(db, Payment, user)]


@router.post('/payments', status_code=201)
def record_payment(body: PaymentInput, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    return add_payment(db, body, user, 'Confirmed')


@router.post('/payment-claims', status_code=201)
def claim_payment(body: PaymentInput, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if user.role != 'user':
        raise HTTPException(403, 'Client access required')
    return add_payment(db, body, user, 'Pending')


def add_payment(db, body, user, status):
    inv = invoice_for(db, body.invoice_id, user, lock=True)
    if not inv.issue_date <= body.payment_date <= today():
        raise HTTPException(422, 'Payment date must be between invoice issue and today')
    existing = db.scalar(select(Payment).where(Payment.invoice_id == inv.id, Payment.reference == body.reference))
    if existing:
        if (existing.amount, existing.payment_date, existing.method, existing.notes) != (body.amount, body.payment_date, body.method, body.notes):
            raise HTTPException(409, 'Reference already used with different details')
        return view(existing)  # Safe retry; confirmation requires its own endpoint.
    require_available(db, inv, body.amount)
    payment = Payment(**body.model_dump(), status=status)
    db.add(payment)
    db.flush()
    audit(db, user, 'payment.record' if status == 'Confirmed' else 'payment.claim', payment.id)
    db.commit()
    return view(payment)


def review_payment(db, id, user, status):
    payment = db.get(Payment, id)
    if not payment:
        raise HTTPException(404, 'Payment not found')
    inv = invoice_for(db, payment.invoice_id, user, lock=True)
    db.refresh(payment)
    if payment.status == status:
        return view(payment)
    if payment.status != 'Pending':
        raise HTTPException(409, 'Only pending claims can be reviewed')
    if status == 'Confirmed':
        require_available(db, inv, payment.amount)
    payment.status = status
    audit(db, user, 'payment.' + status.lower(), id)
    db.commit()
    return view(payment)


@router.post('/payments/{id}/confirm')
def confirm(id: str, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    return review_payment(db, id, user, 'Confirmed')


@router.post('/payments/{id}/reject')
def reject(id: str, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    return review_payment(db, id, user, 'Rejected')


@router.get('/credit-notes')
def list_credit_notes(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return [view(c) for c in child_records(db, CreditNote, user)]


@router.post('/credit-notes', status_code=201)
def create_credit_note(body: CreditInput, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    inv = invoice_for(db, body.invoice_id, user, lock=True)
    if not inv.issue_date <= body.date <= today():
        raise HTTPException(422, 'Credit date must be between invoice issue and today')
    require_available(db, inv, body.amount)
    number = db.scalar(select(credit_seq.next_value()))
    cn = CreditNote(**body.model_dump(), credit_note_number=f'CN-{body.date.year}-{number:04d}',
                    applied_date=today() if body.status == 'Applied' else None)
    db.add(cn)
    db.flush()
    audit(db, user, 'credit.create', cn.id)
    db.commit()
    return view(cn)


@router.post('/credit-notes/{id}/apply')
def apply_credit_note(id: str, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    cn = db.get(CreditNote, id)
    if not cn:
        raise HTTPException(404, 'Credit note not found')
    inv = invoice_for(db, cn.invoice_id, user, lock=True)
    db.refresh(cn)
    if cn.status != 'Applied':
        require_available(db, inv, cn.amount)
        cn.status, cn.applied_date = 'Applied', today()
        audit(db, user, 'credit.apply', id)
    db.commit()
    return view(cn)


@router.get('/reminders')
def list_reminders(db: Session = Depends(get_db), user: User = Depends(require_staff)):
    return [view(r) for r in child_records(db, Reminder, user)]


@router.post('/reminders', status_code=201)
def create_reminder(body: ReminderInput, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    inv = invoice_for(db, body.invoice_id, user, lock=True)
    if inv.status != 'Sent' or amounts(db, inv)[2] <= 0:
        raise HTTPException(409, 'Reminder requires an open issued invoice')
    reminder = Reminder(**body.model_dump(), status='Pending')
    db.add(reminder)
    db.flush()
    audit(db, user, 'reminder.create', reminder.id)
    db.commit()
    return view(reminder)


@router.patch('/reminders/{id}/status')
def change_reminder(id: str, body: ReminderStatus, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    reminder = db.scalar(select(Reminder).where(Reminder.id == id).with_for_update())
    if not reminder:
        raise HTTPException(404, 'Reminder not found')
    if reminder.status == 'Completed' and body.status != 'Completed':
        raise HTTPException(409, 'Completed reminder cannot be reopened')
    reminder.status = body.status  # Staff records external sending; no email is dispatched here.
    audit(db, user, 'reminder.status', id)
    db.commit()
    return view(reminder)


@router.get('/settings')
def get_company_settings(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return view(settings(db))


@router.put('/settings')
def update_company_settings(body: SettingsInput, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    config = settings(db, lock=True)
    for key, val in body.model_dump().items():
        setattr(config, key, val)
    audit(db, user, 'settings.update', '1')
    db.commit()
    return view(config)


@router.get('/dashboard')
def dashboard(db: Session = Depends(get_db), user: User = Depends(require_staff)):
    return metrics_for(db, invoices_for(db, user))


@router.get('/receivables/ageing')
def ageing(db: Session = Depends(get_db), user: User = Depends(require_staff)):
    rows = [invoice_view(db, i) for i in invoices_for(db, user)]
    return [row for row in rows if row['computedStatus'] != 'Draft' and row['balance'] > 0]


@router.get('/clients/{id}/ledger')
def ledger(id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    client = get_client(id, db, user)
    issued = [i for i in invoices_for(db, user) if i.client_id == id and i.status == 'Sent']
    ids = {i.id for i in issued}
    return {'client': client, 'invoices': [invoice_view(db, i) for i in issued],
            'payments': [view(p) for p in child_records(db, Payment, user) if p.invoice_id in ids],
            'creditNotes': [view(c) for c in child_records(db, CreditNote, user) if c.invoice_id in ids]}


@router.get('/reports')
def reports(start: date, end: date, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    if end < start or end > today():
        raise HTTPException(422, 'Invalid report date range')
    invs = [i for i in invoices_for(db, user) if i.status == 'Sent']
    issued = [i for i in invs if start <= i.issue_date <= end]
    paid = [p for p in child_records(db, Payment, user) if p.status == 'Confirmed' and start <= p.payment_date <= end]
    credits = [c for c in child_records(db, CreditNote, user) if c.status == 'Applied' and c.applied_date and start <= c.applied_date <= end]
    return {'start': start, 'end': end, 'grossInvoiced': float(sum(i.total for i in issued)),
            'cashReceived': float(sum(p.amount for p in paid)), 'creditsApplied': float(sum(c.amount for c in credits)),
            'invoiceCount': len(issued), 'currentMetrics': metrics_for(db, invs)}


@router.get('/billing/state')
def billing_state(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    invs = invoices_for(db, user)
    return {'clients': [client_view(db, c, invs) for c in clients_for(db, user)],
            'invoices': [invoice_view(db, i) for i in invs],
            'payments': [view(p) for p in child_records(db, Payment, user)],
            'creditNotes': [view(c) for c in child_records(db, CreditNote, user)],
            'reminders': [] if user.role == 'user' else [view(r) for r in child_records(db, Reminder, user)],
            'settings': view(settings(db)), 'metrics': metrics_for(db, invs)}
