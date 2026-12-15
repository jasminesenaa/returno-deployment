/* -------------------- CSRF protection -------------------- */

const originalFetch = window.fetch.bind(window);

window.fetch = async function (url, options = {}) {
    const method = (options.method || "GET").toUpperCase();

    const isMutation = ["POST", "PUT", "PATCH", "DELETE"].includes(method);

    const requestUrl = typeof url === "string"
        ? url
        : url.url;

    const isBackendRequest = requestUrl.startsWith(
        "https://returno-deployment-production.up.railway.app/api/"
    );

    if (isMutation && isBackendRequest) {
        const csrfResponse = await originalFetch(
            "https://returno-deployment-production.up.railway.app/api/csrf",
            {
                method: "GET",
                credentials: "include"
            }
        );

        if (!csrfResponse.ok) {
            throw new Error("Unable to obtain CSRF token.");
        }

        const csrfData = await csrfResponse.json();

        const updatedOptions = {
            ...options,
            credentials: "include",
            headers: new Headers(options.headers || {})
        };

        updatedOptions.headers.set(
            "X-XSRF-TOKEN",
            csrfData.token
        );

        return originalFetch(url, updatedOptions);
    }

    return originalFetch(url, options);
};

/* -------------------- End CSRF protection -------------------- */
/* -------------------- 2. Small helpers -------------------- */

function statusBadge(status) {
  const label = status.charAt(0).toUpperCase() + status.slice(1);
  return `<span class="badge badge-${status}">${label}</span>`;
}

function typeBadge(type) {
  const label = type.charAt(0).toUpperCase() + type.slice(1);
  return `<span class="badge badge-type-${type}">${label}</span>`;
}

function formatDate(isoDate) {
  if (!isoDate) return "—";

  const date = new Date(isoDate);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  const options = {
    year: "numeric",
    month: "short",
    day: "numeric"
  };

  return date.toLocaleDateString("en-US", options);
}

// Reads a value from the current page's URL, e.g. item-details.html?id=3
function getQueryParam(name) {
  const params = new URLSearchParams(window.location.search);
  return params.get(name);
}

// Past-tense wording for admin action messages (e.g. "rejected").
function actionPastTense(action) {
  const words = {
    approve: "approved",
    reject: "rejected",
    delete: "deleted",
    return: "marked as returned"
  };
  return words[action] || action;
}

// Small helper to only run a function if the element exists on this page.
function whenPresent(id, callback) {
  const el = document.getElementById(id);
  if (el) callback(el);
}

/* -------------------- 3. Navigation -------------------- */

function setupMobileNav() {
  const toggle = document.querySelector(".nav-toggle");
  const navbar = document.querySelector(".navbar");
  if (!toggle || !navbar) return;

  toggle.addEventListener("click", () => {
    navbar.classList.toggle("menu-open");
  });
}


async function setupLogout() {
  document.querySelectorAll("[data-logout]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.preventDefault();

      const confirmed = confirm("Are you sure you want to log out?");
      if (!confirmed) return;

      btn.disabled = true;

      try {
        const response = await fetch(
          "https://returno-deployment-production.up.railway.app/api/login/logout",
          {
            method: "POST",
            credentials: "include"
          }
        );

        if (!response.ok) {
          throw new Error("Unable to log out from the server.");
        }

        // Clear saved login information.
        localStorage.removeItem("returnoUserEmail");
        localStorage.removeItem("returnoUserRole");

        // Redirect to the login page.
        const loginPage = window.location.pathname.includes("/admin/")
          ? "../login.html"
          : "login.html";

        window.location.replace(loginPage);

      } catch (error) {
        console.error("Logout error:", error);
        alert("Logout failed. Please check your connection and try again.");
        btn.disabled = false;
      }
    });
  });
}


/* -------------------- 4. Dashboard (student) -------------------- */

async function renderDashboardStats() {
  const email = localStorage.getItem("returnoUserEmail");

  if (!email) return;

  try {
    const [itemsResponse, reportsResponse] = await Promise.all([
        fetch("https://returno-deployment-production.up.railway.app/api/items", {
            credentials: "include"
        }),
        fetch(
            `https://returno-deployment-production.up.railway.app/api/items/my-reports?email=${encodeURIComponent(email)}`,
            {
                credentials: "include"
            }
        )
    ]);

    if (!itemsResponse.ok || !reportsResponse.ok) {
      throw new Error("Unable to load dashboard statistics.");
    }

    const items = await itemsResponse.json();
    const myReports = await reportsResponse.json();

    whenPresent("stat-lost", el => {
      el.textContent = myReports.filter(
        item => item.reportType === "LOST"
      ).length;
    });

    whenPresent("stat-found", el => {
      el.textContent = myReports.filter(
        item => item.reportType === "FOUND"
      ).length;
    });

    const claimsResponse = await fetch(
        `https://returno-deployment-production.up.railway.app/api/claims/my-claims?email=${encodeURIComponent(email)}`,
        {
            credentials: "include"
        }
    );

    if (!claimsResponse.ok) {
      throw new Error("Unable to load claims statistics.");
    }

    const myClaims = await claimsResponse.json();

    whenPresent("stat-claims", el => {
      el.textContent = myClaims.length;
    });

  } catch (error) {
    console.error("Error loading dashboard statistics:", error);
  }
}

async function renderRecentActivity() {
  const container = document.getElementById("recent-activity");
  if (!container) return;

  const email = localStorage.getItem("returnoUserEmail");

  if (!email) {
    container.innerHTML = `
      <tr><td colspan="4">Please log in to view your reports.</td></tr>
    `;
    return;
  }

  container.innerHTML = `
    <tr><td colspan="4">Loading recent activity...</td></tr>
  `;

  try {
    const response = await fetch(
        `https://returno-deployment-production.up.railway.app/api/items/my-reports?email=${encodeURIComponent(email)}`,
        {
            credentials: "include"
        }
    );

    if (!response.ok) {
      throw new Error("Unable to load recent activity.");
    }

    const reports = await response.json();

    if (reports.length === 0) {
      container.innerHTML = `
        <tr><td colspan="4">You haven't submitted any reports yet.</td></tr>
      `;
      return;
    }

    container.innerHTML = reports
      .slice(0, 4)
      .map(report => `
        <tr>
          <td>${report.itemName}</td>
          <td>${typeBadge(report.reportType.toLowerCase())}</td>
          <td>${formatDate(report.itemDate)}</td>
          <td>${statusBadge(report.status.toLowerCase())}</td>
        </tr>
      `)
      .join("");

  } catch (error) {
    console.error("Error loading recent activity:", error);

    container.innerHTML = `
      <tr><td colspan="4">Unable to load recent activity.</td></tr>
    `;
  }
}

/* -------------------- 5. Lost / Found items listing + filters -------------------- */

