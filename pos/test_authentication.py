import os
import uuid
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import patch

import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from rest_framework import status
from rest_framework.test import APITestCase


class SupabaseJWTAuthenticationTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user_id = uuid.uuid4()
        cls.private_key = ec.generate_private_key(ec.SECP256R1())
        cls.other_key = ec.generate_private_key(ec.SECP256R1())
        cls.issuer = 'https://shop-test.supabase.co/auth/v1'

    def token(self, key, role='cashier'):
        now = datetime.now(timezone.utc)
        return jwt.encode(
            {
                'iss': self.issuer,
                'aud': 'authenticated',
                'sub': str(self.user_id),
                'email': 'cashier@example.com',
                'app_metadata': {'role': role},
                'iat': now,
                'exp': now + timedelta(minutes=5),
            },
            key,
            algorithm='ES256',
            headers={'kid': 'test-key'},
        )

    @patch.dict(os.environ, {'SUPABASE_URL': 'https://shop-test.supabase.co'})
    @patch('pos.authentication._jwks_client')
    def test_valid_signed_token_authenticates_and_supplies_role(self, jwks_client):
        jwks_client.return_value.get_signing_key_from_jwt.return_value = SimpleNamespace(
            key=self.private_key.public_key()
        )

        response = self.client.get(
            '/api/products/',
            HTTP_AUTHORIZATION=f'Bearer {self.token(self.private_key, role="owner")}',
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        from .models import ShopUser
        self.assertEqual(ShopUser.objects.get(id=self.user_id).role, 'owner')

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
