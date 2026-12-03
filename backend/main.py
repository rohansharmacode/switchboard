"""ASGI entrypoint: `uvicorn backend.main:app` locally, `main:app` on Vercel (service root is backend/)."""
if __package__:
    from .switchboard.app import create_app
else:
    from switchboard.app import create_app

app = create_app()
