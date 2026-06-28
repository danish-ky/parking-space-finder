let allVehicles = [];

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

function vehicleIcon(type) {
    if (type === "bike") return "🏍️";
    if (type === "ev") return "⚡";
    if (type === "van") return "🚐";
    return "🚗";
}

function renderVehicles(vehicles) {
    const container = document.getElementById("vehicleList");

    if (!container) {
        return;
    }

    if (!vehicles.length) {
        container.innerHTML = `
            <div class="card">
                <h3>No vehicles added</h3>
                <p class="muted">Add your first vehicle using the form.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = vehicles.map(vehicle => `
        <article class="card vehicle-card">
            <div class="vehicle-icon">
                ${vehicleIcon(vehicle.vehicle_type)}
            </div>

            <div>
                <h3>${vehicle.vehicle_number}</h3>
                <p class="muted">
                    ${vehicle.vehicle_type || "car"} 
                    ${vehicle.brand ? " • " + vehicle.brand : ""}
                    ${vehicle.color ? " • " + vehicle.color : ""}
                </p>

                <small class="muted">
                    Owner: ${vehicle.owner_name || "You"}
                </small>
            </div>
        </article>
    `).join("");
}

async function loadVehicles() {
    try {
        allVehicles = await apiFetch("/api/bookings/vehicles/");
        renderVehicles(allVehicles);
    } catch (error) {
        toast(error.message);
    }
}

async function saveVehicle(event) {
    event.preventDefault();

    const form = event.target;
    const data = Object.fromEntries(new FormData(form).entries());

    data.vehicle_number = (data.vehicle_number || "").trim().toUpperCase();

    if (!data.vehicle_number) {
        toast("Vehicle number is required.");
        return;
    }

    try {
        await apiFetch("/api/bookings/vehicles/", {
            method: "POST",
            body: JSON.stringify(data)
        });

        toast("Vehicle saved successfully.");
        form.reset();
        await loadVehicles();
    } catch (error) {
        toast(error.message);
    }
}

document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("vehicleForm")?.addEventListener("submit", saveVehicle);
    document.getElementById("refreshVehiclesBtn")?.addEventListener("click", loadVehicles);

    loadVehicles();
});