let allBookings = [];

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
    }, 5000);
}

function statusClass(status) {
    if (status === "completed") return "green";
    if (status === "cancelled") return "red";
    if (status === "reserved") return "amber";
    if (status === "active") return "blue";
    return "blue";
}

function paymentBadgeClass(status) {
    const value = (status || "").toLowerCase();

    if (value === "paid") return "green";
    if (value === "refunded") return "blue";
    if (value === "failed") return "red";
    return "amber";
}

function refundBadgeClass(status) {
    const value = (status || "").toLowerCase();

    if (value === "refunded") return "blue";
    if (value === "failed") return "red";
    if (value === "pending") return "amber";
    return "green";
}

function buildRefundInfo(booking) {
    const payment = booking.payment || null;

    const refundStatus =
        booking.refund_status ||
        booking.payment_refund_status ||
        payment?.refund_status ||
        "none";

    const refundAmount =
        booking.refund_amount ||
        booking.payment_refund_amount ||
        payment?.refund_amount ||
        0;

    const razorpayRefundId =
        booking.razorpay_refund_id ||
        booking.payment_razorpay_refund_id ||
        payment?.razorpay_refund_id ||
        "";

    if (!refundStatus || refundStatus === "none") {
        return "";
    }

    return `
        <div class="refund-box">
            <p>
                <b>Refund Status:</b>
                <span class="badge ${refundBadgeClass(refundStatus)}">
                    ${refundStatus}
                </span>
            </p>

            <p>
                <b>Refund Amount:</b>
                ₹${Number(refundAmount || 0).toFixed(2)}
            </p>

            ${
                razorpayRefundId
                    ? `
                        <p>
                            <b>Razorpay Refund ID:</b>
                            <span class="refund-id">${razorpayRefundId}</span>
                        </p>
                    `
                    : ""
            }
        </div>
    `;
}

function buildPaymentInfo(booking) {
    const paymentStatus = booking.payment_status || booking.payment?.status || "pending";
    const paymentMethod = booking.payment_method || booking.payment?.method || "";
    const transactionId = booking.transaction_id || booking.payment?.transaction_id || "";

    return `
        <div class="booking-payment-info">
            <p>
                <b>Payment:</b>
                <span class="badge ${paymentBadgeClass(paymentStatus)}">
                    ${paymentStatus}
                </span>
            </p>

            ${
                paymentMethod
                    ? `<p><b>Method:</b> ${paymentMethod}</p>`
                    : ""
            }

            ${
                transactionId
                    ? `<p><b>Transaction ID:</b> ${transactionId}</p>`
                    : ""
            }

            ${buildRefundInfo(booking)}
        </div>
    `;
}

function actions(booking) {
    const status = (booking.status || "").toLowerCase();
    const paymentStatus = (booking.payment_status || booking.payment?.status || "").toLowerCase();

    const receiptButton = `
        <a class="btn-soft" href="/receipt/${booking.id}/">
            Receipt
        </a>
    `;

    const paymentButton = paymentStatus !== "paid" && paymentStatus !== "refunded"
        ? `
            <a class="btn-main" href="/payment/${booking.id}/">
                Pay Now
            </a>
        `
        : "";

    const qrButton = booking.qr_code_url
        ? `
            <a class="btn-soft" href="${booking.qr_code_url}" target="_blank">
                View QR
            </a>
        `
        : "";

    if (status === "reserved") {
        return `
            <span class="waiting-note">Waiting for admin access</span>
            <div class="booking-actions">
                ${paymentButton}
                ${qrButton}
                <button class="btn-soft danger" type="button" onclick="cancelBooking(${booking.id})">
                    Cancel
                </button>
            </div>
        `;
    }

    if (status === "active") {
        const mapButton = booking.navigation_url
            ? `
                <a class="map-link" href="${booking.navigation_url}" target="_blank">
                    Navigate with Google Maps
                </a>
            `
            : `
                <span class="waiting-note">Navigation unavailable. Parking location missing.</span>
            `;

        return `
            <span class="access-note">Access granted</span>
            <div class="booking-actions">
                ${mapButton}
                ${paymentButton}
                ${qrButton}
                <button class="btn-main" type="button" onclick="act('/api/bookings/checkout/${booking.id}/')">
                    Check Out
                </button>
                ${receiptButton}
            </div>
        `;
    }

    if (status === "completed") {
        return `
            <div class="booking-actions">
                ${receiptButton}
                ${qrButton}
            </div>
        `;
    }

    if (status === "cancelled") {
        return `
            <span class="waiting-note">Booking cancelled</span>
            <div class="booking-actions">
                ${receiptButton}
            </div>
        `;
    }

    return `
        <div class="booking-actions">
            ${receiptButton}
        </div>
    `;
}

