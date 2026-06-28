let allAreas = [];
let allSlots = [];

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

async function apiFormFetch(url, formData, options = {}) {
    const method = (options.method || "POST").toUpperCase();

    const response = await fetch(url, {
        method,
        credentials: "same-origin",
        headers: {
            "X-CSRFToken": getCSRFToken(),
            "X-Requested-With": "XMLHttpRequest"
        },
        body: formData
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

function formToJSON(form) {
    const data = Object.fromEntries(new FormData(form).entries());

    if (data.latitude) data.latitude = Number(data.latitude);
    if (data.longitude) data.longitude = Number(data.longitude);
    if (data.total_slots) data.total_slots = Number(data.total_slots);
    if (data.hourly_rate) data.hourly_rate = Number(data.hourly_rate);

    if (data.has_ev_charger === "true") {
        data.has_ev_charger = true;
    }

    if (data.has_ev_charger === "false") {
        data.has_ev_charger = false;
    }

    return data;
}

function fillAreaSelects() {
    const selects = [
        document.getElementById("slotAreaSelect"),
        document.getElementById("generateAreaSelect"),
        document.getElementById("areaFilter")
    ];

    selects.forEach(select => {
        if (!select) return;

        const firstText =
            select.id === "areaFilter"
                ? "All Areas"
                : select.id === "generateAreaSelect"
                    ? "Select area for auto slot generation"
                    : "Choose parking area";

        select.innerHTML = `
            <option value="">${firstText}</option>
            ${allAreas.map(area => `
                <option value="${area.id}">
                    ${area.name}
                </option>
            `).join("")}
        `;
    });
}

function renderAreas() {
    const box = document.getElementById("areaList");

    if (!box) return;

    const query = document.getElementById("parkingSearch")?.value.toLowerCase().trim() || "";

    let areas = allAreas;

    if (query) {
        areas = areas.filter(area => {
            const text = `
                ${area.name || ""}
                ${area.address || ""}
                ${area.security_level || ""}
            `.toLowerCase();

            return text.includes(query);
        });
    }

    if (!areas.length) {
        box.innerHTML = `<div class="card">No parking areas found.</div>`;
        return;
    }

    box.innerHTML = areas.map(area => `
        <article class="card parking-admin-area" data-search="${`${area.name} ${area.address}`.toLowerCase()}">
            ${area.image_url ? `
                <img class="parking-area-img" src="${area.image_url}" alt="${area.name}">
            ` : `
                <div class="parking-area-img parking-area-placeholder">
                    No Image
                </div>
            `}

            <span class="badge blue">Area #${area.id}</span>

            <h3>${area.name}</h3>

            <p class="muted">${area.address}</p>

            <p>
                Total: ${area.total_slots}<br>
                Available: ${area.available_slots || 0}<br>
                Occupied: ${area.occupied_slots || 0}<br>
                Reserved: ${area.reserved_slots || 0}<br>
                EV: ${area.ev_slots || 0}
            </p>

            <p>
                Rate: <b>₹${Number(area.hourly_rate || 0).toFixed(2)}/hr</b><br>
                Security: ${area.security_level || "N/A"}
            </p>

            <div class="area-actions">
                <button class="btn-soft" type="button" onclick="filterByArea(${area.id})">
                    View Slots
                </button>

                <button class="btn-soft danger" type="button" onclick="deleteArea(${area.id})">
                    Delete
                </button>
            </div>
        </article>
    `).join("");
}

function slotColor(status) {
    if (status === "available") return "available";
    if (status === "occupied") return "occupied";
    if (status === "reserved") return "reserved";
    return "maintenance";
}

function renderSlots() {
    const box = document.getElementById("slotList");
    const query = document.getElementById("parkingSearch")?.value.toLowerCase().trim() || "";
    const areaFilter = document.getElementById("areaFilter")?.value || "";

    if (!box) return;

    let slots = allSlots;

    if (areaFilter) {
        slots = slots.filter(slot => String(slot.parking_area) === String(areaFilter));
    }

    if (query) {
        slots = slots.filter(slot => {
            const text = `
                ${slot.slot_number || ""}
                ${slot.parking_area_name || ""}
                ${slot.status || ""}
                ${slot.slot_type || ""}
                ${slot.floor || ""}
            `.toLowerCase();

            return text.includes(query);
        });
    }

    if (!slots.length) {
        box.innerHTML = `<div class="card">No slots found.</div>`;
        return;
    }

    box.innerHTML = slots.map(slot => `
        <article class="slot-card ${slotColor(slot.status)}">
            <strong>${slot.slot_number}</strong>

            <span>${slot.has_ev_charger ? "⚡ EV" : slot.slot_type}</span>

            <small>
                ${slot.parking_area_name}<br>
                Status: ${slot.status}<br>
                Floor: ${slot.floor}<br>
                Charger: ${slot.charger_status}
            </small>

            <select onchange="changeSlotStatus(${slot.id}, this.value)">
                <option value="available" ${slot.status === "available" ? "selected" : ""}>Available</option>
                <option value="reserved" ${slot.status === "reserved" ? "selected" : ""}>Reserved</option>
                <option value="occupied" ${slot.status === "occupied" ? "selected" : ""}>Occupied</option>
                <option value="maintenance" ${slot.status === "maintenance" ? "selected" : ""}>Maintenance</option>
            </select>

            <button class="btn-soft danger" type="button" onclick="deleteSlot(${slot.id})">
                Delete
            </button>
        </article>
    `).join("");
}

async function loadAreas() {
    allAreas = await apiFetch("/api/parking/admin/areas/");
    fillAreaSelects();
    renderAreas();
}

async function loadSlots() {
    allSlots = await apiFetch("/api/parking/admin/slots/");
    renderSlots();
}

async function loadAll() {
    try {
        await loadAreas();
        await loadSlots();
    } catch (error) {
        toast(error.message);
    }
}

async function addArea(event) {
    event.preventDefault();

    try {
        const formData = new FormData(event.target);

        await apiFormFetch("/api/parking/admin/areas/", formData, {
            method: "POST"
        });

        toast("Parking area added successfully");
        event.target.reset();
        await loadAll();
    } catch (error) {
        toast(error.message);
    }
}

async function addSlot(event) {
    event.preventDefault();

    try {
        const data = formToJSON(event.target);

        if (data.slot_type === "ev") {
            data.has_ev_charger = true;

            if (data.charger_status === "none") {
                data.charger_status = "available";
            }
        }

        await apiFetch("/api/parking/admin/slots/", {
            method: "POST",
            body: JSON.stringify(data)
        });

        toast("Slot added successfully");
        event.target.reset();
        await loadAll();
    } catch (error) {
        toast(error.message);
    }
}

async function generateSlots() {
    const areaId = document.getElementById("generateAreaSelect")?.value;
    const prefix = document.getElementById("slotPrefix")?.value || "A";
    const totalSlots = Number(document.getElementById("generateCount")?.value || 0);
    const evEvery = Number(document.getElementById("evEvery")?.value || 0);

    if (!areaId) {
        toast("Please select a parking area.");
        return;
    }

    if (totalSlots <= 0) {
        toast("Slot count must be greater than 0.");
        return;
    }

    try {
        const data = await apiFetch(`/api/parking/areas/${areaId}/generate-slots/`, {
            method: "POST",
            body: JSON.stringify({
                prefix: prefix,
                total_slots: totalSlots,
                ev_every: evEvery,
                start_number: 1
            })
        });

        toast(data.message || "Slots generated");
        await loadAll();
    } catch (error) {
        toast(error.message);
    }
}

async function changeSlotStatus(slotId, status) {
    try {
        const slot = allSlots.find(item => String(item.id) === String(slotId));

        if (!slot) {
            toast("Slot not found.");
            return;
        }

        await apiFetch(`/api/parking/admin/slots/${slotId}/`, {
            method: "PATCH",
            body: JSON.stringify({
                status: status
            })
        });

        toast("Slot status updated");
        await loadAll();
    } catch (error) {
        toast(error.message);
    }
}

async function deleteSlot(slotId) {
    if (!confirm("Delete this slot?")) return;

    try {
        await apiFetch(`/api/parking/admin/slots/${slotId}/`, {
            method: "DELETE"
        });

        toast("Slot deleted");
        await loadAll();
    } catch (error) {
        toast(error.message);
    }
}

async function deleteArea(areaId) {
    if (!confirm("Delete this parking area and its slots?")) return;

    try {
        await apiFetch(`/api/parking/admin/areas/${areaId}/`, {
            method: "DELETE"
        });

        toast("Parking area deleted");
        await loadAll();
    } catch (error) {
        toast(error.message);
    }
}

function filterByArea(areaId) {
    const filter = document.getElementById("areaFilter");

    if (filter) {
        filter.value = String(areaId);
    }

    renderSlots();

    document.getElementById("slotList")?.scrollIntoView({
        behavior: "smooth"
    });
}

function refreshFilteredView() {
    renderAreas();
    renderSlots();
}

window.filterByArea = filterByArea;
window.deleteArea = deleteArea;
window.deleteSlot = deleteSlot;
window.changeSlotStatus = changeSlotStatus;

document.addEventListener("DOMContentLoaded", () => {
    loadAll();

    document.getElementById("areaForm")?.addEventListener("submit", addArea);
    document.getElementById("slotForm")?.addEventListener("submit", addSlot);
    document.getElementById("generateBtn")?.addEventListener("click", generateSlots);
    document.getElementById("refreshBtn")?.addEventListener("click", loadAll);
    document.getElementById("parkingSearch")?.addEventListener("input", refreshFilteredView);
    document.getElementById("areaFilter")?.addEventListener("change", renderSlots);
});