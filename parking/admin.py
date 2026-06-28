from django.contrib import admin
from .models import ParkingArea, ParkingSlot


class ParkingSlotInline(admin.TabularInline):
    model = ParkingSlot
    extra = 1


@admin.register(ParkingArea)
class ParkingAreaAdmin(admin.ModelAdmin):
    list_display = (
        'name',
        'address',
        'total_slots',
        'hourly_rate',
        'security_level',
        'created_at',
    )
    search_fields = ('name', 'address')
    list_filter = ('security_level',)
    inlines = [ParkingSlotInline]


@admin.register(ParkingSlot)
class ParkingSlotAdmin(admin.ModelAdmin):
    list_display = (
        'slot_number',
        'parking_area',
        'status',
        'slot_type',
        'has_ev_charger',
        'charger_status',
        'floor',
    )
    search_fields = (
        'slot_number',
        'parking_area__name',
    )
    list_filter = (
        'status',
        'slot_type',
        'has_ev_charger',
        'charger_status',
        'floor',
        'parking_area',
    )