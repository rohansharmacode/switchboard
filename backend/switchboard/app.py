"""The FastAPI application."""
from contextlib import asynccontextmanager

from fastapi import FastAPI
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


def create_app():
    # Vercel routes only /api/* to this service, so the docs live there too.
    app = FastAPI(title='Switchboard API', version='0.1.0', lifespan=lifespan, docs_url='/api/docs', openapi_url='/api/openapi.json', redoc_url=None)
    app.add_middleware(CORSMiddleware, allow_origins=settings().frontend_origins, allow_credentials=True, allow_methods=['GET', 'POST', 'PATCH'], allow_headers=['*'])
    errors.install(app)
    for module in (campaigns, wallet, webhooks, agents, internal, system):
        app.include_router(module.router)
    return app
