from django.contrib import admin
from .models import Booking, Vehicle, Payment, Notification, SubscriptionPlan, UserSubscription, Wallet, WalletTransaction, Coupon, CouponUsage, SubscriptionPayment


@admin.register(Vehicle)
class VehicleAdmin(admin.ModelAdmin):
    list_display = ('vehicle_number', 'owner', 'vehicle_type', 'brand', 'color', 'created_at')
    search_fields = ('vehicle_number', 'owner__username')
    list_filter = ('vehicle_type',)


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = ('id', 'user', 'slot', 'vehicle', 'status', 'amount', 'start_time', 'end_time')
    list_filter = ('status', 'created_at')
    search_fields = ('user__username', 'slot__slot_number', 'vehicle__vehicle_number')


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ('id', 'booking', 'amount', 'method', 'status', 'transaction_id', 'paid_at')
    list_filter = ('status', 'method')


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ('title', 'user', 'is_read', 'created_at')
    list_filter = ('is_read',)


@admin.register(SubscriptionPlan)
class SubscriptionPlanAdmin(admin.ModelAdmin):
    list_display = ('name', 'price', 'booking_limit', 'priority_support', 'fleet_enabled')


@admin.register(UserSubscription)
class UserSubscriptionAdmin(admin.ModelAdmin):
    list_display = ('user', 'plan', 'active', 'started_at')



@admin.register(Wallet)
class WalletAdmin(admin.ModelAdmin):
    list_display = ('user', 'balance', 'updated_at')
    search_fields = ('user__username', 'user__email')
    list_filter = ('updated_at',)


@admin.register(WalletTransaction)
class WalletTransactionAdmin(admin.ModelAdmin):
    list_display = ('wallet', 'transaction_type', 'amount', 'description', 'created_at')
    search_fields = ('wallet__user__username', 'description')
    list_filter = ('transaction_type', 'created_at')
    
    



@admin.register(Coupon)
class CouponAdmin(admin.ModelAdmin):
    list_display = (
        'code',
        'title',
        'discount_type',
        'discount_value',
        'max_discount',
        'min_booking_amount',
        'active',
        'usage_limit',
        'used_count',
        'valid_from',
        'valid_to',
    )
    search_fields = ('code', 'title')
    list_filter = ('discount_type', 'active')


@admin.register(CouponUsage)
class CouponUsageAdmin(admin.ModelAdmin):
    list_display = (
        'user',
        'booking',
        'coupon',
        'original_amount',
        'discount_amount',
        'final_amount',
        'used_at',
    )
    search_fields = ('user__username', 'coupon__code')
    list_filter = ('used_at',)
    
@admin.register(SubscriptionPayment)
class SubscriptionPaymentAdmin(admin.ModelAdmin):
    list_display = (
        'user',
        'plan',
        'amount',
        'status',
        'transaction_id',
        'paid_at',
        'created_at',
    )
    search_fields = (
        'user__username',
        'plan__name',
        'transaction_id',
        'razorpay_order_id',
        'razorpay_payment_id',
    )
    list_filter = ('status', 'plan', 'created_at')