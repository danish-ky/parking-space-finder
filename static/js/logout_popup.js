let logoutTargetUrl = "/logout/";

function createGlobalLogoutModal() {
    if (document.getElementById("globalLogoutModal")) {
        return;
    }

    const modal = document.createElement("div");
    modal.id = "globalLogoutModal";
    modal.className = "global-logout-modal";

    modal.innerHTML = `
        <div class="global-logout-box">
            <div class="global-logout-icon">🚪</div>

            <h3>Confirm Logout</h3>

            <p>
                Are you sure you want to logout from
                <strong>PARK-IQ AI</strong>?
            </p>

            <div class="global-logout-actions">
                <button type="button" class="logout-cancel-btn" id="cancelLogoutBtn">
                    Cancel
                </button>

                <a href="/logout/" class="logout-confirm-btn" id="confirmLogoutBtn">
                    Yes, Logout
                </a>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    document.getElementById("cancelLogoutBtn")?.addEventListener("click", closeLogoutPopup);

    modal.addEventListener("click", function (event) {
        if (event.target === modal) {
            closeLogoutPopup();
        }
    });
}

function openLogoutPopup(event, url = "/logout/") {
    if (event) {
        event.preventDefault();
    }

    logoutTargetUrl = url || "/logout/";

    createGlobalLogoutModal();

    const confirmBtn = document.getElementById("confirmLogoutBtn");
    const modal = document.getElementById("globalLogoutModal");

    if (confirmBtn) {
        confirmBtn.href = logoutTargetUrl;
    }

    if (modal) {
        modal.style.display = "flex";
    }
}

function closeLogoutPopup() {
    const modal = document.getElementById("globalLogoutModal");

    if (modal) {
        modal.style.display = "none";
    }
}

/* This supports old onclick="confirmLogout(...)" links also */
window.confirmLogout = function (event) {
    const link = event?.currentTarget;
    const url = link?.href || "/logout/";
    openLogoutPopup(event, url);
};

document.addEventListener("DOMContentLoaded", function () {
    createGlobalLogoutModal();

    document.querySelectorAll('a[href*="/logout"]').forEach(function (link) {
        link.addEventListener("click", function (event) {
            openLogoutPopup(event, link.href);
        });
    });

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
            closeLogoutPopup();
        }
    });
});