# PARK-IQ AI

## Project Title

**PARK-IQ AI – Intelligent Parking Space Finder and Management Platform**

## Project Description

PARK-IQ AI is a smart parking space finder and management web application developed using Python, Django, Django REST Framework, HTML, CSS, JavaScript, SQLite, Google Maps API, Razorpay, and Chart.js.

The system helps users find available parking slots, book slots, manage vehicles, complete payments, view receipts, receive notifications, use smart map navigation, and track booking status. Admin users can manage parking areas, parking slots, bookings, payments, complaints, notifications, reports, analytics, and camera monitoring simulation.

## Main Features

### User Features

* User registration and login
* User profile management
* Parking area search
* Real-time parking slot availability
* Parking slot booking and reservation
* Vehicle details management
* Payment flow
* Wallet and transaction history
* Booking receipt generation
* QR-based parking access support
* Google Maps navigation
* Smart map and nearest parking search
* User notifications
* Complaint submission
* Subscription plans
* AI assistant page

### Admin Features

* Admin dashboard
* Parking area and slot monitoring
* Booking management
* Give access to reserved bookings
* Cancel and checkout bookings
* Payment and refund monitoring
* User complaint management
* Send notifications to users
* Reports and analytics
* Revenue and occupancy charts
* Camera monitoring simulation
* Live detection and security event simulation

### Superuser Features

* Django admin panel access
* Manage users
* Manage parking areas
* Manage parking slots
* Manage bookings
* Manage payments
* Manage system data

## Technology Stack

| Layer           | Technology            |
| --------------- | --------------------- |
| Backend         | Python, Django        |
| API             | Django REST Framework |
| Database        | SQLite                |
| Frontend        | HTML, CSS, JavaScript |
| Authentication  | Django Authentication |
| Admin Panel     | Django Admin, Jazzmin |
| Payment         | Razorpay              |
| Map             | Google Maps API       |
| Charts          | Chart.js              |
| QR Code         | Python qrcode         |
| Version Control | Git, GitHub           |

## Project Structure

```text
Parking_Finder/
│
├── Parking_Finder/          Main project settings and URL configuration
├── users/                   User registration, login, profile, and role management
├── parking/                 Parking areas and parking slots management
├── bookings/                Booking, payment, wallet, notification, complaint, and receipt logic
├── dashboard/               Admin dashboard, reports, analytics, and statistics
├── frontend/                HTML page views and frontend routing
├── static/                  CSS, JavaScript, images, and frontend assets
├── media/                   Uploaded parking images and QR files
├── db.sqlite3               SQLite database
├── manage.py                Django project execution file
├── requirements.txt         Required Python packages
└── README.md                Project documentation
```

## Important URLs

| Page                | URL                     |
| ------------------- | ----------------------- |
| Home                | `/`                     |
| Login               | `/login/`               |
| Register            | `/register/`            |
| Parking Finder      | `/parking/`             |
| Bookings            | `/bookings/`            |
| Vehicles            | `/vehicles/`            |
| Wallet              | `/wallet/`              |
| Notifications       | `/notifications/`       |
| Profile             | `/profile/`             |
| Smart Map           | `/smart-map/`           |
| Complaints          | `/complaints/`          |
| AI Assistant        | `/assistant/`           |
| Admin Dashboard     | `/dashboard/`           |
| Reports             | `/reports/`             |
| Admin Notifications | `/admin-notifications/` |
| Admin Parking       | `/admin-parking/`       |
| Admin Payments      | `/admin-payments/`      |
| Camera Monitoring   | `/camera-monitoring/`   |
| Django Admin        | `/admin/`               |

## Demo Accounts

### User Account

```text
Username: demo
Password: demo123
```

### Project Admin Account

```text
Username: manager
Password: manager123
```

### Superuser Account

```text
Username: admin
Password: admin123
```

## Installation and Setup

### 1. Create virtual environment

```bash
python -m venv venv
```

### 2. Activate virtual environment

```bash
venv\Scripts\activate
```

### 3. Install requirements

```bash
pip install -r requirements.txt
```

### 4. Apply migrations

```bash
python manage.py makemigrations
python manage.py migrate
```

### 5. Run the development server

```bash
python manage.py runserver
```

### 6. Open the project in browser

```text
http://127.0.0.1:8000/
```

## How the System Works

When the website opens, the home page is displayed first. Users can register or login from the home page.

After login, the system checks the user role.

Normal users are redirected to the parking finder page. Admin users are redirected to the admin dashboard.

Users can view available parking slots, book slots, add vehicle details, complete payment, view receipts, and use Google Maps navigation.

Admins can manage parking slots, monitor bookings, give access to users, send notifications, view reports, handle complaints, and monitor parking activities through the dashboard.

## Database

The project uses SQLite for development. SQLite is included by default in Django and is suitable for project submission and demo.

For production, the database can be upgraded to PostgreSQL or MySQL.

## Future Enhancements

* Real-time slot updates using Django Channels and WebSockets
* Real AI vehicle detection using OpenCV and YOLOv8
* PostgreSQL database integration
* Redis and Celery for background tasks
* Mobile app using Flutter or React Native
* Advanced AI parking demand prediction
* Cloud deployment using AWS, Docker, Nginx, and Gunicorn

## Conclusion

PARK-IQ AI is a complete smart parking management platform that combines parking search, slot booking, payment, wallet, receipt, notifications, complaints, admin dashboard, reports, smart map, and camera monitoring simulation into one system.

The project improves parking convenience for users and provides a professional management system for parking administrators.
