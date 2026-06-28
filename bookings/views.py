from datetime import timedelta
from decimal import Decimal
import uuid

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import generics
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from users.models import User

from django.db.models import Sum

import razorpay
from django.conf import settings

from parking.models import ParkingSlot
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
    WalletRecharge,
    Coupon,
    CouponUsage,
    SubscriptionPayment,
)
from .serializers import (
    BookingSerializer,
    VehicleSerializer,
    PaymentSerializer,
    NotificationSerializer,
    SubscriptionPlanSerializer,
    UserSubscriptionSerializer,
    ComplaintSerializer,
    WalletSerializer,
)


def is_admin_user(user):
    return bool(
        user
        and user.is_authenticated
        and (user.is_staff or user.is_superuser)
    )


def is_normal_user(user):
    return bool(
        user
        and user.is_authenticated
        and not user.is_staff
        and not user.is_superuser
    )


def is_owner_or_admin(user, booking):
    return bool(
        user
        and user.is_authenticated
        and (is_admin_user(user) or booking.user_id == user.id)
    )


def calculate_dynamic_slot_rate(slot):
    area = slot.parking_area

    base_rate = Decimal(str(area.hourly_rate or 0))

    total_slots = area.slots.count()
    occupied_slots = area.slots.filter(status='occupied').count()
    reserved_slots = area.slots.filter(status='reserved').count()

    used_slots = occupied_slots + reserved_slots
    occupancy_percent = Decimal('0.00')

    if total_slots > 0:
        occupancy_percent = (Decimal(str(used_slots)) / Decimal(str(total_slots))) * Decimal('100')

    multiplier = Decimal('1.00')
    demand_label = 'Normal Demand'

    if occupancy_percent >= Decimal('80'):
        multiplier = Decimal('1.30')
        demand_label = 'Peak Demand'
    elif occupancy_percent >= Decimal('60'):
        multiplier = Decimal('1.25')
        demand_label = 'High Demand'
    elif occupancy_percent >= Decimal('35'):
        multiplier = Decimal('1.10')
        demand_label = 'Medium Demand'

    if slot.has_ev_charger or slot.slot_type == 'ev':
        multiplier += Decimal('0.10')

    dynamic_rate = (base_rate * multiplier).quantize(Decimal('0.01'))

    return {
        'base_rate': base_rate.quantize(Decimal('0.01')),
        'dynamic_rate': dynamic_rate,
        'occupancy_percent': occupancy_percent.quantize(Decimal('0.01')),
        'demand_label': demand_label,
        'multiplier': multiplier,
    }

def process_booking_refund(booking):
    if not hasattr(booking, 'payment'):
        return {
            'refunded': False,
            'message': 'No payment found for this booking.'
        }

    payment = booking.payment

    if payment.status != 'paid':
        return {
            'refunded': False,
            'message': 'Payment is not paid, so refund is not required.'
        }

    if payment.refund_status == 'refunded' or payment.status == 'refunded':
        return {
            'refunded': False,
            'message': 'Payment already refunded.'
        }

    refund_amount = Decimal(str(payment.amount or 0))

    if refund_amount <= 0:
        return {
            'refunded': False,
            'message': 'Invalid refund amount.'
        }

    wallet, _ = Wallet.objects.select_for_update().get_or_create(
        user=booking.user,
        defaults={'balance': Decimal('0.00')}
    )

    if payment.method == 'wallet':
        wallet.balance = wallet.balance + refund_amount
        wallet.save()

        WalletTransaction.objects.create(
            wallet=wallet,
            booking=booking,
            transaction_type='refund',
            amount=refund_amount,
            description=f'Refund for cancelled booking #{booking.id}'
        )

        payment.status = 'refunded'
        payment.refund_status = 'refunded'
        payment.refund_amount = refund_amount
        payment.refunded_at = timezone.now()
        payment.save()

        return {
            'refunded': True,
            'message': f'₹{refund_amount} refunded to wallet.'
        }

    if payment.method == 'razorpay' and payment.razorpay_payment_id:
        try:
            client = razorpay.Client(
                auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET)
            )

            razorpay_refund = client.payment.refund(
                payment.razorpay_payment_id,
                {
                    'amount': int(refund_amount * 100),
                    'speed': 'normal',
                    'notes': {
                        'booking_id': str(booking.id),
                        'reason': 'Booking cancelled'
                    }
                }
            )

            payment.status = 'refunded'
            payment.refund_status = 'refunded'
            payment.refund_amount = refund_amount
            payment.razorpay_refund_id = razorpay_refund.get('id', '')
            payment.refunded_at = timezone.now()
            payment.save()

            return {
                'refunded': True,
                'message': f'Razorpay refund created for ₹{refund_amount}.',
                'razorpay_refund_id': payment.razorpay_refund_id
            }

        except Exception as error:
            payment.refund_status = 'failed'
            payment.refund_amount = refund_amount
            payment.save()

            return {
                'refunded': False,
                'message': f'Razorpay refund failed: {str(error)}'
            }

    payment.refund_status = 'pending'
    payment.refund_amount = refund_amount
    payment.save()

    return {
        'refunded': False,
        'message': 'Refund marked as pending. Manual refund required for this payment method.'
    }

