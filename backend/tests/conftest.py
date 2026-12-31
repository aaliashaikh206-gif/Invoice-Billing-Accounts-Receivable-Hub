import os
import pytest
from sqlalchemy.engine import make_url

# Never point tests at a development/production database.
TEST_URL = os.environ.get('TEST_DATABASE_URL')
if TEST_URL and not (make_url(TEST_URL).database or '').endswith('_test'):
    raise RuntimeError('TEST_DATABASE_URL must target a dedicated database ending in _test')
os.environ['DATABASE_URL'] = TEST_URL or 'postgresql+psycopg://unused:unused@localhost/unused_test'


@pytest.fixture
def api():
    if not TEST_URL:
        pytest.skip('Set TEST_DATABASE_URL for PostgreSQL integration tests')
    from alembic import command
    from alembic.config import Config
    from fastapi.testclient import TestClient
    from sqlalchemy import text
    from app.db.session import SessionLocal, engine
    from app.main import app
    from app.models import User
    from app.core.security import hash_password
    command.upgrade(Config('alembic.ini'), 'head')
    with engine.begin() as conn:
        conn.execute(text('TRUNCATE audit_logs, auth_sessions, users, reminders, payments, credit_notes, invoice_items, invoices, clients'))
    with SessionLocal.begin() as db:
        db.add(User(full_name='Test Admin', email='admin@example.com', company='Test Co', role='admin',
                    password_hash=hash_password('Test-only-password-123'), client_id=None))
    with TestClient(app) as client:
        yield client
    engine.dispose()


@pytest.fixture
def admin(api):
    r = api.post('/api/v1/auth/login', json={'email':'admin@example.com','password':'Test-only-password-123'})
    assert r.status_code == 200, r.text
    return {'Authorization': 'Bearer ' + r.json()['access_token']}
