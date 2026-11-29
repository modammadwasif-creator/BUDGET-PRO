/* =====================================================================
   BUDGET PRO · layout.js
   App shell for logged-in pages: sidebar, topbar, trial banner,
   money/date helpers, modal + confirm dialogs, chart helpers.
   Load after app.js. Each page calls:  const ctx = await BP.initShell();
   ===================================================================== */
(function () {
  const BP = window.BP;

  /* ---------- icons (inline SVG, Lucide-style strokes) ---------- */
  const I = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  BP.icons = {
    dashboard: I('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
    budgets: I('<path d="M21 12V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-1"/><path d="M16 12h5v4h-5a2 2 0 0 1 0-4z"/>'),
    transactions: I('<path d="M7 4v16"/><path d="m3 8 4-4 4 4"/><path d="M17 20V4"/><path d="m21 16-4 4-4-4"/>'),
    plans: I('<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'),
    profile: I('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
    admin: I('<path d="M12 3 4 6v6c0 5 3.4 8.3 8 9 4.6-.7 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>'),
    logout: I('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>'),
    plus: I('<path d="M12 5v14M5 12h14"/>'),
    edit: I('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13 7 4 4"/>'),
    trash: I('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/>'),
    menu: I('<path d="M4 6h16M4 12h16M4 18h16"/>'),
    close: I('<path d="M6 6l12 12M18 6 6 18"/>'),
    theme: I('<circle cx="12" cy="12" r="8"/><path d="M12 4v16a8 8 0 0 0 0-16z" fill="currentColor"/>'),
    wallet: I('<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/>'),
    down: I('<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>'),
    up: I('<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>'),
    gauge: I('<path d="M12 14l4-4"/><path d="M3.3 19a10 10 0 1 1 17.4 0"/>'),
    piggy: I('<path d="M19 9c1.2.3 2 1.3 2 2.5V13h-2l-1 3h-2v2h-3v-2H9v2H6v-2.5A6 6 0 0 1 9 5h3a7 7 0 0 1 7 4z"/><circle cx="15" cy="10" r=".6" fill="currentColor"/>'),
    sparkle: I('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>'),
    copy: I('<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>'),
    check: I('<path d="m5 12 5 5L20 7"/>'),
    x: I('<path d="M6 6l12 12M18 6 6 18"/>'),
    users: I('<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3"/>'),
    eye: I('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>')
  };
  BP.logoMark = '<span class="brand-mark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18"/><path d="M15 15h2"/></svg></span>';

  /* ---------- money & dates ---------- */
  const SYMBOLS = { PKR: "Rs", USD: "$", EUR: "€", GBP: "£", AED: "AED", SAR: "SAR", INR: "₹", CAD: "C$", AUD: "A$" };
  BP.currencies = Object.keys(SYMBOLS);
  BP.currency = "PKR";
  BP.money = function (n, currency) {
    const c = currency || BP.currency;
    const sym = SYMBOLS[c] || c;
    const v = Number(n) || 0;
    const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    return (v < 0 ? "−" : "") + sym + (sym.length > 1 ? " " : "") + s;
  };
  BP.usd = (cents) => "$" + ((Number(cents) || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const pad = (n) => String(n).padStart(2, "0");
  BP.todayISO = function () { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  BP.monthKey = function (d) { d = d || new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-01"; };
  BP.addMonths = function (key, n) { const [y, m] = key.split("-").map(Number); const d = new Date(y, m - 1 + n, 1); return BP.monthKey(d); };
  BP.monthEnd = function (key) { const [y, m] = key.split("-").map(Number); const d = new Date(y, m, 0); return y + "-" + pad(m) + "-" + pad(d.getDate()); };
  BP.monthLabel = function (key, short) {
    const [y, m] = key.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: short ? "short" : "long", year: "numeric" });
  };
  BP.dateLabel = function (iso) {
    if (!iso) return "—";
    const d = iso.length <= 10 ? new Date(iso + "T00:00:00") : new Date(iso);
    return d.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" });
  };
  BP.dateTimeLabel = (iso) => iso ? new Date(iso).toLocaleString("en-US", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "—";
  BP.initials = (name) => String(name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("") || "?";

  /* ---------- category templates (auto-generate) ---------- */
  BP.COLORS = ["#0d9488", "#2563eb", "#7c3aed", "#db2777", "#ea580c", "#ca8a04", "#16a34a", "#0891b2", "#dc2626", "#64748b"];
  BP.CATEGORY_TEMPLATES = [
    { name: "Rent & Housing",     color: "#7c3aed", pct: 30 },
    { name: "Food & Groceries",   color: "#16a34a", pct: 20 },
    { name: "Bills & Utilities",  color: "#0891b2", pct: 10 },
    { name: "Transport & Fuel",   color: "#ea580c", pct: 10 },
    { name: "Education",          color: "#2563eb", pct: 10 },
    { name: "Health",             color: "#dc2626", pct: 5 },
    { name: "Shopping",           color: "#ca8a04", pct: 8 },
    { name: "Entertainment",      color: "#db2777", pct: 7 },
    { name: "Savings",            color: "#0d9488", pct: 0 },
    { name: "Family & Gifts",     color: "#64748b", pct: 0 }
  ];

  /* ---------- plan helpers ---------- */
  BP.planName = (id) => ({ trial: "Free Trial", basic: "Basic", pro: "Pro", luxury: "Luxury" }[id] || "No plan");
  BP.canWrite = function (silent) {
    const ok = BP.ctx && BP.ctx.access && BP.ctx.access.has_access;
    if (!ok && !silent) BP.toast("Your trial or subscription has ended. Choose a plan to keep adding data.", "warning");
    return !!ok;
  };
  BP.limit = (key) => (BP.ctx && BP.ctx.access && BP.ctx.access.limits) ? BP.ctx.access.limits[key] : null;
  BP.feature = (key) => !!(BP.ctx && BP.ctx.access && BP.ctx.access.limits && BP.ctx.access.limits.features && BP.ctx.access.limits.features[key]);

  /* ---------- shell ---------- */
  const NAV = [
    { id: "dashboard", label: "Dashboard", href: "dashboard.html", icon: "dashboard" },
    { id: "budgets", label: "Budgets", href: "budgets.html", icon: "budgets" },
    { id: "transactions", label: "Transactions", href: "transactions.html", icon: "transactions" },
    { id: "plans", label: "Plans & Billing", href: "plans.html", icon: "plans" },
    { id: "profile", label: "Profile & Settings", href: "profile.html", icon: "profile" }
  ];

  BP.initShell = async function (opts = {}) {
    const app = document.getElementById("app");
    const loader = document.getElementById("loader");
    let auth;
    try {
      auth = await BP.requireAuth({ admin: opts.admin });
    } catch (err) {
      if (err.message === "not-configured" && loader) loader.hidden = true;
      else if (!["redirect", "suspended", "not-admin"].includes(err.message) && loader)
        loader.innerHTML = "<p>" + BP.escape(BP.friendlyError(err)) + '</p><a class="btn btn-ghost" href="login.html">Back to log in</a>';
      throw err;
    }
    const { user, access } = auth;
    const [{ data: profile }, { data: settings }] = await Promise.all([
      sb.from("profiles").select("*").eq("id", user.id).single(),
      sb.from("user_settings").select("*").eq("user_id", user.id).single()
    ]);
    BP.ctx = { user, access, profile: profile || {}, settings: settings || {} };
    BP.currency = (settings && settings.currency) || "PKR";
    if (settings && settings.theme && BP.getTheme() === "system" && settings.theme !== "system") BP.applyTheme(settings.theme);

    // last seen (fire and forget)
    sb.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", user.id).then(() => {});

    renderShell(app, opts);
    if (loader) loader.hidden = true;
    app.hidden = false;
    return BP.ctx;
  };

  function renderShell(app, opts) {
    const page = app.dataset.page;
    const title = app.dataset.title || "";
    const { access, profile, user } = BP.ctx;
    const isAdmin = ["admin", "super_admin"].includes(access.role);

    const pageNodes = Array.from(app.childNodes);
    const actions = app.querySelector("[data-topbar-actions]");

    const navHtml = NAV.map((n) =>
      '<a href="' + n.href + '"' + (n.id === page ? ' class="active" aria-current="page"' : "") + ">" + BP.icons[n.icon] + "<span>" + n.label + "</span></a>").join("") +
      (isAdmin ? '<p class="nav-label">Administration</p><a href="admin.html"' + (page === "admin" ? ' class="active" aria-current="page"' : "") + ">" + BP.icons.admin + "<span>Admin Panel</span></a>" : "");

    let chip = "";
    if (access.subscription_status === "trialing" && access.has_access) {
      const left = access.trial_days_left;
      chip = '<div class="plan-chip"><strong>Free trial</strong><span class="muted">' + left + " of 30 days left</span>" +
        '<div class="bar' + (left <= 5 ? " warn" : "") + '"><i style="width:' + Math.max(4, (left / 30) * 100) + '%"></i></div>' +
        '<a href="plans.html">See plans</a></div>';
    } else if (access.has_access) {
      chip = '<div class="plan-chip"><strong>' + BP.planName(access.effective_plan) + " plan</strong>" +
        (access.period_end && !String(access.period_end).startsWith("2999") ? '<span class="muted">Renews ' + BP.dateLabel(access.period_end) + "</span>" : '<span class="muted">Active</span>') + "</div>";
    } else {
      chip = '<div class="plan-chip"><strong>No active plan</strong><span class="muted">Your data is read-only.</span><a href="plans.html">Choose a plan</a></div>';
    }

    const name = profile.full_name || user.email;
    app.innerHTML =
      '<div class="shell" id="shell">' +
        '<aside class="sidebar" id="sidebar" aria-label="Main navigation">' +
          '<a class="brand" href="dashboard.html">' + BP.logoMark + "Budget Pro</a>" +
          '<nav class="nav">' + navHtml + "</nav>" +
          '<div class="sidebar-foot">' + chip +
            '<div class="user-chip"><span class="avatar">' + BP.escape(BP.initials(name)) + '</span><span class="who"><b>' + BP.escape(name) + "</b><span>" + BP.escape(user.email) + "</span></span>" +
            '<button class="mini-btn" type="button" data-logout aria-label="Log out" title="Log out">' + BP.icons.logout + "</button></div>" +
          "</div>" +
        "</aside>" +
        '<div class="scrim" data-close-nav></div>' +
        '<div class="main">' +
          '<header class="topbar">' +
            '<button class="icon-btn menu-btn" type="button" data-open-nav aria-label="Open menu">' + BP.icons.menu + "</button>" +
            "<h1>" + BP.escape(title) + "</h1>" +
            '<div class="actions" id="topActions"></div>' +
            '<button class="icon-btn" type="button" data-theme-toggle aria-label="Switch light or dark mode">' + BP.icons.theme + "</button>" +
          "</header>" +
          '<main class="content" id="content"></main>' +
        "</div>" +
      "</div>";

    const content = document.getElementById("content");
    // banners
    if (!access.has_access) {
      content.insertAdjacentHTML("beforeend", '<div class="app-banner danger"><span><strong>Your ' + (access.subscription_status === "trialing" || access.subscription_plan === "trial" ? "free trial" : "subscription") + " has ended.</strong> You can still view your data, but adding or editing is paused.</span><a class=\"btn btn-primary\" href=\"plans.html\">Choose a plan</a></div>");
    } else if (access.subscription_status === "trialing" && access.trial_days_left <= 7) {
      content.insertAdjacentHTML("beforeend", '<div class="app-banner warn"><span><strong>' + access.trial_days_left + " day" + (access.trial_days_left === 1 ? "" : "s") + " left</strong> in your free trial.</span><a class=\"btn btn-ghost\" href=\"plans.html\">See plans</a></div>");
    }
    pageNodes.forEach((n) => { if (n !== actions) content.appendChild(n); });
    if (actions) { actions.removeAttribute("data-topbar-actions"); document.getElementById("topActions").appendChild(actions); actions.style.display = "contents"; }

    const shell = document.getElementById("shell");
    document.addEventListener("click", (e) => {
      if (e.target.closest("[data-open-nav]")) shell.classList.add("nav-open");
      if (e.target.closest("[data-close-nav]") || e.target.closest(".nav a")) shell.classList.remove("nav-open");
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") shell.classList.remove("nav-open"); });
  }

  /* ---------- modal ---------- */
  BP.modal = function ({ title, html, submitText = "Save", wide = false, danger = false, onOpen, onSubmit, hideSubmit = false }) {
    return new Promise((resolve) => {
      const lastFocus = document.activeElement;
      const back = document.createElement("div");
      back.className = "modal-backdrop";
      back.innerHTML =
        '<form class="modal' + (wide ? " wide" : "") + '" role="dialog" aria-modal="true" aria-labelledby="modalTitle" novalidate>' +
          '<div class="modal-head"><h2 id="modalTitle">' + BP.escape(title) + '</h2><button class="mini-btn" type="button" data-close aria-label="Close">' + BP.icons.close + "</button></div>" +
          '<div class="modal-body"><div class="form-alert" role="alert" hidden></div>' + html + "</div>" +
          '<div class="modal-foot"><button class="btn btn-ghost" type="button" data-close>' + (hideSubmit ? "Close" : "Cancel") + "</button>" +
          (hideSubmit ? "" : '<button class="btn ' + (danger ? "btn-danger" : "btn-primary") + '" type="submit">' + BP.escape(submitText) + "</button>") + "</div>" +
        "</form>";
      document.body.appendChild(back);
      const form = back.querySelector("form");
      const close = (val) => { back.remove(); document.removeEventListener("keydown", onKey); if (lastFocus && lastFocus.focus) lastFocus.focus(); resolve(val); };
      const onKey = (e) => { if (e.key === "Escape") close(null); };
      document.addEventListener("keydown", onKey);
      back.addEventListener("mousedown", (e) => { if (e.target === back) close(null); });
      back.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => close(null)));
      if (onOpen) onOpen(form);
      const first = form.querySelector(".modal-body input:not([type=hidden]):not([type=radio]):not([type=checkbox]), .modal-body select, .modal-body textarea");
      setTimeout(() => (first || form.querySelector("[type=submit]") || form).focus(), 30);
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        BP.clearErrors(form);
        const btn = form.querySelector("[type=submit]");
        BP.setLoading(btn, true, "Saving…");
        try {
          const result = onSubmit ? await onSubmit(form) : true;
          if (result !== false) close(result === undefined ? true : result);
        } catch (err) {
          BP.formAlert(form, BP.friendlyError(err));
        } finally {
          if (document.body.contains(btn)) BP.setLoading(btn, false);
        }
      });
    });
  };

  BP.confirm = function ({ title = "Are you sure?", message = "", confirmText = "Delete", danger = true } = {}) {
    return BP.modal({ title, html: "<p>" + BP.escape(message) + "</p>", submitText: confirmText, danger, onSubmit: () => true }).then((v) => !!v);
  };

  /* ---------- empty state ---------- */
  BP.emptyState = (icon, title, text, actionHtml) =>
    '<div class="empty"><div class="state-icon">' + (BP.icons[icon] || "") + "</div><h3>" + BP.escape(title) + "</h3><p>" + BP.escape(text) + "</p>" + (actionHtml || "") + "</div>";

  /* ---------- charts (Chart.js) ---------- */
  const charts = {};
  BP.cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  BP.chart = function (id, config) {
    if (!window.Chart) return null;
    if (charts[id]) charts[id].destroy();
    const ink = BP.cssVar("--muted"), line = BP.cssVar("--line");
    Chart.defaults.color = ink;
    Chart.defaults.borderColor = line;
    Chart.defaults.font.family = BP.cssVar("--font-body") || "Inter, sans-serif";
    const canvas = document.getElementById(id);
    if (!canvas) return null;
    charts[id] = new Chart(canvas, config);
    return charts[id];
  };
  // redraw charts when theme changes
  const redrawers = [];
  BP.onThemeChange = (fn) => redrawers.push(fn);
  document.addEventListener("bp:theme", () => setTimeout(() => redrawers.forEach((fn) => fn()), 30));
})();
