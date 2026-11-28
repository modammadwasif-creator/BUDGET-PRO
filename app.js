/* =====================================================================
   BUDGET PRO · app.js
   Shared helpers used by every page: theme, toasts, loading buttons,
   validation, friendly errors, and auth guards.
   Everything lives on window.BP.
   ===================================================================== */
(function () {
  const BP = {};

  /* ---------- theme (light / dark / system) ---------- */
  const THEME_KEY = "bp-theme";
  BP.getTheme = function () {
    try { return localStorage.getItem(THEME_KEY) || "system"; } catch (e) { return "system"; }
  };
  BP.applyTheme = function (theme) {
    const root = document.documentElement;
    if (theme === "light" || theme === "dark") root.setAttribute("data-theme", theme);
    else root.removeAttribute("data-theme");
  };
  BP.isDark = function () {
    const t = document.documentElement.getAttribute("data-theme");
    if (t) return t === "dark";
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  };
  BP.toggleTheme = function () {
    const next = BP.isDark() ? "light" : "dark";
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    BP.applyTheme(next);
    document.dispatchEvent(new CustomEvent("bp:theme", { detail: next }));
  };
  BP.applyTheme(BP.getTheme());

  /* ---------- tiny DOM helpers ---------- */
  BP.$ = (sel, root) => (root || document).querySelector(sel);
  BP.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  BP.escape = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  BP.pageUrl = (file) => new URL(file, window.location.href).href;
  BP.param = (name) => new URLSearchParams(window.location.search).get(name);

  /* ---------- toasts ---------- */
  BP.toast = function (message, type = "info", ms = 4500) {
    let box = document.getElementById("toasts");
    if (!box) {
      box = document.createElement("div");
      box.id = "toasts";
      box.className = "toasts";
      box.setAttribute("aria-live", "polite");
      document.body.appendChild(box);
    }
    const el = document.createElement("div");
    el.className = "toast toast-" + type;
    el.innerHTML = '<span class="toast-dot"></span><span>' + BP.escape(message) + "</span>";
    box.appendChild(el);
    setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 300); }, ms);
  };

  /* ---------- button loading state ---------- */
  BP.setLoading = function (btn, loading, text) {
    if (!btn) return;
    if (loading) {
      btn.dataset.label = btn.dataset.label || btn.innerHTML;
      btn.disabled = true;
      btn.classList.add("is-loading");
      btn.innerHTML = '<span class="spinner" aria-hidden="true"></span>' + BP.escape(text || "Please wait…");
    } else {
      btn.disabled = false;
      btn.classList.remove("is-loading");
      if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
    }
  };

  /* ---------- form field errors ---------- */
  BP.fieldError = function (input, message) {
    const field = input.closest(".field");
    if (!field) return;
    let msg = field.querySelector(".field-error");
    if (!msg) {
      msg = document.createElement("p");
      msg.className = "field-error";
      field.appendChild(msg);
    }
    msg.textContent = message || "";
    input.setAttribute("aria-invalid", message ? "true" : "false");
  };
  BP.clearErrors = function (form) {
    BP.$$(".field-error", form).forEach((e) => (e.textContent = ""));
    BP.$$("[aria-invalid]", form).forEach((e) => e.setAttribute("aria-invalid", "false"));
    const banner = BP.$(".form-alert", form);
    if (banner) banner.hidden = true;
  };
  BP.formAlert = function (form, message, type = "error") {
    const banner = BP.$(".form-alert", form);
    if (!banner) return BP.toast(message, type);
    banner.className = "form-alert form-alert-" + type;
    banner.textContent = message;
    banner.hidden = false;
  };

  /* ---------- validation ---------- */
  BP.isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());
  BP.passwordProblems = function (pw) {
    const p = [];
    if (pw.length < 8) p.push("at least 8 characters");
    if (!/[A-Za-z]/.test(pw)) p.push("a letter");
    if (!/[0-9]/.test(pw)) p.push("a number");
    return p;
  };
  BP.passwordScore = function (pw) {
    let s = 0;
    if (pw.length >= 8) s++;
    if (pw.length >= 12) s++;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
    if (/[0-9]/.test(pw)) s++;
    if (/[^A-Za-z0-9]/.test(pw)) s++;
    return Math.min(4, s);
  };

  /* ---------- turn Supabase errors into plain English ---------- */
  BP.friendlyError = function (err) {
    const m = ((err && (err.message || err.error_description)) || String(err || "")).toLowerCase();
    if (m.includes("invalid login credentials")) return "Email or password is incorrect.";
    if (m.includes("email not confirmed")) return "Please verify your email first. Check your inbox for the link.";
    if (m.includes("user already registered")) return "An account with this email already exists. Try logging in.";
    if (m.includes("rate limit") || m.includes("too many") || m.includes("security purposes"))
      return "Too many attempts. Please wait a minute and try again.";
    if (m.includes("password should be") || m.includes("weak password"))
      return "Password is too weak. Use at least 8 characters with letters and numbers.";
    if (m.includes("same password") || m.includes("different from the old"))
      return "New password must be different from your old password.";
    if (m.includes("failed to fetch") || m.includes("network"))
      return "Can't reach the server. Check your internet connection.";
    if (m.includes("subscription_required"))
      return "Your trial or subscription has ended. Choose a plan to keep adding data.";
    if (m.includes("plan_limit")) return (err.message || "").replace(/^plan_limit:\s*/i, "") + ". Upgrade for more.";
    if (m.includes("jwt") || m.includes("session")) return "Your session expired. Please log in again.";
    return (err && err.message) || "Something went wrong. Please try again.";
  };

  /* ---------- config check ---------- */
  BP.ensureConfigured = function () {
    if (window.BP_NOT_CONFIGURED || !window.sb) {
      const bar = document.createElement("div");
      bar.className = "config-warning";
      bar.innerHTML = "<strong>Not connected to Supabase.</strong> Open <code>js/config.js</code> and paste your Project URL and anon key, then reload.";
      document.body.prepend(bar);
      return false;
    }
    return true;
  };

  /* ---------- auth guards ---------- */
  // Load the current user's access info from the database (server time, plan, role, status)
  BP.loadAccess = async function () {
    const { data, error } = await window.sb.rpc("get_my_access");
    if (error) throw error;
    return data;
  };

  // For login/register pages: send logged-in users straight to the dashboard
  BP.redirectIfLoggedIn = async function (target = "dashboard.html") {
    if (!window.sb) return;
    const { data } = await window.sb.auth.getSession();
    if (data.session) window.location.replace(target);
  };

  // For app pages: must be logged in and not suspended. Returns { user, access }.
  BP.requireAuth = async function (opts = {}) {
    if (!BP.ensureConfigured()) throw new Error("not-configured");
    const { data } = await window.sb.auth.getSession();
    if (!data.session) {
      const next = encodeURIComponent(window.location.pathname.split("/").pop() || "dashboard.html");
      window.location.replace("login.html?next=" + next);
      throw new Error("redirect");
    }
    const access = await BP.loadAccess();
    if (!access || access.account_status === "suspended") {
      await window.sb.auth.signOut();
      window.location.replace("login.html?msg=suspended");
      throw new Error("suspended");
    }
    if (opts.admin && !["admin", "super_admin"].includes(access.role)) {
      window.location.replace("dashboard.html");
      throw new Error("not-admin");
    }
    return { user: data.session.user, access };
  };

  BP.logout = async function () {
    if (window.sb) await window.sb.auth.signOut();
    window.location.replace("login.html?msg=logged-out");
  };

  /* ---------- password show/hide + theme buttons (auto-wired) ---------- */
  document.addEventListener("click", (e) => {
    const eye = e.target.closest("[data-toggle-password]");
    if (eye) {
      const input = document.getElementById(eye.getAttribute("data-toggle-password"));
      if (input) {
        const show = input.type === "password";
        input.type = show ? "text" : "password";
        eye.setAttribute("aria-label", show ? "Hide password" : "Show password");
        eye.setAttribute("aria-pressed", show ? "true" : "false");
      }
    }
    if (e.target.closest("[data-theme-toggle]")) BP.toggleTheme();
    if (e.target.closest("[data-logout]")) { e.preventDefault(); BP.logout(); }
  });

  window.BP = BP;
})();
