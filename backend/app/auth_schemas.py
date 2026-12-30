from typing import Annotated, Literal
from pydantic import EmailStr, StringConstraints, model_validator
from app.schema_base import Input, Name, Id


Password = Annotated[str, StringConstraints(min_length=12, max_length=128, strip_whitespace=False)]


class Login(Input):
    email: EmailStr
    password: Annotated[str, StringConstraints(min_length=1, max_length=128, strip_whitespace=False)]


class UserCreate(Input):
    full_name: Name
    email: EmailStr
    company: Annotated[str, StringConstraints(max_length=200)] = ''
    role: Literal['admin', 'manager', 'user']
    password: Password
    client_id: Id | None = None

    @model_validator(mode='after')
    def role_link(self):
        if (self.role == 'user') != (self.client_id is not None):
            raise ValueError('Only client accounts require clientId')
        return self


