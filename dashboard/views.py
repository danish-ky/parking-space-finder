from datetime import datetime
from django.db.models import Sum, Q, Count
from django.db.models.functions import TruncHour
from rest_framework.views import APIView
from rest_framework.generics import ListAPIView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from bookings.models import Booking
from bookings.serializers import BookingSerializer
from parking.models import ParkingArea, ParkingSlot


class DashboardStatsView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        total_bookings = Booking.objects.count()
        total_slots = ParkingSlot.objects.count()
        total_areas = ParkingArea.objects.count()
        active_bookings = Booking.objects.filter(status='active').count()
        completed_bookings = Booking.objects.filter(status='completed').count()
        occupied_slots = ParkingSlot.objects.filter(status__in=['occupied', 'reserved']).count()
        available_slots = ParkingSlot.objects.filter(status='available').count()
        ev_slots = ParkingSlot.objects.filter(has_ev_charger=True).count()
        charging_slots = ParkingSlot.objects.filter(charger_status='charging').count()
        total_revenue = Booking.objects.filter(status='completed').aggregate(total=Sum('amount'))['total'] or 0
        occupancy_rate = round((occupied_slots / total_slots) * 100, 2) if total_slots else 0

        return Response({
            'status': 'Dashboard API Working',
            'total_areas': total_areas,
            'total_bookings': total_bookings,
            'active_bookings': active_bookings,
            'completed_bookings': completed_bookings,
            'total_slots': total_slots,
            'available_slots': available_slots,
            'occupied_slots': occupied_slots,
            'ev_slots': ev_slots,
            'charging_slots': charging_slots,
            'occupancy_rate': occupancy_rate,
            'total_revenue': float(total_revenue),
        })


class RevenueStatsView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        stats = Booking.objects.filter(status='completed').aggregate(total_revenue=Sum('amount'), completed_count=Count('id'))
        return Response({'total_revenue': float(stats['total_revenue'] or 0), 'completed_bookings': stats['completed_count'] or 0})


class RecentActivityView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        bookings = Booking.objects.select_related('user', 'slot', 'slot__parking_area').order_by('-id')[:10]
        return Response([
            {
                'id': b.id,
                'user': b.user.username if b.user else 'System',
                'slot': b.slot.slot_number if b.slot else 'N/A',
                'parking_area': b.slot.parking_area.name if b.slot else 'N/A',
                'status': b.status,
                'amount': float(b.amount or 0),
                'created_at': b.created_at,
            }
            for b in bookings
        ])


class RevenueChartView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        revenue_data = Booking.objects.aggregate(
            completed=Sum('amount', filter=Q(status='completed')),
            reserved=Sum('amount', filter=Q(status='reserved')),
            active=Sum('amount', filter=Q(status='active')),
            cancelled=Sum('amount', filter=Q(status='cancelled')),
        )
        return Response({k: float(v or 0) for k, v in revenue_data.items()})


class AIPredictionView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        total_slots = ParkingSlot.objects.count()
        busy = ParkingSlot.objects.filter(status__in=['occupied', 'reserved']).count()
        occupancy = (busy / total_slots) * 100 if total_slots else 0
        hour = datetime.now().hour
        peak_boost = 18 if 17 <= hour <= 21 else 8 if 8 <= hour <= 11 else 3
        predicted_demand = min(98, round(occupancy + peak_boost, 2))
        best_time = 'Now' if predicted_demand < 50 else 'After 8:30 PM'
        peak_hour = '6:00 PM' if predicted_demand < 75 else '7:00 PM'
        return Response({
            'current_occupancy': round(occupancy, 2),
            'predicted_demand': predicted_demand,
            'peak_hour': peak_hour,
            'best_time': best_time,
            'confidence': 87,
        })


class BookingListView(ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = BookingSerializer

    def get_queryset(self):
        return Booking.objects.select_related('user', 'slot', 'slot__parking_area', 'vehicle').order_by('-id')

    def get_serializer_context(self):
        return {'request': self.request}
