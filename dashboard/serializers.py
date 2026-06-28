from rest_framework import serializers
from .models import Booking


class BookingSerializer(serializers.ModelSerializer):

    user_name = serializers.CharField(
        source="user.username",
        read_only=True
    )

    slot_number = serializers.CharField(
        source="slot.slot_number",
        read_only=True
    )

    class Meta:

        model = Booking

        fields = [
            "id",
            "user_name",
            "slot_number",
            "amount",
            "status",
            "start_time",
            "end_time",
            "check_in_time",
            "check_out_time",
            "qr_code",
        ]