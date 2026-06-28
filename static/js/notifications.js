let allNotifications = [];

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

async function apiPost(url, body = {}) {
    const csrfToken = getCSRFToken();

    return apiFetch(url, {
        method: "POST",
        headers: {
            "X-CSRFToken": csrfToken
        },
        body: JSON.stringify(body)
    });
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

function formatDate(value) {
    if (!value) {
        return "Just now";
    }

    return new Date(value).toLocaleString();
}

function notificationIcon(title) {
    const text = (title || "").toLowerCase();

    if (text.includes("payment")) return "💳";
    if (text.includes("access")) return "✅";
    if (text.includes("cancel")) return "❌";
    if (text.includes("checkout")) return "🚗";
    if (text.includes("subscription")) return "⭐";
    if (text.includes("emergency")) return "🚨";
    if (text.includes("maintenance")) return "🛠️";
    if (text.includes("promotion")) return "🎁";

    return "🔔";
}

function renderNotifications(notifications) {
    const container = document.getElementById("notificationList");

    if (!container) {
        return;
    }

    if (!notifications.length) {
        container.innerHTML = `
            <div class="card">
                <h3>No notifications found</h3>
                <p class="muted">Your booking and parking updates will appear here.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = notifications.map(item => `
        <article class="card notification-card ${item.is_read ? "read" : "unread"}">
            <div class="notification-icon">
                ${notificationIcon(item.title)}
            </div>

            <div class="notification-content">
                <div class="notification-head">
                    <h3>${item.title || "Notification"}</h3>

                    <span class="badge ${item.is_read ? "green" : "amber"}">
                        ${item.is_read ? "Read" : "Unread"}
                    </span>
                </div>

                <p class="muted">${item.message || ""}</p>

                <small class="muted">
                    ${formatDate(item.created_at)}
                </small>
            </div>

            <div class="notification-actions">
                ${
                    item.is_read
                        ? `<span class="muted">Done</span>`
                        : `<button class="btn-soft" type="button" onclick="markRead(${item.id})">Mark Read</button>`
                }
            </div>
        </article>
    `).join("");
}

function filterNotifications() {
    const searchInput = document.getElementById("notificationSearch");
    const readFilter = document.getElementById("readFilter");

    const query = searchInput ? searchInput.value.toLowerCase().trim() : "";
    const filter = readFilter ? readFilter.value : "";

    let filtered = allNotifications;

    if (filter === "read") {
        filtered = filtered.filter(item => item.is_read);
    }

    if (filter === "unread") {
        filtered = filtered.filter(item => !item.is_read);
    }

    if (query) {
        filtered = filtered.filter(item => {
            const text = `${item.title || ""} ${item.message || ""}`.toLowerCase();
            return text.includes(query);
        });
    }

    renderNotifications(filtered);
}

async function loadNotifications() {
    const container = document.getElementById("notificationList");

    try {
        if (container) {
            container.innerHTML = `<div class="card">Loading notifications...</div>`;
        }

        allNotifications = await apiFetch("/api/bookings/notifications/");
        filterNotifications();
    } catch (error) {
        if (container) {
            container.innerHTML = `
                <div class="card">
                    <h3>Could not load notifications</h3>
                    <p class="muted">${error.message}</p>
                </div>
            `;
        }

        toast(error.message);
    }
}

async function markRead(notificationId) {
    try {
        const data = await apiPost(`/api/bookings/notifications/${notificationId}/read/`);
        toast(data.message || "Notification marked as read");
        await loadNotifications();
    } catch (error) {
        toast(error.message);
    }
}

window.markRead = markRead;

document.addEventListener("DOMContentLoaded", () => {
    loadNotifications();

    document.getElementById("notificationSearch")?.addEventListener("input", filterNotifications);
    document.getElementById("readFilter")?.addEventListener("change", filterNotifications);
    document.getElementById("refreshBtn")?.addEventListener("click", loadNotifications);

    setInterval(loadNotifications, 10000);
});