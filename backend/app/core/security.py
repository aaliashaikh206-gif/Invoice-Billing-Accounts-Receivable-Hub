import hashlib
import secrets
from datetime import timedelta
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError, InvalidHashError
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session
from sqlalchemy import select
from app.db.session import get_db
from app.models import User, AuthSession, utcnow
from app.core.config import get_settings


hasher = PasswordHasher()
bearer = HTTPBearer(auto_error=False)
# Equal-cost verification for unknown accounts reduces timing differences.
DUMMY_HASH = hasher.hash(secrets.token_urlsafe(32))


def hash_password(password: str) -> str:
    return hasher.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    try:
        return hasher.verify(hashed, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_session(db: Session, user: User) -> str:
    token = secrets.token_urlsafe(32)
    db.add(AuthSession(token_hash=token_digest(token), user_id=user.id,
                       expires_at=utcnow() + timedelta(hours=get_settings().session_hours)))
    return token


def get_current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
                     db: Session = Depends(get_db)) -> User:
    error = HTTPException(401, 'Invalid or expired session', headers={'WWW-Authenticate': 'Bearer'})
    if not credentials:
        raise error
    user = db.scalar(select(User).join(AuthSession, AuthSession.user_id == User.id)
                     .where(AuthSession.token_hash == token_digest(credentials.credentials),
                            AuthSession.expires_at > utcnow(), User.active.is_(True)))
    if user is None:
        raise error
    return user


def require_staff(user: User = Depends(get_current_user)) -> User:
    if user.role not in ('admin', 'manager'):
        raise HTTPException(403, 'Staff access required')
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != 'admin':
        raise HTTPException(403, 'Admin access required')
    return user
