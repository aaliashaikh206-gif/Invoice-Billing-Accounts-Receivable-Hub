"""Optional synthetic development data; never import over an existing ledger."""
import json
from datetime import date
from pathlib import Path
from sqlalchemy import select
from app.db.session import SessionLocal
from app.models import Client, Invoice, InvoiceItem, Payment, CreditNote, Reminder
from app.schemas import ClientInput, InvoiceInput, PaymentInput, CreditInput, ReminderInput
from app.core.config import today
from app.services.finance import calculate_totals, settings


def main():
    if input('Type SEED-DEMO to insert synthetic records in an empty database: ') != 'SEED-DEMO':
        raise SystemExit('Cancelled')
    data=json.loads(Path(__file__).with_name('demo_data.json').read_text())
    offset=today()-date(2026,12,29)
    def shifted(d):
        return date.fromisoformat(d)+offset
    with SessionLocal.begin() as db:
        config=settings(db,lock=True)
        if db.scalar(select(Client.id).limit(1)) or db.scalar(select(Invoice.id).limit(1)):
            raise SystemExit('Demo seed requires empty client and invoice tables')
        clients, invs = {}, {}
        for raw in data['clients']:
            b=ClientInput(**{k:v for k,v in raw.items() if k!='id'})
            c=Client(**b.model_dump())
            db.add(c); db.flush(); clients[raw['id']]=c.id
        for raw in data['invoices']:
            b=InvoiceInput(**{**{k:v for k,v in raw.items() if k not in ('id','invoiceNumber')},
                'clientId':clients[raw['clientId']], 'issueDate':shifted(raw['issueDate']), 'dueDate':shifted(raw['dueDate'])})
            inv=Invoice(**b.model_dump(exclude={'items'}), **calculate_totals(b.items,b.discount_type,b.discount_value,b.tax_rate),
                        invoice_number=raw['invoiceNumber'],currency=config.currency,
                        items=[InvoiceItem(position=n,**item.model_dump()) for n,item in enumerate(b.items)])
            db.add(inv); db.flush(); invs[raw['id']]=inv.id
        for raw in data['payments']:
            b=PaymentInput(**{**{k:v for k,v in raw.items() if k!='id'},'invoiceId':invs[raw['invoiceId']], 'paymentDate':shifted(raw['paymentDate'])})
            db.add(Payment(**b.model_dump(),status='Confirmed'))
        for raw in data['creditNotes']:
            b=CreditInput(**{**{k:v for k,v in raw.items() if k not in ('id','creditNoteNumber')},'invoiceId':invs[raw['invoiceId']], 'date':shifted(raw['date'])})
            db.add(CreditNote(**b.model_dump(),credit_note_number=raw['creditNoteNumber'],applied_date=b.date if b.status=='Applied' else None))
        for raw in data['reminders']:
            b=ReminderInput(**{**{k:v for k,v in raw.items() if k not in ('id','status')},'invoiceId':invs[raw['invoiceId']], 'reminderDate':shifted(raw['reminderDate'])})
            db.add(Reminder(**b.model_dump(),status=raw['status']))
    print('Seeded 5 clients, 7 invoices, 4 payments, 2 credits, 4 reminders. Create login accounts separately.')

if __name__=='__main__':
    main()
