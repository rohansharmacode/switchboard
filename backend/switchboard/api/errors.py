"""Every non-2xx response uses the contract body {"error": code, "message": ...}."""
import logging

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from ..errors import ApiError

log = logging.getLogger(__name__)

HTTP_CODES = {404: 'not_found', 405: 'method_not_allowed'}


async def api_error(request: Request, exc: ApiError):
    return JSONResponse(exc.body(), status_code=exc.status)


async def http_error(request: Request, exc: HTTPException):
    # Raised by routing itself, for example an unknown path.
    return JSONResponse({'error': HTTP_CODES.get(exc.status_code, 'request_failed'), 'message': str(exc.detail)}, status_code=exc.status_code)


async def validation_error(request: Request, exc: RequestValidationError):
    return JSONResponse({'error': 'validation_error', 'message': 'Invalid request body or query parameters'}, status_code=422)


async def unexpected_error(request: Request, exc: Exception):
    log.exception('Unhandled error on %s %s', request.method, request.url.path)
    return JSONResponse({'error': 'internal_error', 'message': 'An unexpected error occurred'}, status_code=500)


def install(app):
    app.add_exception_handler(ApiError, api_error)
    app.add_exception_handler(HTTPException, http_error)
    app.add_exception_handler(RequestValidationError, validation_error)
    app.add_exception_handler(Exception, unexpected_error)
