from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select, delete
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models import User, Client, AuthSession, AuditLog
from app.auth_schemas import Login, UserCreate
from app.core.security import (DUMMY_HASH, bearer, create_session, get_current_user,
                               hash_password, require_admin, token_digest, verify_password)

router = APIRouter(prefix='/auth', tags=['Authentication'])


def public_user(user):
    return {'id': user.id, 'fullName': user.full_name, 'email': user.email,
            'company': user.company, 'role': user.role, 'clientId': user.client_id,
            'roleLabel': {'admin':'Admin Panel','manager':'Manager Panel','user':'Client Portal'}[user.role]}


@router.post('/login')
def login(body: Login, response: Response, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == str(body.email).lower()))
    valid = verify_password(body.password, user.password_hash if user else DUMMY_HASH)
    if not user or not valid or not user.active:
        raise HTTPException(401, 'Invalid email or password')
    token = create_session(db, user)
    db.commit()
    response.headers['Cache-Control'] = 'no-store'
    return {'access_token': token, 'token_type': 'bearer', 'session': public_user(user)}


@router.get('/me')
def me(response: Response, user: User = Depends(get_current_user)):
    response.headers['Cache-Control'] = 'no-store'
    return public_user(user)


@router.post('/logout', status_code=204)
def logout(credentials=Depends(bearer), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.execute(delete(AuthSession).where(AuthSession.token_hash == token_digest(credentials.credentials)))
    db.commit()


@router.post('/users', status_code=201)
def add_user(body: UserCreate, actor: User = Depends(require_admin), db: Session = Depends(get_db)):
    data = body.model_dump(exclude={'password'})
    data['email'] = str(body.email).lower()
    if body.client_id and not db.get(Client, body.client_id):
        raise HTTPException(404, 'Client not found')
    user = User(**data, password_hash=hash_password(body.password))
    db.add(user)
    db.flush()
    db.add(AuditLog(actor_id=actor.id, action='user.create', entity_id=user.id))
    db.commit()
    return public_user(user)