function renderItemCards(container, items) {
  if (items.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>No items found</h3>
        <p>There are currently no items matching your filters.</p>
      </div>`;
    return;
  }

  container.innerHTML = items
    .map(
      (item) => `
      <div class="item-card">
        ${
          item.photoPath
            ? `<img src="https://returno-deployment-production.up.railway.app/api/items/${item.id}/photo"
                    alt="${item.name}"
                    class="item-card-photo"
                    style="width:100%; height:180px; object-fit:cover;"
                    onerror="this.outerHTML='<div class=&quot;item-card-photo&quot;>📦</div>'">`
            : `<div class="item-card-photo">📦</div>`
        }

        <div class="item-card-body">
          <div class="flex-between">
            <span class="item-card-title">${item.name}</span>
            ${statusBadge(item.status)}
          </div>

          <div class="item-card-meta">
            <span>${item.category || "—"}</span>
            <span>${item.location || "—"}</span>
            <span>${formatDate(item.date)}</span>
          </div>

          <div class="item-card-footer">
            ${typeBadge(item.type)}
            <a class="btn btn-secondary btn-sm"
               href="item-details.html?id=${item.id}">
              View Details
            </a>
          </div>
        </div>
      </div>`
    )
    .join("");
}

// Shared setup for both lost-items.html and found-items.html.
// `fixedType` is "lost" or "found" depending on which page loaded this.

async function setupItemListing(fixedType) {
  const container = document.getElementById("item-grid");
  if (!container) return;

  const searchInput = document.getElementById("search-input");
  const categoryFilter = document.getElementById("category-filter");
  const locationFilter = document.getElementById("location-filter");
  const dateFilter = document.getElementById("date-filter");

  // "Newest first / Oldest first" dropdown, placed above the filter bar.
  getSortOrder(document.querySelector(".filter-bar"), () => applyFilters());
  const sortSelect = document.getElementById("sort-order") || { value: "newest" };

  container.innerHTML = "<p>Loading items...</p>";

  let allItems = [];

  try {
    const response = await fetch("https://returno-deployment-production.up.railway.app/api/items", {
        credentials: "include"
    });

    if (!response.ok) {
      throw new Error("Unable to load items.");
    }

    const data = await response.json();

    allItems = data.map((item) => ({
      id: item.id,
      name: item.itemName,
      category: item.category,
      type: item.reportType.toLowerCase(),
      location: item.location,
      date: item.itemDate,
      createdAt: item.createdAt,
      status: item.status.toLowerCase(),
      photoPath: item.photoPath
    }));

    applyFilters();

  } catch (error) {
    console.error("Error loading items:", error);
    container.innerHTML = `
      <div class="empty-state">
        <h3>Unable to load items</h3>
        <p>Please check your connection and try again.</p>
      </div>`;
  }

  function applyFilters() {
    let results = allItems.filter(
    (item) =>
      item.type === fixedType &&
      item.status === "approved"
    );

    const query = searchInput
      ? searchInput.value.trim().toLowerCase()
      : "";

    if (query) {
      results = results.filter(
        (item) => item.name.toLowerCase().includes(query)
      );
    }

    const category = categoryFilter
      ? categoryFilter.value
      : "all";

    if (category && category !== "all") {
      results = results.filter(
        (item) => item.category === category
      );
    }

    const location = locationFilter
      ? locationFilter.value
      : "all";

    if (location && location !== "all") {
      results = results.filter(
        (item) => item.location === location
      );
    }

    const date = dateFilter
      ? dateFilter.value
      : "";

    if (date) {
      results = results.filter(
        (item) => item.date === date
      );
    }

    results = sortByNewest(
      results, (item) => item.createdAt, (item) => item.id, sortSelect.value
    );

    renderItemCards(container, results);
      }

  [searchInput, categoryFilter, locationFilter, dateFilter]
    .forEach((element) => {
      if (element) {
        element.addEventListener("input", applyFilters);
      }
    });
}

/* -------------------- 6. Item details + claim page -------------------- */

  async function renderItemDetails() {
    const container = document.getElementById("item-detail-container");
    if (!container) return;

    const id = getQueryParam("id");

    if (!id) {
      container.innerHTML = "<p>Item ID is missing.</p>";
      return;
    }

    container.innerHTML = "<p>Loading item details...</p>";

    try {
      const response = await fetch(
          `https://returno-deployment-production.up.railway.app/api/items/${encodeURIComponent(id)}`,
          {
              credentials: "include"
          }
      );

      if (!response.ok) {
        throw new Error("Item not found.");
      }

      const item = await response.json();

      document.title = `${item.itemName} — Returno`;

      const photoHTML = item.photoPath
        ? `<img src="https://returno-deployment-production.up.railway.app/api/items/${item.id}/photo"
                alt="${escapeHtml(item.itemName)}"
                class="detail-photo"
                style="width:100%; max-height:300px; object-fit:contain;"
                onerror="this.outerHTML='<div class=&quot;detail-photo&quot;>📦</div>'">`
        : `<div class="detail-photo">📦</div>`;

      container.innerHTML = `
        ${photoHTML}

        <div class="flex-between" style="margin-bottom:8px;">
          <h1 style="margin:0;">${escapeHtml(item.itemName)}</h1>
          ${statusBadge(String(item.status || "").toLowerCase())}
        </div>

        <p style="margin-bottom:20px;">${typeBadge(item.reportType)}</p>

        <div class="info-list">
          <div class="info-row">
            <span class="label">Category</span>
            <span class="value">${escapeHtml(item.category) || "—"}</span>
          </div>

          <div class="info-row">
            <span class="label">Location</span>
            <span class="value">${escapeHtml(item.location) || "—"}</span>
          </div>

          <div class="info-row">
            <span class="label">Date</span>
            <span class="value">${formatDate(item.itemDate)}</span>
          </div>

          <div class="info-row">
            <span class="label">Description</span>
            <span class="value">${escapeHtml(item.description) || "—"}</span>
          </div>
        </div>

        <p class="hint" style="margin-top:14px;">
          For your safety, the reporter's personal contact details are hidden.
          Verified claims are coordinated through the OSA office.
        </p>

          <div class="form-actions">
    ${
      item.status === "APPROVED" && item.reportType === "FOUND" && !isAdminRole()
        ? `<a class="btn btn-primary" href="claims.html?claim=${encodeURIComponent(item.id)}">
            Claim this item
          </a>`
        : ""
    }

    <a class="btn btn-secondary" href="javascript:history.back()">Back</a>
  </div>
      `;

      // Admins also see who made the report (see the function below).
      if (String(localStorage.getItem("returnoUserRole") || "").toUpperCase() === "ADMIN") {
        renderReporterDetails(item.id, container);
      }

      if (item.reportType === "LOST") {
        renderPossibleMatches(item.id, container);
      }

    } catch (error) {
      console.error("Error loading item:", error);
      container.innerHTML = `
        <p>Unable to load this item. Please try again.</p>
        <a class="btn btn-secondary" href="my-reports.html">Back to My Reports</a>
      `;
    }
  }

// Shows approved found items that look like the student's own lost report.
// The server only answers for the reporter (or an admin); others get nothing.
// True when the saved role says this is an admin account.
// (The server still checks the real role on every request.)
function isAdminRole() {
  return String(localStorage.getItem("returnoUserRole") || "").toUpperCase() === "ADMIN";
}

// Lost Items, Found Items and Item Details are shared with students. When an
// admin opens them, show the admin menu so it still looks like an admin
// account, and keep the admin inside the admin pages.
function useAdminMenuOnSharedPages() {
  const sharedPage =
    document.getElementById("item-detail-container") ||
    document.getElementById("item-grid");

  if (!sharedPage || !isAdminRole()) return;

  const brand = document.querySelector(".navbar .brand");
  if (brand) {
    brand.href = "admin/dashboard.html";
    if (!brand.querySelector(".admin-tag")) {
      brand.insertAdjacentHTML(
        "beforeend",
        ' <span class="muted admin-tag" style="font-weight:500; font-size:13px;">Admin</span>'
      );
    }
  }

  const links = document.querySelector(".navbar .nav-links");
  if (links) {
    links.innerHTML = `
      <li><a href="admin/dashboard.html">Dashboard</a></li>
      <li><a href="admin/reports.html">Reports</a></li>
      <li><a href="admin/claims.html">Claims</a></li>
      <li><a href="admin/items.html">Items</a></li>
      <li><a href="admin/users.html">Users</a></li>`;
  }

  const bell = document.querySelector(".navbar .icon-btn");
  if (bell) bell.href = "admin/notifications.html";

  const profile = document.querySelector(".navbar .nav-user");
  if (profile) profile.href = "admin/profile.html";
}

// Admin only: the full details of the student who made the report.
// Claims are settled at the OSA office and students are contacted by
// their registered email, so admins need these details.
async function renderReporterDetails(itemId, container) {
  try {
    const response = await fetch(
      `https://returno-deployment-production.up.railway.app/api/items/${encodeURIComponent(itemId)}/reporter`,
      { credentials: "include" }
    );

    if (!response.ok) return;

    const person = await response.json();

    const html = `
      <div style="margin:24px 0;">
        <h3 style="margin-bottom:4px;">Reporter details</h3>
        <p class="muted" style="margin-bottom:12px;">Visible to admins only.</p>
        <div class="info-list">
          <div class="info-row">
            <span class="label">Name</span>
            <span class="value">${escapeHtml(person.fullName) || "—"}</span>
          </div>
          <div class="info-row">
            <span class="label">Student ID</span>
            <span class="value">${escapeHtml(person.studentId) || "—"}</span>
          </div>
          <div class="info-row">
            <span class="label">Course</span>
            <span class="value">${escapeHtml(person.course) || "—"}</span>
          </div>
          <div class="info-row">
            <span class="label">Email</span>
            <span class="value">${escapeHtml(person.email) || "—"}</span>
          </div>
        </div>
      </div>
    `;

    // The safety note for students does not apply to admins.
    const hint = container.querySelector("p.hint");
    if (hint) hint.remove();

    const actions = container.querySelector(".form-actions");

    if (actions) {
      actions.insertAdjacentHTML("beforebegin", html);
    } else {
      container.insertAdjacentHTML("beforeend", html);
    }

  } catch (error) {
    console.error("Error loading reporter details:", error);
  }
}

