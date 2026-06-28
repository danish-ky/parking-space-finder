from django.db import models

class DashboardMetric(models.Model):

    total_bookings = models.IntegerField(default=0)

    active_bookings = models.IntegerField(default=0)

    total_revenue = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0
    )

    occupancy_rate = models.FloatField(
        default=0
    )

    updated_at = models.DateTimeField(
        auto_now=True
    )

    def __str__(self):
        return "Dashboard Metrics"