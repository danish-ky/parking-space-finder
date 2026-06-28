from decimal import Decimal

from rest_framework import serializers

from .models import ParkingArea, ParkingSlot


def calculate_dynamic_rate(slot):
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

class ParkingAreaSerializer(serializers.ModelSerializer):
    available_slots = serializers.SerializerMethodField()
    occupied_slots = serializers.SerializerMethodField()
    reserved_slots = serializers.SerializerMethodField()
    ev_slots = serializers.SerializerMethodField()
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = ParkingArea
        fields = '__all__'

    def get_available_slots(self, obj):
        return obj.slots.filter(status='available').count()

    def get_occupied_slots(self, obj):
        return obj.slots.filter(status='occupied').count()

    def get_reserved_slots(self, obj):
        return obj.slots.filter(status='reserved').count()

    def get_ev_slots(self, obj):
        return obj.slots.filter(has_ev_charger=True).count()

    def get_image_url(self, obj):
        request = self.context.get('request')

        if obj.image:
            url = obj.image.url
            return request.build_absolute_uri(url) if request else url

        return None

class ParkingSlotSerializer(serializers.ModelSerializer):
    parking_area_name = serializers.CharField(source='parking_area.name', read_only=True)
    parking_area_address = serializers.CharField(source='parking_area.address', read_only=True)
    hourly_rate = serializers.DecimalField(source='parking_area.hourly_rate', max_digits=10, decimal_places=2, read_only=True)
    parking_area_id = serializers.IntegerField(source='parking_area.id', read_only=True)
    parking_area_image_url = serializers.SerializerMethodField()
    
    def get_parking_area_image_url(self, obj):
        request = self.context.get('request')

        if obj.parking_area.image:
            url = obj.parking_area.image.url
            return request.build_absolute_uri(url) if request else url

        return None

    class Meta:
        model = ParkingSlot
        fields = [
            'id',
            'parking_area',
            'parking_area_id',
            'parking_area_name',
            'parking_area_address',
            'parking_area_image_url',
            'slot_number',
            'status',
            'slot_type',
            'has_ev_charger',
            'charger_status',
            'floor',
            'hourly_rate',
        ]

    def get_parking_area_image_url(self, obj):
        request = self.context.get('request')

        if obj.parking_area.image:
            url = obj.parking_area.image.url
            return request.build_absolute_uri(url) if request else url

        return None