from django.urls import path

from .views import (
    BookSlotView,
    BookingListView,
    BookingDetailView,
    CancelBookingView,
    CheckInView,
    CheckOutView,
    VehicleCreateView,
    PayBookingView,
    PaymentDetailView,
    NotificationListView,
    MarkNotificationReadView,
    SubscriptionPlanListView,
    ActivateSubscriptionView,
    MySubscriptionView,
    AdminSendNotificationView,
    ComplaintListCreateView,
    AdminComplaintListView,
    AdminComplaintStatusView,
    WalletDetailView,
    AddWalletMoneyView,
    AdminWalletListView,
    ApplyCouponView,
    CreateRazorpayOrderView,
    VerifyRazorpayPaymentView,
    CreateSubscriptionRazorpayOrderView,
    VerifySubscriptionRazorpayPaymentView,
    CreateWalletRazorpayOrderView,
    VerifyWalletRazorpayPaymentView,
    AdminPaymentRefundListView,
    AdminNotificationListView,
)

urlpatterns = [
    path('book/', BookSlotView.as_view()),
    path('list/', BookingListView.as_view()),
    path('history/', BookingListView.as_view()),
    path('detail/<int:pk>/', BookingDetailView.as_view()),

    path('cancel/<int:booking_id>/', CancelBookingView.as_view()),
    path('checkin/<int:booking_id>/', CheckInView.as_view()),
    path('checkout/<int:booking_id>/', CheckOutView.as_view()),

    path('vehicles/', VehicleCreateView.as_view()),

    path('pay/<int:booking_id>/', PayBookingView.as_view()),
    path('payment/<int:booking_id>/', PaymentDetailView.as_view()),

    path('notifications/', NotificationListView.as_view()),
    path('notifications/<int:notification_id>/read/', MarkNotificationReadView.as_view()),
    path('notifications/send/', AdminSendNotificationView.as_view()),

    path('subscriptions/', SubscriptionPlanListView.as_view()),
    path('subscriptions/<int:plan_id>/activate/', ActivateSubscriptionView.as_view()),
    path('my-subscription/', MySubscriptionView.as_view()),
    
    path('complaints/', ComplaintListCreateView.as_view()),
    path('admin-complaints/', AdminComplaintListView.as_view()),
    path('admin-complaints/<int:complaint_id>/status/', AdminComplaintStatusView.as_view()),
    
    path('wallet/', WalletDetailView.as_view()),
    path('wallet/add-money/', AddWalletMoneyView.as_view()),
    path('admin-wallets/', AdminWalletListView.as_view()),
    path('apply-coupon/<int:booking_id>/', ApplyCouponView.as_view()),
    
    path('razorpay/create-order/<int:booking_id>/', CreateRazorpayOrderView.as_view()),
    path('razorpay/verify/<int:booking_id>/', VerifyRazorpayPaymentView.as_view()),
    
    path('subscriptions/<int:plan_id>/razorpay/create-order/', CreateSubscriptionRazorpayOrderView.as_view()),
    path('subscriptions/<int:plan_id>/razorpay/verify/', VerifySubscriptionRazorpayPaymentView.as_view()),
    
    path('wallet/razorpay/create-order/', CreateWalletRazorpayOrderView.as_view()),
    path('wallet/razorpay/verify/', VerifyWalletRazorpayPaymentView.as_view()),
    
    path('admin-payments/', AdminPaymentRefundListView.as_view()),
    path('notifications/admin-list/', AdminNotificationListView.as_view()),
    
]