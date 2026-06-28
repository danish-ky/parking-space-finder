let allSlots = [];
let allVehicles = [];
let selectedSlot = null;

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


function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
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

function getArea() {
    return new URLSearchParams(window.location.search).get("area");
}

function getRate(slot) {
    return Number(slot.dynamic_hourly_rate || slot.hourly_rate || 0);
}

function updateStats(slots) {
    const counts = {
        available: 0,
        reserved: 0,
        occupied: 0
    };

    slots.forEach(slot => {
        const status = (slot.status || "available").toLowerCase();

        if (counts[status] !== undefined) {
            counts[status]++;
        }
    });

    setText("totalSlots", slots.length);
    setText("availableSlots", counts.available);
    setText("reservedSlots", counts.reserved);
    setText("occupiedSlots", counts.occupied);
}

function renderSlots(slots) {
    const grid = document.getElementById("slotGrid");

    if (!grid) {
        return;
    }

    if (!slots.length) {
        grid.innerHTML = `<div class="card">No slots found.</div>`;
        return;
    }

    grid.innerHTML = slots.map(slot => {
        const status = (slot.status || "available").toLowerCase();
        const slotType = slot.slot_type || "standard";
        const imageUrl = slot.parking_area_image_url || "";

        return `
            <article 
                class="slot-card flip-card ${status}" 
                data-id="${slot.id}" 
                data-search="${`${slot.slot_number} ${slot.parking_area_name} ${status} ${slotType}`.toLowerCase()}"
            >
                <div class="flip-card-inner">

                    <div class="flip-card-front">
                        ${
                            imageUrl
                                ? `<img src="${imageUrl}" alt="${slot.parking_area_name}">`
                                : `<div class="slot-no-image">PARK-IQ</div>`
                        }

                        <div class="front-overlay">
                            <span>${slot.has_ev_charger ? "⚡ EV Slot" : "Parking Slot"}</span>
                            <h3>${slot.slot_number}</h3>
                        </div>
                    </div>

                    <div class="flip-card-back ${status}">
                        <div class="back-status">
                            ${status}
                        </div>

                        <h2>${slot.slot_number}</h2>

                        <div class="back-main-info">
                            <p>
                                <span>Parking</span>
                                <strong>${slot.parking_area_name || "Parking Area"}</strong>
                            </p>

                            <p>
                                <span>Type</span>
                                <strong>${slot.has_ev_charger ? "EV Charging" : slotType}</strong>
                            </p>

                            <p>
                                <span>Rate</span>
                                <strong>₹${slot.hourly_rate}/hr</strong>
                            </p>
                        </div>

                        <div class="flip-action">
                            ${
                                status === "available"
                                    ? "Click to Reserve"
                                    : `Slot is ${status}`
                            }
                        </div>
                    </div>

                </div>
            </article>
        `;
    }).join("");

    document.querySelectorAll(".slot-card").forEach(card => {
        card.addEventListener("click", () => {
            const slot = allSlots.find(item => String(item.id) === String(card.dataset.id));
            openModal(slot);
        });
    });
}
async function loadSlots(showLoading = true) {
    const grid = document.getElementById("slotGrid");

    try {
        if (grid && showLoading) {
            grid.innerHTML = `<div class="card">Loading slots...</div>`;
        }

        let url = "/api/parking/slots/";
        const area = getArea();

        if (area) {
            url += `?area=${area}`;
        }

        allSlots = await apiFetch(url);
        filterSlots();

    } catch (error) {
        if (grid) {
            grid.innerHTML = `
                <div class="card">
                    <h3>Could not load slots</h3>
                    <p class="muted">${error.message}</p>
                </div>
            `;
        }

        toast(error.message);
    }
}

async function loadVehicles() {
    const vehicleSelect = document.getElementById("vehicleSelect");

    if (!vehicleSelect) {
        return;
    }

    try {
        allVehicles = await apiFetch("/api/bookings/vehicles/");

        if (!allVehicles.length) {
            vehicleSelect.innerHTML = `<option value="">No vehicles found</option>`;
            return;
        }

        vehicleSelect.innerHTML = `
            <option value="">Choose vehicle</option>
            ${allVehicles.map(vehicle => `
                <option value="${vehicle.id}">
                    ${vehicle.vehicle_number} - ${vehicle.vehicle_type}${vehicle.brand ? " - " + vehicle.brand : ""}
                </option>
            `).join("")}
        `;
    } catch (error) {
        vehicleSelect.innerHTML = `<option value="">Could not load vehicles</option>`;
        toast(error.message);
    }
}