async function renderPossibleMatches(itemId, container) {
  try {
    const response = await fetch(
      `https://returno-deployment-production.up.railway.app/api/items/${encodeURIComponent(itemId)}/matches`,
      { credentials: "include" }
    );

    if (!response.ok) return;

    const matches = await response.json();

    if (!Array.isArray(matches) || matches.length === 0) return;

    const html = `
      <div style="margin:24px 0;">
        <h3 style="margin-bottom:4px;">Possible matches</h3>
        <p class="muted" style="margin-bottom:12px;">
          These found items look similar to this lost report.
        </p>
        ${matches.map(m => `
          <a class="btn btn-secondary"
             style="display:block; margin-bottom:8px; text-align:left;"
             href="item-details.html?id=${encodeURIComponent(m.id)}">
            ${escapeHtml(m.itemName)} — found at ${escapeHtml(m.location)}
            (${Number(m.score)}% match)
          </a>
        `).join("")}
      </div>
    `;

    const actions = container.querySelector(".form-actions");

    if (actions) {
      actions.insertAdjacentHTML("beforebegin", html);
    } else {
      container.insertAdjacentHTML("beforeend", html);
    }

  } catch (error) {
    console.error("Error loading possible matches:", error);
  }
}

async function prefillClaimTarget() {
  const claimId = getQueryParam("claim");
  const banner = document.getElementById("claim-target-banner");
  const itemInput = document.getElementById("claim-item");

  if (!claimId || !banner || !itemInput) return;

  try {
    const response = await fetch(
        `https://returno-deployment-production.up.railway.app/api/items/${encodeURIComponent(claimId)}`,
        {
            credentials: "include"
        }
    );

    if (!response.ok) {
      throw new Error("Item not found.");
    }

    const item = await response.json();

    if (item.reportType !== "FOUND" || item.status !== "APPROVED") {
      banner.style.display = "block";
      banner.textContent = "This item is not currently available for claiming.";
      return;
    }

    itemInput.value = item.itemName;
    document.getElementById("claim-item-id").value = item.id;

    banner.style.display = "block";
    banner.innerHTML = `
      <div class="card" style="background:var(--primary-green-soft); border:none; margin-bottom:24px;">
        <strong>Filing a claim for:</strong>
        ${item.itemName} (${item.category}, found at ${item.location})
      </div>`;

  } catch (error) {
    console.error("Error loading claim target:", error);
    banner.style.display = "block";
    banner.textContent = "Unable to load the selected item.";
  }
}

/* -------------------- 7. My Reports / My Claims -------------------- */

async function renderMyClaimsTable() {
  const body = document.getElementById("my-claims-body");
  if (!body) return;

  const email = localStorage.getItem("returnoUserEmail");

  if (!email) {
    body.innerHTML = `
      <tr>
        <td colspan="5">Please log in to view your claims.</td>
      </tr>`;
    return;
  }

  try {
    const response = await fetch(
        `https://returno-deployment-production.up.railway.app/api/claims/my-claims?email=${encodeURIComponent(email)}`,
        {
            credentials: "include"
        }
    );

    if (!response.ok) {
      throw new Error("Failed to retrieve claims.");
    }

    const claims = await response.json();

    if (claims.length === 0) {
      body.innerHTML = `
        <tr>
          <td colspan="5">You haven't submitted any claims yet.</td>
        </tr>`;
      return;
    }

    const order = getSortOrder(body.closest(".table-wrap"), renderMyClaimsTable);

    body.innerHTML = sortByNewest(claims, (c) => c.claimDate, (c) => c.id, order)
      .map(
        (c) => `
        <tr>
          ${rowCheckbox("myclaims", c.id, String(c.status).toUpperCase() !== "APPROVED")}
          <td>${escapeHtml(c.itemName)}</td>
          <td>${formatDate(c.claimDate)}</td>
          <td>${statusBadge(c.status)}</td>
          <td>${formatDate(c.lastUpdate)}</td>
          <td>
            <a class="btn btn-secondary btn-sm"
               href="item-details.html?id=${c.itemId}">
              View details
            </a>
            ${
              String(c.status).toUpperCase() === "APPROVED"
                ? ""
                : `<button class="btn btn-danger btn-sm"
                     data-delete-claim="${c.id}">
                     ${String(c.status).toUpperCase() === "PENDING" ? "Cancel" : "Delete"}
                   </button>`
            }
          </td>
        </tr>`
      )
      .join("");

    // Drop ticks of claims that no longer exist, then show the bulk bar.
    const myIds = claims.filter((c) => String(c.status).toUpperCase() !== "APPROVED").map((c) => String(c.id));
    [...bulkSet("myclaims")].forEach((id) => { if (!myIds.includes(id)) bulkSet("myclaims").delete(id); });

    setupBulkDelete("myclaims", {
      tableWrap: body.closest(".table-wrap"),
      body,
      noun: "claim",
      warning: "",
      deleteUrl: (id) => `https://returno-deployment-production.up.railway.app/api/claims/${id}`,
      getAllIds: () => myIds,
      afterDelete: renderMyClaimsTable
    });

    // Cancel a pending claim, or delete a rejected one.
    body.onclick = async (e) => {
      const button = e.target.closest("button[data-delete-claim]");
      if (!button) return;

      if (!confirm("Remove this claim from your list?")) return;

      button.disabled = true;

      try {
        const result = await fetch(
          `https://returno-deployment-production.up.railway.app/api/claims/${button.dataset.deleteClaim}`,
          { method: "DELETE", credentials: "include" }
        );

        if (!result.ok) {
          throw new Error(await result.text());
        }

        await renderMyClaimsTable();

      } catch (error) {
        alert("Failed to delete claim: " + error.message);
        button.disabled = false;
      }
    };

  } catch (error) {
    console.error("Error loading claims:", error);
    body.innerHTML = `
      <tr>
        <td colspan="5">Unable to load your claims. Please try again.</td>
      </tr>`;
  }
}

/* -------------------- 8. Notifications -------------------- */

const notifIcons = {
  approved: "✅",
  rejected: "⚠️",
  claim: "🤝",
  match: "🔍",
  status: "📦",
  new_report: "📝",
  role: "🛡️",
};

// Show user-typed text as plain text, never as HTML.
function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = value == null ? "" : String(value);
  return div.innerHTML.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/* -------------------- Sorting + contact helpers -------------------- */

// Date text -> number (0 when missing), so rows can be compared.
function timeValue(value) {
  const time = Date.parse(value);
  return Number.isNaN(time) ? 0 : time;
}

// Returns a sorted COPY of the list. Newest first by default.
// getTime gives a row's date, getId breaks ties (a bigger id is newer).
function sortByNewest(list, getTime, getId, order) {
  const direction = order === "oldest" ? 1 : -1;

  return [...list].sort((a, b) => {
    const byTime = timeValue(getTime(a)) - timeValue(getTime(b));
    if (byTime !== 0) return direction * byTime;
    return direction * ((getId(a) || 0) - (getId(b) || 0));
  });
}

// ---- Bulk delete: tick many rows, delete them with one click ----

const bulkSelections = {};   // for each list: the ids that are ticked
const bulkContexts = {};     // for each list: what it needs to know right now

function bulkSet(key) {
  return bulkSelections[key] || (bulkSelections[key] = new Set());
}

// The checkbox cell at the start of a table row.
function rowCheckbox(key, id, enabled = true) {
  const checked = bulkSet(key).has(String(id)) ? "checked" : "";

  return `<td style="width:40px;">
    <input type="checkbox" class="row-check" data-id="${id}"
      ${checked} ${enabled ? "" : "disabled"} aria-label="Select row">
  </td>`;
}

// Refreshes the counter, the buttons and the header checkbox.
function updateBulkBar(key) {
  const ctx = bulkContexts[key];
  const bar = document.getElementById(`bulk-bar-${key}`);
  if (!ctx || !bar) return;

  const selected = bulkSet(key);
  const boxes = [...ctx.body.querySelectorAll("input.row-check:not(:disabled)")];

  ctx.headerCheckbox.checked = boxes.length > 0 && boxes.every((box) => box.checked);
  ctx.headerCheckbox.indeterminate =
    !ctx.headerCheckbox.checked && boxes.some((box) => box.checked);

  const everyId = ctx.getAllIds();

  bar.querySelector("[data-bulk=count]").textContent =
    selected.size ? `${selected.size} selected` : "Tick rows to delete several at once";

  const deleteButton = bar.querySelector("[data-bulk=delete]");
  deleteButton.disabled = selected.size === 0;
  deleteButton.textContent = `Delete selected (${selected.size})`;

  const allButton = bar.querySelector("[data-bulk=all]");
  allButton.style.display =
    everyId.length > 0 && selected.size < everyId.length ? "inline-block" : "none";
  allButton.textContent = `Select all ${everyId.length}`;

  bar.querySelector("[data-bulk=clear]").style.display =
    selected.size ? "inline-block" : "none";
}

