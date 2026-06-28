from django.db import models


class ParkingArea(models.Model):
    name = models.CharField(max_length=100)
    address = models.TextField()
    latitude = models.FloatField()
    longitude = models.FloatField()
    total_slots = models.PositiveIntegerField(default=0)
    hourly_rate = models.DecimalField(max_digits=10, decimal_places=2)
    security_level = models.CharField(max_length=50, default='CCTV + QR Access')
    image = models.ImageField(upload_to='parking_areas/', blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class ParkingSlot(models.Model):
    STATUS_CHOICES = [
        ('available', 'Available'),
        ('occupied', 'Occupied'),
        ('reserved', 'Reserved'),
        ('maintenance', 'Maintenance'),
    ]

    SLOT_TYPES = [
        ('standard', 'Standard'),
        ('ev', 'EV Charging'),
        ('vip', 'VIP'),
        ('accessible', 'Accessible'),
    ]

    CHARGER_STATUS = [
        ('none', 'Not EV'),
        ('available', 'Available'),
        ('charging', 'Charging'),
        ('offline', 'Offline'),
    ]

    parking_area = models.ForeignKey(ParkingArea, on_delete=models.CASCADE, related_name='slots')
    slot_number = models.CharField(max_length=20)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='available')
    slot_type = models.CharField(max_length=20, choices=SLOT_TYPES, default='standard')
    has_ev_charger = models.BooleanField(default=False)
    charger_status = models.CharField(max_length=20, choices=CHARGER_STATUS, default='none')
    floor = models.CharField(max_length=20, default='G')

    class Meta:
        unique_together = ('parking_area', 'slot_number')
        ordering = ['parking_area__name', 'slot_number']

    def __str__(self):
        return f"{self.parking_area.name} - {self.slot_number}"
