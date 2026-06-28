let googleMap = null;
let infoWindow = null;
let allAreas = [];
let mapMarkers = [];

let userLocation = null;
let nearestMode = false;
let userMarker = null;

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
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

function getAreaStatus(area) {
    const total = Number(area.total_slots || 0);
    const available = Number(area.available_slots || 0);
    const evSlots = Number(area.ev_slots || 0);

    const percentage = total ? (available / total) * 100 : 0;

    if (evSlots > 0 && percentage > 20) {
        return {
            key: "ev",
            label: "EV Available",
            color: "#42e8ff"
        };
    }

    if (percentage > 50) {
        return {
            key: "available",
            label: "Available",
            color: "#10ffb0"
        };
    }

    if (percentage > 20) {
        return {
            key: "high_demand",
            label: "High Demand",
            color: "#ffd166"
        };
    }

    return {
        key: "almost_full",
        label: "Almost Full",
        color: "#ff4d6a"
    };
}

function markerIcon(color, text = "P") {
    const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="70" height="84" viewBox="0 0 70 84">
            <defs>
                <filter id="shadow" x="-50%" y="-50%" width="200%" height="200%">
                    <feDropShadow dx="0" dy="8" stdDeviation="6" flood-color="${color}" flood-opacity="0.45"/>
                </filter>
            </defs>

            <path filter="url(#shadow)" d="M35 2C18 2 5 15 5 32c0 22 30 50 30 50s30-28 30-50C65 15 52 2 35 2z"
                fill="${color}" stroke="rgba(255,255,255,0.85)" stroke-width="3"/>

            <circle cx="35" cy="32" r="20" fill="rgba(3,7,18,0.28)"/>

            <text x="35" y="39" text-anchor="middle"
                font-size="18" font-family="Arial, sans-serif"
                font-weight="900" fill="#06111f">${text}</text>
        </svg>
    `;

    return {
        url: "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg),
        scaledSize: new google.maps.Size(50, 60),
        anchor: new google.maps.Point(25, 60)
    };
}

function clearMarkers() {
    mapMarkers.forEach(marker => marker.setMap(null));
    mapMarkers = [];
}

function directionsUrl(area) {
    return `https://www.google.com/maps/dir/?api=1&destination=${area.latitude},${area.longitude}`;
}

function areaInfoHTML(area) {
    const status = getAreaStatus(area);
    const distance = getAreaDistance(area);

    return `
        <div class="map-info-window">
            ${
                area.image_url
                    ? `<img src="${area.image_url}" alt="${area.name}">`
                    : ""
            }

            <span style="background:${status.color};">
                ${status.label}
            </span>

            <h3>${area.name}</h3>

            <p>${area.address}</p>

            ${
                distance !== null
                    ? `<p><b>📍 ${distance.toFixed(2)} km away</b></p>`
                    : ""
            }

            <div class="map-info-grid">
                <div><b>${area.available_slots || 0}</b><small>Available</small></div>
                <div><b>${area.total_slots || 0}</b><small>Total</small></div>
                <div><b>${area.ev_slots || 0}</b><small>EV</small></div>
                <div><b>₹${area.hourly_rate}</b><small>Per Hour</small></div>
            </div>

            <div class="map-info-actions">
                <a href="/parking/?area=${area.id}">
                    Open Slots
                </a>

                <a target="_blank" href="${directionsUrl(area)}">
                    Directions
                </a>
            </div>
        </div>
    `;
}

function getFilteredAreas() {
    const search = document.getElementById("mapSearch")?.value.toLowerCase().trim() || "";
    const filter = document.getElementById("mapFilter")?.value || "";

    return allAreas.filter(area => {
        const status = getAreaStatus(area);

        const text = `
            ${area.name || ""}
            ${area.address || ""}
            ${area.security_level || ""}
        `.toLowerCase();

        if (search && !text.includes(search)) {
            return false;
        }

        if (filter === "ev") {
            return Number(area.ev_slots || 0) > 0;
        }

        if (filter && status.key !== filter) {
            return false;
        }

        return true;
    });
}