async function runBulkDelete(key) {
  const ctx = bulkContexts[key];
  const ids = [...bulkSet(key)];
  if (!ctx || ids.length === 0) return;

  const noun = ids.length === 1 ? ctx.noun : ctx.noun + "s";

  if (!confirm(`Delete ${ids.length} selected ${noun}? ${ctx.warning || ""}This cannot be undone.`)) {
    return;
  }

  const deleteButton = document.querySelector(`#bulk-bar-${key} [data-bulk=delete]`);
  deleteButton.disabled = true;
  deleteButton.textContent = "Deleting...";

  let done = 0;
  const reasons = [];

  for (const id of ids) {
    try {
      const result = await fetch(ctx.deleteUrl(id), {
        method: "DELETE",
        credentials: "include"
      });

      if (result.ok) {
        done++;
      } else {
        reasons.push(await result.text());
      }
    } catch (error) {
      reasons.push(error.message);
    }
  }

  bulkSet(key).clear();

  alert(
    reasons.length === 0
      ? `Deleted ${done} ${done === 1 ? ctx.noun : ctx.noun + "s"}.`
      : `Deleted ${done} of ${ids.length}. ${reasons.length} could not be deleted: ${reasons[0]}`
  );

  await ctx.afterDelete();
}

// Adds (once) the checkbox column header and the bar with the buttons.
// ctx: tableWrap, body, noun, warning, deleteUrl(id), getAllIds(), afterDelete()
function setupBulkDelete(key, ctx) {
  const headRow = ctx.tableWrap.querySelector("thead tr");
  if (!headRow) return;

  if (!headRow.querySelector("[data-bulk-th]")) {
    const th = document.createElement("th");
    th.dataset.bulkTh = "1";
    th.style.width = "40px";
    th.innerHTML = '<input type="checkbox" aria-label="Select all on this page">';
    headRow.insertBefore(th, headRow.firstChild);

    th.querySelector("input").addEventListener("change", (e) => {
      ctx.body.querySelectorAll("input.row-check:not(:disabled)").forEach((box) => {
        box.checked = e.target.checked;
        if (box.checked) bulkSet(key).add(String(box.dataset.id));
        else bulkSet(key).delete(String(box.dataset.id));
      });
      updateBulkBar(key);
    });
  }

  ctx.headerCheckbox = headRow.querySelector("[data-bulk-th] input");
  bulkContexts[key] = ctx;       // always the newest list

  if (!document.getElementById(`bulk-bar-${key}`)) {
    const bar = document.createElement("div");
    bar.id = `bulk-bar-${key}`;
    bar.style.cssText =
      "display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:12px;";
    bar.innerHTML = `
      <span class="muted" data-bulk="count" style="font-size:14px;"></span>
      <button type="button" class="btn btn-secondary btn-sm" data-bulk="all"></button>
      <button type="button" class="btn btn-secondary btn-sm" data-bulk="clear">Clear</button>
      <button type="button" class="btn btn-danger btn-sm" data-bulk="delete" disabled></button>`;
    ctx.tableWrap.parentNode.insertBefore(bar, ctx.tableWrap);

    bar.addEventListener("click", (e) => {
      const button = e.target.closest("[data-bulk]");
      if (!button) return;

      const now = bulkContexts[key];

      if (button.dataset.bulk === "all") {
        now.getAllIds().forEach((id) => bulkSet(key).add(String(id)));
        now.body.querySelectorAll("input.row-check:not(:disabled)")
          .forEach((box) => { box.checked = bulkSet(key).has(String(box.dataset.id)); });
        updateBulkBar(key);
      } else if (button.dataset.bulk === "clear") {
        bulkSet(key).clear();
        now.body.querySelectorAll("input.row-check").forEach((box) => { box.checked = false; });
        updateBulkBar(key);
      } else if (button.dataset.bulk === "delete") {
        runBulkDelete(key);
      }
    });

    // Ticking a single row.
    ctx.body.addEventListener("change", (e) => {
      const box = e.target.closest("input.row-check");
      if (!box) return;

      if (box.checked) bulkSet(key).add(String(box.dataset.id));
      else bulkSet(key).delete(String(box.dataset.id));

      updateBulkBar(key);
    });
  }

  updateBulkBar(key);
}

// ---- Admin lists: Lost / Found tabs, search, status filter, pages ----

const ADMIN_PAGE_SIZE = 10;
const adminListStates = {};   // remembered while the admin approves, rejects...

// Draws one admin table. Lost and Found are separate tabs, the list can be
// searched and filtered by status, and only 10 rows show at a time.
// options: body, list, makeRow, colspan, searchText(entry), getType, getStatus,
//          getTime, getId, placeholder
function drawTypedList(key, options) {
  const state = adminListStates[key] || (adminListStates[key] = {
    type: "LOST", status: "all", query: "", order: "newest", page: 1
  });

  const tableWrap = options.body.closest(".table-wrap");
  const redraw = () => drawTypedList(key, options);

  // The toolbar above the table (made once).
  let bar = document.getElementById("admin-toolbar");

  if (!bar) {
    bar = document.createElement("div");
    bar.id = "admin-toolbar";
    bar.innerHTML = `
      <div style="display:flex; gap:8px; margin-bottom:14px; flex-wrap:wrap;">
        <button type="button" class="btn" data-tab="LOST"></button>
        <button type="button" class="btn" data-tab="FOUND"></button>
      </div>
      <div class="filter-bar" style="margin-bottom:16px;">
        <div class="search-input-wrap">
          <span class="search-icon">🔍</span>
          <input type="text" id="admin-search" placeholder="${escapeHtml(options.placeholder)}" />
        </div>
        <select id="admin-status" aria-label="Status">
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="claimed">Claimed</option>
          <option value="returned">Returned</option>
        </select>
        <select id="admin-order" aria-label="Sort order">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </div>`;
    tableWrap.parentNode.insertBefore(bar, tableWrap);

    const pager = document.createElement("div");
    pager.id = "admin-pager";
    pager.style.cssText =
      "display:flex; justify-content:center; align-items:center; gap:14px; margin-top:16px;";
    tableWrap.parentNode.insertBefore(pager, tableWrap.nextSibling);

    // Any change goes back to page 1 and redraws from the list we already have.
    // A new tab, search or filter starts with nothing ticked.
    const change = (apply) => () => {
      apply();
      state.page = 1;
      bulkSet(key).clear();
      adminListRedraw[key]();
    };

    bar.querySelectorAll("[data-tab]").forEach((tab) => {
      tab.addEventListener("click", change(() => { state.type = tab.dataset.tab; }));
    });
    bar.querySelector("#admin-search").addEventListener("input",
      change(() => { state.query = bar.querySelector("#admin-search").value.trim().toLowerCase(); }));
    bar.querySelector("#admin-status").addEventListener("change",
      change(() => { state.status = bar.querySelector("#admin-status").value; }));
    bar.querySelector("#admin-order").addEventListener("change",
      change(() => { state.order = bar.querySelector("#admin-order").value; }));
  }

  adminListRedraw[key] = redraw;

  // Count each type for the tab labels.
  const ofType = (type) => options.list.filter(
    (entry) => String(options.getType(entry)).toUpperCase() === type
  );

  const lostCount = ofType("LOST").length;
  const foundCount = ofType("FOUND").length;

  bar.querySelectorAll("[data-tab]").forEach((tab) => {
    const isLost = tab.dataset.tab === "LOST";
    tab.textContent = `${isLost ? "Lost items" : "Found items"} (${isLost ? lostCount : foundCount})`;
    tab.className = "btn " + (tab.dataset.tab === state.type ? "btn-primary" : "btn-secondary");
  });

  // Filter, sort, then cut out the current page.
  let rows = ofType(state.type);

  if (state.status !== "all") {
    rows = rows.filter(
      (entry) => String(options.getStatus(entry)).toLowerCase() === state.status
    );
  }

  if (state.query) {
    rows = rows.filter(
      (entry) => options.searchText(entry).toLowerCase().includes(state.query)
    );
  }

  rows = sortByNewest(rows, options.getTime, options.getId, state.order);

  const pages = Math.max(1, Math.ceil(rows.length / ADMIN_PAGE_SIZE));
  if (state.page > pages) state.page = pages;

  const shown = rows.slice(
    (state.page - 1) * ADMIN_PAGE_SIZE, state.page * ADMIN_PAGE_SIZE
  );

  options.body.innerHTML = shown.length
    ? shown.map(options.makeRow).join("")
    : `<tr><td colspan="${options.colspan}" class="muted">
         No ${state.type === "LOST" ? "lost" : "found"} items match.
       </td></tr>`;

  // Tick boxes + "Delete selected" for this list.
  if (options.bulk) {
    setupBulkDelete(key, {
      tableWrap,
      body: options.body,
      noun: options.bulk.noun,
      warning: options.bulk.warning,
      deleteUrl: options.bulk.deleteUrl,
      getAllIds: () => rows.map(options.getId),
      afterDelete: options.bulk.refresh
    });
  }

  // Page buttons (hidden when everything fits on one page).
  const pager = document.getElementById("admin-pager");

  pager.innerHTML = pages > 1 ? `
    <button type="button" class="btn btn-secondary btn-sm" data-page="prev"
      ${state.page <= 1 ? "disabled" : ""}>Previous</button>
    <span class="muted">Page ${state.page} of ${pages} (${rows.length} items)</span>
    <button type="button" class="btn btn-secondary btn-sm" data-page="next"
      ${state.page >= pages ? "disabled" : ""}>Next</button>` : "";

  pager.onclick = (e) => {
    const button = e.target.closest("button[data-page]");
    if (!button) return;
    state.page += button.dataset.page === "next" ? 1 : -1;
    redraw();
  };
}

