const bookingId = location.pathname.split("/").filter(Boolean).pop();

let currentBooking = null;
let walletBalance = 0;
let appliedCouponCode = "";
let finalPayableAmount = 0;
let discountAmount = 0;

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
    }, 3000);
}

function renderBookingInfo() {
    if (!currentBooking) return;

    const paymentStatus = currentBooking.payment_status || "pending";
    const originalAmount = Number(currentBooking.amount || 0);
    finalPayableAmount = finalPayableAmount || originalAmount;

    document.getElementById("bookingInfo").innerHTML = `
        <div class="payment-row">
            <span>Booking ID</span>
            <strong>#${currentBooking.id}</strong>
        </div>

        <div class="payment-row">
            <span>Parking</span>
            <strong>${currentBooking.parking_area || "Parking Area"}</strong>
        </div>

        <div class="payment-row">
            <span>Slot</span>
            <strong>${currentBooking.slot_number || "N/A"}</strong>
        </div>

        <div class="payment-row">
            <span>Vehicle</span>
            <strong>${currentBooking.vehicle_number || "N/A"}</strong>
        </div>

        <div class="payment-row">
            <span>Payment</span>
            <strong>${paymentStatus}</strong>
        </div>

        <div class="payment-row">
            <span>Original Amount</span>
            <strong>₹${originalAmount.toFixed(2)}</strong>
        </div>

        <div class="payment-row">
            <span>Discount</span>
            <strong>₹${discountAmount.toFixed(2)}</strong>
        </div>

        <div class="payment-total">
            <span>Final Payable</span>
            <strong>₹${Number(finalPayableAmount || originalAmount).toFixed(2)}</strong>
        </div>
    `;

    if (paymentStatus === "paid") {
        document.getElementById("payBtn").textContent = "Already Paid - View Receipt";
    }
}

async function loadWalletBalance() {
    const walletBox = document.getElementById("walletInfo");

    try {
        const wallet = await apiFetch("/api/bookings/wallet/");
        walletBalance = Number(wallet.balance || 0);

        walletBox.innerHTML = `
            <strong>Wallet Balance:</strong> ₹${walletBalance.toFixed(2)}
        `;
    } catch (error) {
        walletBox.innerHTML = `<span class="muted">Wallet balance unavailable.</span>`;
    }
}

async function loadBooking() {
    try {
        currentBooking = await apiFetch(`/api/bookings/detail/${bookingId}/`);
        finalPayableAmount = Number(currentBooking.amount || 0);
        discountAmount = 0;
        renderBookingInfo();
    } catch (error) {
        toast(error.message);
    }
}

async function applyCoupon() {
    const couponInput = document.getElementById("couponCode");
    const couponInfo = document.getElementById("couponInfo");

    const code = couponInput.value.trim().toUpperCase();

    if (!code) {
        toast("Enter a coupon code.");
        return;
    }

    try {
        const data = await apiFetch(`/api/bookings/apply-coupon/${bookingId}/`, {
            method: "POST",
            body: JSON.stringify({
                coupon_code: code
            })
        });

        appliedCouponCode = data.coupon_code;
        discountAmount = Number(data.discount_amount || 0);
        finalPayableAmount = Number(data.final_amount || 0);

        couponInfo.innerHTML = `
            Coupon <b>${data.coupon_code}</b> applied.
            Discount: ₹${discountAmount.toFixed(2)}.
        `;

        renderBookingInfo();
        toast(data.message || "Coupon applied");
    } catch (error) {
        appliedCouponCode = "";
        discountAmount = 0;
        finalPayableAmount = Number(currentBooking?.amount || 0);

        couponInfo.textContent = "No coupon applied.";
        renderBookingInfo();
        toast(error.message);
    }
}

async function payWithLocalMethod(method) {
    if (method === "wallet") {
        if (walletBalance < finalPayableAmount) {
            toast("Insufficient wallet balance. Add money to wallet first.");
            return;
        }
    }

    const data = await apiFetch(`/api/bookings/pay/${bookingId}/`, {
        method: "POST",
        body: JSON.stringify({
            method: method,
            coupon_code: appliedCouponCode
        })
    });

    toast(data.message || "Payment successful");

    setTimeout(() => {
        window.location.href = `/receipt/${bookingId}/`;
    }, 700);
}

async function payWithRazorpay() {
    if (typeof Razorpay === "undefined") {
        toast("Razorpay checkout script not loaded. Check internet connection.");
        return;
    }

    const orderData = await apiFetch(`/api/bookings/razorpay/create-order/${bookingId}/`, {
        method: "POST",
        body: JSON.stringify({
            coupon_code: appliedCouponCode
        })
    });

    const options = {
        key: orderData.key_id,
        amount: orderData.amount,
        currency: orderData.currency,
        name: orderData.name,
        description: orderData.description,
        order_id: orderData.order_id,
        prefill: orderData.prefill,
        theme: {
            color: "#42e8ff"
        },
        handler: async function (response) {
            try {
                const verifyData = await apiFetch(`/api/bookings/razorpay/verify/${bookingId}/`, {
                    method: "POST",
                    body: JSON.stringify({
                        razorpay_payment_id: response.razorpay_payment_id,
                        razorpay_order_id: response.razorpay_order_id,
                        razorpay_signature: response.razorpay_signature
                    })
                });

                toast(verifyData.message || "Payment verified successfully");

                setTimeout(() => {
                    window.location.href = verifyData.receipt_url || `/receipt/${bookingId}/`;
                }, 700);
            } catch (error) {
                toast(error.message);
            }
        },
        modal: {
            ondismiss: function () {
                toast("Razorpay payment popup closed.");
            }
        }
    };

    const razorpay = new Razorpay(options);
    razorpay.open();
}

async function payNow() {
    const method = document.getElementById("method").value;

    if (currentBooking && currentBooking.payment_status === "paid") {
        window.location.href = `/receipt/${bookingId}/`;
        return;
    }

    try {
        if (method === "razorpay") {
            await payWithRazorpay();
            return;
        }

        await payWithLocalMethod(method);
    } catch (error) {
        toast(error.message);
    }
}

document.addEventListener("DOMContentLoaded", () => {
    loadBooking();
    loadWalletBalance();

    document.getElementById("applyCouponBtn")?.addEventListener("click", applyCoupon);
    document.getElementById("payBtn")?.addEventListener("click", payNow);
});