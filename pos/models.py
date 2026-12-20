import uuid

from django.db import models
from django.db.models import Q


class ShopUser(models.Model):
    ROLE_CHOICES = (
        ('cashier', 'Cashier'),
        ('owner', 'Owner'),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(blank=True)
    role = models.CharField(max_length=16, choices=ROLE_CHOICES, default='cashier')
    is_approved = models.BooleanField(default=False)

    class Meta:
        db_table = 'shop_users'
        constraints = [
            models.CheckConstraint(condition=Q(role__in=['cashier', 'owner']), name='shop_user_role_valid'),
        ]

    @property
    def is_authenticated(self):
        return True

    @property
    def is_anonymous(self):
        return False

    def __str__(self):
        return f'{self.email or self.id} ({self.role})'


class Product(models.Model):
    name = models.CharField(max_length=150)
    price = models.DecimalField(max_digits=12, decimal_places=2)
    stock = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'products'
        constraints = [
            models.CheckConstraint(condition=Q(price__gte=0), name='product_price_nonnegative'),
        ]

    def __str__(self):
        return f"{self.name} ({self.stock})"


class Sale(models.Model):
    total = models.DecimalField(max_digits=12, decimal_places=2)
    cashier = models.ForeignKey(ShopUser, on_delete=models.PROTECT, related_name='sales')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'sales'
        constraints = [
            models.CheckConstraint(condition=Q(total__gte=0), name='sale_total_nonnegative'),
        ]

    def __str__(self):
        return f"Sale #{self.id} - {self.total}"


class SaleItem(models.Model):
    sale = models.ForeignKey(Sale, related_name="items", on_delete=models.CASCADE)
    product = models.ForeignKey(Product, related_name="sale_items", on_delete=models.PROTECT)
    qty = models.PositiveIntegerField()
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2)

    class Meta:
        db_table = 'sale_items'
        constraints = [
            models.CheckConstraint(condition=Q(qty__gt=0), name='sale_item_qty_positive'),
            models.UniqueConstraint(fields=('sale', 'product'), name='sale_product_once'),
        ]

    def __str__(self):
        return f"{self.product.name} x{self.qty}"