const adminListRedraw = {};

// A "Newest first / Oldest first" dropdown.
function createSortSelect(id) {
  const select = document.createElement("select");
  select.id = id;
  select.setAttribute("aria-label", "Sort order");
  select.innerHTML = `
    <option value="newest">Newest first</option>
    <option value="oldest">Oldest first</option>`;
  return select;
}

// Adds the dropdown above a table or list (only once) and returns the
// order that is chosen right now. onChange draws the list again.
function getSortOrder(anchor, onChange, id = "sort-order") {
  let select = document.getElementById(id);

  if (!select && anchor && anchor.parentNode) {
    const wrap = document.createElement("div");
    wrap.style.cssText =
      "display:flex; justify-content:flex-end; align-items:center; gap:8px; margin-bottom:12px;";

    const label = document.createElement("label");
    label.setAttribute("for", id);
    label.className = "muted";
    label.style.cssText = "font-size:14px; white-space:nowrap;";
    label.textContent = "Sort by";

    select = createSortSelect(id);
    select.style.width = "auto";
    select.addEventListener("change", onChange);

    wrap.append(label, select);
    anchor.parentNode.insertBefore(wrap, anchor);
  }

  return select ? select.value : "newest";
}

// Small grey lines under a person's name: student ID, course and email.
function contactLines(studentId, course, email) {
  const idCourse = [studentId, course].filter(Boolean).map(escapeHtml).join(" · ");

  return `
    ${idCourse ? `<div class="muted" style="font-size:13px;">${idCourse}</div>` : ""}
    ${email ? `<div class="muted" style="font-size:13px;">${escapeHtml(email)}</div>` : ""}
  `;
}

async function renderNotifications() {
  const list = document.getElementById("notifications-list");
  if (!list) return;

  const email = localStorage.getItem("returnoUserEmail");

  if (!email) {
    list.innerHTML = "<p>Please log in to view notifications.</p>";
    return;
  }

  try {
    const response = await fetch(
        `https://returno-deployment-production.up.railway.app/api/notifications?email=${encodeURIComponent(email)}`,
        {
            credentials: "include"
        }
    );

    if (!response.ok) {
      throw new Error("Failed to load notifications.");
    }

    const notifications = await response.json();

    if (notifications.length === 0) {
      list.innerHTML = "<p>No notifications yet.</p>";
      return;
    }

    const order = getSortOrder(list, renderNotifications);

    list.innerHTML = sortByNewest(
      notifications, n => n.createdAt, n => n.id, order
    ).map(n => {
      const date = n.createdAt
        ? new Date(n.createdAt).toLocaleString()
        : "";

      return `
        <div class="notif-card ${n.unread ? "unread" : ""}">
          <div class="notif-icon">
            ${notifIcons[n.type] || "🔔"}
          </div>
          <div class="notif-body">
            <div class="notif-title">${escapeHtml(n.title || "Notification")}</div>
            <p class="notif-text">${escapeHtml(n.text || "")}</p>
          </div>
          <span class="notif-time">${date}</span>
        </div>
      `;
    }).join("");

  } catch (error) {
    console.error("Notification error:", error);
    list.innerHTML = "<p>Unable to load notifications.</p>";
  }
}

/* -------------------- 9. Report Lost/Found forms -------------------- */

function setupImagePreview() {
  const input = document.getElementById("photo-upload");
  const preview = document.getElementById("photo-preview");
  const uploadBox = document.getElementById("upload-box");
  if (!input || !preview) return;

  // A "Remove photo" button, placed right under the preview.
  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.id = "photo-remove";
  removeButton.className = "btn btn-secondary btn-sm";
  removeButton.textContent = "Remove photo";
  removeButton.style.display = "none";
  removeButton.style.marginTop = "10px";
  preview.insertAdjacentElement("afterend", removeButton);

  function clearPhoto() {
    input.value = "";               // forget the chosen file
    preview.removeAttribute("src");
    preview.style.display = "none";
    removeButton.style.display = "none";
  }

  input.addEventListener("change", () => {
    const file = input.files[0];

    // No file (the picker was cancelled): clear any old preview too.
    if (!file) {
      clearPhoto();
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      preview.src = e.target.result;
      preview.style.display = "block";
      removeButton.style.display = "inline-block";
    };
    reader.readAsDataURL(file);
  });

  removeButton.addEventListener("click", clearPhoto);
}

/* -------------------- 10. Profile -------------------- */

// Greeting based on Philippine time.
function getGreeting(date = new Date()) {
  const hour = Number(new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    hour: "2-digit",
    hourCycle: "h23"
  }).format(date));

  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 18) return "Good afternoon";
  return "Good evening";
}

// The server decides the role. Keep the saved copy in step with it, and
// move people to the right pages if their role was changed by an admin.
function syncRoleWithServer(serverRole) {
  const role = String(serverRole || "").toUpperCase();
  const savedRole = String(localStorage.getItem("returnoUserRole") || "").toUpperCase();
  const onAdminPage = window.location.pathname.includes("/admin/");

  if (role && role !== savedRole) {
    localStorage.setItem("returnoUserRole", role);
  }

  // Admin access was removed: leave the admin pages.
  if (onAdminPage && role !== "ADMIN") {
    window.location.replace("../dashboard.html");
    return;
  }

  // Just promoted: move from the student dashboard to the admin one.
  if (!onAdminPage
      && role === "ADMIN"
      && savedRole !== "ADMIN"
      && window.location.pathname.endsWith("/dashboard.html")) {
    window.location.replace("admin/dashboard.html");
  }
}

