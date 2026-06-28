let reportBookings = [];

async function apiFetch(url, options = {}) {
    const response = await fetch(url, {
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        },
        ...options
    });

    const rawText = await response.text();
    let data = {};

    try {
        data = rawText ? JSON.parse(rawText) : {};
    } catch (error) {
        data = { detail: rawText };
    }

    if (!response.ok) {
        throw new Error(
            data.error ||
            data.detail ||
            data.message ||
            `Request failed with status ${response.status}`
        );
    }

    return data;
}

function toast(message) {
    const toastBox = document.getElementById("toast");

    if (!toastBox) {
        alert(message);
        return;
    }

    toastBox.textContent = message;
    toastBox.style.display = "block";

    setTimeout(() => {
        toastBox.style.display = "none";
    }, 3000);
}

function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

function countBy(bookings, field, value) {
    return bookings.filter(item => {
        return String(item[field] || "").toLowerCase() === value;
    }).length;
}

function renderBookingSummary(bookings) {
    setText("reservedCount", countBy(bookings, "status", "reserved"));
    setText("activeCount", countBy(bookings, "status", "active"));
    setText("completedCount", countBy(bookings, "status", "completed"));
    setText("cancelledCount", countBy(bookings, "status", "cancelled"));
}

function renderPaymentSummary(bookings) {
    setText("paidCount", countBy(bookings, "payment_status", "paid"));
    setText("pendingCount", countBy(bookings, "payment_status", "pending"));
    setText("refundedCount", countBy(bookings, "payment_status", "refunded"));
    setText("failedCount", countBy(bookings, "payment_status", "failed"));
}

function renderTable(bookings) {
    const table = document.getElementById("reportTable");

    if (!table) {
        return;
    }

    if (!bookings.length) {
        table.innerHTML = `
            <tr>
                <td colspan="8">No bookings found.</td>
            </tr>
        `;
        return;
    }

    table.innerHTML = bookings.map(booking => `
        <tr>
            <td>#${booking.id}</td>
            <td>${booking.user_name || "User"}</td>
            <td>${booking.parking_area || "N/A"}</td>
            <td>${booking.slot_number || "N/A"}</td>
            <td>${booking.vehicle_number || "N/A"}</td>
            <td>${booking.status || "reserved"}</td>
            <td>${booking.payment_status || "pending"}</td>
            <td>₹${Number(booking.amount || 0).toFixed(2)}</td>
        </tr>
    `).join("");
}

async function loadReport() {
    try {
        const [stats, bookings] = await Promise.all([
            apiFetch("/api/dashboard/stats/"),
            apiFetch("/api/bookings/list/")
        ]);

        reportBookings = bookings;

        setText("totalSlots", stats.total_slots || 0);
        setText("occupiedSlots", stats.occupied_slots || 0);
        setText("occupancyRate", `${stats.occupancy_rate || 0}%`);
        setText("totalRevenue", `₹${Number(stats.total_revenue || 0).toFixed(2)}`);

        renderBookingSummary(bookings);
        renderPaymentSummary(bookings);
        renderTable(bookings);

        toast("Report refreshed");
    } catch (error) {
        toast(error.message);
    }
}

function exportReport() {
    if (!reportBookings.length) {
        toast("No report data available");
        return;
    }

    const headers = [
        "ID",
        "User",
        "Parking",
        "Slot",
        "Vehicle",
        "Status",
        "Payment",
        "Amount"
    ];

    const rows = reportBookings.map(booking => [
        booking.id || "",
        booking.user_name || "",
        booking.parking_area || "",
        booking.slot_number || "",
        booking.vehicle_number || "",
        booking.status || "",
        booking.payment_status || "",
        booking.amount || 0
    ]);

    const csv = [
        headers,
        ...rows
    ]
        .map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(","))
        .join("\n");

    const blob = new Blob([csv], {
        type: "text/csv;charset=utf-8;"
    });

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download = `parking_reports_${new Date().toISOString().slice(0, 10)}.csv`;

    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    URL.revokeObjectURL(url);

    toast("Report CSV exported");
}

document.addEventListener("DOMContentLoaded", () => {
    loadReport();

    document.getElementById("refreshReportBtn")?.addEventListener("click", loadReport);
    document.getElementById("exportReportBtn")?.addEventListener("click", exportReport);
});