from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path('admin/', admin.site.urls),

    path('api/dashboard/', include('dashboard.urls')),
    path('api/parking/', include('parking.urls')),
    path('api/bookings/', include('bookings.urls')),
    path('api/users/', include('users.urls')),

    path('', include('frontend.urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)