async function renderProfile() {
  const hasProfileDisplay = document.querySelector(
    ".nav-user-name, #profile-name"
  );

  if (!hasProfileDisplay) return;

  const email = localStorage.getItem("returnoUserEmail");

  if (!email) {
    if (document.getElementById("profile-name")) {
      window.location.href = "login.html";
    }
    return;
  }

  try {
    const response = await fetch(
        `https://returno-deployment-production.up.railway.app/api/users/profile?email=${encodeURIComponent(email)}`,
        {
            credentials: "include"
        }
    );

    if (!response.ok) {
      throw new Error("Unable to load profile.");
    }

    const user = await response.json();

    syncRoleWithServer(user.role);

    const initials = user.fullName
          .split(" ")
      .filter(Boolean)
      .map(part => part[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();

    document.querySelectorAll(".nav-user-name").forEach(el => {
      el.textContent = user.fullName;
    });

    document.querySelectorAll(".avatar, #profile-initials").forEach(el => {
      el.textContent = initials;
    });

    whenPresent("profile-name", el => {
      el.textContent = user.fullName;
    });

    whenPresent("dashboard-greeting", el => {
      const firstName = user.fullName.trim().split(/\s+/)[0];
      el.textContent = `${getGreeting()}, ${firstName}.`;
    });

    whenPresent("profile-id", el => {
      el.textContent = user.studentId;
    });

    whenPresent("profile-email", el => {
      el.textContent = user.email;
    });

    whenPresent("profile-course", el => {
      el.textContent = user.course || "—";
    });

  } catch (error) {
    console.error("Error loading profile:", error);
    whenPresent("profile-name", el => {
      el.textContent = "Unable to load profile";
    });
  }
}

/* -------------------- 11. Admin pages -------------------- */

async function renderAdminDashboard() {
  try {
    // Fetch actual reports and claims from the backend
    const [reportsResponse, claimsResponse] = await Promise.all([
        fetch("https://returno-deployment-production.up.railway.app/api/items/admin-reports", {
            credentials: "include"
        }),
        fetch("https://returno-deployment-production.up.railway.app/api/claims", {
            credentials: "include"
        })
    ]);

    if (!reportsResponse.ok || !claimsResponse.ok) {
      throw new Error("Failed to load dashboard data.");
    }

    const reports = await reportsResponse.json();
    const claims = await claimsResponse.json();

    // Count Lost and Found reports
    const lostReports = reports.filter(
      (r) => r.reportType?.toUpperCase() === "LOST"
    );

    const foundReports = reports.filter(
      (r) => r.reportType?.toUpperCase() === "FOUND"
    );

    // Count pending reports and claims
    const pendingReports = reports.filter(
      (r) => r.status?.toUpperCase() === "PENDING"
    );

    const pendingClaims = claims.filter(
      (c) => c.status?.toUpperCase() === "PENDING"
    );

    // Update dashboard statistics
    whenPresent("admin-stat-lost", (el) => {
      el.textContent = lostReports.length;
    });

    whenPresent("admin-stat-found", (el) => {
      el.textContent = foundReports.length;
    });

    whenPresent("admin-stat-pending-reports", (el) => {
      el.textContent = pendingReports.length;
    });

    whenPresent("admin-stat-pending-claims", (el) => {
      el.textContent = pendingClaims.length;
    });

    // Count returned items, if the backend uses RETURNED status
    whenPresent("admin-stat-returned", (el) => {
      el.textContent = reports.filter(
        (r) => r.status?.toUpperCase() === "RETURNED"
      ).length;
    });

    // Display four most recent reports
    const recentReports = document.getElementById(
      "admin-recent-reports"
    );

    if (recentReports) {
      const sortedReports = [...reports].sort(
        (a, b) => new Date(b.createdAt || b.itemDate) -
                  new Date(a.createdAt || a.itemDate)
      );

      recentReports.innerHTML = sortedReports
        .slice(0, 4)
        .map((r) => `
          <tr>
            <td>${r.itemName || "Unknown Item"}</td>
            <td>${r.reporterName || "Unknown Student"}</td>
            <td>${typeBadge(r.reportType?.toLowerCase() || "")}</td>
            <td>${statusBadge(r.status?.toLowerCase() || "")}</td>
          </tr>
        `)
        .join("");
    }

    // Display four most recent claims
    const recentClaims = document.getElementById(
      "admin-recent-claims"
    );

    if (recentClaims) {
      const sortedClaims = [...claims].sort(
        (a, b) => new Date(b.claimDate || 0) -
                  new Date(a.claimDate || 0)
      );

      recentClaims.innerHTML = sortedClaims
        .slice(0, 4)
        .map((c) => `
          <tr>
            <td>${c.itemName || "Unknown Item"}</td>
            <td>${c.claimantName || "Unknown Student"}</td>
            <td>${statusBadge(c.status?.toLowerCase() || "")}</td>
          </tr>
        `)
        .join("");
    }

  } catch (error) {
    console.error("Error loading admin dashboard:", error);

    const recentReports = document.getElementById(
      "admin-recent-reports"
    );

    const recentClaims = document.getElementById(
      "admin-recent-claims"
    );

    if (recentReports) {
      recentReports.innerHTML = `
        <tr>
          <td colspan="4">Unable to load reports.</td>
        </tr>
      `;
    }

    if (recentClaims) {
      recentClaims.innerHTML = `
        <tr>
          <td colspan="3">Unable to load claims.</td>
        </tr>
      `;
    }
  }
}

async function renderAdminReportsTable() {
  const body = document.getElementById("admin-reports-body");
  if (!body) return;

  try {
    const response = await fetch("https://returno-deployment-production.up.railway.app/api/items/admin-reports", {
        credentials: "include"
    });

    if (!response.ok) {
      throw new Error("Failed to load reports.");
    }

    const reports = await response.json();

    if (reports.length === 0) {
      body.innerHTML = `
        <tr>
          <td colspan="6">No reports found.</td>
        </tr>
      `;
      return;
    }

    const reportRow = (r) => `
      <tr>
        ${rowCheckbox("reports", r.id)}
        <td>${escapeHtml(r.itemName)}</td>
        <td>
          ${escapeHtml(r.reporterName)}
          ${contactLines(r.reporterStudentId, r.reporterCourse, r.reporterEmail)}
        </td>
        <td>${typeBadge(r.reportType)}</td>
        <td>${formatDate(r.itemDate)}</td>
        <td>${statusBadge(r.status)}</td>
        <td class="row-actions">
          <a class="btn btn-secondary btn-sm"
            href="../item-details.html?id=${encodeURIComponent(r.id)}">
            View
          </a>

          <button class="btn btn-primary btn-sm"
            data-action="approve" data-id="${r.id}"
            ${r.status !== "PENDING" ? "disabled" : ""}>
            Approve
          </button>

          <button class="btn btn-danger btn-sm"
            data-action="reject" data-id="${r.id}"
            ${r.status !== "PENDING" ? "disabled" : ""}>
            Reject
          </button>

          <button class="btn btn-danger btn-sm"
            data-action="delete" data-id="${r.id}">
            Delete
          </button>
        </td>
      </tr>
    `;

    drawTypedList("reports", {
      body,
      list: reports,
      makeRow: reportRow,
      colspan: 7,
      bulk: {
        noun: "report",
        warning: "Their claims and photos are removed too. ",
        deleteUrl: (id) => `https://returno-deployment-production.up.railway.app/api/items/${id}`,
        refresh: renderAdminReportsTable
      },
      placeholder: "Search by item or student name...",
      searchText: (r) => `${r.itemName || ""} ${r.reporterName || ""}`,
      getType: (r) => r.reportType,
      getStatus: (r) => r.status,
      getTime: (r) => r.createdAt,
      getId: (r) => r.id
    });

body.onclick = async (e) => {
    const button = e.target.closest("button[data-action]");
    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.action;

    if (action !== "approve" && action !== "reject" && action !== "delete") return;

    const confirmed = confirm(
        action === "delete"
            ? "Delete this report permanently? This also removes its claims and photo."
            : `Are you sure you want to ${action} this report?`
    );

    if (!confirmed) return;

    try {
        const result = await fetch(
            action === "delete"
                ? `https://returno-deployment-production.up.railway.app/api/items/${id}`
                : `https://returno-deployment-production.up.railway.app/api/items/${id}/${action}`,
            {
                method: action === "delete" ? "DELETE" : "PUT",
                credentials: "include"
            }
        );

        if (!result.ok) {
            throw new Error(await result.text());
        }

        alert(`Report ${actionPastTense(action)} successfully!`);

        await renderAdminReportsTable();

    } catch (error) {
        alert("Failed to update report: " + error.message);
    }
};

  } catch (error) {
    console.error("Error loading reports:", error);

    body.innerHTML = `
      <tr>
        <td colspan="6">Unable to load reports.</td>
      </tr>
    `;
  }
}

async function renderAdminClaimsTable() {
    const body = document.getElementById("admin-claims-body");

    if (!body) return;

    try {
        const response = await fetch("https://returno-deployment-production.up.railway.app/api/claims", {
            credentials: "include"
        });

        if (!response.ok) {
            throw new Error("Failed to load claims.");
        }

        const claims = await response.json();

        if (claims.length === 0) {
            body.innerHTML = `
                <tr>
                    <td colspan="5">No claim requests found.</td>
                </tr>
            `;
            return;
        }

        const order = getSortOrder(body.closest(".table-wrap"), renderAdminClaimsTable);

        body.innerHTML = sortByNewest(
            claims, (claim) => claim.claimDate, (claim) => claim.id, order
        ).map(claim => `
            <tr>
                ${rowCheckbox("claims", claim.id)}
                <td>
                    ${escapeHtml(claim.itemName || "Unknown Item")}
                    <details style="margin-top:6px;">
                        <summary style="cursor:pointer; font-size:13px;">Claim details</summary>
                        <div style="font-size:13px; margin-top:6px;">
                            <div><strong>Verification:</strong> ${escapeHtml(claim.verification) || "—"}</div>
                            <div><strong>Why it is theirs:</strong> ${escapeHtml(claim.claimReason) || "—"}</div>
                            <div style="margin-top:6px;"><strong>Found by:</strong> ${escapeHtml(claim.finderName) || "—"}</div>
                            ${contactLines(claim.finderStudentId, claim.finderCourse, claim.finderEmail)}
                        </div>
                    </details>
                </td>
                <td>
                    ${escapeHtml(claim.claimantName || "Unknown Student")}
                    ${contactLines(claim.claimantStudentId, claim.claimantCourse, claim.claimantEmail)}
                </td>
                <td>${claim.claimDate
                    ? new Date(claim.claimDate).toLocaleDateString()
                    : "—"
                }</td>
                <td>${statusBadge(claim.status)}</td>
                <td class="row-actions">
                    ${
                        claim.status === "PENDING"
                            ? `
                                <button
                                    class="btn btn-primary btn-sm"
                                    data-action="approve"
                                    data-id="${claim.id}">
                                    Approve
                                </button>

                                <button
                                    class="btn btn-danger btn-sm"
                                    data-action="reject"
                                    data-id="${claim.id}">
                                    Reject
                                </button>
                            `
                            : ""
                    }

                    <button
                        class="btn btn-danger btn-sm"
                        data-action="delete"
                        data-id="${claim.id}">
                        Delete
                    </button>
                </td>
            </tr>
        `).join("");

        const claimIds = claims.map((claim) => String(claim.id));
        [...bulkSet("claims")].forEach((id) => { if (!claimIds.includes(id)) bulkSet("claims").delete(id); });

        setupBulkDelete("claims", {
            tableWrap: body.closest(".table-wrap"),
            body,
            noun: "claim",
            warning: "",
            deleteUrl: (id) => `https://returno-deployment-production.up.railway.app/api/claims/${id}`,
            getAllIds: () => claimIds,
            afterDelete: renderAdminClaimsTable
        });

        body.onclick = async (e) => {
            const button = e.target.closest("button[data-action]");

            if (!button) return;

            const id = button.dataset.id;
            const action = button.dataset.action;

            if (action !== "approve" && action !== "reject" && action !== "delete") return;

            const confirmed = confirm(
                action === "delete"
                    ? "Delete this claim permanently?"
                    : `Are you sure you want to ${action} this claim?`
            );

            if (!confirmed) return;

            button.disabled = true;

            try {
                const result = await fetch(
                    action === "delete"
                        ? `https://returno-deployment-production.up.railway.app/api/claims/${id}`
                        : `https://returno-deployment-production.up.railway.app/api/claims/${id}/${action}`,
                    {
                        method: action === "delete" ? "DELETE" : "PUT",
                        credentials: "include"
                    }
                );

                if (!result.ok) {
                    throw new Error(await result.text());
                }

                alert(`Claim ${actionPastTense(action)} successfully!`);

                await renderAdminClaimsTable();

            } catch (error) {
                alert("Failed to update claim: " + error.message);
                button.disabled = false;
            }
        };

    } catch (error) {
        console.error("Error loading admin claims:", error);

        body.innerHTML = `
            <tr>
                <td colspan="5">Unable to load claims.</td>
            </tr>
        `;
    }
}

async function renderAdminItemsTable() {
    const body = document.getElementById("admin-items-body");
    if (!body) return;

    try {
      const response = await fetch("https://returno-deployment-production.up.railway.app/api/items", {
          credentials: "include"
      });

      if (!response.ok) {
        throw new Error("Failed to load item reports.");
      }

      const items = await response.json();

      const itemRow = (item) => {
        const status = item.status.toLowerCase();
        const type = item.reportType.toLowerCase();

        return `
          <tr>
            ${rowCheckbox("items", item.id)}
            <td>${escapeHtml(item.itemName)}</td>
            <td>${escapeHtml(item.category)}</td>
            <td>${typeBadge(type)}</td>
            <td>${formatDate(item.itemDate)}</td>
            <td>${statusBadge(status)}</td>
            <td class="row-actions">
              <a class="btn btn-secondary btn-sm"
                href="../item-details.html?id=${encodeURIComponent(item.id)}">
                View
              </a>
              ${
                status === "pending"
                  ? `
                    <button class="btn btn-primary btn-sm"
                      data-action="approve" data-id="${item.id}">
                      Approve
                    </button>
                    <button class="btn btn-secondary btn-sm"
                      data-action="reject" data-id="${item.id}">
                      Reject
                    </button>
                  `
                  : ""
              }
              ${
                status === "approved" || status === "claimed"
                  ? `
                    <button class="btn btn-secondary btn-sm"
                      data-action="return" data-id="${item.id}">
                      Mark Returned
                    </button>
                  `
                  : ""
              }
              <button class="btn btn-danger btn-sm"
                data-action="delete" data-id="${item.id}">
                Delete
              </button>
            </td>
          </tr>
        `;
      };

      drawTypedList("items", {
        body,
        list: items,
        makeRow: itemRow,
        colspan: 7,
        bulk: {
          noun: "item",
          warning: "Their claims and photos are removed too. ",
          deleteUrl: (id) => `https://returno-deployment-production.up.railway.app/api/items/${id}`,
          refresh: renderAdminItemsTable
        },
        placeholder: "Search by item name...",
        searchText: (item) => item.itemName || "",
        getType: (item) => item.reportType,
        getStatus: (item) => item.status,
        getTime: (item) => item.createdAt,
        getId: (item) => item.id
      });

      body.onclick = async (e) => {
        const button = e.target.closest("button[data-action]");
        if (!button) return;

        const id = button.dataset.id;
        const action = button.dataset.action;

        if (action !== "approve" && action !== "reject" && action !== "delete" && action !== "return") return;

        const confirmed = confirm(
          action === "delete"
            ? "Delete this report permanently? This also removes its claims and photo."
            : action === "return"
              ? "Mark this item as returned? Any pending claims on it will be closed."
              : `Are you sure you want to ${action} this report?`
        );

        if (!confirmed) return;

        try {
          const result = await fetch(
              action === "delete"
                ? `https://returno-deployment-production.up.railway.app/api/items/${id}`
                : `https://returno-deployment-production.up.railway.app/api/items/${id}/${action}`,
              {
                  method: action === "delete" ? "DELETE" : "PUT",
                  credentials: "include"
              }
          );

          if (!result.ok) {
            throw new Error(await result.text());
          }

          alert(`Report ${actionPastTense(action)} successfully!`);
          await renderAdminItemsTable();

        } catch (error) {
          alert("Failed to update report: " + error.message);
        }
      };

    } catch (error) {
      console.error(error);
      body.innerHTML = `
        <tr>
          <td colspan="6">Unable to load item reports.</td>
        </tr>
      `;
    }
  }

async function renderAdminUsersTable() {
    const body = document.getElementById("admin-users-body");
    if (!body) return;

    try {
        const response = await fetch("https://returno-deployment-production.up.railway.app/api/users", {
            credentials: "include"
        });

        if (!response.ok) {
            throw new Error("Failed to load registered users.");
        }

        const users = await response.json();

        if (users.length === 0) {
            body.innerHTML = `
                <tr>
                    <td colspan="7">No registered users found.</td>
                </tr>
            `;
            return;
        }

        const myEmail = (localStorage.getItem("returnoUserEmail") || "").toLowerCase();

        // Users have no sign-up date, so a bigger id means a newer account.
        const order = getSortOrder(body.closest(".table-wrap"), renderAdminUsersTable);

        body.innerHTML = sortByNewest(
            users, () => 0, (user) => user.id, order
        ).map(user => {
            const isAdmin = String(user.role || "").toUpperCase() === "ADMIN";
            const isMe = String(user.email || "").toLowerCase() === myEmail;

            return `
            <tr>
                <td>${escapeHtml(user.studentId) || "—"}</td>
                <td>${escapeHtml(user.fullName) || "—"}</td>
                <td>${escapeHtml(user.course) || "—"}</td>
                <td>${escapeHtml(user.email) || "—"}</td>
                <td>${escapeHtml(user.role) || "—"}</td>
                <td>
                    <span class="badge badge-approved">Registered</span>
                </td>
                <td>
                    ${
                        isMe
                            ? `<span class="muted">You</span>`
                            : `<button class="btn ${isAdmin ? "btn-danger" : "btn-primary"} btn-sm"
                                data-role-action="${isAdmin ? "STUDENT" : "ADMIN"}"
                                data-id="${user.id}">
                                ${isAdmin ? "Remove Admin" : "Make Admin"}
                              </button>`
                    }
                </td>
            </tr>
        `;
        }).join("");

        body.onclick = async (e) => {
            const button = e.target.closest("button[data-role-action]");
            if (!button) return;

            const id = button.dataset.id;
            const newRole = button.dataset.roleAction;
            const person = users.find(u => String(u.id) === String(id));
            const name = person ? person.fullName : "this user";

            const confirmed = confirm(
                newRole === "ADMIN"
                    ? `Make ${name} an admin? They will be able to approve reports and claims and manage users.`
                    : `Remove admin access from ${name}?`
            );

            if (!confirmed) return;

            button.disabled = true;

            try {
                const result = await fetch(
                    `https://returno-deployment-production.up.railway.app/api/users/${id}/role`,
                    {
                        method: "PUT",
                        credentials: "include",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ role: newRole })
                    }
                );

                const message = await result.text();

                if (!result.ok) {
                    throw new Error(message);
                }

                alert(message);
                await renderAdminUsersTable();

            } catch (error) {
                alert("Failed to update role: " + error.message);
                button.disabled = false;
            }
        };

    } catch (error) {
        console.error("Error loading users:", error);

        body.innerHTML = `
            <tr>
                <td colspan="7">Unable to load registered users.</td>
            </tr>
        `;
    }
}