function calculateDistanceKm(lat1, lon1, lat2, lon2) {
    const earthRadiusKm = 6371;

    const dLat = (Number(lat2) - Number(lat1)) * Math.PI / 180;
    const dLon = (Number(lon2) - Number(lon1)) * Math.PI / 180;

    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(Number(lat1) * Math.PI / 180) *
        Math.cos(Number(lat2) * Math.PI / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return earthRadiusKm * c;
}

function getAreaDistance(area) {
    if (!userLocation || !area.latitude || !area.longitude) {
        return null;
    }

    return calculateDistanceKm(
        userLocation.lat,
        userLocation.lng,
        area.latitude,
        area.longitude
    );
}

function sortAreasByNearest(areas) {
    if (!nearestMode || !userLocation) {
        return areas;
    }

    return [...areas].sort((a, b) => {
        const distanceA = getAreaDistance(a);
        const distanceB = getAreaDistance(b);

        if (distanceA === null) return 1;
        if (distanceB === null) return -1;

        return distanceA - distanceB;
    });
}

function renderMarkers() {
    if (!googleMap) {
        return;
    }

    clearMarkers();

    const filteredAreas = sortAreasByNearest(getFilteredAreas());
    const bounds = new google.maps.LatLngBounds();
    let hasValidMarker = false;

    if (userLocation) {
        bounds.extend(userLocation);
    }

    filteredAreas.forEach(area => {
        const lat = Number(area.latitude);
        const lng = Number(area.longitude);

        if (!lat || !lng) {
            return;
        }

        const status = getAreaStatus(area);

        const marker = new google.maps.Marker({
            position: { lat, lng },
            map: googleMap,
            title: area.name,
            icon: markerIcon(status.color, Number(area.ev_slots || 0) > 0 ? "EV" : "P")
        });

        marker.addListener("click", () => {
            infoWindow.setContent(areaInfoHTML(area));
            infoWindow.open(googleMap, marker);
        });

        mapMarkers.push(marker);
        bounds.extend({ lat, lng });
        hasValidMarker = true;
    });

    if (hasValidMarker) {
        googleMap.fitBounds(bounds);

        if (filteredAreas.length === 1) {
            googleMap.setZoom(15);
        }
    }
}

function renderAreaCards() {
    const box = document.getElementById("mapAreaList");

    if (!box) {
        return;
    }

    const areas = sortAreasByNearest(getFilteredAreas());

    if (!areas.length) {
        box.innerHTML = `
            <div class="card">
                No parking areas found.
            </div>
        `;
        return;
    }

    function createCard(area) {
        const available = Number(area.available_slots || 0);
        const total = Number(area.total_slots || 0);
        const evSlots = Number(area.ev_slots || 0);
        const imageUrl = area.image_url || "";
        const status = getAreaStatus(area);
        const distance = getAreaDistance(area);

        return `
            <article class="smart-slide-card" onclick="focusArea(${area.id})">
                <div class="smart-slide-image">
                    ${
                        imageUrl
                            ? `<img src="${imageUrl}" alt="${area.name}">`
                            : `<div class="smart-slide-placeholder">PARK-IQ</div>`
                    }

                    <div class="smart-slide-shine"></div>

                    <span class="smart-floating-badge" style="border-color:${status.color}; color:${status.color};">
                        ${status.label}
                    </span>
                </div>

                <div class="smart-slide-content">
                    <h3>${area.name}</h3>

                    <p class="smart-slide-address">
                        ${area.address}
                    </p>

                    ${
                        distance !== null
                            ? `
                                <p class="nearest-distance">
                                    📍 ${distance.toFixed(2)} km away
                                </p>
                            `
                            : ""
                    }

                    <div class="smart-slide-stats">
                        <div>
                            <strong>${available}/${total}</strong>
                            <span>Available</span>
                        </div>

                        <div>
                            <strong>${evSlots}</strong>
                            <span>EV Slots</span>
                        </div>
                    </div>

                    <p class="smart-slide-price">
                        ₹${Number(area.hourly_rate || 0).toFixed(2)}/hr
                        <span>•</span>
                        ${area.security_level || "CCTV + QR Access"}
                    </p>

                    <div class="smart-slide-actions">
                        <a href="/parking/?area=${area.id}" class="btn-main" onclick="event.stopPropagation()">
                            Open Slots
                        </a>

                        <a 
                            href="${directionsUrl(area)}" 
                            target="_blank" 
                            class="btn-soft"
                            onclick="event.stopPropagation()"
                        >
                            Directions
                        </a>
                    </div>
                </div>
            </article>
        `;
    }

    const repeatedAreas = [...areas, ...areas, ...areas, ...areas];

    const rowOneCards = repeatedAreas.map(createCard).join("");
    const rowTwoCards = [...repeatedAreas].reverse().map(createCard).join("");

    let rowThreeCards = "";

    if (areas.length >= 3) {
        const mixedAreas = [...areas.slice(1), areas[0], ...areas, ...areas];
        rowThreeCards = mixedAreas.map(createCard).join("");
    }

    box.innerHTML = `
        <div class="smart-slider-section">

            <div class="smart-slider-row">
                <div class="smart-slider-track smart-slider-left">
                    ${rowOneCards}
                </div>
            </div>

            <div class="smart-slider-row">
                <div class="smart-slider-track smart-slider-right">
                    ${rowTwoCards}
                </div>
            </div>

            ${
                areas.length >= 3
                    ? `
                        <div class="smart-slider-row smart-slider-third">
                            <div class="smart-slider-track smart-slider-left smart-slider-slow">
                                ${rowThreeCards}
                            </div>
                        </div>
                    `
                    : ""
            }

        </div>
    `;
}

function renderNearestParkingResults() {
    const section = document.getElementById("nearestParkingSection");
    const box = document.getElementById("nearestParkingList");

    if (!section || !box) {
        return;
    }

    if (!nearestMode || !userLocation) {
        section.style.display = "none";
        box.innerHTML = "";
        return;
    }

    const nearestAreas = sortAreasByNearest(getFilteredAreas()).slice(0, 6);

    if (!nearestAreas.length) {
        section.style.display = "block";
        box.innerHTML = `
            <div class="card">
                No nearest parking areas found.
            </div>
        `;
        return;
    }

    section.style.display = "block";

    box.innerHTML = nearestAreas.map((area, index) => {
        const distance = getAreaDistance(area);
        const status = getAreaStatus(area);

        return `
            <article class="nearest-parking-card" onclick="bookNearestParking(${area.id})">
                <div class="nearest-rank">
                    #${index + 1}
                </div>

                <div class="nearest-card-body">
                    <div>
                        <span class="smart-floating-badge" style="border-color:${status.color}; color:${status.color};">
                            ${status.label}
                        </span>

                        <h3>${area.name}</h3>

                        <p class="muted">
                            ${area.address || "Address not available"}
                        </p>
                    </div>

                    <div class="nearest-distance-big">
                        📍 ${distance !== null ? distance.toFixed(2) : "0.00"} km
                    </div>

                    <div class="nearest-mini-stats">
                        <span>
                            <b>${area.available_slots || 0}</b>
                            Available
                        </span>

                        <span>
                            <b>${area.total_slots || 0}</b>
                            Total
                        </span>

                        <span>
                            <b>${area.ev_slots || 0}</b>
                            EV
                        </span>

                        <span>
                            <b>₹${Number(area.hourly_rate || 0).toFixed(2)}</b>
                            /hr
                        </span>
                    </div>

                    <div class="nearest-actions">
                        <a 
                            class="btn-main" 
                            href="/parking/?area=${area.id}" 
                            onclick="event.stopPropagation()"
                        >
                            Book Slot
                        </a>

                        <a 
                            class="btn-soft" 
                            href="${directionsUrl(area)}" 
                            target="_blank" 
                            onclick="event.stopPropagation()"
                        >
                            Directions
                        </a>
                    </div>
                </div>
            </article>
        `;
    }).join("");
}

function updateSummary() {
    const areas = getFilteredAreas();

    const totalSlots = areas.reduce((sum, area) => {
        return sum + Number(area.total_slots || 0);
    }, 0);

    const availableSlots = areas.reduce((sum, area) => {
        return sum + Number(area.available_slots || 0);
    }, 0);

    const evSlots = areas.reduce((sum, area) => {
        return sum + Number(area.ev_slots || 0);
    }, 0);

    setText("mapAreas", areas.length);
    setText("mapSlots", totalSlots);
    setText("mapAvailable", availableSlots);
    setText("mapEV", evSlots);
}

function renderAllMapData() {
    renderMarkers();
    renderAreaCards();
    renderNearestParkingResults();
    updateSummary();
}

async function loadMapAreas() {
    try {
        allAreas = await apiFetch("/api/parking/areas/");
        renderAllMapData();
    } catch (error) {
        toast(error.message);
    }
}

function focusArea(areaId) {
    const area = allAreas.find(item => String(item.id) === String(areaId));

    if (!area || !googleMap) {
        return;
    }

    const lat = Number(area.latitude);
    const lng = Number(area.longitude);

    googleMap.panTo({ lat, lng });
    googleMap.setZoom(16);

    const marker = mapMarkers.find(item => item.getTitle() === area.name);

    if (marker) {
        infoWindow.setContent(areaInfoHTML(area));
        infoWindow.open(googleMap, marker);
    }
}

function bookNearestParking(areaId) {
    window.location.href = `/parking/?area=${areaId}`;
}

function findNearestParking() {
    if (!navigator.geolocation) {
        toast("Location is not supported in this browser.");
        return;
    }

    toast("Finding nearest parking areas...");

    navigator.geolocation.getCurrentPosition(
        function (position) {
            userLocation = {
                lat: position.coords.latitude,
                lng: position.coords.longitude
            };

            nearestMode = true;

            if (googleMap) {
                googleMap.setCenter(userLocation);
                googleMap.setZoom(14);

                if (userMarker) {
                    userMarker.setMap(null);
                }

                userMarker = new google.maps.Marker({
                    position: userLocation,
                    map: googleMap,
                    title: "Your Location",
                    icon: {
                        path: google.maps.SymbolPath.CIRCLE,
                        scale: 9,
                        fillColor: "#42e8ff",
                        fillOpacity: 1,
                        strokeColor: "#ffffff",
                        strokeWeight: 3
                    }
                });
            }

            renderAllMapData();
            toast("Nearest parking areas are now shown first.");
        },
        function (error) {
            if (error.code === error.PERMISSION_DENIED) {
                toast("Location permission denied. Please allow location access.");
                return;
            }

            if (error.code === error.TIMEOUT) {
                toast("Location request timed out. Try again.");
                return;
            }

            toast("Unable to get your location.");
        },
        {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
        }
    );
}

function resetNearestParking() {
    nearestMode = false;
    userLocation = null;

    if (userMarker) {
        userMarker.setMap(null);
        userMarker = null;
    }

    renderAllMapData();
    toast("Nearest parking mode cleared.");
}

window.focusArea = focusArea;
window.findNearestParking = findNearestParking;
window.resetNearestParking = resetNearestParking;
window.bookNearestParking = bookNearestParking;

window.initSmartGoogleMap = function () {
    const defaultCenter = {
        lat: 11.2588,
        lng: 75.7804
    };

    googleMap = new google.maps.Map(document.getElementById("googleMap"), {
        center: defaultCenter,
        zoom: 13,
        mapTypeId: "roadmap",
        streetViewControl: false,
        mapTypeControl: true,
        fullscreenControl: true,
        zoomControl: true,
        styles: [
            {
                elementType: "geometry",
                stylers: [{ color: "#0f172a" }]
            },
            {
                elementType: "labels.text.stroke",
                stylers: [{ color: "#0f172a" }]
            },
            {
                elementType: "labels.text.fill",
                stylers: [{ color: "#cbd5e1" }]
            },
            {
                featureType: "road",
                elementType: "geometry",
                stylers: [{ color: "#1e293b" }]
            },
            {
                featureType: "road",
                elementType: "geometry.stroke",
                stylers: [{ color: "#334155" }]
            },
            {
                featureType: "water",
                elementType: "geometry",
                stylers: [{ color: "#082f49" }]
            },
            {
                featureType: "poi",
                elementType: "labels",
                stylers: [{ visibility: "off" }]
            }
        ]
    });

    infoWindow = new google.maps.InfoWindow();

    loadMapAreas();

    document.getElementById("mapSearch")?.addEventListener("input", renderAllMapData);
    document.getElementById("mapFilter")?.addEventListener("change", renderAllMapData);
    document.getElementById("refreshMapBtn")?.addEventListener("click", loadMapAreas);
    document.getElementById("findNearestBtn")?.addEventListener("click", findNearestParking);
    document.getElementById("resetNearestBtn")?.addEventListener("click", resetNearestParking);

    setInterval(loadMapAreas, 15000);
};