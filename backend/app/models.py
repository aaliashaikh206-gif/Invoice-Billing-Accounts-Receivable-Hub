from __future__ import annotations
from datetime import date, datetime, timezone
from datetime import date as DateValue
from decimal import Decimal
from uuid import uuid4
from sqlalchemy import (String, Text, Date, DateTime, Numeric, Integer, ForeignKey,
                        CheckConstraint, UniqueConstraint, Boolean, Sequence)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.session import Base


def new_id():
    return str(uuid4())


def utcnow():
    return datetime.now(timezone.utc)


Money = Numeric(16, 2)
Rate = Numeric(5, 2)
invoice_seq = Sequence('invoice_number_seq', start=421, metadata=Base.metadata)
credit_seq = Sequence('credit_note_number_seq', start=13, metadata=Base.metadata)


class Client(Base):
    __tablename__ = 'clients'
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    name: Mapped[str] = mapped_column(String(160))
    company: Mapped[str] = mapped_column(String(200))
    email: Mapped[str] = mapped_column(String(254), unique=True)
    phone: Mapped[str] = mapped_column(String(50), default='')
    billing_address: Mapped[str] = mapped_column(Text, default='')


class User(Base):
    __tablename__ = 'users'
    __table_args__ = (CheckConstraint("role IN ('admin','manager','user')", name='ck_user_role'),
                      CheckConstraint("(role = 'user' AND client_id IS NOT NULL) OR (role <> 'user' AND client_id IS NULL)", name='ck_user_client'))
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    full_name: Mapped[str] = mapped_column(String(160))
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(Text)
    company: Mapped[str] = mapped_column(String(200), default='')
    role: Mapped[str] = mapped_column(String(16))
    client_id: Mapped[str | None] = mapped_column(ForeignKey('clients.id', ondelete='RESTRICT'), index=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class AuthSession(Base):
    __tablename__ = 'auth_sessions'
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class CompanySettings(Base):
    __tablename__ = 'company_settings'
    __table_args__ = (CheckConstraint('id = 1', name='ck_settings_singleton'), CheckConstraint('default_tax_rate BETWEEN 0 AND 100', name='ck_settings_tax'))
    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    company_name: Mapped[str] = mapped_column(String(200), default='Qwerty Nova')
    tax_id: Mapped[str] = mapped_column(String(100), default='')
    address: Mapped[str] = mapped_column(Text, default='')
    email: Mapped[str] = mapped_column(String(254), default='billing@qwertynova.io')
    phone: Mapped[str] = mapped_column(String(50), default='')
    invoice_prefix: Mapped[str] = mapped_column(String(30), default='INV-')
    default_tax_rate: Mapped[Decimal] = mapped_column(Rate, default=Decimal('18'))
    default_payment_terms_days: Mapped[int] = mapped_column(Integer, default=15)
    currency: Mapped[str] = mapped_column(String(3), default='USD')


class Invoice(Base):
    __tablename__ = 'invoices'
    __table_args__ = (CheckConstraint("status IN ('Draft','Sent')", name='ck_invoice_status'),
                      CheckConstraint('due_date >= issue_date', name='ck_invoice_dates'),
                      CheckConstraint("discount_type IN ('percent','flat') AND discount_value >= 0 AND (discount_type <> 'percent' OR discount_value <= 100)", name='ck_invoice_discount'),
                      CheckConstraint('tax_rate BETWEEN 0 AND 100 AND total >= 0 AND discount_amount <= subtotal', name='ck_invoice_amounts'))
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    invoice_number: Mapped[str] = mapped_column(String(80), unique=True)
    client_id: Mapped[str] = mapped_column(ForeignKey('clients.id', ondelete='RESTRICT'), index=True)
    issue_date: Mapped[date] = mapped_column(Date, index=True)
    due_date: Mapped[date] = mapped_column(Date, index=True)
    discount_type: Mapped[str] = mapped_column(String(10))
    discount_value: Mapped[Decimal] = mapped_column(Money)
    tax_rate: Mapped[Decimal] = mapped_column(Rate)
    subtotal: Mapped[Decimal] = mapped_column(Money)
    discount_amount: Mapped[Decimal] = mapped_column(Money)
    tax_amount: Mapped[Decimal] = mapped_column(Money)
    total: Mapped[Decimal] = mapped_column(Money)
    status: Mapped[str] = mapped_column(String(10), default='Draft')
    currency: Mapped[str] = mapped_column(String(3))
    notes: Mapped[str] = mapped_column(Text, default='')
    client: Mapped[Client] = relationship(lazy='joined')
    items: Mapped[list['InvoiceItem']] = relationship(cascade='all, delete-orphan', order_by='InvoiceItem.position', lazy='selectin')


class InvoiceItem(Base):
    __tablename__ = 'invoice_items'
    __table_args__ = (CheckConstraint('quantity > 0 AND unit_price >= 0', name='ck_item_amount'), UniqueConstraint('invoice_id','position', name='uq_item_position'))
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    invoice_id: Mapped[str] = mapped_column(ForeignKey('invoices.id', ondelete='CASCADE'), index=True)
    position: Mapped[int] = mapped_column(Integer)
    name: Mapped[str] = mapped_column(String(200))
    quantity: Mapped[Decimal] = mapped_column(Numeric(10, 3))
    unit_price: Mapped[Decimal] = mapped_column(Money)


class Payment(Base):
    __tablename__ = 'payments'
    __table_args__ = (CheckConstraint('amount > 0', name='ck_payment_amount'), CheckConstraint("status IN ('Pending','Confirmed','Rejected')", name='ck_payment_status'), UniqueConstraint('invoice_id','reference', name='uq_payment_reference'))
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    invoice_id: Mapped[str] = mapped_column(ForeignKey('invoices.id', ondelete='RESTRICT'), index=True)
    amount: Mapped[Decimal] = mapped_column(Money)
    payment_date: Mapped[date] = mapped_column(Date, index=True)
    method: Mapped[str] = mapped_column(String(60))
    reference: Mapped[str] = mapped_column(String(120))
    notes: Mapped[str] = mapped_column(Text, default='')
    status: Mapped[str] = mapped_column(String(16))


class CreditNote(Base):
    __tablename__ = 'credit_notes'
    __table_args__ = (CheckConstraint('amount > 0', name='ck_credit_amount'), CheckConstraint("status IN ('Issued','Applied')", name='ck_credit_status'))
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    credit_note_number: Mapped[str] = mapped_column(String(80), unique=True)
    invoice_id: Mapped[str] = mapped_column(ForeignKey('invoices.id', ondelete='RESTRICT'), index=True)
    date: Mapped[date] = mapped_column(Date)
    amount: Mapped[Decimal] = mapped_column(Money)
    reason: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(16))
    applied_date: Mapped[DateValue | None] = mapped_column(Date, nullable=True)


class Reminder(Base):
    __tablename__ = 'reminders'
    __table_args__ = (CheckConstraint("status IN ('Pending','Sent','Completed')", name='ck_reminder_status'),)
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    invoice_id: Mapped[str] = mapped_column(ForeignKey('invoices.id', ondelete='RESTRICT'), index=True)
    reminder_date: Mapped[date] = mapped_column(Date, index=True)
    channel: Mapped[str] = mapped_column(String(30))
    note: Mapped[str] = mapped_column(Text, default='')
    status: Mapped[str] = mapped_column(String(16), default='Pending')


class AuditLog(Base):
    __tablename__ = 'audit_logs'
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    actor_id: Mapped[str] = mapped_column(ForeignKey('users.id', ondelete='RESTRICT'), index=True)
    action: Mapped[str] = mapped_column(String(80))
    entity_id: Mapped[str] = mapped_column(String(36))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
