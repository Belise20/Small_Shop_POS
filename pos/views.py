from collections import defaultdict
from decimal import Decimal, InvalidOperation
import json
import logging
import os
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen

from django.db import DataError, transaction
from django.db.models import Count, Sum
from django.db.models.functions import TruncDate
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.exceptions import APIException, PermissionDenied
from rest_framework.response import Response

from .models import Product, Sale, SaleItem, ShopUser
from .serializers import ProductSerializer

logger = logging.getLogger(__name__)


class SupabaseAdminUnavailable(APIException):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_detail = 'Cashier approval is not configured on the API server.'


class SupabaseAdminError(APIException):
    status_code = status.HTTP_502_BAD_GATEWAY
    default_detail = 'Supabase could not update the cashier account. Check the API logs and Supabase configuration.'


@api_view(['GET'])
def auth_me(request):
    return Response(
        {
            'id': str(request.user.id),
            'email': request.user.email,
            'role': request.user.role,
        }
    )


@api_view(['GET'])
def pending_cashiers(request):
    _require_owner(request)
    cashiers = ShopUser.objects.filter(role='cashier', is_approved=False).order_by('email')
    return Response([
        {'id': str(cashier.id), 'email': cashier.email}
        for cashier in cashiers
    ])


def _update_supabase_user_metadata(user_id, metadata):
    supabase_url = os.getenv('SUPABASE_URL', '').rstrip('/')
    service_key = os.getenv('SUPABASE_SERVICE_ROLE_KEY', '')
    parsed_url = urlparse(supabase_url)
    if parsed_url.scheme != 'https' or not parsed_url.netloc or not service_key:
        raise SupabaseAdminUnavailable(
            'Cashier approval is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the API server.'
        )

    url = f'{supabase_url}/auth/v1/admin/users/{user_id}'
    headers = {
        'apikey': service_key,
        'Authorization': f'Bearer {service_key}',
        'Content-Type': 'application/json',
    }

    def request(method, body=None):
        data = json.dumps(body).encode('utf-8') if body is not None else None
        admin_request = Request(url, data=data, headers=headers, method=method)
        try:
            with urlopen(admin_request, timeout=10) as response:
                response_body = response.read().decode('utf-8')
                return json.loads(response_body) if response_body else {}
        except (HTTPError, URLError, TimeoutError, json.JSONDecodeError) as error:
            logger.error('Supabase admin request failed (%s): %s', method, error)
            raise SupabaseAdminError() from error

    user = request('GET')
    app_metadata = user.get('app_metadata')
    if not isinstance(app_metadata, dict):
        app_metadata = {}
    app_metadata.update(metadata)
    request('PUT', {'app_metadata': app_metadata})


@api_view(['POST'])
def approve_cashier(request, pk):
    _require_owner(request)
    cashier = get_object_or_404(ShopUser, pk=pk, role='cashier')
    if cashier.is_approved:
        return Response({'error': 'This cashier account has already been approved.'}, status=status.HTTP_409_CONFLICT)

    _update_supabase_user_metadata(cashier.id, {'role': 'cashier', 'approved': True})
    cashier.is_approved = True
    cashier.save(update_fields=['is_approved'])
    return Response({'id': str(cashier.id), 'email': cashier.email, 'approved': True})


def _money(value):
    return format(Decimal(value).quantize(Decimal('0.01')), '.2f')


def _require_owner(request):
    if request.user.role != 'owner':
        raise PermissionDenied('Only an owner can perform this action.')


def _serialize_sale(sale):
    return {
        'id': sale.id,
        'total': _money(sale.total),
        'cashier_id': str(sale.cashier_id),
        'created_at': sale.created_at,
        'items': [
            {
                'product_id': item.product_id,
                'name': item.product.name,
                'qty': item.qty,
                'unit_price': _money(item.unit_price),
                'subtotal': _money(item.subtotal),
            }
            for item in sale.items.select_related('product').all()
        ],
    }


@api_view(['GET', 'POST'])
def product_list_create(request):
    if request.method == 'GET':
        products = Product.objects.order_by('name', 'id')
        page = request.query_params.get('page')
        if page is not None:
            from rest_framework.pagination import PageNumberPagination

            paginator = PageNumberPagination()
            paginator.page_size = 20
            result = paginator.paginate_queryset(products, request)
            return paginator.get_paginated_response(ProductSerializer(result, many=True).data)
        return Response(ProductSerializer(products, many=True).data)

    _require_owner(request)
    serializer = ProductSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    product = serializer.save()
    return Response(ProductSerializer(product).data, status=status.HTTP_201_CREATED)


@api_view(['GET', 'PATCH', 'DELETE'])
def product_detail(request, pk):
    product = get_object_or_404(Product, pk=pk)
    if request.method == 'GET':
        return Response(ProductSerializer(product).data)

    _require_owner(request)
    if request.method == 'DELETE':
        if product.sale_items.exists():
            return Response(
                {'error': 'This product has sales history and cannot be deleted. Set its stock to zero instead.'},
                status=status.HTTP_409_CONFLICT,
            )
        product.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    serializer = ProductSerializer(product, data=request.data, partial=True)
    serializer.is_valid(raise_exception=True)
    serializer.save()
    return Response(serializer.data)