class BookSlotView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user

        if not is_normal_user(user):
            return Response(
                {'error': 'Only normal user accounts can book parking slots.'},
                status=403
            )

        slot_id = request.data.get('slot_id') or request.POST.get('slot_id')
        hours = Decimal(str(request.data.get('hours') or request.POST.get('hours') or 2))
        vehicle_id = request.data.get('vehicle_id') or request.POST.get('vehicle_id')

        if not slot_id:
            return Response({'error': 'slot_id is required.'}, status=400)

        if hours <= 0:
            return Response({'error': 'Booking hours must be greater than 0.'}, status=400)

        vehicle = None
        if vehicle_id:
            vehicle = Vehicle.objects.filter(id=vehicle_id, owner=user).first()

        with transaction.atomic():
            slot = get_object_or_404(
                ParkingSlot.objects.select_for_update(),
                id=slot_id
            )

            if slot.status != 'available':
                return Response(
                    {'error': 'This parking slot is already occupied or reserved.'},
                    status=400
                )

            pricing = calculate_dynamic_slot_rate(slot)
            dynamic_rate = pricing['dynamic_rate']
            amount = (dynamic_rate * hours).quantize(Decimal('0.01'))

            booking = Booking.objects.create(
                user=user,
                slot=slot,
                vehicle=vehicle,
                start_time=timezone.now(),
                end_time=timezone.now() + timedelta(hours=float(hours)),
                amount=amount,
                status='reserved'
            )

            Payment.objects.create(
                booking=booking,
                amount=amount,
                status='pending'
            )

            Notification.objects.create(
                user=user,
                title='Slot reserved',
                message=f'Slot {slot.slot_number} at {slot.parking_area.name} is reserved. Please wait for admin access approval.'
            )

            slot.status = 'reserved'

            if getattr(slot, 'has_ev_charger', False):
                slot.charger_status = 'available'

            slot.save()

        return Response({
            'success': True,
            'message': 'Slot booked successfully. Waiting for admin access approval.',
            'booking_id': booking.id,
            'slot_number': slot.slot_number,
            'amount': float(amount),
            'base_hourly_rate': float(pricing['base_rate']),
            'dynamic_hourly_rate': float(dynamic_rate),
            'demand_label': pricing['demand_label'],
            'occupancy_percent': float(pricing['occupancy_percent']),
            'qr_code_url': request.build_absolute_uri(booking.qr_code.url) if booking.qr_code else None,
            'payment_url': f'/payment/{booking.id}/',
            'receipt_url': f'/receipt/{booking.id}/'
        }, status=201)


class BookingListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = BookingSerializer

    def get_queryset(self):
        user = self.request.user

        qs = Booking.objects.select_related(
            'user',
            'slot',
            'slot__parking_area',
            'vehicle'
        ).order_by('-id')

        if is_admin_user(user):
            return qs

        return qs.filter(user=user)

    def get_serializer_context(self):
        return {'request': self.request}


class BookingDetailView(generics.RetrieveAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = BookingSerializer

    def get_queryset(self):
        user = self.request.user

        qs = Booking.objects.select_related(
            'user',
            'slot',
            'slot__parking_area',
            'vehicle'
        )

        if is_admin_user(user):
            return qs

        return qs.filter(user=user)

    def get_serializer_context(self):
        return {'request': self.request}


class CancelBookingView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, booking_id):
        user = request.user

        booking = get_object_or_404(
            Booking.objects.select_related('slot', 'user'),
            id=booking_id
        )

        if not is_owner_or_admin(user, booking):
            return Response(
                {'error': 'You do not have permission for this booking.'},
                status=403
            )

        if booking.status in ['cancelled', 'completed']:
            return Response(
                {'error': f'Cannot cancel a booking that is already {booking.status}.'},
                status=400
            )

        with transaction.atomic():
            booking.status = 'cancelled'
            booking.save()

            booking.slot.status = 'available'

            if getattr(booking.slot, 'has_ev_charger', False):
                booking.slot.charger_status = 'available'

            booking.slot.save()

            refund_result = process_booking_refund(booking)

            Notification.objects.create(
                user=booking.user,
                title='Booking cancelled',
                message=f'Booking #{booking.id} was cancelled. {refund_result["message"]}'
            )

        return Response({
            'message': 'Booking cancelled successfully.',
            'booking_id': booking.id,
            'refund': refund_result
        })

class CheckInView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, booking_id):
        user = request.user

        if not is_admin_user(user):
            return Response(
                {'error': 'Only admin can give access.'},
                status=403
            )

        booking = get_object_or_404(
            Booking.objects.select_related('slot', 'slot__parking_area', 'user'),
            id=booking_id
        )

        if booking.status != 'reserved':
            return Response(
                {'error': 'Only reserved bookings can be given access.'},
                status=400
            )

        with transaction.atomic():
            booking.status = 'active'
            booking.check_in_time = timezone.now()
            booking.save()

            booking.slot.status = 'occupied'

            if getattr(booking.slot, 'has_ev_charger', False):
                booking.slot.charger_status = 'charging'

            booking.slot.save()

            Notification.objects.create(
                user=booking.user,
                title='Parking access granted',
                message=f'Admin granted access for slot {booking.slot.slot_number}. Navigation is now available.'
            )

        parking_area = booking.slot.parking_area
        latitude = getattr(parking_area, 'latitude', None)
        longitude = getattr(parking_area, 'longitude', None)

        navigation_url = None

        if latitude and longitude:
            navigation_url = f'https://www.google.com/maps/dir/?api=1&destination={latitude},{longitude}'
        else:
            navigation_url = f'https://www.google.com/maps/search/?api=1&query={parking_area.name} {parking_area.address}'

        return Response({
            'message': 'Access granted successfully. Slot is now occupied.',
            'booking_id': booking.id,
            'status': booking.status,
            'navigation_url': navigation_url
        })


class CheckOutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, booking_id):
        user = request.user

        booking = get_object_or_404(
            Booking.objects.select_related('slot', 'slot__parking_area', 'user'),
            id=booking_id
        )

        if not is_owner_or_admin(user, booking):
            return Response(
                {'error': 'You do not have permission for this booking.'},
                status=403
            )

        if booking.status == 'completed':
            return Response({'error': 'This booking is already completed.'}, status=400)

        if booking.status == 'cancelled':
            return Response({'error': 'Cancelled bookings cannot be checked out.'}, status=400)

        end_time = timezone.now()
        start_time = booking.check_in_time or booking.start_time or end_time

        hours = Decimal(str(max(0.5, (end_time - start_time).total_seconds() / 3600)))
        pricing = calculate_dynamic_slot_rate(booking.slot)
        hourly_rate = pricing['dynamic_rate']
        amount = (hours * hourly_rate).quantize(Decimal('0.01'))

        with transaction.atomic():
            booking.check_out_time = end_time
            booking.end_time = end_time
            booking.amount = amount
            booking.status = 'completed'
            booking.save()

            booking.slot.status = 'available'

            if getattr(booking.slot, 'has_ev_charger', False):
                booking.slot.charger_status = 'available'

            booking.slot.save()

            payment, _ = Payment.objects.get_or_create(
                booking=booking,
                defaults={'amount': amount}
            )

            if payment.status != 'paid':
                payment.amount = amount
                payment.status = 'pending'
                payment.save()

            Notification.objects.create(
                user=booking.user,
                title='Checkout complete',
                message=f'Booking #{booking.id} checkout amount is ₹{amount}.'
            )

        return Response({
            'message': 'Checkout finalized successfully.',
            'booking_id': booking.id,
            'duration_hours': round(float(hours), 2),
            'amount': float(amount)
        })


class VehicleCreateView(generics.ListCreateAPIView):
    serializer_class = VehicleSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user

        qs = Vehicle.objects.select_related('owner').order_by('-id')

        if is_admin_user(user):
            return qs

        return qs.filter(owner=user)

    def perform_create(self, serializer):
        user = self.request.user

        if not is_normal_user(user):
            raise PermissionError('Only users can add vehicles.')

        serializer.save(owner=user)


def calculate_coupon_discount(coupon, amount):
    amount = Decimal(str(amount))

    if coupon.discount_type == 'percent':
        discount = (amount * Decimal(str(coupon.discount_value)) / Decimal('100')).quantize(Decimal('0.01'))

        if coupon.max_discount and coupon.max_discount > 0:
            discount = min(discount, Decimal(str(coupon.max_discount)))
    else:
        discount = Decimal(str(coupon.discount_value))

    if discount > amount:
        discount = amount

    return discount.quantize(Decimal('0.01'))


class ApplyCouponView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, booking_id):
        user = request.user

        if not is_normal_user(user):
            return Response(
                {'error': 'Only users can apply coupons.'},
                status=403
            )

        booking = get_object_or_404(
            Booking.objects.select_related('user', 'slot', 'slot__parking_area'),
            id=booking_id,
            user=user
        )

        coupon_code = request.data.get('coupon_code', '').strip().upper()

        if not coupon_code:
            return Response(
                {'error': 'Coupon code is required.'},
                status=400
            )

        coupon = Coupon.objects.filter(code=coupon_code).first()

        if not coupon:
            return Response(
                {'error': 'Invalid coupon code.'},
                status=400
            )

        if not coupon.is_valid():
            return Response(
                {'error': 'This coupon is expired or inactive.'},
                status=400
            )

        original_amount = Decimal(str(booking.amount or 0))

        if original_amount < Decimal(str(coupon.min_booking_amount or 0)):
            return Response(
                {'error': f'Minimum booking amount for this coupon is ₹{coupon.min_booking_amount}.'},
                status=400
            )

        if CouponUsage.objects.filter(user=user, coupon=coupon).exists():
            return Response(
                {'error': 'You already used this coupon.'},
                status=400
            )

        discount_amount = calculate_coupon_discount(coupon, original_amount)
        final_amount = original_amount - discount_amount

        return Response({
            'message': 'Coupon applied successfully.',
            'coupon_code': coupon.code,
            'title': coupon.title,
            'original_amount': float(original_amount),
            'discount_amount': float(discount_amount),
            'final_amount': float(final_amount),
        })

def get_booking_payment_amount(booking, coupon_code=''):
    original_amount = Decimal(str(booking.amount or 0))
    discount_amount = Decimal('0.00')
    final_amount = original_amount
    coupon = None

    if coupon_code:
        coupon = Coupon.objects.filter(code=coupon_code).first()

        if not coupon:
            raise ValueError('Invalid coupon code.')

        if not coupon.is_valid():
            raise ValueError('This coupon is expired or inactive.')

        if original_amount < Decimal(str(coupon.min_booking_amount or 0)):
            raise ValueError(f'Minimum booking amount for this coupon is ₹{coupon.min_booking_amount}.')

        if CouponUsage.objects.filter(user=booking.user, coupon=coupon).exists():
            raise ValueError('You already used this coupon.')

        discount_amount = calculate_coupon_discount(coupon, original_amount)
        final_amount = original_amount - discount_amount

    return {
        'original_amount': original_amount,
        'discount_amount': discount_amount,
        'final_amount': final_amount,
        'coupon': coupon,
    }

