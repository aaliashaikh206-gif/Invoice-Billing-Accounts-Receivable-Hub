from datetime import date, timedelta
from decimal import Decimal as D
from types import SimpleNamespace
import pytest
from fastapi import HTTPException
from app.schemas import ItemInput, InvoiceInput
from app.services.finance import calculate_totals, derive_status


def item(q, p):
    return ItemInput(name='Service', quantity=q, unit_price=p)


def test_discount_and_tax():
    result = calculate_totals([item(2, '50.00')], 'percent', D('10'), D('18'))
    assert result == dict(subtotal=D('100.00'), discount_amount=D('10.00'), tax_amount=D('16.20'), total=D('106.20'))


def test_half_up_rounding():
    result = calculate_totals([item('0.5','0.01')], 'flat', D('0'), D('0'))
    assert result['total'] == D('0.01')


def test_excess_discount():
    with pytest.raises(HTTPException) as exc:
        calculate_totals([item(1,'50')], 'flat', D('60'), D('0'))
    assert exc.value.status_code == 422


@pytest.mark.parametrize('days,balance,paid,status,bucket', [
    (0,'0.01','99.99','Partially Paid','Current'),
    (1,'100','0','Overdue','1-30 Days'),
    (30,'100','0','Overdue','1-30 Days'),
    (31,'100','0','Overdue','31-60 Days'),
    (61,'100','0','Overdue','60+ Days'),
    (5,'0','100','Paid','Settled'),
    (0,'100','0','Sent','Current'),
])
def test_status(days,balance,paid,status,bucket):
    now = date(2026,12,29)
    inv = SimpleNamespace(status='Sent', due_date=now-timedelta(days=days))
    assert derive_status(inv,D(balance),D(paid),D('0'),now)[:2] == (status,bucket)


def test_invalid_dates():
    with pytest.raises(ValueError):
        InvoiceInput(clientId='x',issueDate='2026-12-30',dueDate='2026-12-29',items=[item(1,'100')])
