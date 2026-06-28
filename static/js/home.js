async function apiFetch(url) {
    const response = await fetch(url, {
        credentials: "same-origin"
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.error || data.detail || "Request failed");
    }

    return data;
}

function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

function status(area) {
    const total = Number(area.total_slots || 0);
    const available = Number(area.available_slots || 0);
    const percentage = total ? (available / total) * 100 : 0;

    if (percentage > 50) {
        return ["Available", "green"];
    }

    if (percentage > 20) {
        return ["High Demand", "amber"];
    }

    return ["Almost Full", "red"];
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

function formatDate(value) {
    if (!value) {
        return "Just now";
    }

    return new Date(value).toLocaleString();
}

async function loadHome() {
    try {
        const [stats, areas] = await Promise.all([
            apiFetch("/api/dashboard/stats/"),
            apiFetch("/api/parking/areas/")
        ]);

        setText("homeSlots", stats.available_slots || 0);
        setText("homeOccupancy", `${stats.occupancy_rate || 0}%`);
        setText("homeBookings", stats.active_bookings || 0);

        const box = document.getElementById("parkingResults");

        if (box) {
            box.innerHTML = areas.map(area => {
                const areaStatus = status(area);
                const imageUrl = area.image_url || "";

                return `
                    <article class="parking-card home-area-card" data-search="${`${area.name} ${area.address}`.toLowerCase()}">

                        <div class="home-area-image-wrap">
                            ${
                                imageUrl
                                    ? `<img class="home-area-image" src="${imageUrl}" alt="${area.name}">`
                                    : `<div class="home-area-image home-area-placeholder">PARK-IQ</div>`
                            }
                        </div>

                        <div class="home-area-details">
                            <span class="badge ${areaStatus[1]}">
                                ${areaStatus[0]}
                            </span>

                            <h3>${area.name}</h3>

                            <p class="muted">
                                ${area.address}
                            </p>

                            <p class="home-area-meta">
                                <b>₹${area.hourly_rate}/hr</b>
                                <span>•</span>
                                <span>${area.available_slots}/${area.total_slots} free</span>
                                <span>•</span>
                                <span>⚡ ${area.ev_slots} EV</span>
                            </p>

                            <a class="btn-main" href="/parking/?area=${area.id}">
                                View Slots
                            </a>
                        </div>

                    </article>
                `;
            }).join("") || `<div class="card">No parking areas found. Run seed_demo.</div>`;
        }

    } catch (error) {
        console.error(error);
    }
}
async function loadHomeNotifications() {
    const isNormalUser = document.body.dataset.user === "true";
    const box = document.getElementById("homeNotifications");

    if (!box || !isNormalUser) {
        return;
    }

    try {
        const notifications = await apiFetch("/api/bookings/notifications/");
        const latest = notifications.slice(0, 5);

        if (!latest.length) {
            box.innerHTML = `
                <div class="card">
                    <h3>No recent messages</h3>
                    <p class="muted">Your system notifications will appear here.</p>
                </div>
            `;
            return;
        }

        box.innerHTML = latest.map(item => `
            <article class="card home-notification-card ${item.is_read ? "read" : "unread"}">
                <div class="home-notification-icon">
                    ${notificationIcon(item.title)}
                </div>

                <div>
                    <h3>${item.title || "Notification"}</h3>
                    <p class="muted">${item.message || ""}</p>
                    <small class="muted">${formatDate(item.created_at)}</small>
                </div>

                <span class="badge ${item.is_read ? "green" : "amber"}">
                    ${item.is_read ? "Read" : "Unread"}
                </span>
            </article>
        `).join("");

        box.innerHTML += `
            <div style="margin-top:16px">
                <a class="btn-main" href="/notifications/">View All Notifications</a>
            </div>
        `;
    } catch (error) {
        box.innerHTML = `
            <div class="card">
                <h3>Could not load notifications</h3>
                <p class="muted">${error.message}</p>
            </div>
        `;
    }
}

function search() {
    const query = document.getElementById("parkingSearch")?.value.toLowerCase() || "";

    document.querySelectorAll(".parking-card").forEach(card => {
        card.style.display = !query || card.dataset.search.includes(query) ? "block" : "none";
    });
}

document.addEventListener("DOMContentLoaded", () => {
    loadHome();
    loadHomeNotifications();

    document.getElementById("parkingSearch")?.addEventListener("input", search);
    document.getElementById("searchBtn")?.addEventListener("click", search);

    setInterval(loadHome, 10000);
    setInterval(loadHomeNotifications, 10000);
});