"""The FastAPI application."""
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import db, scheduler
from .api import campaigns, errors, wallet, webhooks
from .config import settings


@asynccontextmanager
async def lifespan(app):
    db.init()
    scheduler.resume_local()
    yield
    scheduler.shutdown()


def create_app():
    app = FastAPI(title='Switchboard API', lifespan=lifespan)
    app.add_middleware(CORSMiddleware, allow_origins=settings().frontend_origins, allow_credentials=True, allow_methods=['GET', 'POST', 'PATCH'], allow_headers=['*'])
    errors.install(app)
    for module in (campaigns, wallet, webhooks):
        app.include_router(module.router)
    return app
