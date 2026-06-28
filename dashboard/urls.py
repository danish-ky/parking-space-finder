from django.urls import path
from .views import (
    DashboardStatsView, RevenueStatsView, RecentActivityView,
    RevenueChartView, AIPredictionView, BookingListView
)
from bookings.views import BookSlotView

urlpatterns = [
    path('stats/', DashboardStatsView.as_view()),
    path('revenue/', RevenueStatsView.as_view()),
    path('activity/', RecentActivityView.as_view()),
    path('revenue-chart/', RevenueChartView.as_view()),
    path('ai-prediction/', AIPredictionView.as_view()),
    path('book/', BookSlotView.as_view()),
    path('list/', BookingListView.as_view()),
]
