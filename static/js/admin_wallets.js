let walletData = [];

async function apiFetch(url, options = {}) {
    const response = await fetch(url, {
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        },
        ...options
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.error || data.detail || data.message || "Request failed");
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

function setText(id, value) {
    const el = document.getElementById(id);

    if (el) {
        el.textContent = value;
    }
}

function money(value) {
    return `₹${Number(value || 0).toFixed(2)}`;
}

function updateStats(list) {
    const totalBalance = list.reduce((sum, item) => sum + Number(item.balance || 0), 0);
    const totalCredit = list.reduce((sum, item) => sum + Number(item.total_credit || 0), 0);
    const totalDebit = list.reduce((sum, item) => sum + Number(item.total_debit || 0), 0);

    setText("walletUsers", list.length);
    setText("totalBalance", money(totalBalance));
    setText("totalCredit", money(totalCredit));
    setText("totalDebit", money(totalDebit));
}

function transactionBadge(type) {
    if (type === "credit") return "green";
    if (type === "refund") return "blue";
    return "amber";
}

function renderWallets(list) {
    const box = document.getElementById("adminWalletList");

    if (!box) {
        return;
    }

    if (!list.length) {
        box.innerHTML = `
            <div class="card">
                <h3>No wallet data found</h3>
                <p class="muted">Wallet data will appear after users add money.</p>
            </div>
        `;
        return;
    }

    box.innerHTML = list.map(wallet => {
        const transactions = wallet.transactions || [];

        return `
            <article class="admin-wallet-card" data-search="${`${wallet.username} ${wallet.email} ${transactions.map(t => `${t.description} ${t.transaction_type}`).join(" ")}`.toLowerCase()}">
                <div class="admin-wallet-head">
                    <div>
                        <span class="eyebrow">User Wallet</span>
                        <h3>${wallet.username}</h3>
                        <p class="muted">${wallet.email || "No email"}</p>
                    </div>

                    <div class="admin-wallet-balance">
                        <span>Balance</span>
                        <strong>${money(wallet.balance)}</strong>
                    </div>
                </div>

                <div class="admin-wallet-summary">
                    <div>
                        <span>Total Credit</span>
                        <strong>${money(wallet.total_credit)}</strong>
                    </div>

                    <div>
                        <span>Total Debit</span>
                        <strong>${money(wallet.total_debit)}</strong>
                    </div>

                    <div>
                        <span>Total Refund</span>
                        <strong>${money(wallet.total_refund)}</strong>
                    </div>
                </div>

                <div class="admin-wallet-transactions">
                    <h4>Recent Transactions</h4>

                    ${
                        transactions.length
                            ? transactions.map(tx => `
                                <div class="admin-wallet-transaction">
                                    <div>
                                        <strong>${tx.description}</strong>
                                        <p class="muted">${new Date(tx.created_at).toLocaleString()}</p>
                                    </div>

                                    <div>
                                        <span class="badge ${transactionBadge(tx.transaction_type)}">
                                            ${tx.transaction_type}
                                        </span>
                                        <strong>${money(tx.amount)}</strong>
                                    </div>
                                </div>
                            `).join("")
                            : `<p class="muted">No transactions found.</p>`
                    }
                </div>
            </article>
        `;
    }).join("");
}

function filterWallets() {
    const query = document.getElementById("walletSearch")?.value.toLowerCase().trim() || "";

    let filtered = walletData;

    if (query) {
        filtered = walletData.filter(item => {
            const txText = (item.transactions || []).map(tx => {
                return `${tx.description} ${tx.transaction_type} ${tx.amount}`;
            }).join(" ");

            return `${item.username} ${item.email} ${txText}`.toLowerCase().includes(query);
        });
    }

    updateStats(filtered);
    renderWallets(filtered);
}

async function loadWallets() {
    try {
        walletData = await apiFetch("/api/bookings/admin-wallets/");
        filterWallets();
    } catch (error) {
        toast(error.message);
    }
}

function exportWalletCSV() {
    if (!walletData.length) {
        toast("No wallet data available");
        return;
    }

    const headers = [
        "Username",
        "Email",
        "Balance",
        "Total Credit",
        "Total Debit",
        "Total Refund",
        "Updated At"
    ];

    const rows = walletData.map(item => [
        item.username || "",
        item.email || "",
        item.balance || 0,
        item.total_credit || 0,
        item.total_debit || 0,
        item.total_refund || 0,
        item.updated_at || ""
    ]);

    const csv = [headers, ...rows]
        .map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(","))
        .join("\n");

    const blob = new Blob([csv], {
        type: "text/csv;charset=utf-8;"
    });

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download = `wallet_report_${new Date().toISOString().slice(0, 10)}.csv`;

    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    URL.revokeObjectURL(url);

    toast("Wallet report exported");
}

document.addEventListener("DOMContentLoaded", () => {
    loadWallets();

    document.getElementById("walletSearch")?.addEventListener("input", filterWallets);
    document.getElementById("refreshWalletBtn")?.addEventListener("click", loadWallets);
    document.getElementById("exportWalletBtn")?.addEventListener("click", exportWalletCSV);

    setInterval(loadWallets, 15000);
});