from rest_framework import generics
from rest_framework.views import APIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from .models import ParkingArea, ParkingSlot
from .serializers import ParkingAreaSerializer, ParkingSlotSerializer


def is_admin_user(user):
    return bool(
        user
        and user.is_authenticated
        and (user.is_staff or user.is_superuser)
    )


class ParkingAreaListCreateView(generics.ListCreateAPIView):
    queryset = ParkingArea.objects.prefetch_related('slots').all()
    serializer_class = ParkingAreaSerializer
    permission_classes = [AllowAny]
    def get_serializer_context(self):
        return {'request': self.request}


class GenerateSlotsView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, area_id):
        if not is_admin_user(request.user):
            return Response(
                {'error': 'Only admin can generate slots.'},
                status=403
            )

        try:
            area = ParkingArea.objects.get(id=area_id)
        except ParkingArea.DoesNotExist:
            return Response(
                {'error': 'Parking area not found.'},
                status=404
            )

        created = 0

        prefix = request.data.get('prefix', 'A').strip().upper() or 'A'
        start_number = int(request.data.get('start_number') or 1)
        total_slots = int(request.data.get('total_slots') or area.total_slots or 0)
        ev_every = int(request.data.get('ev_every') or 8)

        if total_slots <= 0:
            return Response(
                {'error': 'Total slots must be greater than 0.'},
                status=400
            )

        for i in range(start_number, start_number + total_slots):
            slot_number = f"{prefix}{i:03}"

            if not ParkingSlot.objects.filter(parking_area=area, slot_number=slot_number).exists():
                is_ev = ev_every > 0 and i % ev_every == 0

                ParkingSlot.objects.create(
                    parking_area=area,
                    slot_number=slot_number,
                    slot_type='ev' if is_ev else 'standard',
                    has_ev_charger=is_ev,
                    charger_status='available' if is_ev else 'none',
                    floor='G' if i <= 30 else 'F1',
                    status='available'
                )

                created += 1

        return Response({
            'message': f'{created} slots created successfully.',
            'created': created
        })


class AvailableSlotsView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, area_id):
        slots = ParkingSlot.objects.filter(parking_area_id=area_id, status='available')
        return Response(ParkingSlotSerializer(slots, many=True).data)


class ParkingSlotListView(generics.ListAPIView):
    serializer_class = ParkingSlotSerializer
    permission_classes = [AllowAny]
    
    def get_serializer_context(self):
        return {'request': self.request}

    def get_queryset(self):
        qs = ParkingSlot.objects.select_related('parking_area').all()

        area = self.request.query_params.get('area')
        status = self.request.query_params.get('status')
        ev = self.request.query_params.get('ev')

        if area:
            qs = qs.filter(parking_area_id=area)

        if status:
            qs = qs.filter(status=status)

        if ev in ['1', 'true', 'yes']:
            qs = qs.filter(has_ev_charger=True)

        return qs


class AdminParkingAreaListCreateView(generics.ListCreateAPIView):
    serializer_class = ParkingAreaSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        if not is_admin_user(self.request.user):
            return ParkingArea.objects.none()

        return ParkingArea.objects.prefetch_related('slots').all().order_by('-id')
    def get_serializer_context(self):
        return {'request': self.request}

    def create(self, request, *args, **kwargs):
        if not is_admin_user(request.user):
            return Response(
                {'error': 'Only admin can add parking areas.'},
                status=403
            )

        return super().create(request, *args, **kwargs)


class AdminParkingAreaDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ParkingAreaSerializer
    permission_classes = [IsAuthenticated]
    queryset = ParkingArea.objects.all()

    def dispatch(self, request, *args, **kwargs):
        if not is_admin_user(request.user):
            return Response(
                {'error': 'Only admin can manage parking areas.'},
                status=403
            )

        return super().dispatch(request, *args, **kwargs)
    def get_serializer_context(self):
        return {'request': self.request}


class AdminParkingSlotListCreateView(generics.ListCreateAPIView):
    serializer_class = ParkingSlotSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        if not is_admin_user(self.request.user):
            return ParkingSlot.objects.none()

        qs = ParkingSlot.objects.select_related('parking_area').all().order_by('-id')

        area = self.request.query_params.get('area')

        if area:
            qs = qs.filter(parking_area_id=area)

        return qs

    def create(self, request, *args, **kwargs):
        if not is_admin_user(request.user):
            return Response(
                {'error': 'Only admin can add parking slots.'},
                status=403
            )

        return super().create(request, *args, **kwargs)


class AdminParkingSlotDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ParkingSlotSerializer
    permission_classes = [IsAuthenticated]
    queryset = ParkingSlot.objects.select_related('parking_area').all()

    def dispatch(self, request, *args, **kwargs):
        if not is_admin_user(request.user):
            return Response(
                {'error': 'Only admin can manage parking slots.'},
                status=403
            )

        return super().dispatch(request, *args, **kwargs)