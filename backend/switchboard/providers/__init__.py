"""Thin clients for the external services. Provider failures raise ProviderError, never a payment error."""
from .http import ProviderError

__all__ = ['ProviderError']
