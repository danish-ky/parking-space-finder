from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('parking', '0002_alter_parkingarea_total_slots'),
    ]

    operations = [
        migrations.AddField(
            model_name='parkingarea',
            name='security_level',
            field=models.CharField(default='CCTV + QR Access', max_length=50),
        ),
        migrations.AddField(
            model_name='parkingslot',
            name='charger_status',
            field=models.CharField(choices=[('none', 'Not EV'), ('available', 'Available'), ('charging', 'Charging'), ('offline', 'Offline')], default='none', max_length=20),
        ),
        migrations.AddField(
            model_name='parkingslot',
            name='floor',
            field=models.CharField(default='G', max_length=20),
        ),
        migrations.AddField(
            model_name='parkingslot',
            name='has_ev_charger',
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name='parkingslot',
            name='slot_type',
            field=models.CharField(choices=[('standard', 'Standard'), ('ev', 'EV Charging'), ('vip', 'VIP'), ('accessible', 'Accessible')], default='standard', max_length=20),
        ),
        migrations.AlterField(
            model_name='parkingslot',
            name='status',
            field=models.CharField(choices=[('available', 'Available'), ('occupied', 'Occupied'), ('reserved', 'Reserved'), ('maintenance', 'Maintenance')], default='available', max_length=20),
        ),
        migrations.AlterUniqueTogether(
            name='parkingslot',
            unique_together={('parking_area', 'slot_number')},
        ),
    ]
