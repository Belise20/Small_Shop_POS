import uuid
from decimal import Decimal
from unittest.mock import patch

from rest_framework import status
from rest_framework.test import APITestCase
from django.utils import timezone

from .models import Product, Sale, SaleItem, ShopUser


class PointOfSaleAPITests(APITestCase):
    def setUp(self):
        self.cashier = ShopUser.objects.create(
            id=uuid.uuid4(),
            email='cashier@example.com',
            role='cashier',
            is_approved=True,
        )
        self.owner = ShopUser.objects.create(
            id=uuid.uuid4(),
            email='owner@example.com',
            role='owner',
            is_approved=True,
        )
        self.product = Product.objects.create(name='Coffee', price='4.25', stock=8)
        self.client.force_authenticate(user=self.cashier)

    def test_api_rejects_missing_access_token(self):
        self.client.force_authenticate(user=None)

        response = self.client.get('/api/products/')

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_checkout_uses_server_price_and_updates_stock_atomically(self):
        response = self.client.post(
            '/api/sales/',
            {
                'items': [{'product_id': self.product.id, 'qty': 2, 'price': '0.01'}],
                'total': '0.02',
                'cashier_id': str(self.owner.id),
            },
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['total'], '8.50')
        self.assertEqual(response.data['cashier_id'], str(self.cashier.id))
        self.assertEqual(response.data['items'][0]['unit_price'], '4.25')
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 6)
        self.assertEqual(Sale.objects.get().cashier_id, self.cashier.id)
        self.assertEqual(SaleItem.objects.get().subtotal, Decimal('8.50'))

    def test_bad_quantity_returns_400_without_changing_stock(self):
        response = self.client.post(
            '/api/sales/',
            {'items': [{'product_id': self.product.id, 'qty': 0}]},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 8)
        self.assertFalse(Sale.objects.exists())

    def test_unknown_product_returns_404(self):
        response = self.client.post(
            '/api/sales/',
            {'items': [{'product_id': 999999, 'qty': 1}]},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(Sale.objects.exists())

    def test_cashier_cannot_create_products(self):
        response = self.client.post(
            '/api/products/',
            {'name': 'Restricted', 'price': '1.00', 'stock': 2},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(Product.objects.filter(name='Restricted').exists())

    def test_owner_can_create_products(self):
        self.client.force_authenticate(user=self.owner)

        response = self.client.post(
            '/api/products/',
            {'name': 'Tea', 'price': '3.50', 'stock': 7},
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['name'], 'Tea')
        self.assertEqual(Product.objects.get(name='Tea').stock, 7)

    def test_cashier_cannot_view_pending_cashier_accounts(self):
        response = self.client.get('/api/auth/cashiers/pending/')

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_owner_can_view_pending_cashier_accounts(self):
        self.client.force_authenticate(user=self.owner)
        pending = ShopUser.objects.create(email='pending@example.com', role='cashier')

        response = self.client.get('/api/auth/cashiers/pending/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, [{'id': str(pending.id), 'email': pending.email}])

    @patch('pos.views._update_supabase_user_metadata')
    def test_owner_approval_updates_supabase_and_local_account(self, update_metadata):
        self.client.force_authenticate(user=self.owner)
        pending = ShopUser.objects.create(email='pending@example.com', role='cashier')

        response = self.client.post(f'/api/auth/cashiers/{pending.id}/approve/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        update_metadata.assert_called_once_with(pending.id, {'role': 'cashier', 'approved': True})
        pending.refresh_from_db()
        self.assertTrue(pending.is_approved)

    def test_cashier_analytics_counts_only_their_sales(self):
        Sale.objects.create(total='10.00', cashier=self.cashier, created_at=timezone.now())
        Sale.objects.create(total='20.00', cashier=self.owner, created_at=timezone.now())

        response = self.client.get('/api/analytics/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['today']['count'], 1)
        self.assertEqual(response.data['today']['total'], '10.00')

    def test_cashier_cannot_view_another_cashiers_receipt(self):
        sale = Sale.objects.create(total='10.00', cashier=self.owner)

        response = self.client.get(f'/api/sales/{sale.id}/')

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_checkout_rolls_back_stock_when_any_item_is_unavailable(self):
        second_product = Product.objects.create(name='Tea', price='3.50', stock=1)

        response = self.client.post(
            '/api/sales/',
            {
                'items': [
                    {'product_id': self.product.id, 'qty': 2},
                    {'product_id': second_product.id, 'qty': 2},
                ],
            },
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.product.refresh_from_db()
        second_product.refresh_from_db()
        self.assertEqual(self.product.stock, 8)
        self.assertEqual(second_product.stock, 1)
        self.assertFalse(Sale.objects.exists())
