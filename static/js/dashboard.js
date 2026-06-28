let occupancyChart = null;
let revenueChart = null;
let cachedSlots = [];
let cachedBookings = [];

const colors = {
    available: "#00e676",
    reserved: "#ffc107",
    occupied: "#ff5252",
    active: "#42e8ff",
    completed: "#27f6a2",
    cancelled: "#91a0bd",
    pending: "#ffc107",
    paid: "#27f6a2",
    refunded: "#91a0bd"
};

function getCSRFToken() {
    const metaToken = document.querySelector('meta[name="csrf-token"]');

    if (metaToken && metaToken.content && metaToken.content !== "NOTPROVIDED") {
        return metaToken.content;
    }

    const cookies = document.cookie ? document.cookie.split(";") : [];

    for (let cookie of cookies) {
        cookie = cookie.trim();

        if (cookie.startsWith("csrftoken=")) {
            return decodeURIComponent(cookie.substring("csrftoken=".length));
        }
    }

    return "";
}

async function apiFetch(url, options = {}) {
    const method = (options.method || "GET").toUpperCase();

    const headers = {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
        ...(options.headers || {})
    };

    if (method !== "GET") {
        const csrfToken = getCSRFToken();

        if (csrfToken) {
            headers["X-CSRFToken"] = csrfToken;
        }
    }

    const fetchOptions = {
        method: method,
        credentials: "same-origin",
        headers: headers
    };

    if (options.body !== undefined) {
        fetchOptions.body = options.body;
    }

    const response = await fetch(url, fetchOptions);

    const rawText = await response.text();
    let data = {};

    try {
        data = rawText ? JSON.parse(rawText) : {};
    } catch (error) {
        data = { detail: rawText };
    }

    if (!response.ok) {
        const message =
            data.error ||
            data.detail ||
            data.message ||
            `Request failed with status ${response.status}`;

        throw new Error(message);
    }

    return data;
}

function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

function toast(message) {
    const oldToast = document.querySelector(".dashboard-toast");

    if (oldToast) {
        oldToast.remove();
    }

    const box = document.createElement("div");
    box.className = "dashboard-toast";
    box.textContent = message;

    box.style.cssText = `
        position: fixed;
        right: 24px;
        bottom: 24px;
        z-index: 99999;
        background: linear-gradient(90deg, #00e5ff, #7c3aed);
        color: #06101d;
        font-weight: 900;
        padding: 13px 18px;
        border-radius: 14px;
        box-shadow: 0 20px 35px rgba(0,0,0,.35);
        max-width: 520px;
        line-height: 1.4;
    `;

    document.body.appendChild(box);

    setTimeout(() => {
        box.remove();
    }, 4200);
}

