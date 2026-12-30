from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from sqlalchemy.exc import IntegrityError
from sqlalchemy import text
from app.core.config import get_settings
from app.db.session import engine
from app.routers import ai, auth, billing

app = FastAPI(title='Invoice Billing & AR Hub', version='1.0.0')
app.add_middleware(CORSMiddleware, allow_origins=get_settings().cors_origins,
                   allow_credentials=False, allow_methods=['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
                   allow_headers=['Authorization','Content-Type'])


@app.exception_handler(IntegrityError)
async def integrity_error(request: Request, exc: IntegrityError):
    return JSONResponse(status_code=409, content={'detail': 'Database constraint violation or duplicate record'})


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    # Do not echo password inputs or other submitted secrets in validation responses.
    return JSONResponse(status_code=422, content={'detail': [{'loc': list(e['loc']), 'msg': e['msg'], 'type': e['type']} for e in exc.errors()]})


@app.get('/health')
def health():
    return {'status': 'ok'}


@app.get('/ready')
def ready():
    from sqlalchemy.exc import SQLAlchemyError
    try:
        with engine.connect() as conn:
            conn.execute(text('SELECT 1 FROM company_settings WHERE id = 1'))
    except SQLAlchemyError:
        return JSONResponse(status_code=503, content={'status': 'not ready'})
    return {'status': 'ready'}


app.include_router(auth.router, prefix='/api/v1')
app.include_router(billing.router, prefix='/api/v1')
app.include_router(ai.router, prefix='/api/v1')
