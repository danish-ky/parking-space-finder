from django.urls import path

from .views import (
    HomeView,
    DashboardView,
    ReportsView,
    ParkingGridView,
    BookingsView,
    VehicleView,
    SubscriptionView,
    NotificationsView,
    PaymentView,
    ReceiptView,
    UserLoginView,
    RegisterView,
    SmartMapView,
    CameraMonitoringView,
    AssistantView,
    AdminLoginView,
    logout_view,
    ProfileView,
    AdminNotificationsView,
    ComplaintsView,
    AdminComplaintsView,
    WalletView,
    AdminWalletsView,
    AdminParkingView,
    AdminPaymentsView,
)

urlpatterns = [
    path('', HomeView.as_view(), name='home'),

    path('login/', UserLoginView.as_view(), name='login'),
    path('register/', RegisterView.as_view(), name='register'),
    path('admin-login/', AdminLoginView.as_view(), name='admin_login'),
    path('logout/', logout_view, name='logout'),

    path('dashboard/', DashboardView.as_view(), name='dashboard'),
    path('reports/', ReportsView.as_view(), name='reports'),
    path('admin-notifications/', AdminNotificationsView.as_view(), name='admin_notifications'),

    path('parking/', ParkingGridView.as_view(), name='parking_grid'),
    path('bookings/', BookingsView.as_view(), name='bookings'),
    path('vehicles/', VehicleView.as_view(), name='vehicles'),
    path('subscriptions/', SubscriptionView.as_view(), name='subscriptions'),
    path('notifications/', NotificationsView.as_view(), name='notifications'),
    path('profile/', ProfileView.as_view(), name='profile'),

    path('payment/<int:booking_id>/', PaymentView.as_view(), name='payment'),
    path('receipt/<int:booking_id>/', ReceiptView.as_view(), name='receipt'),

    path('smart-map/', SmartMapView.as_view(), name='smart_map'),
    path('camera-monitoring/', CameraMonitoringView.as_view(), name='camera'),
    path('assistant/', AssistantView.as_view(), name='assistant'),
    
    path('complaints/', ComplaintsView.as_view(), name='complaints'),
    path('admin-complaints/', AdminComplaintsView.as_view(), name='admin_complaints'),
    path('wallet/', WalletView.as_view(), name='wallet'),
    path('admin-wallets/', AdminWalletsView.as_view(), name='admin_wallets'),
    path('admin-parking/', AdminParkingView.as_view(), name='admin_parking'),
    path('admin-payments/', AdminPaymentsView.as_view(), name='admin_payments'),
]