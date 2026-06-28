let allPayments = [];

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

    const response = await fetch(url, {
        method: method,
        credentials: "same-origin",
        headers: headers,
        body: options.body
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
    const box = document.getElementById("toast");

    if (!box) {
        alert(message);
        return;
    }

    box.textContent = message;
    box.style.display = "block";

    setTimeout(() => {
        box.style.display = "none";
    }, 3500);
}

function money(value) {
    return `₹${Number(value || 0).toFixed(2)}`;
}

function formatDate(value) {
    if (!value) {
        return "N/A";
    }

    return new Date(value).toLocaleString();
}

function badgeClass(status) {
    const value = String(status || "").toLowerCase();

    if (value === "paid" || value === "refunded") {
        return "green";
    }

    if (value === "pending" || value === "reserved") {
        return "amber";
    }

    if (value === "failed" || value === "cancelled") {
        return "red";
    }

    return "blue";
}

function refundBadgeClass(status) {
    const value = String(status || "").toLowerCase();

    if (value === "refunded") {
        return "blue";
    }

    if (value === "failed") {
        return "red";
    }

    if (value === "pending") {
        return "amber";
    }

    return "green";
}

function updateStats(payments) {
    const totalAmount = payments.reduce((sum, item) => {
        if (item.payment_status === "paid" || item.payment_status === "refunded") {
            return sum + Number(item.amount || 0);
        }

        return sum;
    }, 0);

    const paidCount = payments.filter(item => item.payment_status === "paid").length;
    const refundedCount = payments.filter(item => item.refund_status === "refunded").length;

    const refundAmount = payments.reduce((sum, item) => {
        return sum + Number(item.refund_amount || 0);
    }, 0);

    const totalBox = document.getElementById("adminPaymentTotal");
    const paidBox = document.getElementById("adminPaymentPaid");
    const refundBox = document.getElementById("adminPaymentRefunds");
    const refundAmountBox = document.getElementById("adminRefundAmount");

    if (totalBox) totalBox.textContent = money(totalAmount);
    if (paidBox) paidBox.textContent = paidCount;
    if (refundBox) refundBox.textContent = refundedCount;
    if (refundAmountBox) refundAmountBox.textContent = money(refundAmount);
}

function renderPayments(payments) {
    const box = document.getElementById("adminPaymentsList");

    if (!box) {
        return;
    }

    updateStats(payments);

    if (!payments.length) {
        box.innerHTML = `
            <div class="card">
                <h3>No payments found</h3>
                <p class="muted">Payment and refund records will appear here.</p>
            </div>
        `;
        return;
    }

    box.innerHTML = payments.map(item => {
        return `
            <article class="admin-payment-card">
                <div class="admin-payment-main">
                    <div>
                        <span class="badge blue">Payment #${item.payment_id}</span>
                        <h3>Booking #${item.booking_id}</h3>
                        <p class="muted">
                            ${item.username || "User"} • ${item.email || "No email"}
                        </p>
                    </div>

                    <div class="admin-payment-amount">
                        <strong>${money(item.amount)}</strong>
                        <span class="badge ${badgeClass(item.payment_status)}">
                            ${item.payment_status}
                        </span>
                    </div>
                </div>

                <div class="admin-payment-grid">
                    <p>
                        <b>Parking Area</b>
                        <span>${item.parking_area || "N/A"}</span>
                    </p>

                    <p>
                        <b>Slot</b>
                        <span>${item.slot_number || "N/A"}</span>
                    </p>

                    <p>
                        <b>Vehicle</b>
                        <span>${item.vehicle_number || "N/A"}</span>
                    </p>

                    <p>
                        <b>Booking Status</b>
                        <span class="badge ${badgeClass(item.booking_status)}">
                            ${item.booking_status}
                        </span>
                    </p>

                    <p>
                        <b>Method</b>
                        <span>${item.method || "N/A"}</span>
                    </p>

                    <p>
                        <b>Transaction ID</b>
                        <span>${item.transaction_id || "N/A"}</span>
                    </p>

                    <p>
                        <b>Original Amount</b>
                        <span>${money(item.original_amount)}</span>
                    </p>

                    <p>
                        <b>Discount</b>
                        <span>${money(item.discount_amount)}</span>
                    </p>

                    <p>
                        <b>Coupon</b>
                        <span>${item.coupon_code || "N/A"}</span>
                    </p>

                    <p>
                        <b>Paid At</b>
                        <span>${formatDate(item.paid_at)}</span>
                    </p>
                </div>

                <div class="admin-refund-box">
                    <div>
                        <b>Refund Status</b>
                        <span class="badge ${refundBadgeClass(item.refund_status)}">
                            ${item.refund_status || "none"}
                        </span>
                    </div>

                    <div>
                        <b>Refund Amount</b>
                        <span>${money(item.refund_amount)}</span>
                    </div>

                    <div>
                        <b>Razorpay Refund ID</b>
                        <span>${item.razorpay_refund_id || "N/A"}</span>
                    </div>

                    <div>
                        <b>Refunded At</b>
                        <span>${formatDate(item.refunded_at)}</span>
                    </div>
                </div>

                ${
                    item.razorpay_payment_id || item.razorpay_order_id
                        ? `
                            <div class="admin-razorpay-box">
                                <p>
                                    <b>Razorpay Order ID:</b>
                                    <span>${item.razorpay_order_id || "N/A"}</span>
                                </p>

                                <p>
                                    <b>Razorpay Payment ID:</b>
                                    <span>${item.razorpay_payment_id || "N/A"}</span>
                                </p>
                            </div>
                        `
                        : ""
                }
            </article>
        `;
    }).join("");
}

function filterPayments() {
    const searchInput = document.getElementById("adminPaymentSearch");
    const statusInput = document.getElementById("adminPaymentStatusFilter");
    const refundInput = document.getElementById("adminRefundStatusFilter");
    const methodInput = document.getElementById("adminPaymentMethodFilter");

    const query = searchInput ? searchInput.value.toLowerCase().trim() : "";
    const status = statusInput ? statusInput.value : "";
    const refundStatus = refundInput ? refundInput.value : "";
    const method = methodInput ? methodInput.value : "";

    let filtered = allPayments;

    if (status) {
        filtered = filtered.filter(item => {
            return String(item.payment_status || "").toLowerCase() === status;
        });
    }

    if (refundStatus) {
        filtered = filtered.filter(item => {
            return String(item.refund_status || "").toLowerCase() === refundStatus;
        });
    }

    if (method) {
        filtered = filtered.filter(item => {
            return String(item.method || "").toLowerCase() === method;
        });
    }

    if (query) {
        filtered = filtered.filter(item => {
            const text = `
                ${item.payment_id || ""}
                ${item.booking_id || ""}
                ${item.username || ""}
                ${item.email || ""}
                ${item.parking_area || ""}
                ${item.slot_number || ""}
                ${item.vehicle_number || ""}
                ${item.method || ""}
                ${item.payment_status || ""}
                ${item.transaction_id || ""}
                ${item.razorpay_order_id || ""}
                ${item.razorpay_payment_id || ""}
                ${item.refund_status || ""}
                ${item.razorpay_refund_id || ""}
            `.toLowerCase();

            return text.includes(query);
        });
    }

    renderPayments(filtered);
}

async function loadAdminPayments() {
    try {
        allPayments = await apiFetch("/api/bookings/admin-payments/");
        filterPayments();
    } catch (error) {
        toast(error.message);
    }
}

document.addEventListener("DOMContentLoaded", () => {
    loadAdminPayments();

    document.getElementById("adminPaymentSearch")?.addEventListener("input", filterPayments);
    document.getElementById("adminPaymentStatusFilter")?.addEventListener("change", filterPayments);
    document.getElementById("adminRefundStatusFilter")?.addEventListener("change", filterPayments);
    document.getElementById("adminPaymentMethodFilter")?.addEventListener("change", filterPayments);
    document.getElementById("refreshAdminPaymentsBtn")?.addEventListener("click", loadAdminPayments);

    setInterval(loadAdminPayments, 15000);
});