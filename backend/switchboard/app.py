"""The FastAPI application."""
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from . import db, scheduler
from .api import agents, campaigns, errors, internal, system, wallet, webhooks
from .config import settings


@asynccontextmanager
async def lifespan(app):
    db.init()
    scheduler.resume_local()
    yield
    scheduler.shutdown()


PREVIEW_HOST_SUFFIX = '.vercel.app'


async def remember_preview_caller(request: Request, call_next):
    """On a Vercel preview, remember the caller's host and cookie so scheduler.schedule() can call back."""
    config = settings()
    host = request.headers.get('x-forwarded-host') or request.headers.get('host') or ''
    # Only Vercel's own preview hosts: the run token and cookie are never sent anywhere else.
    if config.on_vercel and config.vercel_env == 'preview' and host.endswith(PREVIEW_HOST_SUFFIX):
        scheduler.preview_caller.set({'base': f'https://{host}', 'cookie': request.headers.get('cookie')})
    return await call_next(request)


def create_app():
    # Vercel routes only /api/* to this service, so the docs live there too.
    app = FastAPI(title='Switchboard API', version='0.1.0', lifespan=lifespan, docs_url='/api/docs', openapi_url='/api/openapi.json', redoc_url=None)
    app.add_middleware(CORSMiddleware, allow_origins=settings().frontend_origins, allow_credentials=True, allow_methods=['GET', 'POST', 'PATCH'], allow_headers=['*'])
    app.middleware('http')(remember_preview_caller)
    errors.install(app)
    for module in (campaigns, wallet, webhooks, agents, internal, system):
        app.include_router(module.router)
    return app
