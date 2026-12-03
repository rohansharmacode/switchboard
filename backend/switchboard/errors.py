"""Errors that map to the API contract body: {"error": code, "message": ...}."""


class ApiError(Exception):
    def __init__(self, status, code, message=None, **extra):
        super().__init__(message or code)
        self.status, self.code, self.message, self.extra = status, code, message, extra

    def body(self):
        return {'error': self.code, **({'message': self.message} if self.message else {}), **self.extra}


class NotFound(ApiError):
    def __init__(self, message):
        super().__init__(404, 'not_found', message)


class ConfigurationError(ApiError):
    def __init__(self, message):
        super().__init__(503, 'configuration_error', message)


class PaymentRequired(ApiError):
    def __init__(self, body):
        super().__init__(402, 'payment_required', **{k: v for k, v in body.items() if k != 'error'})
