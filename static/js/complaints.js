let allComplaints = [];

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

function statusBadge(status) {
    if (status === "resolved") return "green";
    if (status === "rejected") return "red";
    if (status === "in_review") return "blue";
    return "amber";
}

function renderComplaints(list) {
    const box = document.getElementById("complaintList");

    if (!box) return;

    if (!list.length) {
        box.innerHTML = `
            <div class="card">
                <h3>No complaints submitted</h3>
                <p class="muted">Your complaint history will appear here.</p>
            </div>
        `;
        return;
    }

    box.innerHTML = list.map(item => `
        <article class="complaint-item">
            <div class="complaint-head">
                <h3>#${item.id} - ${item.title}</h3>
                <span class="badge ${statusBadge(item.status)}">${item.status}</span>
            </div>

            <p class="muted">${item.description}</p>

            <small class="muted">
                Type: ${item.complaint_type} • Created: ${new Date(item.created_at).toLocaleString()}
            </small>

            ${
                item.admin_response
                    ? `<div class="admin-response"><strong>Admin Response:</strong><br>${item.admin_response}</div>`
                    : ""
            }
        </article>
    `).join("");
}

async function loadComplaints() {
    try {
        allComplaints = await apiFetch("/api/bookings/complaints/");
        renderComplaints(allComplaints);
    } catch (error) {
        toast(error.message);
    }
}

async function submitComplaint(event) {
    event.preventDefault();

    const form = event.target;
    const data = Object.fromEntries(new FormData(form).entries());

    try {
        await apiFetch("/api/bookings/complaints/", {
            method: "POST",
            body: JSON.stringify(data)
        });

        toast("Complaint submitted successfully.");
        form.reset();
        await loadComplaints();
    } catch (error) {
        toast(error.message);
    }
}

document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("complaintForm")?.addEventListener("submit", submitComplaint);
    loadComplaints();
});