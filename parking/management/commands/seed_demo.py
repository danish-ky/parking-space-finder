from datetime import timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.utils import timezone

from users.models import User
from parking.models import ParkingArea, ParkingSlot
from bookings.models import (
    Booking,
    Vehicle,
    Payment,
    SubscriptionPlan,
    UserSubscription,
    Notification,
)


class Command(BaseCommand):
    help = 'Create demo data for PARK-IQ AI'

    def handle(self, *args, **options):
        self.stdout.write(self.style.WARNING('Creating PARK-IQ AI demo data...'))

        admin = self.create_admin()
        demo_user = self.create_user()

        self.create_subscription_plans()
        self.create_parking_areas_and_slots()
        self.create_vehicles(demo_user)
        self.create_bookings(demo_user)
        self.create_notifications(demo_user)
        self.activate_default_subscription(demo_user)

        self.stdout.write(self.style.SUCCESS('PARK-IQ AI demo data created successfully.'))
        self.stdout.write(self.style.SUCCESS('Admin login: admin / admin123'))
        self.stdout.write(self.style.SUCCESS('User login: demo / demo123'))

    def create_admin(self):
        admin, created = User.objects.get_or_create(
            username='admin',
            defaults={
                'email': 'admin@parkiq.local',
                'phone': '9999999999',
                'role': 'admin',
                'is_staff': True,
                'is_superuser': True,
            }
        )

        admin.email = 'admin@parkiq.local'
        admin.phone = '9999999999'
        admin.role = 'admin'
        admin.is_staff = True
        admin.is_superuser = True
        admin.set_password('admin123')
        admin.save()

        return admin

    def create_user(self):
        user, created = User.objects.get_or_create(
            username='demo',
            defaults={
                'email': 'demo@parkiq.local',
                'phone': '8888888888',
                'role': 'user',
                'is_staff': False,
                'is_superuser': False,
            }
        )

        user.email = 'demo@parkiq.local'
        user.phone = '8888888888'
        user.role = 'user'
        user.is_staff = False
        user.is_superuser = False
        user.set_password('demo123')
        user.save()

        return user

    def create_subscription_plans(self):
        plans = [
            (
                'Free',
                Decimal('0.00'),
                5,
                False,
                False,
                'Limited bookings for casual users.'
            ),
            (
                'Premium',
                Decimal('299.00'),
                100,
                True,
                False,
                'Priority reservations, faster access and premium support.'
            ),
            (
                'Enterprise',
                Decimal('1999.00'),
                1000,
                True,
                True,
                'Fleet parking dashboard for companies and institutions.'
            ),
        ]

        for name, price, limit, support, fleet, desc in plans:
            SubscriptionPlan.objects.update_or_create(
                name=name,
                defaults={
                    'price': price,
                    'booking_limit': limit,
                    'priority_support': support,
                    'fleet_enabled': fleet,
                    'description': desc,
                }
            )

    def create_parking_areas_and_slots(self):
        areas = [
            (
                'Calicut Mall Parking',
                'Mavoor Road, Kozhikode',
                11.2588,
                75.7804,
                48,
                Decimal('30.00'),
                'CCTV + QR Access + Security Guard'
            ),
            (
                'City Center Smart Park',
                'SM Street, Kozhikode',
                11.2531,
                75.7808,
                36,
                Decimal('45.00'),
                'CCTV + Smart Entry + Valet Support'
            ),
            (
                'Cyber Park EV Hub',
                'Nellikode, Kozhikode',
                11.2721,
                75.8340,
                32,
                Decimal('60.00'),
                'EV Charging + ANPR + CCTV'
            ),
            (
                'Beach Road Smart Parking',
                'Beach Road, Kozhikode',
                11.2580,
                75.7670,
                30,
                Decimal('25.00'),
                'QR Entry + CCTV'
            ),
        ]

        for name, address, lat, lng, total, rate, security in areas:
            area, created = ParkingArea.objects.update_or_create(
                name=name,
                defaults={
                    'address': address,
                    'latitude': lat,
                    'longitude': lng,
                    'total_slots': total,
                    'hourly_rate': rate,
                    'security_level': security,
                }
            )

            for i in range(1, total + 1):
                is_ev = i % 7 == 0 or 'EV' in name
                is_vip = i % 15 == 0
                is_accessible = i % 12 == 0

                slot_type = 'standard'

                if is_ev:
                    slot_type = 'ev'
                elif is_vip:
                    slot_type = 'vip'
                elif is_accessible:
                    slot_type = 'accessible'

                status = 'available'

                if i % 13 == 0:
                    status = 'occupied'
                elif i % 11 == 0:
                    status = 'reserved'

                ParkingSlot.objects.update_or_create(
                    parking_area=area,
                    slot_number=f'{name[:2].upper()}{i:03}',
                    defaults={
                        'status': status,
                        'slot_type': slot_type,
                        'has_ev_charger': is_ev,
                        'charger_status': (
                            'charging'
                            if is_ev and status == 'occupied'
                            else ('available' if is_ev else 'none')
                        ),
                        'floor': 'G' if i <= 24 else 'F1',
                    }
                )

    def create_vehicles(self, user):
        vehicles = [
            {
                'vehicle_number': 'KL-11-AI-2026',
                'vehicle_type': 'ev',
                'brand': 'Tata Nexon EV',
                'color': 'Blue',
            },
            {
                'vehicle_number': 'KL-11-AB-1234',
                'vehicle_type': 'car',
                'brand': 'Hyundai i20',
                'color': 'White',
            },
            {
                'vehicle_number': 'KL-58-BK-1122',
                'vehicle_type': 'bike',
                'brand': 'Yamaha',
                'color': 'Black',
            },
        ]

        for item in vehicles:
            Vehicle.objects.update_or_create(
                vehicle_number=item['vehicle_number'],
                defaults={
                    'owner': user,
                    'vehicle_type': item['vehicle_type'],
                    'brand': item['brand'],
                    'color': item['color'],
                }
            )

    def create_bookings(self, user):
        vehicle = Vehicle.objects.filter(owner=user).first()

        if not vehicle:
            return

        if not Booking.objects.filter(user=user, status__in=['reserved', 'active']).exists():
            slot = ParkingSlot.objects.filter(status='available').first()

            if slot:
                booking = Booking.objects.create(
                    user=user,
                    slot=slot,
                    vehicle=vehicle,
                    start_time=timezone.now(),
                    end_time=timezone.now() + timedelta(hours=2),
                    amount=slot.parking_area.hourly_rate * 2,
                    status='reserved'
                )

                slot.status = 'reserved'
                slot.save()

                Payment.objects.create(
                    booking=booking,
                    amount=booking.amount,
                    status='pending',
                    method='upi'
                )

        completed_slot = ParkingSlot.objects.filter(status='available').exclude(
            booking__user=user
        ).first()

        if completed_slot and not Booking.objects.filter(user=user, status='completed').exists():
            completed_booking = Booking.objects.create(
                user=user,
                slot=completed_slot,
                vehicle=vehicle,
                start_time=timezone.now() - timedelta(hours=5),
                end_time=timezone.now() - timedelta(hours=3),
                check_in_time=timezone.now() - timedelta(hours=5),
                check_out_time=timezone.now() - timedelta(hours=3),
                amount=completed_slot.parking_area.hourly_rate * 2,
                status='completed'
            )

            Payment.objects.create(
                booking=completed_booking,
                amount=completed_booking.amount,
                status='paid',
                method='upi',
                transaction_id='PIQ-DEMO-PAID',
                paid_at=timezone.now() - timedelta(hours=3),
            )

        active_slot = ParkingSlot.objects.filter(status='occupied').first()

        if active_slot and not Booking.objects.filter(user=user, status='active').exists():
            active_booking = Booking.objects.create(
                user=user,
                slot=active_slot,
                vehicle=vehicle,
                start_time=timezone.now() - timedelta(hours=1),
                end_time=timezone.now() + timedelta(hours=1),
                check_in_time=timezone.now() - timedelta(hours=1),
                amount=active_slot.parking_area.hourly_rate * 2,
                status='active'
            )

            Payment.objects.create(
                booking=active_booking,
                amount=active_booking.amount,
                status='paid',
                method='card',
                transaction_id='PIQ-DEMO-ACTIVE',
                paid_at=timezone.now() - timedelta(minutes=45),
            )

            active_slot.status = 'occupied'
            active_slot.save()

    def create_notifications(self, user):
        notifications = [
            {
                'title': 'Welcome to PARK-IQ AI',
                'message': 'Your smart parking account is ready. Add your vehicle and book your first slot.',
            },
            {
                'title': 'Slot reserved',
                'message': 'Your demo slot reservation is waiting for admin access approval.',
            },
            {
                'title': 'Payment successful',
                'message': 'Your demo booking payment has been completed successfully.',
            },
            {
                'title': 'Parking access granted',
                'message': 'Admin has granted access. Navigation is now available in My Bookings.',
            },
            {
                'title': 'Subscription activated',
                'message': 'Free plan activated for your account.',
            },
            {
                'title': 'Maintenance Notice: Parking Zone Update',
                'message': 'Zone A maintenance will happen tonight. Please use alternate slots if needed.',
            },
            {
                'title': 'Promotion: Weekend Parking Offer',
                'message': 'Special weekend parking discounts are available on selected areas.',
            },
        ]

        for item in notifications:
            Notification.objects.get_or_create(
                user=user,
                title=item['title'],
                message=item['message'],
            )

    def activate_default_subscription(self, user):
        free_plan = SubscriptionPlan.objects.filter(name='Free').first()

        if free_plan:
            UserSubscription.objects.update_or_create(
                user=user,
                defaults={
                    'plan': free_plan,
                    'active': True,
                }
            )