class PayBookingView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, booking_id):
        user = request.user

        booking = get_object_or_404(
            Booking.objects.select_related('user', 'slot', 'slot__parking_area'),
            id=booking_id
        )

        if not is_owner_or_admin(user, booking):
            return Response(
                {'error': 'You do not have permission for this booking.'},
                status=403
            )

        method = request.data.get('method') or 'upi'
        coupon_code = request.data.get('coupon_code', '').strip().upper()

        original_amount = Decimal(str(booking.amount or 0))
        discount_amount = Decimal('0.00')
        final_amount = original_amount
        coupon = None

        if original_amount <= 0:
            return Response(
                {'error': 'Invalid payment amount.'},
                status=400
            )

        with transaction.atomic():
            payment, _ = Payment.objects.get_or_create(
                booking=booking,
                defaults={'amount': original_amount}
            )

            if payment.status == 'paid':
                return Response({
                    'message': 'Payment already completed.',
                    'payment': PaymentSerializer(payment).data
                })

            if coupon_code:
                coupon = Coupon.objects.select_for_update().filter(code=coupon_code).first()

                if not coupon:
                    return Response({'error': 'Invalid coupon code.'}, status=400)

                if not coupon.is_valid():
                    return Response({'error': 'This coupon is expired or inactive.'}, status=400)

                if original_amount < Decimal(str(coupon.min_booking_amount or 0)):
                    return Response(
                        {'error': f'Minimum booking amount for this coupon is ₹{coupon.min_booking_amount}.'},
                        status=400
                    )

                if CouponUsage.objects.filter(user=booking.user, coupon=coupon).exists():
                    return Response({'error': 'You already used this coupon.'}, status=400)

                discount_amount = calculate_coupon_discount(coupon, original_amount)
                final_amount = original_amount - discount_amount

            if method == 'wallet':
                wallet, _ = Wallet.objects.select_for_update().get_or_create(
                    user=booking.user,
                    defaults={'balance': Decimal('0.00')}
                )

                if wallet.balance < final_amount:
                    return Response(
                        {
                            'error': f'Insufficient wallet balance. Current balance is ₹{wallet.balance}.'
                        },
                        status=400
                    )

                wallet.balance = wallet.balance - final_amount
                wallet.save()

                WalletTransaction.objects.create(
                    wallet=wallet,
                    transaction_type='debit',
                    amount=final_amount,
                    description=f'Wallet payment for booking #{booking.id}'
                )

            payment.method = method
            payment.original_amount = original_amount
            payment.discount_amount = discount_amount
            payment.coupon_code = coupon.code if coupon else ''
            payment.amount = final_amount
            payment.status = 'paid'
            payment.transaction_id = f'PIQ-{uuid.uuid4().hex[:10].upper()}'
            payment.paid_at = timezone.now()
            payment.save()

            if coupon:
                CouponUsage.objects.create(
                    user=booking.user,
                    booking=booking,
                    coupon=coupon,
                    original_amount=original_amount,
                    discount_amount=discount_amount,
                    final_amount=final_amount
                )

                coupon.used_count = coupon.used_count + 1
                coupon.save()

            Notification.objects.create(
                user=booking.user,
                title='Payment successful',
                message=f'Payment of ₹{payment.amount} completed for booking #{booking.id} using {method}. Discount: ₹{discount_amount}.'
            )

        return Response({
            'message': 'Payment completed successfully.',
            'payment': PaymentSerializer(payment).data,
            'original_amount': float(original_amount),
            'discount_amount': float(discount_amount),
            'final_amount': float(final_amount),
        })

class CreateRazorpayOrderView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, booking_id):
        user = request.user

        booking = get_object_or_404(
            Booking.objects.select_related('user', 'slot', 'slot__parking_area'),
            id=booking_id
        )

        if not is_owner_or_admin(user, booking):
            return Response(
                {'error': 'You do not have permission for this booking.'},
                status=403
            )

        coupon_code = request.data.get('coupon_code', '').strip().upper()

        try:
            amount_data = get_booking_payment_amount(booking, coupon_code)
        except ValueError as error:
            return Response({'error': str(error)}, status=400)

        final_amount = amount_data['final_amount']

        if final_amount <= 0:
            return Response(
                {'error': 'Invalid payment amount.'},
                status=400
            )

        payment, _ = Payment.objects.get_or_create(
            booking=booking,
            defaults={'amount': final_amount}
        )

        if payment.status == 'paid':
            return Response({
                'error': 'Payment already completed.',
                'receipt_url': f'/receipt/{booking.id}/'
            }, status=400)

        amount_in_paise = int(final_amount * 100)

        client = razorpay.Client(
            auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET)
        )

        razorpay_order = client.order.create({
            'amount': amount_in_paise,
            'currency': 'INR',
            'payment_capture': 1,
            'receipt': f'booking_{booking.id}'
        })

        payment.method = 'razorpay'
        payment.original_amount = amount_data['original_amount']
        payment.discount_amount = amount_data['discount_amount']
        payment.coupon_code = coupon_code
        payment.amount = final_amount
        payment.status = 'pending'
        payment.razorpay_order_id = razorpay_order['id']
        payment.save()

        return Response({
            'message': 'Razorpay order created successfully.',
            'key_id': settings.RAZORPAY_KEY_ID,
            'booking_id': booking.id,
            'order_id': razorpay_order['id'],
            'amount': amount_in_paise,
            'currency': 'INR',
            'name': 'PARK-IQ AI',
            'description': f'Parking booking #{booking.id}',
            'prefill': {
                'name': booking.user.username,
                'email': booking.user.email or '',
                'contact': getattr(booking.user, 'phone', '') or '',
            },
            'original_amount': float(amount_data['original_amount']),
            'discount_amount': float(amount_data['discount_amount']),
            'final_amount': float(final_amount),
            'receipt_url': f'/receipt/{booking.id}/'
        })

