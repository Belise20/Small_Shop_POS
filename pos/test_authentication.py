import os
import uuid
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import patch

import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from jwt.exceptions import PyJWKClientConnectionError
from rest_framework import status
from rest_framework.test import APITestCase


class SupabaseJWTAuthenticationTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user_id = uuid.uuid4()
        cls.private_key = ec.generate_private_key(ec.SECP256R1())
        cls.other_key = ec.generate_private_key(ec.SECP256R1())
        cls.issuer = 'https://shop-test.supabase.co/auth/v1'

    def token(self, key, role='cashier', algorithm='ES256', app_metadata=None):
        now = datetime.now(timezone.utc)
        return jwt.encode(
            {
                'iss': self.issuer,
                'aud': 'authenticated',
                'sub': str(self.user_id),
                'email': 'cashier@example.com',
                'app_metadata': app_metadata if app_metadata is not None else {'role': role, 'approved': True},
                'iat': now,
                'exp': now + timedelta(minutes=5),
            },
            key,
            algorithm=algorithm,
            headers={'kid': 'test-key'},
        )

    @patch.dict(os.environ, {'SUPABASE_URL': 'https://shop-test.supabase.co'})
    @patch('pos.authentication._jwks_client')
    def test_me_endpoint_returns_the_server_verified_user_and_role(self, jwks_client):
        jwks_client.return_value.get_signing_key_from_jwt.return_value = SimpleNamespace(
            key=self.private_key.public_key()
        )

        response = self.client.get(
            '/api/auth/me/',
            HTTP_AUTHORIZATION=f'Bearer {self.token(self.private_key, role="owner")}',
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, {
            'id': str(self.user_id),
            'email': 'cashier@example.com',
            'role': 'owner',
        })
        from .models import ShopUser
        self.assertEqual(ShopUser.objects.get(id=self.user_id).role, 'owner')
        self.assertTrue(ShopUser.objects.get(id=self.user_id).is_approved)

    @patch.dict(os.environ, {'SUPABASE_URL': 'https://shop-test.supabase.co'})
    @patch('pos.authentication._jwks_client')
    def test_unapproved_cashier_token_is_rejected(self, jwks_client):
        jwks_client.return_value.get_signing_key_from_jwt.return_value = SimpleNamespace(
            key=self.private_key.public_key()
        )

        response = self.client.get(
            '/api/auth/me/',
            HTTP_AUTHORIZATION=f'Bearer {self.token(self.private_key, app_metadata={"role": "cashier", "approved": False})}',
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIn('owner approval', response.data['detail'])

    def test_me_endpoint_requires_an_access_token(self):
        response = self.client.get('/api/auth/me/')

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    @patch.dict(os.environ, {'SUPABASE_URL': 'https://shop-test.supabase.co'})
    @patch('pos.authentication._jwks_client')
    def test_token_with_malformed_app_metadata_is_rejected(self, jwks_client):
        jwks_client.return_value.get_signing_key_from_jwt.return_value = SimpleNamespace(
            key=self.private_key.public_key()
        )
        token = self.token(self.private_key, app_metadata='invalid')

        response = self.client.get(
            '/api/auth/me/',
            HTTP_AUTHORIZATION=f'Bearer {token}',
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    @patch.dict(os.environ, {'SUPABASE_URL': 'https://shop-test.supabase.co'})
    @patch('pos.authentication._jwks_client')
    def test_invalid_signature_is_rejected(self, jwks_client):
        jwks_client.return_value.get_signing_key_from_jwt.return_value = SimpleNamespace(
            key=self.private_key.public_key()
        )

        response = self.client.get(
            '/api/products/',
            HTTP_AUTHORIZATION=f'Bearer {self.token(self.other_key)}',
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    @patch.dict(os.environ, {
        'SUPABASE_URL': 'https://shop-test.supabase.co',
        'SUPABASE_JWT_SECRET': 'test-jwt-secret',
    })
    def test_hs256_token_is_verified_with_server_only_secret(self):
        response = self.client.get(
            '/api/auth/me/',
            HTTP_AUTHORIZATION=f'Bearer {self.token("test-jwt-secret", role="cashier", algorithm="HS256")}',
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['role'], 'cashier')

    @patch.dict(os.environ, {
        'SUPABASE_URL': 'https://shop-test.supabase.co',
        'SUPABASE_JWT_SECRET': '',
    })
    def test_hs256_token_without_server_secret_returns_service_unavailable(self):
        response = self.client.get(
            '/api/auth/me/',
            HTTP_AUTHORIZATION=f'Bearer {self.token("test-jwt-secret", algorithm="HS256")}',
        )

        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)

    @patch.dict(os.environ, {'SUPABASE_URL': 'https://shop-test.supabase.co'})
    @patch('pos.authentication._jwks_client')
    def test_unreachable_supabase_jwks_returns_service_unavailable(self, jwks_client):
        jwks_client.return_value.get_signing_key_from_jwt.side_effect = PyJWKClientConnectionError(
            'JWKS endpoint is unavailable'
        )

        response = self.client.get(
            '/api/auth/me/',
            HTTP_AUTHORIZATION=f'Bearer {self.token(self.private_key)}',
        )

        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
