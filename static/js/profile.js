let profileData = {};
let bookingsData = [];
let vehiclesData = [];
let notificationsData = [];
let localIncidents = [];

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

function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

function renderProfile() {
    const username = profileData.username || "User";
    const email = profileData.email || "No email";
    const phone = profileData.phone || "Not added";
    const role = profileData.role || "user";

    setText("profileAvatar", username.charAt(0).toUpperCase());
    setText("profileName", username);
    setText("profileEmail", email);

    setText("username", username);
    setText("email", email);
    setText("phone", phone);
    setText("role", role);
}

function renderStats() {
    const activeBookings = bookingsData.filter(item => item.status === "active").length;
    const unreadNotifications = notificationsData.filter(item => !item.is_read).length;

    setText("totalBookings", bookingsData.length);
    setText("activeBookings", activeBookings);
    setText("vehicleCount", vehiclesData.length);
    setText("unreadNotifications", unreadNotifications);
}

async function loadProfilePage() {
    try {
        const results = await Promise.allSettled([
            apiFetch("/api/users/profile/"),
            apiFetch("/api/bookings/list/"),
            apiFetch("/api/bookings/vehicles/"),
            apiFetch("/api/bookings/notifications/")
        ]);

        profileData = results[0].status === "fulfilled" ? results[0].value : {};
        bookingsData = results[1].status === "fulfilled" ? results[1].value : [];
        vehiclesData = results[2].status === "fulfilled" ? results[2].value : [];
        notificationsData = results[3].status === "fulfilled" ? results[3].value : [];

        renderProfile();
        renderStats();
    } catch (error) {
        toast(error.message);
    }
}

function triggerSOS() {
    const status = document.getElementById("sosStatus");

    const time = new Date().toLocaleTimeString();

    if (status) {
        status.innerHTML = `
            <strong>SOS alert created.</strong><br>
            Time: ${time}<br>
            Stay in a safe public area and contact local emergency support if needed.
        `;
        status.classList.add("active");
    }

    toast("SOS alert created.");
}

function renderIncidents() {
    const container = document.getElementById("incidentList");

    if (!container) {
        return;
    }

    if (!localIncidents.length) {
        container.innerHTML = `<p class="muted">No incident reports submitted in this session.</p>`;
        return;
    }

    container.innerHTML = localIncidents.map(item => `
        <div class="incident-item">
            <strong>${item.type}</strong>
            <span>${item.message}</span>
            <small>${item.time}</small>
        </div>
    `).join("");
}

function submitIncident(event) {
    event.preventDefault();

    const form = event.target;
    const data = Object.fromEntries(new FormData(form).entries());

    if (!data.type || !data.message) {
        toast("Please select issue type and enter message.");
        return;
    }

    localIncidents.unshift({
        type: data.type,
        message: data.message,
        time: new Date().toLocaleString()
    });

    form.reset();
    renderIncidents();

    toast("Incident report saved for this session.");
}

document.addEventListener("DOMContentLoaded", () => {
    loadProfilePage();

    document.getElementById("sosBtn")?.addEventListener("click", triggerSOS);
    document.getElementById("incidentForm")?.addEventListener("submit", submitIncident);
});