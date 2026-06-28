from django.contrib import messages
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.mixins import LoginRequiredMixin, UserPassesTestMixin
from django.shortcuts import redirect, render
from django.urls import reverse_lazy
from django.views import View
from django.views.generic import TemplateView
from django.conf import settings

from users.models import User
from bookings.models import Notification


class UserRequiredMixin(LoginRequiredMixin, UserPassesTestMixin):
    login_url = reverse_lazy('login')

    def test_func(self):
        user = self.request.user
        return user.is_authenticated and not user.is_staff and not user.is_superuser

    def handle_no_permission(self):
        if not self.request.user.is_authenticated:
            return redirect('login')

        messages.error(self.request, 'This page is only for user accounts.')
        return redirect('home')


class AdminRequiredMixin(LoginRequiredMixin, UserPassesTestMixin):
    # One common login page for user and admin
    login_url = reverse_lazy('login')

    def test_func(self):
        user = self.request.user
        return user.is_authenticated and (user.is_staff or user.is_superuser)

    def handle_no_permission(self):
        if not self.request.user.is_authenticated:
            return redirect('login')

        messages.error(self.request, 'Only admin accounts can access the dashboard.')
        return redirect('home')


class HomeView(TemplateView):
    template_name = 'frontend/home.html'

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        user = self.request.user

        if user.is_authenticated and not user.is_staff and not user.is_superuser:
            context['latest_notifications'] = Notification.objects.filter(
                user=user
            ).order_by('-id')[:5]
        else:
            context['latest_notifications'] = []

        return context


class DashboardView(AdminRequiredMixin, TemplateView):
    template_name = 'frontend/dashboard.html'


class ReportsView(AdminRequiredMixin, TemplateView):
    template_name = 'frontend/reports.html'


class AdminNotificationsView(AdminRequiredMixin, TemplateView):
    template_name = 'frontend/admin_notifications.html'


class ParkingGridView(UserRequiredMixin, TemplateView):
    template_name = 'frontend/parking_grid.html'


class BookingsView(UserRequiredMixin, TemplateView):
    template_name = 'frontend/bookings.html'


class VehicleView(UserRequiredMixin, TemplateView):
    template_name = 'frontend/vehicles.html'


class SubscriptionView(UserRequiredMixin, TemplateView):
    template_name = 'frontend/subscriptions.html'


class NotificationsView(UserRequiredMixin, TemplateView):
    template_name = 'frontend/notifications.html'

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)

        context['notifications'] = Notification.objects.filter(
            user=self.request.user
        ).order_by('-id')[:50]

        return context


class ProfileView(UserRequiredMixin, TemplateView):
    template_name = 'frontend/profile.html'


class WalletView(UserRequiredMixin, TemplateView):
    template_name = 'frontend/wallet.html'


class PaymentView(UserRequiredMixin, TemplateView):
    template_name = 'frontend/payment.html'


class ReceiptView(UserRequiredMixin, TemplateView):
    template_name = 'frontend/receipt.html'


class SmartMapView(UserRequiredMixin, TemplateView):
    template_name = 'frontend/smart_map.html'

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        context['google_maps_api_key'] = settings.GOOGLE_MAPS_API_KEY
        return context


class CameraMonitoringView(AdminRequiredMixin, TemplateView):
    template_name = 'frontend/camera.html'


class AssistantView(UserRequiredMixin, TemplateView):
    template_name = 'frontend/assistant.html'


class UserLoginView(View):
    template_name = 'frontend/login.html'

    def get(self, request):
        # Clear old Django messages so old success/error messages do not show before login
        storage = messages.get_messages(request)
        for _ in storage:
            pass

        if request.user.is_authenticated:
            if request.user.is_staff or request.user.is_superuser:
                return redirect('dashboard')

            return redirect('parking_grid')

        return render(request, self.template_name)

    def post(self, request):
        username = request.POST.get('username', '').strip()
        password = request.POST.get('password', '')

        user = authenticate(request, username=username, password=password)

        if user is None:
            messages.error(request, 'Invalid username or password.')
            return render(request, self.template_name)

        login(request, user)

        # One login page: automatically redirect based on role
        if user.is_staff or user.is_superuser:
            return redirect('dashboard')

        return redirect('parking_grid')


class AdminLoginView(View):
    """
    This view can stay for old URL support.
    But your project now uses /login/ as the common login page.
    """
    template_name = 'frontend/login.html'

    def get(self, request):
        return redirect('login')

    def post(self, request):
        return redirect('login')


class RegisterView(View):
    template_name = 'frontend/register.html'

    def get(self, request):
        if request.user.is_authenticated:
            if request.user.is_staff or request.user.is_superuser:
                return redirect('dashboard')

            return redirect('parking_grid')

        return render(request, self.template_name)

    def post(self, request):
        username = request.POST.get('username', '').strip()
        email = request.POST.get('email', '').strip()
        phone = request.POST.get('phone', '').strip()
        password = request.POST.get('password', '')

        if not username or not password:
            messages.error(request, 'Username and password are required.')
            return render(request, self.template_name)

        if User.objects.filter(username=username).exists():
            messages.error(request, 'Username already exists.')
            return render(request, self.template_name)

        User.objects.create_user(
            username=username,
            email=email,
            password=password,
            phone=phone,
            role='user',
            is_staff=False,
            is_superuser=False,
        )

        messages.success(request, 'Registration successful. Please login.')
        return redirect('login')


def logout_view(request):
    logout(request)
    return redirect('home')


class ComplaintsView(UserRequiredMixin, TemplateView):
    template_name = 'frontend/complaints.html'


class AdminComplaintsView(AdminRequiredMixin, TemplateView):
    template_name = 'frontend/admin_complaints.html'


class AdminWalletsView(AdminRequiredMixin, TemplateView):
    template_name = 'frontend/admin_wallets.html'
    
class AdminPaymentsView(AdminRequiredMixin, TemplateView):
    template_name = 'frontend/admin_payments.html'


class AdminParkingView(AdminRequiredMixin, TemplateView):
    template_name = 'frontend/admin_parking.html'