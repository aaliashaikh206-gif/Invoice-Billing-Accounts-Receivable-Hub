from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from app.core.config import today

API = '/api/v1'


def create_client(api, admin, email='client@example.com'):
    r = api.post(API+'/clients', headers=admin, json={'name':'Test Client','company':'Example Co','email':email})
    assert r.status_code == 201, r.text
    return r.json()['id']


def invoice(api, admin, client, status='Sent'):
    r = api.post(API+'/invoices', headers=admin, json={'clientId':client,'issueDate':str(today()),
        'dueDate':str(today()+timedelta(days=15)), 'items':[{'name':'Service','quantity':1,'unitPrice':100}],
        'taxRate':0, 'status':status})
    assert r.status_code == 201, r.text
    return r.json()


def payment(id, amount, ref):
    return {'invoiceId':id,'amount':amount,'paymentDate':str(today()),'method':'Bank Transfer','reference':ref}


def create_user(api, admin, client, email='user@example.com', role='user'):
    r = api.post(API+'/auth/users', headers=admin, json={'fullName':'User','email':email,'role':role,
                 'clientId':client,'password':'Test-only-password-123'})
    assert r.status_code == 201, r.text
    r = api.post(API+'/auth/login', json={'email':email,'password':'Test-only-password-123'})
    assert r.status_code == 200, r.text
    return {'Authorization':'Bearer '+r.json()['access_token']}


def test_auth_logout(api, admin):
    assert api.get(API+'/clients').status_code == 401
    assert api.post(API+'/auth/login',json={'email':'admin@example.com','password':'bad'}).status_code == 401
    assert api.get(API+'/auth/me',headers=admin).json()['role'] == 'admin'
    assert api.post(API+'/auth/logout',headers=admin).status_code == 204
    assert api.get(API+'/auth/me',headers=admin).status_code == 401


def test_isolation_and_no_role_escalation(api, admin):
    own = create_client(api,admin)
    other = create_client(api,admin,'other@example.com')
    a, b = invoice(api,admin,own), invoice(api,admin,other)
    draft = invoice(api,admin,own,'Draft')
    user = create_user(api,admin,own)
    state = api.get(API+'/billing/state',headers=user).json()
    assert [i['id'] for i in state['invoices']] == [a['id']]
    assert api.get(API+'/invoices/'+b['id'],headers=user).status_code == 404
    assert api.get(API+'/invoices/'+draft['id'],headers=user).status_code == 404
    assert api.post(API+'/payments',headers=user,json=payment(a['id'],1,'X')).status_code == 403
    assert api.post(API+'/auth/users',headers=user,json={'fullName':'X','email':'evil@example.com','role':'admin','password':'Test-only-password-123'}).status_code == 403


def test_payment_credit_balance_and_idempotency(api, admin):
    inv = invoice(api,admin,create_client(api,admin))
    id = inv['id']
    assert inv['balance'] == 100
    body = payment(id,40,'P1')
    first = api.post(API+'/payments',headers=admin,json=body)
    assert first.status_code == 201, first.text
    again = api.post(API+'/payments',headers=admin,json=body)
    assert again.json()['id'] == first.json()['id']
    assert api.post(API+'/payments',headers=admin,json=payment(id,61,'P2')).status_code == 409
    r = api.post(API+'/credit-notes',headers=admin,json={'invoiceId':id,'date':str(today()),'amount':10,'reason':'Adjustment'})
    assert r.status_code == 201, r.text
    cn_id = r.json()['id']
    assert api.post(API+f'/credit-notes/{cn_id}/apply',headers=admin).status_code == 200
    assert api.post(API+f'/credit-notes/{cn_id}/apply',headers=admin).status_code == 200
    assert api.get(API+'/invoices/'+id, headers=admin).json()['balance'] == 50
    assert api.delete(API+'/invoices/'+id,headers=admin).status_code == 409


def test_claim_does_not_settle_until_confirmed(api, admin):
    c=create_client(api,admin)
    inv=invoice(api,admin,c)
    user=create_user(api,admin,c)
    r=api.post(API+'/payment-claims',headers=user,json=payment(inv['id'],100,'CLAIM1'))
    assert r.status_code==201, r.text
    assert r.json()['status']=='Pending'
    assert api.get(API+'/invoices/'+inv['id'],headers=user).json()['balance']==100
    assert api.post(API+'/payments/'+r.json()['id']+'/confirm',headers=admin).status_code==200
    assert api.get(API+'/invoices/'+inv['id'],headers=user).json()['computedStatus']=='Paid'


def test_concurrent_payments_and_unique_numbers(api,admin):
    c=create_client(api,admin)
    inv=invoice(api,admin,c)
    assert invoice(api,admin,c)['invoiceNumber'] != inv['invoiceNumber']
    def record(ref):
        return api.post(API+'/payments',headers=admin,json=payment(inv['id'],80,ref)).status_code
    with ThreadPoolExecutor(max_workers=2) as executor:
        assert sorted(executor.map(record,['P1','P2'])) == [201,409]
    assert api.get(API+'/invoices/'+inv['id'],headers=admin).json()['balance']==20


def test_draft_edit_issue_and_manager_permissions(api, admin):
    c=create_client(api,admin)
    i=invoice(api,admin,c,'Draft')
    manager=create_user(api,admin,None,'manager@example.com','manager')
    r=api.put(API+'/invoices/'+i['id'],headers=manager,json={'clientId':c,'issueDate':str(today()),'dueDate':str(today()),'items':[{'name':'Changed','quantity':2,'unitPrice':100}],'taxRate':0})
    assert r.status_code==200,r.text
    assert r.json()['total']==200
    assert api.delete(API+'/invoices/'+i['id'],headers=manager).status_code==403
    assert api.patch(API+'/invoices/'+i['id']+'/status',headers=manager,json={'status':'Sent'}).status_code==200
    assert api.post(API+'/reminders',headers=manager,json={'invoiceId':i['id'],'reminderDate':str(today()),'note':'Follow up'}).status_code==201


def test_invalid_input_and_duplicate_client(api, admin):
    create_client(api,admin)
    r=api.post(API+'/clients',headers=admin,json={'name':'Duplicate','company':'Co','email':'client@example.com'})
    assert r.status_code==409
    r=api.post(API+'/payments',headers=admin,json={'invoiceId':'missing','amount':-1,'paymentDate':str(today()),'method':'Bank Transfer','reference':'X'})
    assert r.status_code==422


def test_session_expiry(api, admin):
    from datetime import timedelta
    from sqlalchemy import update
    from app.db.session import SessionLocal
    from app.models import AuthSession, utcnow
    with SessionLocal.begin() as db:
        db.execute(update(AuthSession).values(expires_at=utcnow()-timedelta(seconds=1)))
    assert api.get(API+'/auth/me',headers=admin).status_code==401
