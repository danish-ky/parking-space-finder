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
        headers["X-CSRFToken"] = getCSRFToken();
    }

    const response = await fetch(url, {
        method: method,
        credentials: "same-origin",
        headers: headers,
        body: options.body
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.error || data.detail || "Request failed");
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

function transactionBadge(type) {
    if (type === "credit") {
        return "green";
    }

    if (type === "recharge") {
        return "green";
    }

    if (type === "refund") {
        return "blue";
    }

    if (type === "debit" || type === "payment") {
        return "amber";
    }

    return "blue";
}

function transactionSign(type) {
    if (type === "credit" || type === "recharge" || type === "refund") {
        return "+";
    }

    return "-";
}

function renderWallet(wallet) {
    const balanceBox = document.getElementById("walletBalance");

    if (balanceBox) {
        balanceBox.textContent = `₹${Number(wallet.balance || 0).toFixed(2)}`;
    }

    const box = document.getElementById("walletTransactions");

    if (!box) {
        return;
    }

    const transactions = wallet.transactions || [];

    if (!transactions.length) {
        box.innerHTML = `
            <div class="card">
                <h3>No transactions</h3>
                <p class="muted">Wallet transactions will appear here.</p>
            </div>
        `;
        return;
    }

    box.innerHTML = transactions.map(item => {
        const type = item.transaction_type || "";
        const sign = transactionSign(type);

        return `
            <article class="wallet-transaction-item">
                <div>
                    <strong>${item.description || "Wallet transaction"}</strong>
                    <p class="muted">${new Date(item.created_at).toLocaleString()}</p>
                </div>

                <div>
                    <span class="badge ${transactionBadge(type)}">
                        ${type}
                    </span>

                    <h3>
                        ${sign}₹${Number(item.amount || 0).toFixed(2)}
                    </h3>
                </div>
            </article>
        `;
    }).join("");
}

async function loadWallet() {
    try {
        const wallet = await apiFetch("/api/bookings/wallet/");
        renderWallet(wallet);
    } catch (error) {
        toast(error.message);
    }
}

async function addMoney(event) {
    event.preventDefault();

    const form = event.target;
    const data = Object.fromEntries(new FormData(form).entries());

    const amount = Number(data.amount || 0);

    if (!amount || amount <= 0) {
        toast("Please enter a valid amount.");
        return;
    }

    if (typeof Razorpay === "undefined") {
        toast("Razorpay script not loaded. Check wallet.html.");
        return;
    }

    try {
        const orderData = await apiFetch("/api/bookings/wallet/razorpay/create-order/", {
            method: "POST",
            body: JSON.stringify({
                amount: amount
            })
        });

        const options = {
            key: orderData.key_id,
            amount: orderData.amount,
            currency: orderData.currency || "INR",
            name: orderData.name || "PARK-IQ AI",
            description: orderData.description || "Wallet Recharge",
            order_id: orderData.order_id,

            prefill: orderData.prefill || {},

            theme: {
                color: "#42e8ff"
            },

            handler: async function (response) {
                try {
                    const verifyData = await apiFetch("/api/bookings/wallet/razorpay/verify/", {
                        method: "POST",
                        body: JSON.stringify({
                            razorpay_payment_id: response.razorpay_payment_id,
                            razorpay_order_id: response.razorpay_order_id,
                            razorpay_signature: response.razorpay_signature
                        })
                    });

                    toast(verifyData.message || "Wallet recharge successful.");
                    form.reset();

                    if (verifyData.wallet) {
                        renderWallet(verifyData.wallet);
                    } else {
                        await loadWallet();
                    }

                } catch (error) {
                    toast(error.message);
                }
            },

            modal: {
                ondismiss: function () {
                    toast("Wallet recharge cancelled.");
                }
            }
        };

        const razorpay = new Razorpay(options);
        razorpay.open();

    } catch (error) {
        toast(error.message);
    }
}

document.addEventListener("DOMContentLoaded", () => {
    loadWallet();

    document.getElementById("addMoneyForm")?.addEventListener("submit", addMoney);
});