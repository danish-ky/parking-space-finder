from rest_framework import serializers

from .models import (
    Booking,
    Vehicle,
    Payment,
    Notification,
    SubscriptionPlan,
    UserSubscription,
    Complaint,
    Wallet,
    WalletTransaction,
    Coupon,
    CouponUsage,
    SubscriptionPayment,
)


class VehicleSerializer(serializers.ModelSerializer):
    owner_name = serializers.CharField(source='owner.username', read_only=True)

    class Meta:
        model = Vehicle
        fields = [
            'id',
            'owner',
            'owner_name',
            'vehicle_number',
            'vehicle_type',
            'brand',
            'color',
            'created_at',
        ]
        read_only_fields = [
            'id',
            'owner',
            'owner_name',
            'created_at',
        ]


class PaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = [
            'id',
            'booking',
            'amount',
            'original_amount',
            'discount_amount',
            'coupon_code',
            'method',
            'status',
            'transaction_id',
            'razorpay_order_id',
            'razorpay_payment_id',
            'razorpay_signature',
            'refund_status',
            'refund_amount',
            'razorpay_refund_id',
            'refunded_at',
            'paid_at',
            'created_at',
        ]
        read_only_fields = [
            'id',
            'booking',
            'created_at',
        ]


class BookingSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source='user.username', read_only=True)
    slot_number = serializers.CharField(source='slot.slot_number', read_only=True)
    parking_area = serializers.CharField(source='slot.parking_area.name', read_only=True)
    parking_area_id = serializers.IntegerField(source='slot.parking_area.id', read_only=True)
    hourly_rate = serializers.DecimalField(
        source='slot.parking_area.hourly_rate',
        max_digits=10,
        decimal_places=2,
        read_only=True
    )
    vehicle_number = serializers.CharField(
        source='vehicle.vehicle_number',
        read_only=True,
        allow_null=True
    )

    qr_code_url = serializers.SerializerMethodField()
    payment = serializers.SerializerMethodField()
    payment_status = serializers.SerializerMethodField()
    payment_method = serializers.SerializerMethodField()
    transaction_id = serializers.SerializerMethodField()

    refund_status = serializers.SerializerMethodField()
    refund_amount = serializers.SerializerMethodField()
    razorpay_refund_id = serializers.SerializerMethodField()
    refunded_at = serializers.SerializerMethodField()

    latitude = serializers.FloatField(source='slot.parking_area.latitude', read_only=True)
    longitude = serializers.FloatField(source='slot.parking_area.longitude', read_only=True)
    navigation_url = serializers.SerializerMethodField()
    access_granted = serializers.SerializerMethodField()

    class Meta:
        model = Booking
        fields = [
            'id',
            'user',
            'user_name',
            'slot',
            'slot_number',
            'parking_area',
            'parking_area_id',
            'hourly_rate',
            'vehicle',
            'vehicle_number',
            'amount',
            'status',
            'start_time',
            'end_time',
            'check_in_time',
            'check_out_time',
            'qr_code',
            'qr_code_url',

            'payment',
            'payment_status',
            'payment_method',
            'transaction_id',

            'refund_status',
            'refund_amount',
            'razorpay_refund_id',
            'refunded_at',

            'latitude',
            'longitude',
            'navigation_url',
            'access_granted',
            'created_at',
        ]
        read_only_fields = [
            'qr_code',
        ]

    def get_qr_code_url(self, obj):
        request = self.context.get('request')

        if obj.qr_code:
            url = obj.qr_code.url
            return request.build_absolute_uri(url) if request else url

        return None

    def get_payment_object(self, obj):
        try:
            return obj.payment
        except Payment.DoesNotExist:
            return None

    def get_payment(self, obj):
        payment = self.get_payment_object(obj)

        if not payment:
            return None

        return PaymentSerializer(payment).data

    def get_payment_status(self, obj):
        payment = self.get_payment_object(obj)

        if payment:
            return payment.status

        return 'pending'

    def get_payment_method(self, obj):
        payment = self.get_payment_object(obj)

        if payment:
            return payment.method

        return ''

    def get_transaction_id(self, obj):
        payment = self.get_payment_object(obj)

        if payment:
            return payment.transaction_id

        return ''

    def get_refund_status(self, obj):
        payment = self.get_payment_object(obj)

        if payment:
            return payment.refund_status

        return 'none'

    def get_refund_amount(self, obj):
        payment = self.get_payment_object(obj)

        if payment:
            return payment.refund_amount

        return 0

    def get_razorpay_refund_id(self, obj):
        payment = self.get_payment_object(obj)

        if payment:
            return payment.razorpay_refund_id

        return ''

    def get_refunded_at(self, obj):
        payment = self.get_payment_object(obj)

        if payment and payment.refunded_at:
            return payment.refunded_at

        return None

    def get_navigation_url(self, obj):
        area = obj.slot.parking_area

        if obj.status == 'active' and area.latitude and area.longitude:
            return f'https://www.google.com/maps/dir/?api=1&destination={area.latitude},{area.longitude}'

        return None

    def get_access_granted(self, obj):
        return obj.status == 'active'


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = '__all__'


class SubscriptionPlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = SubscriptionPlan
        fields = '__all__'


class UserSubscriptionSerializer(serializers.ModelSerializer):
    plan_name = serializers.CharField(source='plan.name', read_only=True)

    class Meta:
        model = UserSubscription
        fields = '__all__'


class ComplaintSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source='user.username', read_only=True)

    class Meta:
        model = Complaint
        fields = [
            'id',
            'user',
            'user_name',
            'complaint_type',
            'title',
            'description',
            'status',
            'admin_response',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'user',
            'user_name',
            'status',
            'admin_response',
            'created_at',
            'updated_at',
        ]


class WalletTransactionSerializer(serializers.ModelSerializer):
    booking_id = serializers.IntegerField(source='booking.id', read_only=True, allow_null=True)

    class Meta:
        model = WalletTransaction
        fields = [
            'id',
            'booking',
            'booking_id',
            'transaction_type',
            'amount',
            'description',
            'razorpay_order_id',
            'razorpay_payment_id',
            'razorpay_refund_id',
            'created_at',
        ]


class WalletSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source='user.username', read_only=True)
    transactions = WalletTransactionSerializer(many=True, read_only=True)

    class Meta:
        model = Wallet
        fields = [
            'id',
            'user',
            'user_name',
            'balance',
            'updated_at',
            'transactions',
        ]
        read_only_fields = [
            'id',
            'user',
            'user_name',
            'balance',
            'updated_at',
            'transactions',
        ]


class CouponSerializer(serializers.ModelSerializer):
    class Meta:
        model = Coupon
        fields = '__all__'


class CouponUsageSerializer(serializers.ModelSerializer):
    coupon_code = serializers.CharField(source='coupon.code', read_only=True)

    class Meta:
        model = CouponUsage
        fields = [
            'id',
            'user',
            'booking',
            'coupon',
            'coupon_code',
            'original_amount',
            'discount_amount',
            'final_amount',
            'used_at',
        ]


class SubscriptionPaymentSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source='user.username', read_only=True)
    plan_name = serializers.CharField(source='plan.name', read_only=True)

    class Meta:
        model = SubscriptionPayment
        fields = [
            'id',
            'user',
            'user_name',
            'plan',
            'plan_name',
            'amount',
            'status',
            'razorpay_order_id',
            'razorpay_payment_id',
            'transaction_id',
            'paid_at',
            'created_at',
        ]