async function renderAdminMatches() {
  const body = document.getElementById("admin-matches");
  if (!body) return;

  try {
    const response = await fetch(
      "https://returno-deployment-production.up.railway.app/api/items/matches",
      { credentials: "include" }
    );

    if (!response.ok) {
      throw new Error("Unable to load suggested matches.");
    }

    const matches = await response.json();

    if (matches.length === 0) {
      body.innerHTML = `
        <tr><td colspan="3">No suggested matches right now.</td></tr>
      `;
      return;
    }

    body.innerHTML = matches.map(m => `
      <tr>
        <td>
          <a href="../item-details.html?id=${encodeURIComponent(m.lostId)}">${escapeHtml(m.lostName)}</a><br>
          <span class="muted">${escapeHtml(m.lostReporter)}</span>
        </td>
        <td>
          <a href="../item-details.html?id=${encodeURIComponent(m.foundId)}">${escapeHtml(m.foundName)}</a><br>
          <span class="muted">${escapeHtml(m.foundLocation)}</span>
        </td>
        <td>${Number(m.score)}%</td>
      </tr>
    `).join("");

  } catch (error) {
    console.error("Error loading suggested matches:", error);
    body.innerHTML = `
      <tr><td colspan="3">Unable to load suggested matches.</td></tr>
    `;
  }
}