class VerifyRazorpayPaymentView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, booking_id):
        user = request.user

        booking = get_object_or_404(
            Booking.objects.select_related('user', 'slot', 'slot__parking_area'),
            id=booking_id
        )

        if not is_owner_or_admin(user, booking):
            return Response(
                {'error': 'You do not have permission for this booking.'},
                status=403
            )

        razorpay_payment_id = request.data.get('razorpay_payment_id', '').strip()
        razorpay_order_id = request.data.get('razorpay_order_id', '').strip()
        razorpay_signature = request.data.get('razorpay_signature', '').strip()

        if not razorpay_payment_id or not razorpay_order_id or not razorpay_signature:
            return Response(
                {'error': 'Missing Razorpay payment verification fields.'},
                status=400
            )

        payment = get_object_or_404(Payment, booking=booking)

        if payment.status == 'paid':
            return Response({
                'message': 'Payment already completed.',
                'receipt_url': f'/receipt/{booking.id}/'
            })

        if payment.razorpay_order_id != razorpay_order_id:
            return Response(
                {'error': 'Razorpay order mismatch.'},
                status=400
            )

        client = razorpay.Client(
            auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET)
        )

        try:
            client.utility.verify_payment_signature({
                'razorpay_order_id': razorpay_order_id,
                'razorpay_payment_id': razorpay_payment_id,
                'razorpay_signature': razorpay_signature,
            })
        except Exception:
            payment.status = 'failed'
            payment.save()

            return Response(
                {'error': 'Payment verification failed.'},
                status=400
            )

        coupon = None

        if payment.coupon_code:
            coupon = Coupon.objects.select_for_update().filter(
                code=payment.coupon_code
            ).first()

        with transaction.atomic():
            payment.method = 'razorpay'
            payment.status = 'paid'
            payment.transaction_id = razorpay_payment_id
            payment.razorpay_payment_id = razorpay_payment_id
            payment.razorpay_signature = razorpay_signature
            payment.paid_at = timezone.now()
            payment.save()

            if coupon and not CouponUsage.objects.filter(
                user=booking.user,
                coupon=coupon
            ).exists():
                CouponUsage.objects.create(
                    user=booking.user,
                    booking=booking,
                    coupon=coupon,
                    original_amount=payment.original_amount,
                    discount_amount=payment.discount_amount,
                    final_amount=payment.amount
                )

                coupon.used_count = coupon.used_count + 1
                coupon.save()

            Notification.objects.create(
                user=booking.user,
                title='Razorpay payment successful',
                message=f'Online payment of ₹{payment.amount} completed for booking #{booking.id}.'
            )

        return Response({
            'message': 'Razorpay payment verified successfully.',
            'payment': PaymentSerializer(payment).data,
            'receipt_url': f'/receipt/{booking.id}/'
        })

class PaymentDetailView(generics.RetrieveAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = PaymentSerializer
    lookup_field = 'booking_id'

    def get_queryset(self):
        user = self.request.user

        qs = Payment.objects.select_related('booking', 'booking__user')

        if is_admin_user(user):
            return qs

        return qs.filter(booking__user=user)


class NotificationListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = NotificationSerializer

    def get_queryset(self):
        user = self.request.user

        qs = Notification.objects.select_related('user').order_by('-id')

        if is_admin_user(user):
            return qs[:50]

        return qs.filter(user=user)[:50]


class MarkNotificationReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, notification_id):
        user = request.user

        notification = get_object_or_404(Notification, id=notification_id)

        if not is_admin_user(user) and notification.user_id != user.id:
            return Response(
                {'error': 'You do not have permission for this notification.'},
                status=403
            )

        notification.is_read = True
        notification.save()

        return Response({'message': 'Notification marked as read.'})


class SubscriptionPlanListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = SubscriptionPlanSerializer
    queryset = SubscriptionPlan.objects.all().order_by('price')


class ActivateSubscriptionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, plan_id):
        user = request.user

        if not is_normal_user(user):
            return Response(
                {'error': 'Only users can activate subscriptions.'},
                status=403
            )

        plan = get_object_or_404(SubscriptionPlan, id=plan_id)

        if Decimal(str(plan.price or 0)) > Decimal('0.00'):
            return Response(
                {'error': 'Paid plans require Razorpay payment.'},
                status=400
            )

        sub, _ = UserSubscription.objects.update_or_create(
            user=user,
            defaults={
                'plan': plan,
                'active': True
            }
        )

        Notification.objects.create(
            user=user,
            title='Subscription activated',
            message=f'{plan.name} plan activated.'
        )

        return Response({
            'message': f'{plan.name} subscription activated.',
            'subscription': UserSubscriptionSerializer(sub).data
        })        
        
