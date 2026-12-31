from datetime import date
from decimal import Decimal
from typing import Annotated, Literal
from pydantic import EmailStr, Field, StringConstraints, model_validator


from app.schema_base import Input, Name, Id


Money = Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2, allow_inf_nan=False)]
PositiveMoney = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2, allow_inf_nan=False)]
Rate = Annotated[Decimal, Field(ge=0, le=100, max_digits=5, decimal_places=2, allow_inf_nan=False)]
class ClientInput(Input):
    name: Name
    company: Annotated[str, StringConstraints(min_length=1, max_length=200)]
    email: EmailStr
    phone: Annotated[str, StringConstraints(max_length=50)] = ''
    billing_address: Annotated[str, StringConstraints(max_length=2000)] = ''


class ItemInput(Input):
    name: Annotated[str, StringConstraints(min_length=1, max_length=200)]
    quantity: Annotated[Decimal, Field(gt=0, max_digits=10, decimal_places=3, allow_inf_nan=False)]
    unit_price: Money


class InvoiceInput(Input):
    client_id: Id
    issue_date: date
    due_date: date
    items: list[ItemInput] = Field(min_length=1, max_length=100)
    discount_type: Literal['percent','flat'] = 'percent'
    discount_value: Money = Decimal('0')
    tax_rate: Rate = Decimal('18')
    status: Literal['Draft','Sent'] = 'Draft'
    notes: Annotated[str, StringConstraints(max_length=4000)] = ''

    @model_validator(mode='after')
    def validate_dates_discount(self):
        if self.due_date < self.issue_date:
            raise ValueError('dueDate must be on or after issueDate')
        if self.discount_type == 'percent' and self.discount_value > 100:
            raise ValueError('Percentage discount cannot exceed 100')
        return self


class InvoiceStatus(Input):
    status: Literal['Sent']


class PaymentInput(Input):
    invoice_id: Id
    amount: PositiveMoney
    payment_date: date
    method: Annotated[str, StringConstraints(min_length=1, max_length=60)]
    reference: Annotated[str, StringConstraints(min_length=1, max_length=120)]
    notes: Annotated[str, StringConstraints(max_length=4000)] = ''


class CreditInput(Input):
    invoice_id: Id
    date: date
    amount: PositiveMoney
    reason: Annotated[str, StringConstraints(min_length=1, max_length=2000)]
    status: Literal['Issued','Applied'] = 'Issued'


class ReminderInput(Input):
    invoice_id: Id
    reminder_date: date
    channel: Annotated[str, StringConstraints(min_length=1, max_length=30)] = 'Email'
    note: Annotated[str, StringConstraints(max_length=4000)] = ''


class ReminderStatus(Input):
    status: Literal['Sent','Completed']


class SettingsInput(Input):
    company_name: Annotated[str, StringConstraints(min_length=1, max_length=200)]
    tax_id: Annotated[str, StringConstraints(max_length=100)] = ''
    address: Annotated[str, StringConstraints(max_length=2000)] = ''
    email: EmailStr
    phone: Annotated[str, StringConstraints(max_length=50)] = ''
    invoice_prefix: Annotated[str, StringConstraints(min_length=1, max_length=30, pattern=r'^[A-Za-z0-9-]+$')]
    default_tax_rate: Rate
    default_payment_terms_days: Annotated[int, Field(ge=0, le=365)]