/* -------------------- 12. Init -------------------- */

document.addEventListener("DOMContentLoaded", () => {
    // Protect admin pages
  const isAdminPage = window.location.pathname.includes("/admin/");
  const userRole = localStorage.getItem("returnoUserRole");

  if (isAdminPage && userRole !== "ADMIN") {
    window.location.replace("../login.html");
    return;
  }
  setupMobileNav();
  useAdminMenuOnSharedPages();
  setupLogout();

  // Student pages
  renderDashboardStats();
  renderRecentActivity();
  renderItemDetails();
  prefillClaimTarget();
  renderMyClaimsTable();
  setupClaimForm();
  renderNotifications();
  setupImagePreview();
  renderProfile();
  setupProfileEdit();
  setupChangePassword();

  // Lost / Found listing pages set a body[data-item-type] attribute
  // (see lost-items.html / found-items.html) so this one script
  // knows which type of items to show.
  const listingType = document.body.dataset.itemType;
  if (listingType) setupItemListing(listingType);

  // Admin pages
  renderAdminDashboard();
  renderAdminMatches();
  renderAdminReportsTable();
  renderAdminClaimsTable();
  renderAdminItemsTable();
  renderAdminUsersTable();
});

async function setupClaimForm() {
  const form = document.getElementById("claim-form");
  if (!form) return;

  const email = localStorage.getItem("returnoUserEmail");
  const nameInput = document.getElementById("claimant-name");
  const message = document.getElementById("form-message");

  if (!email) {
    message.textContent = "Please log in before submitting a claim.";
    return;
  }

  // Get the student's account information
  try {
    const profileResponse = await fetch(
        `https://returno-deployment-production.up.railway.app/api/users/profile?email=${encodeURIComponent(email)}`,
        {
            credentials: "include"
        }
    );

    if (profileResponse.ok) {
      const student = await profileResponse.json();
      nameInput.value = student.fullName;
    }
  } catch (error) {
    console.error("Error loading student information:", error);
  }

  // Handle claim submission
  form.addEventListener("submit", async function (event) {
    event.preventDefault();

    const itemId = document.getElementById("claim-item-id").value;
    const verificationQuestion = document.getElementById("verification").value.trim();
    const claimReason = document.getElementById("claim-reason").value.trim();

    if (!itemId) {
      message.textContent = "Please select a found item from its Item Details page first.";
      return;
    }

    if (!verificationQuestion || !claimReason) {
      message.textContent = "Please complete all fields.";
      return;
    }

    try {
      const response = await fetch("https://returno-deployment-production.up.railway.app/api/claims", {
          method: "POST",
          credentials: "include",
          headers: {
              "Content-Type": "application/json"
          },
          body: JSON.stringify({
              itemId: itemId,
              email: email,
              verificationQuestion: verificationQuestion,
              claimReason: claimReason
          })
      });

      const result = await response.text();

      if (!response.ok) {
        throw new Error(result);
      }

      message.textContent = "Claim submitted successfully!";
      form.reset();
      nameInput.value = nameInput.defaultValue;

      document.getElementById("claim-item-id").value = "";
      document.getElementById("claim-target-banner").style.display = "none";

      renderMyClaimsTable();

    } catch (error) {
        console.error("Error submitting claim:", error);
        alert(error.message || "Unable to submit your claim.");
        message.textContent = error.message || "Unable to submit your claim.";
    }
  });

}

async function setupProfileEdit() {
  const editButton = document.getElementById("edit-profile-btn");
  const form = document.getElementById("edit-profile-form");
  const actions = document.getElementById("profile-actions");
  const cancelButton = document.getElementById("cancel-edit-profile");
  const message = document.getElementById("profile-edit-message");

  if (!editButton || !form || !actions || !cancelButton || !message) {
    return;
  }

  const fields = {
    fullName: document.getElementById("edit-full-name"),
    studentId: document.getElementById("edit-student-id"),
    email: document.getElementById("edit-email"),
    course: document.getElementById("edit-course")
  };

  editButton.addEventListener("click", async () => {
    const currentEmail = localStorage.getItem("returnoUserEmail");

    if (!currentEmail) {
      message.textContent = "Please log in again.";
      return;
    }

    message.textContent = "Loading profile...";

    try {
      const response = await fetch(
          `https://returno-deployment-production.up.railway.app/api/users/profile?email=${encodeURIComponent(currentEmail)}`,
          {
              credentials: "include"
          }
      );

      if (!response.ok) {
        throw new Error("Unable to load profile details.");
      }

      const user = await response.json();

      fields.fullName.value = user.fullName || "";
      fields.studentId.value = user.studentId || "";
      fields.email.value = user.email || "";
      fields.course.value = user.course || "";

      message.textContent = "";
      form.style.display = "block";
      actions.style.display = "none";

    } catch (error) {
      console.error("Error opening profile editor:", error);
      message.textContent = error.message;
    }
  });

  cancelButton.addEventListener("click", () => {
    form.style.display = "none";
    actions.style.display = "flex";
    message.textContent = "";
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const currentEmail = localStorage.getItem("returnoUserEmail");

    if (!currentEmail) {
      message.textContent = "Please log in again.";
      return;
    }

    const updates = {
      fullName: fields.fullName.value.trim(),
      studentId: fields.studentId.value.trim(),
      email: fields.email.value.trim(),
      course: fields.course.value.trim()
    };

    if (Object.values(updates).some(value => !value)) {
      message.textContent = "Please complete all fields.";
      return;
    }

    const saveButton = form.querySelector('button[type="submit"]');
    saveButton.disabled = true;
    message.textContent = "Saving changes...";

    try {
      const response = await fetch(
          `https://returno-deployment-production.up.railway.app/api/users/profile?currentEmail=${encodeURIComponent(currentEmail)}`,
          {
              method: "PUT",
              credentials: "include",
              headers: {
                  "Content-Type": "application/json"
              },
              body: JSON.stringify(updates)
          }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to save profile changes.");
      }

      // Update the saved login email if it was changed.
      localStorage.setItem("returnoUserEmail", result.email);

      // Refresh the displayed profile.
      await renderProfile();

      message.textContent = "Profile updated successfully!";
      form.style.display = "none";
      actions.style.display = "flex";

    } catch (error) {
      console.error("Error updating profile:", error);
      message.textContent = error.message;
    } finally {
      saveButton.disabled = false;
    }
  });

}
  // CHANGE PASSWORD
function setupChangePassword() {
    const button = document.getElementById("change-password-btn");
    const form = document.getElementById("change-password-form");
    const actions = document.getElementById("profile-actions");
    const cancelButton = document.getElementById("cancel-change-password");
    const message = document.getElementById("password-message");

    if (!button || !form || !actions || !cancelButton || !message) {
        return;
    }

    // Open change password form
    button.addEventListener("click", () => {
        form.style.display = "block";
        actions.style.display = "none";
        message.textContent = "";
    });

    // Cancel password change
    cancelButton.addEventListener("click", () => {
        form.reset();
        form.style.display = "none";
        actions.style.display = "flex";
        message.textContent = "";
    });

    // Submit new password
    form.addEventListener("submit", async (event) => {
        event.preventDefault();

        const email = localStorage.getItem("returnoUserEmail");

        if (!email) {
            message.textContent = "Please log in again.";
            return;
        }

        const currentPassword = document.getElementById("current-password").value;
        const newPassword = document.getElementById("new-password").value;
        const confirmPassword = document.getElementById("confirm-password").value;

        if (newPassword !== confirmPassword) {
            message.textContent = "New passwords do not match.";
            return;
        }

        const saveButton = form.querySelector('button[type="submit"]');
        saveButton.disabled = true;
        message.textContent = "Updating password...";

        try {
            const response = await fetch(
                `https://returno-deployment-production.up.railway.app/api/users/password?email=${encodeURIComponent(email)}`,
                {
                    method: "PUT",
                    credentials: "include",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        currentPassword,
                        newPassword,
                        confirmPassword
                    })
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.message || "Unable to change password.");
            }

            message.textContent = result.message || "Password changed successfully!";
            form.reset();

        } catch (error) {
            console.error("Error changing password:", error);
            message.textContent = error.message;

        } finally {
            saveButton.disabled = false;
        }
    });
}