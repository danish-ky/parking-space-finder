let adminComplaints = [];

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

function badge(status) {
    if (status === "resolved") return "green";
    if (status === "rejected") return "red";
    if (status === "in_review") return "blue";
    return "amber";
}

function renderAdminComplaints(list) {
    const box = document.getElementById("adminComplaintList");

    if (!box) return;

    if (!list.length) {
        box.innerHTML = `
            <div class="card">
                <h3>No complaints found</h3>
                <p class="muted">User complaints will appear here.</p>
            </div>
        `;
        return;
    }

    box.innerHTML = list.map(item => `
        <article class="complaint-item">
            <div class="complaint-head">
                <h3>#${item.id} - ${item.title}</h3>
                <span class="badge ${badge(item.status)}">${item.status}</span>
            </div>

            <p class="muted">${item.description}</p>

            <small class="muted">
                User: ${item.user_name} • Type: ${item.complaint_type} • Created: ${new Date(item.created_at).toLocaleString()}
            </small>

            <div class="complaint-admin-tools">
                <select id="status_${item.id}">
                    <option value="pending" ${item.status === "pending" ? "selected" : ""}>Pending</option>
                    <option value="in_review" ${item.status === "in_review" ? "selected" : ""}>In Review</option>
                    <option value="resolved" ${item.status === "resolved" ? "selected" : ""}>Resolved</option>
                    <option value="rejected" ${item.status === "rejected" ? "selected" : ""}>Rejected</option>
                </select>

                <textarea id="response_${item.id}" rows="3" placeholder="Admin response...">${item.admin_response || ""}</textarea>

                <button class="btn-main" type="button" onclick="updateComplaint(${item.id})">
                    Update Status
                </button>
            </div>
        </article>
    `).join("");
}

async function loadAdminComplaints() {
    try {
        adminComplaints = await apiFetch("/api/bookings/admin-complaints/");
        renderAdminComplaints(adminComplaints);
    } catch (error) {
        toast(error.message);
    }
}

async function updateComplaint(id) {
    const status = document.getElementById(`status_${id}`).value;
    const admin_response = document.getElementById(`response_${id}`).value;

    try {
        const data = await apiFetch(`/api/bookings/admin-complaints/${id}/status/`, {
            method: "POST",
            body: JSON.stringify({
                status,
                admin_response
            })
        });

        toast(data.message || "Complaint updated");
        await loadAdminComplaints();
    } catch (error) {
        toast(error.message);
    }
}

window.updateComplaint = updateComplaint;

document.addEventListener("DOMContentLoaded", () => {
    loadAdminComplaints();
});