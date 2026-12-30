from decimal import Decimal, ROUND_HALF_UP
from datetime import timedelta
from fastapi import HTTPException
from sqlalchemy import select, func
from app.models import Invoice, Payment, CreditNote, CompanySettings, AuditLog
from app.core.config import today

ZERO = Decimal('0.00')


def money(value):
    return Decimal(value).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)


def calculate_totals(items, discount_type, discount_value, tax_rate):
    subtotal = money(sum((money(item.quantity * item.unit_price) for item in items), ZERO))
    discount = money(subtotal * discount_value / 100 if discount_type == 'percent' else discount_value)
    if discount > subtotal:
        raise HTTPException(422, 'Discount exceeds subtotal')
    tax = money((subtotal - discount) * tax_rate / 100)
    total = money(subtotal - discount + tax)
    if total > Decimal('9999999999.99') or subtotal > Decimal('9999999999.99'):
        raise HTTPException(422, 'Invoice exceeds supported amount')
    return dict(subtotal=subtotal, discount_amount=discount, tax_amount=tax, total=total)


def settings(db, lock=False):
    stmt = select(CompanySettings).where(CompanySettings.id == 1)
    if lock:
        stmt = stmt.with_for_update()
    data = db.scalar(stmt)
    if not data:
        raise HTTPException(503, 'Run database migrations first')
    return data


def invoice_for(db, id, user, lock=False):
    stmt = select(Invoice).where(Invoice.id == id)
    if user.role == 'user':
        stmt = stmt.where(Invoice.client_id == user.client_id, Invoice.status == 'Sent')
    if lock:
        # Lock only invoice row, not the joined client table.
        stmt = stmt.with_for_update(of=Invoice).execution_options(populate_existing=True)
    inv = db.scalar(stmt)
    if not inv:
        raise HTTPException(404, 'Invoice not found')
    return inv


def amounts(db, inv):
    paid = db.scalar(select(func.coalesce(func.sum(Payment.amount), 0)).where(
        Payment.invoice_id == inv.id, Payment.status == 'Confirmed'))
    credit = db.scalar(select(func.coalesce(func.sum(CreditNote.amount), 0)).where(
        CreditNote.invoice_id == inv.id, CreditNote.status == 'Applied'))
    return money(paid), money(credit), money(inv.total - paid - credit)


def require_available(db, inv, amount):
    if inv.status != 'Sent':
        raise HTTPException(409, 'Issue the invoice before recording adjustments')
    if amount > amounts(db, inv)[2]:
        raise HTTPException(409, 'Amount exceeds outstanding balance')


def derive_status(inv, balance, paid, credit, as_of):
    if inv.status == 'Draft':
        return 'Draft', 'Draft', 0
    days = max(0, (as_of - inv.due_date).days)
    if balance == 0:
        return 'Paid', 'Settled', 0
    if days > 0:
        return 'Overdue', '1-30 Days' if days <= 30 else '31-60 Days' if days <= 60 else '60+ Days', days
    return ('Partially Paid' if paid + credit > 0 else 'Sent'), 'Current', 0


def audit(db, user, action, entity_id):
    db.add(AuditLog(actor_id=user.id, action=action, entity_id=entity_id))


def invoice_view(db, inv, as_of=None):
    paid, credit, balance = amounts(db, inv)
    status, bucket, days = derive_status(inv, balance, paid, credit, as_of or today())
    return {'id': inv.id, 'invoiceNumber': inv.invoice_number, 'clientId': inv.client_id,
            'clientName': inv.client.company, 'clientContact': inv.client.name,
            'issueDate': inv.issue_date, 'dueDate': inv.due_date, 'notes': inv.notes,
            'currency': inv.currency, 'status': inv.status, 'computedStatus': status,
            'agingBucket': bucket, 'daysOverdue': days, 'discountType': inv.discount_type,
            'discountValue': float(inv.discount_value), 'taxRate': float(inv.tax_rate),
            'subtotal': float(inv.subtotal), 'discountAmount': float(inv.discount_amount),
            'taxAmount': float(inv.tax_amount), 'total': float(inv.total),
            'paidAmount': float(paid), 'appliedCredit': float(credit), 'balance': float(balance),
            'items': [{'name': item.name, 'quantity': float(item.quantity), 'unitPrice': float(item.unit_price)} for item in inv.items]}


def metrics_for(db, invoices, as_of=None):
    as_of = as_of or today()
    issued = [inv for inv in invoices if inv.status == 'Sent']
    sums = {k: ZERO for k in ('totalInvoiced','totalReceived','totalCredits','totalOutstanding','overdueAmount')}
    overdue_count = 0
    period_sales = ZERO
    for inv in issued:
        paid, credit, balance = amounts(db, inv)
        sums['totalInvoiced'] += inv.total
        sums['totalReceived'] += paid
        sums['totalCredits'] += credit
        sums['totalOutstanding'] += balance
        if inv.due_date < as_of and balance > 0:
            sums['overdueAmount'] += balance
            overdue_count += 1
        if as_of - timedelta(days=89) <= inv.issue_date <= as_of:
            period_sales += inv.total
    return {**{k: float(v) for k,v in sums.items()}, 'overdueCount': overdue_count,
            'totalRevenue': float(sums['totalInvoiced'] - sums['totalCredits']),
            'avgDSO': int((sums['totalOutstanding'] * 90 / period_sales).quantize(Decimal('1'), rounding=ROUND_HALF_UP)) if period_sales else None,
            'dsoPeriodDays': 90}
