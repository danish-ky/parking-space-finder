let parkingAreas = [];
let dashboardStats = {};
let aiPrediction = {};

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

function addMessage(type, text) {
    const chatBox = document.getElementById("chatBox");

    if (!chatBox) {
        return;
    }

    const label = type === "user" ? "You" : "PARK-IQ";
    const className = type === "user" ? "user" : "bot";

    const message = document.createElement("div");
    message.className = `chat-message ${className}`;

    message.innerHTML = `
        <strong>${label}:</strong>
        <p>${text}</p>
    `;

    chatBox.appendChild(message);
    chatBox.scrollTop = chatBox.scrollHeight;
}

async function loadAssistantData() {
    try {
        const results = await Promise.allSettled([
            apiFetch("/api/parking/areas/"),
            apiFetch("/api/dashboard/stats/"),
            apiFetch("/api/dashboard/ai-prediction/")
        ]);

        parkingAreas = results[0].status === "fulfilled" ? results[0].value : [];
        dashboardStats = results[1].status === "fulfilled" ? results[1].value : {};
        aiPrediction = results[2].status === "fulfilled" ? results[2].value : {};
    } catch (error) {
        console.error(error);
    }
}

function bestAvailableArea() {
    if (!parkingAreas.length) {
        return null;
    }

    const sorted = [...parkingAreas].sort((a, b) => {
        return Number(b.available_slots || 0) - Number(a.available_slots || 0);
    });

    return sorted[0];
}

function bestEvArea() {
    const evAreas = parkingAreas.filter(area => Number(area.ev_slots || 0) > 0);

    if (!evAreas.length) {
        return null;
    }

    return evAreas.sort((a, b) => {
        return Number(b.available_slots || 0) - Number(a.available_slots || 0);
    })[0];
}

function cheapestArea() {
    if (!parkingAreas.length) {
        return null;
    }

    return [...parkingAreas].sort((a, b) => {
        return Number(a.hourly_rate || 0) - Number(b.hourly_rate || 0);
    })[0];
}

function areaLink(area) {
    if (!area) {
        return "";
    }

    return `<br><br><a class="map-link" href="/parking/?area=${area.id}">Open slots for ${area.name}</a>`;
}

function answerQuestion(question) {
    const q = question.toLowerCase();

    if (!q.trim()) {
        return "Please type a question. Example: Find available EV parking.";
    }

    if (q.includes("ev") || q.includes("charging") || q.includes("electric")) {
        const area = bestEvArea();

        if (!area) {
            return "I could not find EV charging parking areas right now. Try checking Smart Map later.";
        }

        return `
            Best EV option: <b>${area.name}</b>.<br>
            Available slots: <b>${area.available_slots}/${area.total_slots}</b><br>
            EV slots: <b>${area.ev_slots}</b><br>
            Rate: <b>₹${Number(area.hourly_rate || 0).toFixed(2)}/hr</b>
            ${areaLink(area)}
        `;
    }

    if (q.includes("cheap") || q.includes("price") || q.includes("rate") || q.includes("cost")) {
        const area = cheapestArea();

        if (!area) {
            return "I could not find pricing data right now.";
        }

        return `
            Cheapest parking option: <b>${area.name}</b>.<br>
            Rate: <b>₹${Number(area.hourly_rate || 0).toFixed(2)}/hr</b><br>
            Available slots: <b>${area.available_slots}/${area.total_slots}</b>
            ${areaLink(area)}
        `;
    }

    if (q.includes("available") || q.includes("nearest") || q.includes("parking") || q.includes("slot")) {
        const area = bestAvailableArea();

        if (!area) {
            return "No parking areas are available right now.";
        }

        return `
            Best available parking: <b>${area.name}</b>.<br>
            Address: ${area.address || "Not available"}<br>
            Available slots: <b>${area.available_slots}/${area.total_slots}</b><br>
            Security: ${area.security_level || "CCTV + QR Access"}
            ${areaLink(area)}
        `;
    }

    if (q.includes("demand") || q.includes("prediction") || q.includes("peak") || q.includes("occupancy")) {
        return `
            AI demand prediction:<br>
            Current occupancy: <b>${aiPrediction.current_occupancy || dashboardStats.occupancy_rate || 0}%</b><br>
            Predicted demand: <b>${aiPrediction.predicted_demand || 0}%</b><br>
            Peak hour: <b>${aiPrediction.peak_hour || "6:00 PM"}</b>
        `;
    }

    if (q.includes("navigation") || q.includes("direction") || q.includes("map")) {
        return `
            Navigation unlocks after admin gives access.<br>
            Steps:<br>
            1. Book a parking slot.<br>
            2. Wait for admin to click Give Access.<br>
            3. Open My Bookings.<br>
            4. Click Navigate with Google Maps.
        `;
    }

    if (q.includes("payment") || q.includes("pay") || q.includes("receipt")) {
        return `
            Payment help:<br>
            After booking, open My Bookings and click Pay Now.<br>
            After successful payment, your digital receipt and QR code will be available.
        `;
    }

    if (q.includes("booking") || q.includes("reserve")) {
        return `
            To book a slot:<br>
            1. Open Find Parking.<br>
            2. Select an available slot.<br>
            3. Choose your saved vehicle.<br>
            4. Confirm booking and complete payment.
        `;
    }

    return `
        I can help with available parking, EV parking, cheapest parking, demand prediction,
        navigation, payment, receipt and booking help.
    `;
}

async function askAssistant() {
    const input = document.getElementById("assistantQuestion");
    const question = input ? input.value.trim() : "";

    if (!question) {
        toast("Please type a question.");
        return;
    }

    addMessage("user", question);
    input.value = "";

    await loadAssistantData();

    const answer = answerQuestion(question);

    setTimeout(() => {
        addMessage("bot", answer);
    }, 300);
}

document.addEventListener("DOMContentLoaded", () => {
    loadAssistantData();

    document.getElementById("askBtn")?.addEventListener("click", askAssistant);

    document.getElementById("assistantQuestion")?.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            askAssistant();
        }
    });

    document.querySelectorAll(".quickPrompt").forEach(button => {
        button.addEventListener("click", () => {
            const question = button.dataset.question || "";
            const input = document.getElementById("assistantQuestion");

            if (input) {
                input.value = question;
            }

            askAssistant();
        });
    });
});