function render(bookings) {
    const box = document.getElementById("bookingList");

    if (!box) {
        return;
    }

    if (!bookings.length) {
        box.innerHTML = `<div class="card">No bookings found.</div>`;
        return;
    }

    box.innerHTML = bookings.map(booking => {
        const status = (booking.status || "reserved").toLowerCase();
        const paymentStatus = booking.payment_status || booking.payment?.status || "pending";

        return `
            <article 
                class="card booking-card" 
                data-search="${`${booking.id} ${booking.user_name || ""} ${booking.parking_area || ""} ${booking.slot_number || ""} ${status}`.toLowerCase()}"
            >
                <strong>#${booking.id}</strong>

                <div>
                    <h3>${booking.parking_area || "Parking Area"}</h3>

                    <p class="muted">
                        User: ${booking.user_name || "User"} 
                        • Vehicle: ${booking.vehicle_number || "N/A"} 
                        • Payment: ${paymentStatus}
                    </p>

                    ${
                        status === "reserved"
                            ? `<p class="muted">Your slot is reserved. Please wait for admin approval.</p>`
                            : ""
                    }

                    ${
                        status === "active"
                            ? `<p class="muted">Admin gave access. Google Maps navigation is unlocked.</p>`
                            : ""
                    }

                    ${
                        status === "completed"
                            ? `<p class="muted">Parking session completed. Receipt is available.</p>`
                            : ""
                    }

                    ${
                        status === "cancelled"
                            ? `<p class="muted">This booking was cancelled. Refund details are shown below if payment was completed.</p>`
                            : ""
                    }

                    ${buildPaymentInfo(booking)}
                </div>

                <span class="badge blue">
                    ${booking.slot_number || "N/A"}
                </span>

                <span class="badge ${statusClass(status)}">
                    ${status}
                </span>

                <div>
                    <b>₹${Number(booking.amount || 0).toFixed(2)}</b>
                    <br>
                    ${actions(booking)}
                </div>
            </article>
        `;
    }).join("");
}

function filter() {
    const searchInput = document.getElementById("bookingSearch");
    const statusInput = document.getElementById("statusFilter");

    const query = searchInput ? searchInput.value.toLowerCase().trim() : "";
    const status = statusInput ? statusInput.value : "";

    let filtered = allBookings;

    if (status) {
        filtered = filtered.filter(booking => {
            return (booking.status || "").toLowerCase() === status;
        });
    }

    if (query) {
        filtered = filtered.filter(booking => {
            const text = `
                ${booking.id}
                ${booking.user_name || ""}
                ${booking.parking_area || ""}
                ${booking.slot_number || ""}
                ${booking.status || ""}
                ${booking.payment_status || ""}
                ${booking.payment_method || ""}
                ${booking.refund_status || ""}
                ${booking.razorpay_refund_id || ""}
            `.toLowerCase();

            return text.includes(query);
        });
    }

    render(filtered);
}

async function load() {
    try {
        allBookings = await apiFetch("/api/bookings/list/");
        filter();
    } catch (error) {
        toast(error.message);
    }
}

async function cancelBooking(bookingId) {
    if (!confirm("Cancel this booking? If payment is completed, refund will be processed automatically.")) {
        return;
    }

    try {
        const data = await apiFetch(`/api/bookings/cancel/${bookingId}/`, {
            method: "POST",
            body: JSON.stringify({})
        });

        let message = data.message || "Booking cancelled successfully.";

        if (data.refund_amount && Number(data.refund_amount) > 0) {
            message += ` Refund amount: ₹${Number(data.refund_amount).toFixed(2)}.`;
        }

        if (data.razorpay_refund_id) {
            message += ` Razorpay Refund ID: ${data.razorpay_refund_id}.`;
        }

        if (data.refund_message) {
            message += ` ${data.refund_message}`;
        }

        toast(message);
        await load();

    } catch (error) {
        toast(error.message);
    }
}

async function act(url) {
    try {
        const data = await apiFetch(url, {
            method: "POST",
            body: JSON.stringify({})
        });

        toast(data.message || "Action completed");
        await load();
    } catch (error) {
        toast(error.message);
    }
}

window.act = act;
window.cancelBooking = cancelBooking;

document.addEventListener("DOMContentLoaded", () => {
    load();

    document.getElementById("bookingSearch")?.addEventListener("input", filter);
    document.getElementById("statusFilter")?.addEventListener("change", filter);
    document.getElementById("refreshBtn")?.addEventListener("click", load);

    setInterval(load, 10000);
});