class MySubscriptionView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user

        if not is_normal_user(user):
            return Response(
                {'error': 'Only users can view subscription.'},
                status=403
            )

        subscription = UserSubscription.objects.filter(user=user).select_related('plan').first()

        if not subscription:
            return Response(
                {'error': 'No active subscription found.'},
                status=404
            )

        return Response(UserSubscriptionSerializer(subscription).data)
    
class AdminSendNotificationView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user

        if not is_admin_user(user):
            return Response(
                {'error': 'Only admin can send notifications.'},
                status=403
            )

        title = request.data.get('title', '').strip()
        message = request.data.get('message', '').strip()
        notification_type = request.data.get('type', 'announcement').strip()

        if not title or not message:
            return Response(
                {'error': 'Title and message are required.'},
                status=400
            )

        users = User.objects.filter(
            role='user',
            is_staff=False,
            is_superuser=False
        )

        if not users.exists():
            return Response(
                {'error': 'No normal users found to send notification.'},
                status=400
            )

        sent_count = 0

        for target_user in users:
            Notification.objects.create(
                user=target_user,
                title=f'{notification_type.title()}: {title}',
                message=message
            )
            sent_count += 1

        return Response({
            'message': f'Notification sent to {sent_count} users.',
            'sent_count': sent_count
        })
        
class ComplaintListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = ComplaintSerializer

    def get_queryset(self):
        user = self.request.user

        if not is_normal_user(user):
            return Complaint.objects.none()

        return Complaint.objects.filter(user=user).order_by('-id')

    def perform_create(self, serializer):
        user = self.request.user

        if not is_normal_user(user):
            raise PermissionError('Only users can submit complaints.')

        complaint = serializer.save(user=user)

        Notification.objects.create(
            user=user,
            title='Complaint submitted',
            message=f'Your complaint #{complaint.id} has been submitted and is pending review.'
        )


class AdminComplaintListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = ComplaintSerializer

    def get_queryset(self):
        user = self.request.user

        if not is_admin_user(user):
            return Complaint.objects.none()

        return Complaint.objects.select_related('user').order_by('-id')


class AdminComplaintStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, complaint_id):
        user = request.user

        if not is_admin_user(user):
            return Response(
                {'error': 'Only admin can update complaints.'},
                status=403
            )

        complaint = get_object_or_404(Complaint, id=complaint_id)

        status_value = request.data.get('status', '').strip()
        admin_response = request.data.get('admin_response', '').strip()

        allowed_status = ['pending', 'in_review', 'resolved', 'rejected']

        if status_value not in allowed_status:
            return Response(
                {'error': 'Invalid complaint status.'},
                status=400
            )

        complaint.status = status_value
        complaint.admin_response = admin_response
        complaint.save()

        Notification.objects.create(
            user=complaint.user,
            title='Complaint status updated',
            message=f'Your complaint #{complaint.id} status is now {complaint.get_status_display()}.'
        )

        return Response({
            'message': 'Complaint status updated successfully.',
            'complaint': ComplaintSerializer(complaint).data
        })
        
class WalletDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user

        if not is_normal_user(user):
            return Response(
                {'error': 'Only users can view wallet.'},
                status=403
            )

        wallet, _ = Wallet.objects.get_or_create(
            user=user,
            defaults={'balance': Decimal('0.00')}
        )

        return Response(WalletSerializer(wallet).data)


class AddWalletMoneyView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        return Response(
            {
                'error': 'Direct wallet top-up is disabled. Please use Razorpay wallet recharge.'
            },
            status=400
        )        
        
class CreateWalletRazorpayOrderView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user

        if not is_normal_user(user):
            return Response(
                {'error': 'Only users can recharge wallet.'},
                status=403
            )

        amount = Decimal(str(request.data.get('amount') or 0)).quantize(Decimal('0.01'))

        if amount <= 0:
            return Response(
                {'error': 'Amount must be greater than 0.'},
                status=400
            )

        if amount < Decimal('1.00'):
            return Response(
                {'error': 'Minimum Razorpay recharge amount is ₹1.'},
                status=400
            )

        if not getattr(settings, 'RAZORPAY_KEY_ID', ''):
            return Response(
                {'error': 'RAZORPAY_KEY_ID is missing in settings.py'},
                status=500
            )

        if not getattr(settings, 'RAZORPAY_KEY_SECRET', ''):
            return Response(
                {'error': 'RAZORPAY_KEY_SECRET is missing in settings.py'},
                status=500
            )

        amount_in_paise = int(amount * 100)

        try:
            client = razorpay.Client(
                auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET)
            )

            razorpay_order = client.order.create({
                'amount': amount_in_paise,
                'currency': 'INR',
                'payment_capture': 1,
                'receipt': f'wallet_{user.id}_{uuid.uuid4().hex[:8]}'
            })

        except Exception as error:
            return Response(
                {'error': f'Razorpay wallet order creation failed: {str(error)}'},
                status=500
            )

        recharge = WalletRecharge.objects.create(
            user=user,
            amount=amount,
            status='pending',
            razorpay_order_id=razorpay_order['id']
        )

        return Response({
            'message': 'Wallet Razorpay order created successfully.',
            'key_id': settings.RAZORPAY_KEY_ID,
            'order_id': razorpay_order['id'],
            'wallet_recharge_id': recharge.id,
            'amount': amount_in_paise,
            'currency': 'INR',
            'name': 'PARK-IQ AI',
            'description': 'Wallet Recharge',
            'prefill': {
                'name': user.username,
                'email': user.email or '',
                'contact': getattr(user, 'phone', '') or '',
            }
        })


