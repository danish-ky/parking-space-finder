let sendLog = [];

const ADMIN_SENT_STORAGE_KEY = "park_iq_admin_sent_notifications";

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

function escapeHTML(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function loadAdminSentLog() {
    try {
        const saved = localStorage.getItem(ADMIN_SENT_STORAGE_KEY);
        sendLog = saved ? JSON.parse(saved) : [];

        if (!Array.isArray(sendLog)) {
            sendLog = [];
        }
    } catch (error) {
        sendLog = [];
    }
}

function saveAdminSentLog() {
    localStorage.setItem(ADMIN_SENT_STORAGE_KEY, JSON.stringify(sendLog.slice(0, 30)));
}

function getLatestNotificationsBox() {
    return (
        document.getElementById("latestNotifications") ||
        document.getElementById("recentNotifications") ||
        document.getElementById("adminNotificationsList")
    );
}

function renderSendLog() {
    const sessionBox = document.getElementById("sendLog");

    if (sessionBox) {
        if (!sendLog.length) {
            sessionBox.innerHTML = `<p class="muted">No notifications sent in this session.</p>`;
        } else {
            sessionBox.innerHTML = sendLog.map(item => `
                <div class="send-log-item">
                    <strong>${escapeHTML(item.title)}</strong>
                    <span>${escapeHTML(item.message)}</span>
                    <small>${escapeHTML(item.time)} • Sent to ${item.count} users</small>
                </div>
            `).join("");
        }
    }

    renderLatestAdminSentNotifications();
}

function renderLatestAdminSentNotifications() {
    const box = getLatestNotificationsBox();

    if (!box) {
        return;
    }

    if (!sendLog.length) {
        box.innerHTML = `
            <div class="card">
                <h3>No admin notifications sent yet</h3>
                <p class="muted">
                    When admin sends a notification to users, it will appear here.
                </p>
            </div>
        `;
        return;
    }

    box.innerHTML = sendLog.map(item => `
        <article class="admin-notification-item">
            <div class="notification-icon">
                🔔
            </div>

            <div class="notification-body">
                <div class="notification-head">
                    <h3>${escapeHTML(item.title || "System Notification")}</h3>

                    <span class="unread-badge">
                        Admin Sent
                    </span>
                </div>

                <p>
                    ${escapeHTML(item.message || "")}
                </p>

                <div class="notification-meta">
                    <span>
                        Sent to: <b>${item.count || 0} users</b>
                    </span>

                    <span>
                        ${escapeHTML(item.time)}
                    </span>
                </div>
            </div>
        </article>
    `).join("");
}

async function sendNotification(event) {
    event.preventDefault();

    const form = event.target;
    const data = Object.fromEntries(new FormData(form).entries());

    data.title = (data.title || "").trim();
    data.message = (data.message || "").trim();

    if (!data.title || !data.message) {
        toast("Title and message are required.");
        return;
    }

    try {
        const response = await apiFetch("/api/bookings/notifications/send/", {
            method: "POST",
            body: JSON.stringify(data)
        });

        toast(response.message || "Notification sent successfully.");

        sendLog.unshift({
            title: data.title,
            message: data.message,
            type: data.notification_type || data.type || "announcement",
            count: response.sent_count || 0,
            time: new Date().toLocaleString()
        });

        saveAdminSentLog();
        renderSendLog();

        form.reset();

    } catch (error) {
        toast(error.message);
    }
}

function applyTemplate(button) {
    const typeInput = document.getElementById("notificationType");
    const titleInput = document.getElementById("notificationTitle");
    const messageInput = document.getElementById("notificationMessage");

    if (typeInput) {
        typeInput.value = button.dataset.type || "announcement";
    }

    if (titleInput) {
        titleInput.value = button.dataset.title || "";
    }

    if (messageInput) {
        messageInput.value = button.dataset.message || "";
    }

    toast("Template loaded.");
}

document.addEventListener("DOMContentLoaded", () => {
    loadAdminSentLog();

    document.getElementById("notificationForm")?.addEventListener("submit", sendNotification);

    document.querySelectorAll(".templateBtn").forEach(button => {
        button.addEventListener("click", () => applyTemplate(button));
    });

    renderSendLog();
});