function escapeHTML(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function getSlotAreaName(slot) {
    return (
        slot.parking_area_name ||
        slot.parking_area ||
        slot.area_name ||
        "Parking Area"
    );
}

function getSlotImageUrl(slot) {
    return (
        slot.parking_area_image_url ||
        slot.parking_area_image ||
        slot.area_image_url ||
        slot.image_url ||
        slot.image ||
        ""
    );
}

function getSlotHourlyRate(slot) {
    return Number(slot.hourly_rate || slot.parking_area_hourly_rate || slot.rate || 0);
}

function getRelatedBooking(slot) {
    return cachedBookings.find(booking => {
        const sameSlotId =
            booking.slot &&
            slot.id &&
            String(booking.slot) === String(slot.id);

        const sameSlotNumber =
            booking.slot_number &&
            slot.slot_number &&
            String(booking.slot_number) === String(slot.slot_number);

        const sameArea =
            !booking.parking_area ||
            !getSlotAreaName(slot) ||
            String(booking.parking_area).toLowerCase() === String(getSlotAreaName(slot)).toLowerCase();

        return sameSlotId || (sameSlotNumber && sameArea);
    });
}

function statusLabel(status) {
    const value = String(status || "available").toLowerCase();
    return value.charAt(0).toUpperCase() + value.slice(1);
}

function slotStatusBadge(status) {
    const value = String(status || "available").toLowerCase();

    if (value === "available") return "slot-status-available";
    if (value === "reserved") return "slot-status-reserved";
    if (value === "occupied") return "slot-status-occupied";
    if (value === "maintenance") return "slot-status-maintenance";

    return "slot-status-default";
}

async function loadStats() {
    try {
        const stats = await apiFetch("/api/dashboard/stats/");

        setText("totalSlots", stats.total_slots || 0);
        setText("occupiedSlots", stats.occupied_slots || 0);
        setText("occupancyRate", `${stats.occupancy_rate || 0}%`);
        setText("revenue", `₹${Number(stats.total_revenue || 0).toFixed(2)}`);
    } catch (error) {
        console.error("Stats error:", error);
        toast(error.message);
    }
}

async function loadSlots() {
    try {
        const slots = await apiFetch("/api/parking/slots/");
        cachedSlots = slots;

        const grid = document.getElementById("parkingGrid");

        if (!grid) {
            return;
        }

        if (!slots.length) {
            grid.innerHTML = `<div class="text-white-50">No slots found.</div>`;
            return;
        }

        grid.classList.add("dashboard-image-slot-grid");

        grid.innerHTML = slots.map(slot => {
            const status = String(slot.status || "available").toLowerCase();
            const areaName = getSlotAreaName(slot);
            const imageUrl = getSlotImageUrl(slot);
            const relatedBooking = getRelatedBooking(slot);
            const rate = getSlotHourlyRate(slot);
            const safeArea = escapeHTML(areaName);
            const safeSlot = escapeHTML(slot.slot_number || "N/A");
            const safeType = escapeHTML(slot.slot_type || "standard");

            return `
                <article 
                    class="dashboard-image-slot-card ${slotStatusBadge(status)}"
                    data-id="${slot.id}"
                    title="Click to view complete details"
                >
                    <div class="slot-image-layer">
                        ${
                            imageUrl
                                ? `<img src="${imageUrl}" alt="${safeArea}">`
                                : `
                                    <div class="slot-image-placeholder">
                                        <span>PARK-IQ</span>
                                        <small>${safeArea}</small>
                                    </div>
                                `
                        }
                    </div>

                    <div class="slot-card-shade"></div>

                    <div class="slot-front-content">
                        <span class="slot-number-badge">${safeSlot}</span>

                        <span class="slot-mini-status ${slotStatusBadge(status)}">
                            ${statusLabel(status)}
                        </span>
                    </div>

                    <div class="slot-hover-content">
                        <span class="slot-hover-label">Slot Details</span>

                        <h3>${safeSlot}</h3>

                        <p>${safeArea}</p>

                        <div class="slot-hover-grid">
                            <span>
                                <b>Status</b>
                                ${statusLabel(status)}
                            </span>

                            <span>
                                <b>Type</b>
                                ${safeType}
                            </span>

                            <span>
                                <b>EV</b>
                                ${slot.has_ev_charger ? "Available" : "No"}
                            </span>

                            <span>
                                <b>Rate</b>
                                ₹${rate.toFixed(2)}/hr
                            </span>
                        </div>

                        ${
                            relatedBooking
                                ? `
                                    <div class="slot-booking-chip">
                                        Booked by ${escapeHTML(relatedBooking.user_name || "User")}
                                    </div>
                                `
                                : `
                                    <div class="slot-booking-chip empty">
                                        Click for complete details
                                    </div>
                                `
                        }
                    </div>
                </article>
            `;
        }).join("");

        document.querySelectorAll(".dashboard-image-slot-card").forEach(element => {
            element.addEventListener("click", () => {
                const slot = cachedSlots.find(item => String(item.id) === String(element.dataset.id));
                showSlotModal(slot);
            });
        });

        addDashboardSlotPulse();

    } catch (error) {
        console.error("Slots error:", error);
        toast(error.message);
    }
}

function ensureSlotModal() {
    let modal = document.getElementById("slotModal");

    if (modal) {
        return modal;
    }

    modal = document.createElement("div");
    modal.id = "slotModal";
    modal.className = "dashboard-slot-modal";

    modal.innerHTML = `
        <div class="dashboard-slot-modal-box">
            <button class="dashboard-slot-modal-close" type="button" function closeSlotModal() {
    const modal = document.getElementById("slotModal");

    if (modal) {
        modal.style.display = "none";
    }
}>
                ×
            </button>

            <div id="slotInfo"></div>
        </div>
    `;

    document.body.appendChild(modal);

    modal.addEventListener("click", event => {
        if (event.target === modal) {
            closeSlotModal();
        }
    });

    return modal;
}

function closeSlotModal() {
    const modal = document.getElementById("slotModal");

    if (modal) {
        modal.style.display = "none";
        modal.classList.remove("open");
    }
}

window.closeSlotModal = closeSlotModal;

function slotActionButtons(slot, booking) {
    const status = String(slot.status || "available").toLowerCase();

    if (booking) {
        const bookingStatus = String(booking.status || "").toLowerCase();

        if (bookingStatus === "reserved") {
            return `
                <button 
                    class="btn-main"
                    type="button"
                    onclick="postBookingAction('/api/bookings/checkin/${booking.id}/')"
                >
                    Give Access
                </button>

                <button 
                    class="btn-soft danger"
                    type="button"
                    onclick="postBookingAction('/api/bookings/cancel/${booking.id}/')"
                >
                    Cancel Booking
                </button>

                <a class="btn-soft" href="/receipt/${booking.id}/">
                    Receipt
                </a>
            `;
        }

        if (bookingStatus === "active") {
            return `
                ${
                    booking.navigation_url
                        ? `
                            <a class="btn-main" target="_blank" href="${booking.navigation_url}">
                                Open Map
                            </a>
                        `
                        : ""
                }

                <button 
                    class="btn-soft"
                    type="button"
                    onclick="postBookingAction('/api/bookings/checkout/${booking.id}/')"
                >
                    Checkout
                </button>

                <a class="btn-soft" href="/receipt/${booking.id}/">
                    Receipt
                </a>
            `;
        }

        return `
            <a class="btn-main" href="/receipt/${booking.id}/">
                View Receipt
            </a>
        `;
    }

    if (status === "available") {
        return `
            <a class="btn-main" href="/admin-parking/">
                Manage Slot
            </a>
        `;
    }

    return `
        <a class="btn-main" href="/admin-parking/">
            Open Parking Management
        </a>
    `;
}

function showSlotModal(slot) {
    if (!slot) {
        return;
    }

    const modal = ensureSlotModal();
    const info = document.getElementById("slotInfo");

    if (!modal || !info) {
        return;
    }

    const status = String(slot.status || "available").toLowerCase();
    const areaName = getSlotAreaName(slot);
    const imageUrl = getSlotImageUrl(slot);
    const rate = getSlotHourlyRate(slot);
    const relatedBooking = getRelatedBooking(slot);

    info.innerHTML = `
        <div class="premium-slot-modal-ui">

            <div class="premium-modal-hero">
                ${
                    imageUrl
                        ? `<img src="${imageUrl}" alt="${escapeHTML(areaName)}">`
                        : `
                            <div class="premium-modal-placeholder">
                                <span>PARK-IQ AI</span>
                                <small>${escapeHTML(areaName)}</small>
                            </div>
                        `
                }

                <div class="premium-modal-hero-shade"></div>

                <div class="premium-modal-hero-content">
                    <span class="premium-modal-eyebrow">Slot Details</span>

                    <span class="premium-status-pill ${status}">
                        ${statusLabel(status)}
                    </span>

                    <h2>${escapeHTML(slot.slot_number || "N/A")}</h2>

                    <p>${escapeHTML(areaName)}</p>
                </div>
            </div>

            <div class="premium-modal-body">

                <div class="premium-modal-grid">
                    <div class="premium-modal-tile">
                        <span>Slot ID</span>
                        <b>#${escapeHTML(slot.id || "N/A")}</b>
                    </div>

                    <div class="premium-modal-tile">
                        <span>Slot Number</span>
                        <b>${escapeHTML(slot.slot_number || "N/A")}</b>
                    </div>

                    <div class="premium-modal-tile">
                        <span>Parking Area</span>
                        <b>${escapeHTML(areaName)}</b>
                    </div>

                    <div class="premium-modal-tile ${status}">
                        <span>Status</span>
                        <b>${statusLabel(status)}</b>
                    </div>

                    <div class="premium-modal-tile">
                        <span>Slot Type</span>
                        <b>${escapeHTML(slot.slot_type || "standard")}</b>
                    </div>

                    <div class="premium-modal-tile">
                        <span>EV Charger</span>
                        <b>${slot.has_ev_charger ? "EV charger available" : "No EV charger"}</b>
                    </div>

                    <div class="premium-modal-tile">
                        <span>Hourly Rate</span>
                        <b>₹${rate.toFixed(2)}/hour</b>
                    </div>

                    <div class="premium-modal-tile">
                        <span>Floor / Zone</span>
                        <b>${escapeHTML(slot.floor || slot.zone || "N/A")}</b>
                    </div>
                </div>

                <div class="premium-booking-panel">
                    <div class="premium-booking-head">
                        <span>▣</span>
                        <h3>Current Booking Details</h3>
                    </div>

                    ${
                        relatedBooking
                            ? `
                                <div class="premium-booking-grid">
                                    <div>
                                        <span>Booking ID</span>
                                        <b>#${relatedBooking.id}</b>
                                    </div>

                                    <div>
                                        <span>User</span>
                                        <b>${escapeHTML(relatedBooking.user_name || "User")}</b>
                                    </div>

                                    <div>
                                        <span>Vehicle</span>
                                        <b>${escapeHTML(relatedBooking.vehicle_number || "N/A")}</b>
                                    </div>

                                    <div class="${String(relatedBooking.status || "").toLowerCase()}">
                                        <span>Booking Status</span>
                                        <b>${escapeHTML(relatedBooking.status || "N/A")}</b>
                                    </div>

                                    <div>
                                        <span>Payment</span>
                                        <b>${escapeHTML(relatedBooking.payment_status || "pending")}</b>
                                    </div>

                                    <div>
                                        <span>Amount</span>
                                        <b>₹${Number(relatedBooking.amount || 0).toFixed(2)}</b>
                                    </div>

                                    <div>
                                        <span>Start Time</span>
                                        <b>${relatedBooking.start_time ? new Date(relatedBooking.start_time).toLocaleString() : "N/A"}</b>
                                    </div>

                                    <div>
                                        <span>End Time</span>
                                        <b>${relatedBooking.end_time ? new Date(relatedBooking.end_time).toLocaleString() : "N/A"}</b>
                                    </div>
                                </div>
                            `
                            : `
                                <div class="premium-empty-booking">
                                    <h4>No Active Booking</h4>
                                    <p>This slot has no active booking details available right now.</p>
                                </div>
                            `
                    }
                </div>

            </div>
        </div>
    `;

    modal.style.display = "flex";
}
function bookingButtons(booking) {
    const status = (booking.status || "").toLowerCase();

    if (status === "reserved") {
        return `
            <button 
                class="btn btn-sm btn-info fw-bold me-1" 
                type="button"
                onclick="postBookingAction('/api/bookings/checkin/${booking.id}/')"
            >
                Give Access
            </button>

            <button 
                class="btn btn-sm btn-outline-light" 
                type="button"
                onclick="postBookingAction('/api/bookings/cancel/${booking.id}/')"
            >
                Cancel
            </button>
        `;
    }

    if (status === "active") {
        const mapButton = booking.navigation_url
            ? `<a class="btn btn-sm btn-success fw-bold me-1" target="_blank" href="${booking.navigation_url}">Map</a>`
            : "";

        return `
            ${mapButton}
            <button 
                class="btn btn-sm btn-info fw-bold" 
                type="button"
                onclick="postBookingAction('/api/bookings/checkout/${booking.id}/')"
            >
                Checkout
            </button>
        `;
    }

    return `
        <a class="btn btn-sm btn-outline-info" href="/receipt/${booking.id}/">
            Receipt
        </a>
    `;
}

async function loadBookings() {
    try {
        const bookings = await apiFetch("/api/bookings/list/");
        cachedBookings = bookings;

        const table = document.getElementById("bookingTable");

        if (!table) {
            return;
        }

        if (!bookings.length) {
            table.innerHTML = `
                <tr>
                    <td colspan="6" class="text-center py-4 text-white-50">
                        No bookings found
                    </td>
                </tr>
            `;
            return;
        }

        table.innerHTML = bookings.map(booking => {
            const status = (booking.status || "reserved").toLowerCase();
            const statusColor = colors[status] || "#91a0bd";

            return `
                <tr>
                    <td>#${booking.id}</td>

                    <td>${escapeHTML(booking.user_name || "User")}</td>

                    <td>
                        ${escapeHTML(booking.slot_number || "N/A")}
                        <br>
                        <small class="text-white-50">${escapeHTML(booking.parking_area || "")}</small>
                    </td>

                    <td>
                        <span class="badge" style="background:${statusColor};color:#06101d">
                            ${escapeHTML(status)}
                        </span>
                    </td>

                    <td class="fw-bold text-info">
                        ₹${Number(booking.amount || 0).toFixed(2)}
                    </td>

                    <td>${bookingButtons(booking)}</td>
                </tr>
            `;
        }).join("");
    } catch (error) {
        console.error("Bookings error:", error);
        toast(error.message);
    }
}

async function postBookingAction(url) {
    try {
        const data = await apiFetch(url, {
            method: "POST",
            body: JSON.stringify({})
        });

        toast(data.message || "Action completed successfully");
        closeSlotModal();
        await initializeDashboard();
    } catch (error) {
        console.error("Booking action error:", error);
        toast(error.message);
    }
}

window.postBookingAction = postBookingAction;
window.closeSlotModal = closeSlotModal;

async function loadActivity() {
    try {
        const activities = await apiFetch("/api/dashboard/activity/");
        const feed = document.getElementById("activityFeed");

        if (!feed) {
            return;
        }

        if (!activities.length) {
            feed.innerHTML = `<p class="text-white-50">No recent activity.</p>`;
            return;
        }

        feed.innerHTML = activities.map(item => `
            <div class="activity-item">
                <strong>${escapeHTML(item.user || "User")}</strong> • ${escapeHTML(item.parking_area || "")}
                <br>
                <small>Slot ${escapeHTML(item.slot || "N/A")} • ${escapeHTML(item.status || "updated")} • ₹${item.amount || 0}</small>
            </div>
        `).join("");
    } catch (error) {
        console.error("Activity error:", error);
    }
}

async function loadCharts() {
    try {
        const slots = cachedSlots.length ? cachedSlots : await apiFetch("/api/parking/slots/");
        const revenue = await apiFetch("/api/dashboard/revenue-chart/");

        const counts = {
            available: 0,
            reserved: 0,
            occupied: 0
        };

        slots.forEach(slot => {
            const status = (slot.status || "available").toLowerCase();

            if (counts[status] !== undefined) {
                counts[status]++;
            }
        });

        setText("chartAvailableCount", counts.available);
        setText("chartReservedCount", counts.reserved);
        setText("chartOccupiedCount", counts.occupied);

        setText("revenueReservedCount", `₹${Number(revenue.reserved || 0).toFixed(2)}`);
        setText("revenueCompletedCount", `₹${Number(revenue.completed || 0).toFixed(2)}`);
        setText("revenueCancelledCount", `₹${Number(revenue.cancelled || 0).toFixed(2)}`);

        if (occupancyChart) {
            occupancyChart.destroy();
        }

        if (revenueChart) {
            revenueChart.destroy();
        }

        const occupancyCanvas = document.getElementById("occupancyChart");
        const revenueCanvas = document.getElementById("revenueChart");

        if (occupancyCanvas && window.Chart) {
            const ctx = occupancyCanvas.getContext("2d");

            occupancyChart = new Chart(ctx, {
                type: "doughnut",
                data: {
                    labels: ["Available", "Reserved", "Occupied"],
                    datasets: [
                        {
                            data: [
                                counts.available,
                                counts.reserved,
                                counts.occupied
                            ],
                            backgroundColor: [
                                "#22c55e",
                                "#facc15",
                                "#fb3854"
                            ],
                            borderColor: "rgba(255,255,255,0.95)",
                            borderWidth: 3,
                            hoverOffset: 12,
                            spacing: 4
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    cutout: "68%",
                    animation: {
                        animateRotate: true,
                        animateScale: true,
                        duration: 900
                    },
                    plugins: {
                        legend: {
                            position: "bottom",
                            labels: {
                                color: "#dbeafe",
                                usePointStyle: true,
                                pointStyle: "circle",
                                padding: 18,
                                font: {
                                    size: 13,
                                    weight: "800"
                                }
                            }
                        },
                        tooltip: {
                            backgroundColor: "rgba(2, 6, 23, 0.95)",
                            titleColor: "#ffffff",
                            bodyColor: "#cbd5e1",
                            borderColor: "rgba(46, 233, 255, 0.35)",
                            borderWidth: 1,
                            padding: 14,
                            cornerRadius: 14
                        }
                    }
                }
            });
        }

        if (revenueCanvas && window.Chart) {
            const ctx = revenueCanvas.getContext("2d");

            const gradient = ctx.createLinearGradient(0, 0, 0, 320);
            gradient.addColorStop(0, "#2ee9ff");
            gradient.addColorStop(0.55, "#38bdf8");
            gradient.addColorStop(1, "#8b5cf6");

            revenueChart = new Chart(ctx, {
                type: "bar",
                data: {
                    labels: ["Reserved", "Active", "Completed", "Cancelled"],
                    datasets: [
                        {
                            label: "Revenue",
                            data: [
                                revenue.reserved || 0,
                                revenue.active || 0,
                                revenue.completed || 0,
                                revenue.cancelled || 0
                            ],
                            backgroundColor: gradient,
                            borderRadius: 18,
                            borderSkipped: false,
                            barThickness: 42,
                            maxBarThickness: 54
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: {
                        duration: 900,
                        easing: "easeOutQuart"
                    },
                    plugins: {
                        legend: {
                            display: false
                        },
                        tooltip: {
                            backgroundColor: "rgba(2, 6, 23, 0.95)",
                            titleColor: "#ffffff",
                            bodyColor: "#cbd5e1",
                            borderColor: "rgba(46, 233, 255, 0.35)",
                            borderWidth: 1,
                            padding: 14,
                            cornerRadius: 14,
                            callbacks: {
                                label: function (context) {
                                    return `Revenue: ₹${Number(context.raw || 0).toFixed(2)}`;
                                }
                            }
                        }
                    },
                    scales: {
                        x: {
                            grid: {
                                display: false
                            },
                            ticks: {
                                color: "#cbd5e1",
                                font: {
                                    size: 12,
                                    weight: "800"
                                }
                            }
                        },
                        y: {
                            beginAtZero: true,
                            grid: {
                                color: "rgba(148, 163, 184, 0.10)"
                            },
                            ticks: {
                                color: "#9fb2d5",
                                font: {
                                    size: 12,
                                    weight: "800"
                                },
                                callback: function (value) {
                                    return `₹${value}`;
                                }
                            }
                        }
                    }
                }
            });
        }

    } catch (error) {
        console.error("Charts error:", error);
    }
}

window.exportBookingReport = function () {
    if (!cachedBookings.length) {
        toast("No booking data available to export");
        return;
    }

    const headers = [
        "ID",
        "User",
        "Parking Area",
        "Slot Number",
        "Status",
        "Payment Status",
        "Amount",
        "Navigation URL"
    ];

    const rows = cachedBookings.map(booking => [
        booking.id || "",
        booking.user_name || "",
        booking.parking_area || "",
        booking.slot_number || "",
        booking.status || "",
        booking.payment_status || "",
        booking.amount || 0,
        booking.navigation_url || ""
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
    anchor.download = `parking_booking_report_${new Date().toISOString().slice(0, 10)}.csv`;

    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    URL.revokeObjectURL(url);

    toast("Booking report downloaded");
};

async function initializeDashboard() {
    await loadStats();
    await loadBookings();
    await loadSlots();
    await loadActivity();
    await loadCharts();
}

window.initializeDashboard = initializeDashboard;

/* ============================================================
   DASHBOARD PREMIUM UI ANIMATIONS
============================================================ */

function animateDashboardNumbers() {
    const numberElements = document.querySelectorAll(
        ".stat h3, .stat-card h2, .dashboard-stat h3, .metric-card h3, .stat strong"
    );

    numberElements.forEach(element => {
        const originalText = element.textContent.trim();
        const isCurrency = originalText.includes("₹");
        const isPercent = originalText.includes("%");

        const numericValue = Number(originalText.replace(/[₹,%]/g, ""));

        if (Number.isNaN(numericValue)) {
            return;
        }

        let start = 0;
        const duration = 900;
        const startTime = performance.now();

        function update(currentTime) {
            const progress = Math.min((currentTime - startTime) / duration, 1);
            const currentValue = start + (numericValue - start) * progress;

            if (isCurrency) {
                element.textContent = `₹${currentValue.toFixed(2)}`;
            } else if (isPercent) {
                element.textContent = `${currentValue.toFixed(2)}%`;
            } else {
                element.textContent = Math.round(currentValue);
            }

            if (progress < 1) {
                requestAnimationFrame(update);
            } else {
                element.textContent = originalText;
            }
        }

        requestAnimationFrame(update);
    });
}

function addDashboardSlotPulse() {
    const slots = document.querySelectorAll(".dashboard-image-slot-card");

    slots.forEach((slot, index) => {
        slot.style.animationDelay = `${index * 18}ms`;
        slot.classList.add("dashboard-slot-pop");
    });
}

document.addEventListener("DOMContentLoaded", () => {
    document.addEventListener("click", event => {
        const modal = document.getElementById("slotModal");

        if (modal && event.target === modal) {
            closeSlotModal();
        }
    });

    initializeDashboard();

    setTimeout(() => {
        animateDashboardNumbers();
    }, 300);

    setInterval(initializeDashboard, 10000);

document.addEventListener("click", event => {
    if (
        event.target.id === "closeModal" ||
        event.target.classList.contains("premium-modal-close") ||
        event.target.classList.contains("dashboard-slot-modal-close")
    ) {
        closeSlotModal();
    }

    const modal = document.getElementById("slotModal");

    if (modal && event.target === modal) {
        closeSlotModal();
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeSlotModal();
    }
});

});