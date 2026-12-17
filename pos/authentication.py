import os
from functools import lru_cache
from urllib.parse import urlparse
from uuid import UUID

import jwt
from jwt import PyJWKClient
from jwt.exceptions import PyJWTError
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed, APIException

from .models import ShopUser


class AuthenticationUnavailable(APIException):
    status_code = 503
    default_detail = 'Authentication is not configured on the server.'
    default_code = 'authentication_unavailable'


@lru_cache(maxsize=4)
def _jwks_client(url):
    return PyJWKClient(url, cache_keys=True)


class SupabaseJWTAuthentication(BaseAuthentication):
    def authenticate(self, request):
        authorization = request.headers.get('Authorization', '')
        if not authorization:
            return None

        scheme, _, token = authorization.partition(' ')
        if scheme.lower() != 'bearer' or not token:
            raise AuthenticationFailed('Use a valid Bearer access token.')

        supabase_url = os.getenv('SUPABASE_URL', '').rstrip('/')
        if not supabase_url or urlparse(supabase_url).scheme != 'https':
            raise AuthenticationUnavailable()

        issuer = f'{supabase_url}/auth/v1'
        try:
            signing_key = _jwks_client(f'{issuer}/.well-known/jwks.json').get_signing_key_from_jwt(token)
            claims = jwt.decode(
                token,
                signing_key.key,
                algorithms=['ES256', 'RS256'],
                audience='authenticated',
                issuer=issuer,
                options={'require': ['exp', 'sub', 'iss', 'aud']},
            )
            user_id = UUID(claims['sub'])
        except (PyJWTError, ValueError, KeyError) as error:
            raise AuthenticationFailed('Access token is invalid or expired.') from error

        app_metadata = claims.get('app_metadata') or {}
        role = app_metadata.get('role')
        if role not in ('cashier', 'owner'):
            raise AuthenticationFailed('Your account does not have an assigned shop role.')

        user, _ = ShopUser.objects.update_or_create(
            id=user_id,
            defaults={
                'email': claims.get('email', ''),
                'role': role,
            },
        )
        return user, token

    def authenticate_header(self, request):
        return 'Bearer'
