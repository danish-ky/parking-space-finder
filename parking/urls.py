from django.urls import path

from .views import (
    AvailableSlotsView,
    GenerateSlotsView,
    ParkingAreaListCreateView,
    ParkingSlotListView,
    AdminParkingAreaListCreateView,
    AdminParkingAreaDetailView,
    AdminParkingSlotListCreateView,
    AdminParkingSlotDetailView,
)

urlpatterns = [
    path('areas/', ParkingAreaListCreateView.as_view()),
    path('areas/<int:area_id>/generate-slots/', GenerateSlotsView.as_view()),
    path('areas/<int:area_id>/available-slots/', AvailableSlotsView.as_view()),
    path('slots/', ParkingSlotListView.as_view()),

    path('admin/areas/', AdminParkingAreaListCreateView.as_view()),
    path('admin/areas/<int:pk>/', AdminParkingAreaDetailView.as_view()),
    path('admin/slots/', AdminParkingSlotListCreateView.as_view()),
    path('admin/slots/<int:pk>/', AdminParkingSlotDetailView.as_view()),
]