class VerifyWalletRazorpayPaymentView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user

        if not is_normal_user(user):
            return Response(
                {'error': 'Only users can verify wallet recharge.'},
                status=403
            )

        razorpay_payment_id = request.data.get('razorpay_payment_id', '').strip()
        razorpay_order_id = request.data.get('razorpay_order_id', '').strip()
        razorpay_signature = request.data.get('razorpay_signature', '').strip()

        if not razorpay_payment_id or not razorpay_order_id or not razorpay_signature:
            return Response(
                {'error': 'Missing Razorpay wallet verification fields.'},
                status=400
            )

        recharge = get_object_or_404(
            WalletRecharge,
            user=user,
            razorpay_order_id=razorpay_order_id
        )

        if recharge.status == 'paid':
            wallet, _ = Wallet.objects.get_or_create(
                user=user,
                defaults={'balance': Decimal('0.00')}
            )

            return Response({
                'message': 'Wallet recharge already completed.',
                'wallet': WalletSerializer(wallet).data
            })

        client = razorpay.Client(
            auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET)
        )

        try:
            client.utility.verify_payment_signature({
                'razorpay_order_id': razorpay_order_id,
                'razorpay_payment_id': razorpay_payment_id,
                'razorpay_signature': razorpay_signature,
            })

        except Exception:
            recharge.status = 'failed'
            recharge.save()

            return Response(
                {'error': 'Wallet recharge payment verification failed.'},
                status=400
            )

        with transaction.atomic():
            wallet, _ = Wallet.objects.select_for_update().get_or_create(
                user=user,
                defaults={'balance': Decimal('0.00')}
            )

            wallet.balance = wallet.balance + recharge.amount
            wallet.save()

            recharge.status = 'paid'
            recharge.razorpay_payment_id = razorpay_payment_id
            recharge.razorpay_signature = razorpay_signature
            recharge.paid_at = timezone.now()
            recharge.save()

            WalletTransaction.objects.create(
                wallet=wallet,
                transaction_type='recharge',
                amount=recharge.amount,
                description='Wallet recharge via Razorpay',
                razorpay_order_id=razorpay_order_id,
                razorpay_payment_id=razorpay_payment_id
            )

            Notification.objects.create(
                user=user,
                title='Wallet recharge successful',
                message=f'₹{recharge.amount} added to your PARK-IQ wallet via Razorpay.'
            )

        return Response({
            'message': f'₹{recharge.amount} added to wallet successfully.',
            'wallet': WalletSerializer(wallet).data
        })
        
class AdminWalletListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user

        if not is_admin_user(user):
            return Response(
                {'error': 'Only admin can view wallet monitoring.'},
                status=403
            )

        wallets = Wallet.objects.select_related('user').prefetch_related(
            'transactions'
        ).order_by('user__username')

        data = []

        for wallet in wallets:
            transactions = wallet.transactions.order_by('-id')[:10]

            total_credit = wallet.transactions.filter(
                transaction_type='credit'
            ).aggregate(total=Sum('amount'))['total'] or 0

            total_debit = wallet.transactions.filter(
                transaction_type='debit'
            ).aggregate(total=Sum('amount'))['total'] or 0

            total_refund = wallet.transactions.filter(
                transaction_type='refund'
            ).aggregate(total=Sum('amount'))['total'] or 0

            data.append({
                'wallet_id': wallet.id,
                'user_id': wallet.user.id,
                'username': wallet.user.username,
                'email': wallet.user.email,
                'balance': str(wallet.balance),
                'total_credit': str(total_credit),
                'total_debit': str(total_debit),
                'total_refund': str(total_refund),
                'updated_at': wallet.updated_at,
                'transactions': [
                    {
                        'id': item.id,
                        'transaction_type': item.transaction_type,
                        'amount': str(item.amount),
                        'description': item.description,
                        'created_at': item.created_at,
                    }
                    for item in transactions
                ]
            })

        return Response(data)
    
class CreateSubscriptionRazorpayOrderView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, plan_id):
        user = request.user

        if not is_normal_user(user):
            return Response(
                {'error': 'Only users can buy subscriptions.'},
                status=403
            )

        if not getattr(settings, 'RAZORPAY_KEY_ID', ''):
            return Response(
                {'error': 'RAZORPAY_KEY_ID is missing in settings.py'},
                status=500
            )

        if not getattr(settings, 'RAZORPAY_KEY_SECRET', ''):
            return Response(
                {'error': 'RAZORPAY_KEY_SECRET is missing in settings.py'},
                status=500
            )

        plan = get_object_or_404(SubscriptionPlan, id=plan_id)
        amount = Decimal(str(plan.price or 0))

        if amount <= 0:
            return Response(
                {'error': 'Free plan does not require Razorpay payment.'},
                status=400
            )

        amount_in_paise = int(amount * 100)

        if amount_in_paise < 100:
            return Response(
                {'error': 'Razorpay minimum payment amount is ₹1.'},
                status=400
            )

        try:
            client = razorpay.Client(
                auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET)
            )

            razorpay_order = client.order.create({
                'amount': amount_in_paise,
                'currency': 'INR',
                'payment_capture': 1,
                'receipt': f'sub_{user.id}_{plan.id}'
            })

        except Exception as error:
            return Response(
                {'error': f'Razorpay subscription order creation failed: {str(error)}'},
                status=500
            )

        subscription_payment = SubscriptionPayment.objects.create(
            user=user,
            plan=plan,
            amount=amount,
            status='pending',
            razorpay_order_id=razorpay_order['id']
        )

        return Response({
            'message': 'Subscription Razorpay order created successfully.',
            'key_id': settings.RAZORPAY_KEY_ID,
            'order_id': razorpay_order['id'],
            'subscription_payment_id': subscription_payment.id,
            'plan_id': plan.id,
            'plan_name': plan.name,
            'amount': amount_in_paise,
            'currency': 'INR',
            'name': 'PARK-IQ AI',
            'description': f'{plan.name} Subscription Plan',
            'prefill': {
                'name': user.username,
                'email': user.email or '',
                'contact': getattr(user, 'phone', '') or '',
            }
        })


