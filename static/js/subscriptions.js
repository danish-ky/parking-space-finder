let plans = [];
let currentSubscription = null;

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
        method,
        credentials: "same-origin",
        headers,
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
        let errorMessage =
            data.error ||
            data.detail ||
            data.message ||
            `Request failed with status ${response.status}`;

        if (typeof errorMessage === "string" && errorMessage.includes("<html")) {
            errorMessage = "Server error. Check Django terminal.";
        }

        throw new Error(errorMessage);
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
    }, 3000);
}

function renderCurrentPlan() {
    const box = document.getElementById("currentPlan");

    if (!box) return;

    if (!currentSubscription) {
        box.innerHTML = `
            <p class="muted">No active subscription found.</p>
        `;
        return;
    }

    box.innerHTML = `
        <h3>${currentSubscription.plan_name || "Active Plan"}</h3>
        <p class="muted">Status: ${currentSubscription.active ? "Active" : "Inactive"}</p>
    `;
}

function renderPlans() {
    const box = document.getElementById("plans");

    if (!box) return;

    if (!plans.length) {
        box.innerHTML = `<div class="card">No subscription plans found.</div>`;
        return;
    }

    box.innerHTML = plans.map(plan => {
        const price = Number(plan.price || 0);
        const isFree = price <= 0;

        return `
            <article class="card plan-card">
                <span class="badge ${isFree ? "green" : "blue"}">
                    ${isFree ? "Free" : "Paid"}
                </span>

                <h3>${plan.name}</h3>

                <h2>₹${price.toFixed(2)}</h2>

                <p class="muted">${plan.description || ""}</p>

                <p>
                    Bookings: ${plan.booking_limit}<br>
                    Priority Support: ${plan.priority_support ? "Yes" : "No"}<br>
                    Fleet Enabled: ${plan.fleet_enabled ? "Yes" : "No"}
                </p>

                <button class="btn-main" type="button" onclick="activatePlan(${plan.id}, ${price})">
                    ${isFree ? "Activate Free Plan" : "Pay with Razorpay"}
                </button>
            </article>
        `;
    }).join("");
}

async function loadPlans() {
    try {
        plans = await apiFetch("/api/bookings/subscriptions/");
        renderPlans();
    } catch (error) {
        toast(error.message);
    }
}

async function loadCurrentSubscription() {
    try {
        currentSubscription = await apiFetch("/api/bookings/my-subscription/");
        renderCurrentPlan();
    } catch (error) {
        currentSubscription = null;
        renderCurrentPlan();
    }
}

async function activateFreePlan(planId) {
    const data = await apiFetch(`/api/bookings/subscriptions/${planId}/activate/`, {
        method: "POST",
        body: JSON.stringify({})
    });

    toast(data.message || "Subscription activated");
    await loadCurrentSubscription();
}

async function activatePaidPlan(planId) {
    if (typeof Razorpay === "undefined") {
        toast("Razorpay checkout script not loaded. Check internet connection.");
        return;
    }

    const orderData = await apiFetch(`/api/bookings/subscriptions/${planId}/razorpay/create-order/`, {
        method: "POST",
        body: JSON.stringify({})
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
                const verifyData = await apiFetch(`/api/bookings/subscriptions/${planId}/razorpay/verify/`, {
                    method: "POST",
                    body: JSON.stringify({
                        razorpay_payment_id: response.razorpay_payment_id,
                        razorpay_order_id: response.razorpay_order_id,
                        razorpay_signature: response.razorpay_signature
                    })
                });

                toast(verifyData.message || "Subscription activated");
                await loadCurrentSubscription();

            } catch (error) {
                toast(error.message);
            }
        },
        modal: {
            ondismiss: function () {
                toast("Razorpay subscription payment popup closed.");
            }
        }
    };

    const razorpay = new Razorpay(options);
    razorpay.open();
}

async function activatePlan(planId, price) {
    try {
        if (Number(price || 0) <= 0) {
            await activateFreePlan(planId);
            return;
        }

        await activatePaidPlan(planId);

    } catch (error) {
        toast(error.message);
    }
}

window.activatePlan = activatePlan;

document.addEventListener("DOMContentLoaded", () => {
    loadPlans();
    loadCurrentSubscription();
});