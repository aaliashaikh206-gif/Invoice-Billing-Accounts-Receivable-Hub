from getpass import getpass
from sqlalchemy import select
from app.db.session import SessionLocal
from app.models import User
from app.auth_schemas import UserCreate
from app.core.security import hash_password


def main():
    email = input('Admin email: ').strip().lower()
    name = input('Admin full name: ').strip()
    p = getpass('Password (at least 12 characters): ')
    if p != getpass('Confirm password: '):
        raise SystemExit('Passwords do not match')
    body = UserCreate(email=email, full_name=name, role='admin', company='Qwerty Nova', password=p)
    with SessionLocal.begin() as db:
        if db.scalar(select(User).where(User.email == email)):
            raise SystemExit('Account already exists')
        db.add(User(full_name=body.full_name, email=email, company=body.company,
                    role='admin', password_hash=hash_password(p), client_id=None))
    print('Admin created')


if __name__ == '__main__':
    main()