class VerifySubscriptionRazorpayPaymentView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, plan_id):
        user = request.user

        if not is_normal_user(user):
            return Response(
                {'error': 'Only users can verify subscription payment.'},
                status=403
            )

        plan = get_object_or_404(SubscriptionPlan, id=plan_id)

        razorpay_payment_id = request.data.get('razorpay_payment_id', '').strip()
        razorpay_order_id = request.data.get('razorpay_order_id', '').strip()
        razorpay_signature = request.data.get('razorpay_signature', '').strip()

        if not razorpay_payment_id or not razorpay_order_id or not razorpay_signature:
            return Response(
                {'error': 'Missing Razorpay payment verification fields.'},
                status=400
            )

        subscription_payment = get_object_or_404(
            SubscriptionPayment,
            user=user,
            plan=plan,
            razorpay_order_id=razorpay_order_id
        )

        if subscription_payment.status == 'paid':
            return Response({
                'message': 'Subscription payment already completed.'
            })

        client = razorpay.Client(
            auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET)
        )

        try:
            client.utility.verify_payment_signature({
                'razorpay_order_id': razorpay_order_id,
                'razorpay_payment_id': razorpay_payment_id,
                'razorpay_signature': razorpay_signature,
            })

        except Exception:
            subscription_payment.status = 'failed'
            subscription_payment.save()

            return Response(
                {'error': 'Subscription payment verification failed.'},
                status=400
            )

        with transaction.atomic():
            subscription_payment.status = 'paid'
            subscription_payment.razorpay_payment_id = razorpay_payment_id
            subscription_payment.razorpay_signature = razorpay_signature
            subscription_payment.transaction_id = razorpay_payment_id
            subscription_payment.paid_at = timezone.now()
            subscription_payment.save()

            subscription, _ = UserSubscription.objects.update_or_create(
                user=user,
                defaults={
                    'plan': plan,
                    'active': True
                }
            )

            Notification.objects.create(
                user=user,
                title='Subscription payment successful',
                message=f'₹{subscription_payment.amount} paid successfully. {plan.name} plan activated.'
            )

        return Response({
            'message': f'{plan.name} plan activated successfully.',
            'subscription': UserSubscriptionSerializer(subscription).data
        })
        
class AdminPaymentRefundListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user

        if not is_admin_user(user):
            return Response(
                {'error': 'Only admin can view payments and refunds.'},
                status=403
            )

        payments = Payment.objects.select_related(
            'booking',
            'booking__user',
            'booking__slot',
            'booking__slot__parking_area',
            'booking__vehicle'
        ).order_by('-id')

        data = []

        for payment in payments:
            booking = payment.booking
            slot = booking.slot
            area = slot.parking_area

            data.append({
                'payment_id': payment.id,
                'booking_id': booking.id,

                'user_id': booking.user.id,
                'username': booking.user.username,
                'email': booking.user.email,

                'parking_area': area.name,
                'slot_number': slot.slot_number,
                'vehicle_number': booking.vehicle.vehicle_number if booking.vehicle else 'N/A',

                'booking_status': booking.status,

                'amount': str(payment.amount),
                'original_amount': str(payment.original_amount),
                'discount_amount': str(payment.discount_amount),
                'coupon_code': payment.coupon_code,

                'method': payment.method,
                'payment_status': payment.status,
                'transaction_id': payment.transaction_id,

                'razorpay_order_id': payment.razorpay_order_id,
                'razorpay_payment_id': payment.razorpay_payment_id,

                'refund_status': payment.refund_status,
                'refund_amount': str(payment.refund_amount),
                'razorpay_refund_id': payment.razorpay_refund_id,

                'paid_at': payment.paid_at,
                'refunded_at': payment.refunded_at,
                'created_at': payment.created_at,
            })

        return Response(data)
    
class AdminNotificationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user

        if not is_admin_user(user):
            return Response(
                {'error': 'Only admin can view all notifications.'},
                status=403
            )

        notifications = Notification.objects.select_related('user').order_by('-created_at')[:30]

        data = []

        for item in notifications:
            data.append({
                'id': item.id,
                'user_id': item.user.id if item.user else None,
                'user_name': item.user.username if item.user else 'All Users',
                'title': item.title,
                'message': item.message,
                'is_read': item.is_read,
                'created_at': item.created_at,
            })

        return Response(data)