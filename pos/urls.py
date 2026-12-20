from django.urls import path
from . import views

urlpatterns = [
    path('auth/me/', views.auth_me, name='auth-me'),
    path('auth/cashiers/pending/', views.pending_cashiers, name='pending-cashiers'),
    path('auth/cashiers/<uuid:pk>/approve/', views.approve_cashier, name='approve-cashier'),
    path('products/', views.product_list_create, name='product-list-create'),
    path('products/<int:pk>/', views.product_detail, name='product-detail'),
    path('sales/', views.sale_list_create, name='sale-list-create'),
    path('sales/<int:pk>/', views.sale_detail, name='sale-detail'),
    path('analytics/', views.analytics_view, name='analytics'),
]