@api_view(['GET', 'POST'])
def sale_list_create(request):
    if request.method == 'GET':
        sales = Sale.objects.select_related('cashier').prefetch_related('items__product')
        if request.user.role != 'owner':
            sales = sales.filter(cashier=request.user)
        sales = sales.order_by('-created_at', '-id')
        from rest_framework.pagination import PageNumberPagination

        paginator = PageNumberPagination()
        paginator.page_size = 20
        page = paginator.paginate_queryset(sales, request)
        return paginator.get_paginated_response([_serialize_sale(sale) for sale in page])

    items = request.data.get('items')
    if not isinstance(items, list) or not items:
        return Response(
            {'error': 'Provide a non-empty items list with product_id and qty.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    quantities = defaultdict(int)
    for item in items:
        if not isinstance(item, dict):
            return Response({'error': 'Each cart item must be an object.'}, status=status.HTTP_400_BAD_REQUEST)
        product_id = item.get('product_id')
        qty = item.get('qty')
        if isinstance(product_id, bool) or not isinstance(product_id, int) or product_id <= 0:
            return Response({'error': 'Each item needs a positive integer product_id.'}, status=status.HTTP_400_BAD_REQUEST)
        if isinstance(qty, bool) or not isinstance(qty, int) or qty <= 0:
            return Response({'error': 'Each item needs a positive integer qty.'}, status=status.HTTP_400_BAD_REQUEST)
        quantities[product_id] += qty

    try:
        with transaction.atomic():
            products = list(
                Product.objects.select_for_update()
                .filter(id__in=sorted(quantities))
                .order_by('id')
            )
            by_id = {product.id: product for product in products}
            missing_id = next((product_id for product_id in quantities if product_id not in by_id), None)
            if missing_id is not None:
                return Response(
                    {'error': f'Product {missing_id} was not found.'},
                    status=status.HTTP_404_NOT_FOUND,
                )

            for product_id, qty in quantities.items():
                product = by_id[product_id]
                if qty > product.stock:
                    return Response(
                        {'error': f'Not enough stock for {product.name}. Available: {product.stock}; requested: {qty}.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            total = Decimal('0.00')
            for product_id, qty in quantities.items():
                product = by_id[product_id]
                total += product.price * qty

            if total > Decimal('9999999999.99'):
                return Response(
                    {'error': 'The sale total exceeds the supported amount.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            sale = Sale.objects.create(total=total, cashier=request.user)
            sale_items = []
            receipt_items = []
            for product_id, qty in quantities.items():
                product = by_id[product_id]
                unit_price = product.price
                subtotal = unit_price * qty
                product.stock -= qty
                product.save(update_fields=['stock'])
                sale_items.append(
                    SaleItem(
                        sale=sale,
                        product=product,
                        qty=qty,
                        unit_price=unit_price,
                        subtotal=subtotal,
                    )
                )
                receipt_items.append(
                    {
                        'product_id': product.id,
                        'name': product.name,
                        'qty': qty,
                        'unit_price': _money(unit_price),
                        'subtotal': _money(subtotal),
                    }
                )
            SaleItem.objects.bulk_create(sale_items)
    except (DataError, InvalidOperation):
        return Response({'error': 'Invalid sale amount.'}, status=status.HTTP_400_BAD_REQUEST)

    return Response(
        {
            'id': sale.id,
            'total': _money(sale.total),
            'cashier_id': str(sale.cashier_id),
            'created_at': sale.created_at,
            'items': receipt_items,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(['GET'])
def sale_detail(request, pk):
    sale = get_object_or_404(
        Sale.objects.select_related('cashier').prefetch_related('items__product'),
        pk=pk,
    )
    if request.user.role != 'owner' and sale.cashier_id != request.user.id:
        raise PermissionDenied('You can only view your own sales.')
    return Response(_serialize_sale(sale))


@api_view(['GET'])
def analytics_view(request):
    raw_threshold = request.query_params.get('threshold', '5')
    try:
        threshold = int(raw_threshold)
        if threshold < 0:
            raise ValueError
    except ValueError:
        return Response({'error': 'threshold must be a non-negative integer.'}, status=status.HTTP_400_BAD_REQUEST)

    today = timezone.localdate()
    sales = Sale.objects.all()
    if request.user.role != 'owner':
        sales = sales.filter(cashier=request.user)
    today_summary = sales.filter(created_at__date=today).aggregate(
        total=Sum('total'),
        count=Count('id'),
    )
    sales_by_day = list(
        sales.annotate(day=TruncDate('created_at'))
        .values('day')
        .annotate(total=Sum('total'), count=Count('id'))
        .order_by('-day')[:30]
    )
    return Response(
        {
            'today': {
                'date': today,
                'total': _money(today_summary['total'] or Decimal('0.00')),
                'count': today_summary['count'],
            },
            'daily_sales': [
                {'date': row['day'], 'total': _money(row['total']), 'count': row['count']}
                for row in sales_by_day
            ],
            'low_stock_threshold': threshold,
            'low_stock_items': ProductSerializer(
                Product.objects.filter(stock__lte=threshold).order_by('stock', 'name'),
                many=True,
            ).data,
        }
    )
