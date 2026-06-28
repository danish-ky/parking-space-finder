let detectionCount = 0;
let deviceStream = null;

const plates = [
    "KL-58-BK-1122",
    "KL-11-CA-9048",
    "KL-10-AM-6671",
    "KL-57-DQ-2309",
    "KL-07-BR-8821",
    "TN-38-AX-1902"
];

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

function randomNumber(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomPlate() {
    return plates[randomNumber(0, plates.length - 1)];
}

function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

function updateClock() {
    const now = new Date();

    setText("cameraTime", now.toLocaleTimeString());
}

function addEvent(title, message, type = "info") {
    const feed = document.getElementById("cameraEvents");

    if (!feed) {
        return;
    }

    const item = document.createElement("div");
    item.className = `event-item camera-event-${type}`;

    item.innerHTML = `
        <div>
            <strong>${title}</strong>
            <span>${message}</span>
        </div>
        <small>${new Date().toLocaleTimeString()}</small>
    `;

    feed.prepend(item);

    const items = feed.querySelectorAll(".event-item");

    if (items.length > 10) {
        items[items.length - 1].remove();
    }
}

function setCameraStatus(status, label) {
    const badge = document.getElementById("cameraLiveStatus");

    if (!badge) {
        return;
    }

    badge.classList.remove("scanning", "alert", "live");

    if (status) {
        badge.classList.add(status);
    }

    badge.textContent = label;
}

function moveDetectionBoxes() {
    const vehicleOne = document.getElementById("vehicleBoxOne");
    const vehicleTwo = document.getElementById("vehicleBoxTwo");
    const plateBox = document.getElementById("plateBox");

    if (vehicleOne) {
        vehicleOne.style.left = `${randomNumber(18, 45)}%`;
        vehicleOne.style.top = `${randomNumber(38, 58)}%`;
    }

    if (vehicleTwo) {
        vehicleTwo.style.left = `${randomNumber(56, 76)}%`;
        vehicleTwo.style.top = `${randomNumber(42, 64)}%`;
    }

    if (plateBox) {
        plateBox.style.left = `${randomNumber(38, 62)}%`;
        plateBox.style.top = `${randomNumber(66, 78)}%`;
    }
}

function updateSlotVisuals(occupied) {
    const slotA = document.querySelector(".slot-a");
    const slotB = document.querySelector(".slot-b");
    const slotC = document.querySelector(".slot-c");

    [slotA, slotB, slotC].forEach(slot => {
        if (!slot) {
            return;
        }

        slot.classList.remove("occupied", "alert");
        const small = slot.querySelector("small");

        if (small) {
            small.textContent = "Free";
        }
    });

    if (occupied >= 1 && slotB) {
        slotB.classList.add("occupied");
        slotB.querySelector("small").textContent = "Busy";
    }

    if (occupied >= 2 && slotA) {
        slotA.classList.add("occupied");
        slotA.querySelector("small").textContent = "Busy";
    }

    if (occupied >= 3 && slotC) {
        slotC.classList.add("occupied");
        slotC.querySelector("small").textContent = "Busy";
    }
}

function getModeBasedDetection() {
    const mode = document.getElementById("cameraMode")?.value || "normal";

    if (mode === "peak") {
        return {
            vehicles: randomNumber(5, 11),
            occupied: randomNumber(3, 7),
            empty: randomNumber(2, 8),
            alertChance: 0.45,
            health: randomNumber(94, 99)
        };
    }

    if (mode === "security") {
        return {
            vehicles: randomNumber(2, 8),
            occupied: randomNumber(2, 6),
            empty: randomNumber(3, 10),
            alertChance: 0.72,
            health: randomNumber(95, 100)
        };
    }

    if (mode === "night") {
        return {
            vehicles: randomNumber(1, 6),
            occupied: randomNumber(1, 5),
            empty: randomNumber(5, 13),
            alertChance: 0.55,
            health: randomNumber(90, 97)
        };
    }

    return {
        vehicles: randomNumber(2, 8),
        occupied: randomNumber(1, 5),
        empty: randomNumber(3, 12),
        alertChance: 0.40,
        health: randomNumber(95, 100)
    };
}

function runDetection() {
    detectionCount += 1;

    const feed = document.getElementById("cameraFeed");
    const mode = getModeBasedDetection();

    const vehicles = mode.vehicles;
    const occupied = mode.occupied;
    const empty = mode.empty;
    const alerts = Math.random() < mode.alertChance ? randomNumber(1, 2) : 0;

    const confidence = randomNumber(84, 99);
    const vehicleOneConfidence = randomNumber(88, 99);
    const vehicleTwoConfidence = randomNumber(68, 94);
    const plate = randomPlate();

    setText("vehicleDetected", vehicles);
    setText("emptySlots", empty);
    setText("cameraOccupied", occupied);
    setText("securityAlerts", alerts);
    setText("confidenceValue", `${confidence}%`);
    setText("vehicleOneConfidence", `${vehicleOneConfidence}%`);
    setText("vehicleTwoConfidence", `${vehicleTwoConfidence}%`);
    setText("lastPlateScan", plate);
    setText("cameraHealth", `${mode.health}%`);
    setText("plateBox", plate);

    const confidenceBar = document.getElementById("confidenceBar");

    if (confidenceBar) {
        confidenceBar.style.width = `${confidence}%`;
    }

    if (feed) {
        feed.classList.add("detecting");
    }

    setCameraStatus("scanning", "● Scanning");
    setText("aiEngineStatus", "Scanning");
    setText("scanStatusText", "AI model scanning camera feed...");

    moveDetectionBoxes();
    updateSlotVisuals(Math.min(occupied, 3));

    setTimeout(() => {
        if (feed) {
            feed.classList.remove("detecting");
        }

        if (alerts > 0) {
            setCameraStatus("alert", "● Alert");
            setText("aiEngineStatus", "Alert Found");
            setText("scanStatusText", "Possible unauthorized vehicle detected");
        } else {
            setCameraStatus("live", "● Live");
            setText("aiEngineStatus", "Ready");
            setText("scanStatusText", "Detection completed successfully");
        }
    }, 1200);

    addEvent(
        "Vehicle detection completed",
        `${vehicles} vehicles detected, ${empty} empty slots identified. Confidence ${confidence}%.`,
        "success"
    );

    addEvent(
        "Number plate recognized",
        `Latest ANPR scan identified vehicle ${plate}.`,
        "info"
    );

    if (alerts > 0) {
        addEvent(
            "Security alert detected",
            `${alerts} possible illegal parking or unauthorized vehicle event detected.`,
            "danger"
        );
    }

    toast("AI detection completed.");
}

function refreshFeed() {
    setText("vehicleDetected", "0");
    setText("emptySlots", "0");
    setText("cameraOccupied", "0");
    setText("securityAlerts", "0");
    setText("confidenceValue", "0%");
    setText("aiEngineStatus", "Ready");
    setText("scanStatusText", "System ready for detection");
    setText("lastPlateScan", "N/A");
    setText("cameraHealth", "98%");

    const confidenceBar = document.getElementById("confidenceBar");

    if (confidenceBar) {
        confidenceBar.style.width = "0%";
    }

    const feed = document.getElementById("cameraFeed");

    if (feed) {
        feed.classList.remove("detecting", "device-camera-active");
    }

    updateSlotVisuals(1);
    setCameraStatus("live", "● Live");

    addEvent("Camera feed refreshed", "Live camera monitoring data refreshed.", "info");
    toast("Camera feed refreshed.");
}

async function startDeviceCamera() {
    const video = document.getElementById("deviceCameraVideo");
    const feed = document.getElementById("cameraFeed");

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        toast("Device camera is not supported in this browser.");
        return;
    }

    try {
        deviceStream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false
        });

        if (video) {
            video.srcObject = deviceStream;
        }

        if (feed) {
            feed.classList.add("device-camera-active");
        }

        addEvent("Device camera connected", "Browser camera preview started successfully.", "success");
        toast("Device camera started.");
    } catch (error) {
        addEvent("Device camera blocked", "Camera permission denied or unavailable.", "danger");
        toast("Camera permission denied or unavailable.");
    }
}

function stopDeviceCamera() {
    if (deviceStream) {
        deviceStream.getTracks().forEach(track => track.stop());
        deviceStream = null;
    }

    const video = document.getElementById("deviceCameraVideo");
    const feed = document.getElementById("cameraFeed");

    if (video) {
        video.srcObject = null;
    }

    if (feed) {
        feed.classList.remove("device-camera-active");
    }

    addEvent("Device camera stopped", "Browser camera preview stopped.", "info");
    toast("Device camera stopped.");
}

document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("runDetectionBtn")?.addEventListener("click", runDetection);
    document.getElementById("refreshCameraBtn")?.addEventListener("click", refreshFeed);
    document.getElementById("deviceCameraBtn")?.addEventListener("click", startDeviceCamera);
    document.getElementById("stopCameraBtn")?.addEventListener("click", stopDeviceCamera);

    updateClock();
    setInterval(updateClock, 1000);

    setTimeout(runDetection, 800);
    setInterval(runDetection, 15000);
});