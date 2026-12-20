import os
from functools import lru_cache
from urllib.parse import urlparse
from uuid import UUID

import jwt
from jwt import PyJWKClient
from jwt.exceptions import PyJWKClientConnectionError, PyJWTError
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
        token = token.strip()
        if scheme.lower() != 'bearer' or not token:
            raise AuthenticationFailed('Use a valid Bearer access token.')

        supabase_url = os.getenv('SUPABASE_URL', '').rstrip('/')
        parsed_url = urlparse(supabase_url)
        if not parsed_url.netloc or parsed_url.scheme != 'https':
            raise AuthenticationUnavailable()

        issuer = f'{supabase_url}/auth/v1'
        try:
            algorithm = jwt.get_unverified_header(token).get('alg')
            if algorithm == 'HS256':
                secret = os.getenv('SUPABASE_JWT_SECRET', '')
                if not secret:
                    raise AuthenticationUnavailable('Set SUPABASE_JWT_SECRET on the server for HS256-signed tokens.')
                claims = jwt.decode(
                    token,
                    secret,
                    algorithms=['HS256'],
                    audience='authenticated',
                    issuer=issuer,
                    options={'require': ['exp', 'sub', 'iss', 'aud']},
                )
            elif algorithm in ('ES256', 'RS256'):
                signing_key = _jwks_client(f'{issuer}/.well-known/jwks.json').get_signing_key_from_jwt(token)
                claims = jwt.decode(
                    token,
                    signing_key.key,
                    algorithms=[algorithm],
                    audience='authenticated',
                    issuer=issuer,
                    options={'require': ['exp', 'sub', 'iss', 'aud']},
                )
            else:
                raise AuthenticationFailed('The access token uses an unsupported signing algorithm.')
            user_id = UUID(claims['sub'])
        except PyJWKClientConnectionError as error:
            raise AuthenticationUnavailable('Supabase signing keys could not be reached. Please try again.') from error
        except (PyJWTError, ValueError, KeyError) as error:
            raise AuthenticationFailed('Access token is invalid or expired.') from error

        app_metadata = claims.get('app_metadata')
        role = app_metadata.get('role') if isinstance(app_metadata, dict) else None
        if role not in ('cashier', 'owner'):
            raise AuthenticationFailed('Your account does not have an assigned shop role.')
        if app_metadata.get('approved') is not True:
            raise AuthenticationFailed('Your account is waiting for owner approval.')

        user, _ = ShopUser.objects.update_or_create(
            id=user_id,
            defaults={
                'email': claims.get('email', ''),
                'role': role,
                'is_approved': True,
            },
        )
        return user, token

    def authenticate_header(self, request):
        return 'Bearer'