function filterSlots() {
    const searchInput = document.getElementById("slotSearch");
    const statusFilter = document.getElementById("statusFilter");

    const query = searchInput ? searchInput.value.toLowerCase().trim() : "";
    const status = statusFilter ? statusFilter.value : "";

    let filteredSlots = allSlots;

    if (status) {
        filteredSlots = filteredSlots.filter(slot => {
            return (slot.status || "available").toLowerCase() === status;
        });
    }

    if (query) {
        filteredSlots = filteredSlots.filter(slot => {
            const text = `
                ${slot.slot_number}
                ${slot.parking_area_name || ""}
                ${slot.status || ""}
                ${slot.slot_type || ""}
                ${slot.pricing_label || ""}
            `.toLowerCase();

            return text.includes(query);
        });
    }

    updateStats(filteredSlots);
    renderSlots(filteredSlots);
}

function updateEstimate() {
    if (!selectedSlot) {
        return;
    }

    const hoursInput = document.getElementById("bookingHours");
    const estimateBox = document.getElementById("bookingEstimate");

    if (!estimateBox) {
        return;
    }

    const hours = Number(hoursInput?.value || 1);
    const dynamicRate = getRate(selectedSlot);
    const total = dynamicRate * hours;

    estimateBox.innerHTML = `
        <div class="dynamic-price-box">
            <p><b>Dynamic Rate:</b> ₹${dynamicRate.toFixed(2)}/hour</p>
            <p><b>Hours:</b> ${hours}</p>
            <p><b>Estimated Total:</b> ₹${total.toFixed(2)}</p>
            <small class="muted">${selectedSlot.pricing_label || "Normal Demand"}</small>
        </div>
    `;
}

function openModal(slot) {
    if (!slot) {
        return;
    }

    const status = (slot.status || "available").toLowerCase();

    if (status !== "available") {
        toast(`Slot ${slot.slot_number} is ${status}`);
        return;
    }

    selectedSlot = slot;

    const selectedSlotInfo = document.getElementById("selectedSlotInfo");
    const bookingModal = document.getElementById("bookingModal");

    const baseRate = Number(slot.base_hourly_rate || slot.hourly_rate || 0);
    const dynamicRate = getRate(slot);

    selectedSlotInfo.innerHTML = `
        <p><b>Slot:</b> ${slot.slot_number}</p>
        <p><b>Parking:</b> ${slot.parking_area_name}</p>
        <p><b>Base Rate:</b> ₹${baseRate.toFixed(2)}/hour</p>
        <p><b>Dynamic Rate:</b> ₹${dynamicRate.toFixed(2)}/hour</p>
        <p><b>Pricing:</b> ${slot.pricing_label || "Normal Demand"}</p>
    `;

    loadVehicles();
    updateEstimate();

    bookingModal.style.display = "flex";
}

async function confirmBooking() {
    if (!selectedSlot) {
        toast("Please select a slot first.");
        return;
    }

    const vehicleSelect = document.getElementById("vehicleSelect");
    const selectedVehicleId = vehicleSelect ? vehicleSelect.value : "";

    if (!selectedVehicleId) {
        toast("Please select a vehicle before booking. Add vehicle from Vehicles page.");
        return;
    }

    const hoursInput = document.getElementById("bookingHours");
    const hours = hoursInput ? hoursInput.value || 2 : 2;

    try {
        const data = await apiFetch("/api/bookings/book/", {
            method: "POST",
            body: JSON.stringify({
                slot_id: selectedSlot.id,
                vehicle_id: selectedVehicleId,
                hours: hours
            })
        });

        toast(data.message || "Slot booked successfully.");

        document.getElementById("bookingModal").style.display = "none";

        setTimeout(() => {
            window.location.href = data.payment_url || "/bookings/";
        }, 700);
    } catch (error) {
        toast(error.message);
    }
}

document.addEventListener("DOMContentLoaded", () => {
    loadSlots(true);
    loadVehicles();

    document.getElementById("slotSearch")?.addEventListener("input", filterSlots);
    document.getElementById("statusFilter")?.addEventListener("change", filterSlots);

    document.getElementById("refreshBtn")?.addEventListener("click", () => {
        loadSlots(true);
    });

    document.getElementById("bookingHours")?.addEventListener("input", updateEstimate);

    document.getElementById("closeModal")?.addEventListener("click", () => {
        document.getElementById("bookingModal").style.display = "none";
    });

    document.getElementById("confirmBookingBtn")?.addEventListener("click", confirmBooking);

    window.addEventListener("click", event => {
        const modal = document.getElementById("bookingModal");

        if (event.target === modal) {
            modal.style.display = "none";
        }
    });

    setInterval(() => {
        loadSlots(false);
    }, 30000);
});