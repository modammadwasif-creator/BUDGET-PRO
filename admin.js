/* BUDGET PRO · admin.js
   Admin panel. Every action is re-checked by the database (RLS + triggers + is_admin()),
   so hiding this page is not the security — the database is. */
(async function () {
  let ctx;
  try { ctx = await BP.initShell({ admin: true }); } catch (e) { return; }
  const me = ctx.user.id;
  const isSuper = ctx.access.role === "super_admin";
  const PAGE = 25;
  let userPage = 0, users = [], searchTimer, statsData = null;

  BP.$("#adminRole").textContent = isSuper ? "Super Admin" : "Admin";

  /* ----- tabs ----- */
  const loaded = {};
  function showTab(t) {
    BP.$$("[role=tab][data-tab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === t ? "true" : "false"));
    BP.$$("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== t));
    if (!loaded[t]) { loaded[t] = true; ({ overview: loadStats, users: loadUsers, payments: loadPayments, tickets: loadTickets, logs: loadLogs })[t](); }
  }
  BP.$$("[role=tab][data-tab]").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));

  /* ================= OVERVIEW ================= */
  async function loadStats() {
    const { data, error } = await sb.rpc("admin_dashboard_stats");
    if (error) { BP.$("#adminStats").innerHTML = '<div class="panel">' + BP.escape(BP.friendlyError(error)) + "</div>"; return; }
    statsData = data;
    const s = (icon, label, value, sub, cls) => '<div class="stat ' + (cls || "") + '"><span class="stat-label">' + BP.icons[icon] + label + '</span><span class="stat-value">' + value + '</span><span class="stat-sub">' + (sub || "") + "</span></div>";
    BP.$("#adminStats").innerHTML =
      s("users", "Registered users", data.total_users, data.suspended_users + " suspended") +
      s("check", "Active users", data.active_users, "Seen in the last 30 days") +
      s("sparkle", "Free trial", data.trial_users, "Trial still running") +
      s("plans", "Basic", data.basic_subscribers, "$3 / month") +
      s("plans", "Pro", data.pro_subscribers, "$7 / month") +
      s("plans", "Luxury", data.luxury_subscribers, "$15 / month") +
      s("wallet", "Total revenue", BP.usd(data.total_revenue_cents), "All paid payments", "good") +
      s("up", "This month", BP.usd(data.monthly_revenue_cents), "Revenue so far") +
      s("x", "Expired", data.expired, "Trials and plans ended", data.expired ? "warn" : "") +
      s("transactions", "Transactions", data.total_transactions, data.total_budgets + " budgets") +
      s("profile", "Open tickets", data.open_tickets, "Support requests", data.open_tickets ? "warn" : "");
    drawCharts();
  }
  function drawCharts() {
    if (!statsData) return;
    const brand = BP.cssVar("--brand");
    const bar = (id, rows, val, fmt) => BP.chart(id, {
      type: "bar",
      data: { labels: rows.map((r) => BP.monthLabel(r.month.slice(0, 10), true)), datasets: [{ data: rows.map(val), backgroundColor: brand, borderRadius: 6, maxBarThickness: 32 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => fmt(c.raw) } } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0, callback: (v) => fmt(v) } }, x: { grid: { display: false } } } }
    });
    bar("signupChart", statsData.signups_by_month, (r) => r.count, (v) => v);
    bar("revenueChart", statsData.revenue_by_month, (r) => r.cents / 100, (v) => "$" + v);
  }
  BP.onThemeChange(drawCharts);

  /* ================= USERS ================= */
  BP.$("#userSearch").addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { userPage = 0; loadUsers(); }, 300); });
  BP.$("#userFilter").addEventListener("change", () => { userPage = 0; loadUsers(); });
  BP.$("#userPrev").onclick = () => { if (userPage > 0) { userPage--; loadUsers(); } };
  BP.$("#userNext").onclick = () => { userPage++; loadUsers(); };

  function planPill(u) {
    if (u.account_status === "suspended") return '<span class="pill bad">Suspended</span>';
    if (!u.effective_plan) return '<span class="pill warn">Expired</span>';
    if (u.effective_plan === "trial") return '<span class="pill brand">Trial</span>';
    return '<span class="pill good">' + BP.escape(BP.planName(u.effective_plan)) + "</span>";
  }

  async function loadUsers() {
    BP.$("#userBody").innerHTML = '<tr><td colspan="7"><div class="skeleton" style="height:18px"></div></td></tr>';
    const { data, error } = await sb.rpc("admin_list_users", {
      p_search: BP.$("#userSearch").value.trim(), p_filter: BP.$("#userFilter").value, p_limit: PAGE, p_offset: userPage * PAGE
    });
    if (error) { BP.$("#userBody").innerHTML = '<tr><td colspan="7">' + BP.escape(BP.friendlyError(error)) + "</td></tr>"; return; }
    users = data || [];
    const total = users.length ? Number(users[0].total_count) : 0;
    BP.$("#userBody").innerHTML = users.length ? users.map((u) =>
      '<tr><td><div style="display:flex;gap:10px;align-items:center"><span class="avatar">' + BP.escape(BP.initials(u.full_name || u.email)) + "</span>" +
        '<div style="min-width:0"><b>' + BP.escape(u.full_name || "—") + "</b>" + (u.is_owner ? ' <span class="pill brand">Owner</span>' : u.role !== "user" ? ' <span class="pill">' + BP.escape(u.role.replace("_", " ")) + "</span>" : "") +
        '<div class="muted small">' + BP.escape(u.email) + "</div></div></div></td>" +
      "<td>" + planPill(u) + "</td>" +
      '<td class="small">' + BP.escape(u.subscription_status || "—") + (u.subscription_status === "trialing" && u.trial_end ? '<div class="muted">ends ' + BP.dateLabel(u.trial_end) + "</div>" : "") + "</td>" +
      '<td class="small">' + BP.dateLabel(u.created_at) + "</td>" +
      '<td class="small muted">' + (u.last_seen_at ? BP.dateTimeLabel(u.last_seen_at) : "Never") + "</td>" +
      '<td class="right num">' + u.expense_count + "</td>" +
      '<td><div class="row-actions"><button class="btn btn-ghost" type="button" data-user="' + u.id + '" style="padding:6px 12px">View</button></div></td></tr>').join("")
      : '<tr><td colspan="7">' + BP.emptyState("users", "No users found", "Try a different search or filter.") + "</td></tr>";
    BP.$("#userPageInfo").textContent = total ? "Showing " + (userPage * PAGE + 1) + "–" + (userPage * PAGE + users.length) + " of " + total : "";
    BP.$("#userPrev").disabled = userPage === 0;
    BP.$("#userNext").disabled = (userPage + 1) * PAGE >= total;
  }
  BP.$("#userBody").addEventListener("click", (e) => { const b = e.target.closest("[data-user]"); if (b) openUser(b.dataset.user); });

  /* ----- user drawer ----- */
  async function openUser(id) {
    closeDrawer();
    const back = document.createElement("div"); back.className = "drawer-backdrop"; back.id = "drawerBack";
    const dr = document.createElement("aside"); dr.className = "drawer"; dr.id = "drawer"; dr.setAttribute("role", "dialog"); dr.setAttribute("aria-modal", "true"); dr.setAttribute("aria-label", "User details");
    dr.innerHTML = '<div class="page-loader" style="min-height:200px"><span class="spinner"></span></div>';
    document.body.append(back, dr);
    back.onclick = closeDrawer;
    document.addEventListener("keydown", escClose);

    const { data, error } = await sb.rpc("admin_user_detail", { p_user: id });
    if (error || !data || !data.profile) { dr.innerHTML = "<p>" + BP.escape(error ? BP.friendlyError(error) : "User not found") + "</p>"; return; }
    const p = data.profile, s = data.subscription || {}, t = data.totals, cur = (data.settings && data.settings.currency) || "PKR";
    const m = (v) => BP.money(v, cur);
    const kv = (k, v) => "<dt>" + k + "</dt><dd>" + v + "</dd>";
    const self = p.id === me, owner = p.is_owner;
    const canSuspend = !self && !owner && (p.role === "user" || isSuper);
    const canRole = isSuper && !self && !owner;

    dr.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px">' +
        '<div style="display:flex;gap:12px;align-items:center;min-width:0"><span class="avatar" style="width:48px;height:48px">' + BP.escape(BP.initials(p.full_name || p.email)) + "</span>" +
        '<div style="min-width:0"><h2 style="font-size:1.2rem">' + BP.escape(p.full_name || "No name") + '</h2><p class="muted small" style="overflow-wrap:anywhere">' + BP.escape(p.email) + "</p></div></div>" +
        '<button class="mini-btn" type="button" id="drawerClose" aria-label="Close">' + BP.icons.close + "</button></div>" +

      '<div><p class="section-title">Account</p><dl class="kv-grid">' +
        kv("User ID", '<span class="num small">' + p.id + "</span>") +
        kv("Role", BP.escape(p.role.replace("_", " ")) + (owner ? ' <span class="pill brand">Owner</span>' : "")) +
        kv("Status", '<span class="pill ' + (p.account_status === "active" ? "good" : "bad") + '">' + p.account_status + "</span>" + (p.suspended_reason ? ' <span class="muted small">' + BP.escape(p.suspended_reason) + "</span>" : "")) +
        kv("Registered", BP.dateTimeLabel(p.created_at)) +
        kv("Last active", p.last_seen_at ? BP.dateTimeLabel(p.last_seen_at) : "Never") +
        kv("Last expense", t.last_expense ? BP.dateTimeLabel(t.last_expense) : "—") +
      "</dl></div>" +

      '<div><p class="section-title">Subscription</p><dl class="kv-grid">' +
        kv("Plan", BP.escape(BP.planName(s.plan_id)) + " " + (s.effective_plan ? '<span class="pill good">has access</span>' : '<span class="pill warn">no access</span>')) +
        kv("Status", BP.escape(s.status || "—")) +
        kv("Trial", s.trial_start ? BP.dateLabel(s.trial_start) + " → " + BP.dateLabel(s.trial_end) : "—") +
        kv("Period", s.current_period_start ? BP.dateLabel(s.current_period_start) + " → " + (String(s.current_period_end).startsWith("2999") ? "Lifetime" : BP.dateLabel(s.current_period_end)) : "—") +
        kv("Provider", BP.escape(s.provider || "—")) +
      "</dl></div>" +

      '<div><p class="section-title">Financial summary</p><div class="stats" style="grid-template-columns:repeat(2,minmax(0,1fr))">' +
        '<div class="stat"><span class="stat-label">Expenses</span><span class="stat-value" style="font-size:1.1rem">' + m(t.expense_sum) + '</span><span class="stat-sub">' + t.expenses + " transactions</span></div>" +
        '<div class="stat"><span class="stat-label">Income</span><span class="stat-value" style="font-size:1.1rem">' + m(t.income_sum) + '</span><span class="stat-sub">' + t.budgets + " budgets · " + t.categories + " categories</span></div>" +
      "</div></div>" +

      '<div><p class="section-title">Monthly report</p><div class="table-wrap" style="margin:0;padding:0"><table class="table"><thead><tr><th>Month</th><th class="right">Budget</th><th class="right">Spent</th></tr></thead><tbody>' +
        data.monthly.slice().reverse().map((r) => "<tr><td>" + BP.monthLabel(r.month.slice(0, 10), true) + '</td><td class="right num">' + m(r.budget) + '</td><td class="right num">' + m(r.spent) + "</td></tr>").join("") +
      "</tbody></table></div></div>" +

      (data.top_categories.length ? '<div><p class="section-title">Top categories</p>' + data.top_categories.map((c) =>
        '<div style="display:flex;justify-content:space-between;padding:4px 0;font-size:.9rem"><span>' + BP.escape(c.name) + '</span><span class="num">' + m(c.total) + "</span></div>").join("") + "</div>" : "") +

      '<div><p class="section-title">Payments</p>' + (data.payments.length ? data.payments.map((x) =>
        '<div style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;font-size:.9rem"><span>' + BP.dateLabel(x.paid_at || x.created_at) + " · " + BP.escape(BP.planName(x.plan_id)) + '</span><span><span class="pill ' + ({ paid: "good", failed: "bad" }[x.status] || "") + '">' + x.status + '</span> <span class="num">' + BP.usd(x.amount_cents) + "</span></span></div>").join("") : '<p class="muted small">No payments.</p>') + "</div>" +

      '<div><p class="section-title">Admin actions</p><div style="display:flex;gap:8px;flex-wrap:wrap">' +
        (canSuspend ? (p.account_status === "active"
          ? '<button class="btn btn-danger" type="button" id="actSuspend">Suspend account</button>'
          : '<button class="btn btn-primary" type="button" id="actRestore">Restore account</button>') : "") +
        (!owner ? '<button class="btn btn-ghost" type="button" id="actSub">Change subscription</button>' : "") +
        (canRole ? (p.role === "admin" ? '<button class="btn btn-ghost" type="button" id="actRole">Remove admin</button>' : '<button class="btn btn-ghost" type="button" id="actRole">Make admin</button>') : "") +
      "</div>" + (owner ? '<p class="muted small" style="margin-top:8px">The platform owner account is protected and cannot be changed.</p>' : self ? '<p class="muted small" style="margin-top:8px">You can\'t suspend or change the role of your own account.</p>' : "") + "</div>" +

      (data.admin_log.length ? '<div><p class="section-title">Admin history</p>' + data.admin_log.map((l) =>
        '<div class="small" style="padding:3px 0"><b>' + BP.escape(l.action) + '</b> <span class="muted">by ' + BP.escape(l.by || "system") + " · " + BP.dateTimeLabel(l.at) + "</span></div>").join("") + "</div>" : "");

    BP.$("#drawerClose").onclick = closeDrawer;
    const on = (id, fn) => { const el = BP.$("#" + id); if (el) el.onclick = fn; };
    on("actSuspend", () => suspendUser(p, true));
    on("actRestore", () => suspendUser(p, false));
    on("actRole", () => changeRole(p));
    on("actSub", () => changeSubscription(p, s));
  }
  function escClose(e) { if (e.key === "Escape" && !document.querySelector(".modal-backdrop")) closeDrawer(); }
  function closeDrawer() {
    ["drawer", "drawerBack"].forEach((id) => { const el = document.getElementById(id); if (el) el.remove(); });
    document.removeEventListener("keydown", escClose);
  }

  async function suspendUser(p, suspend) {
    const res = await BP.modal({
      title: suspend ? "Suspend " + (p.full_name || p.email) + "?" : "Restore " + (p.full_name || p.email) + "?",
      submitText: suspend ? "Suspend" : "Restore", danger: suspend,
      html: suspend ? '<p>They will be logged out and blocked from signing in. Their data is kept.</p><div class="field"><label class="label" for="reason">Reason <span class="muted">(shown to admins only)</span></label><input class="input" id="reason" maxlength="200" placeholder="e.g. Payment dispute"></div>'
        : "<p>They will be able to log in and use their account again.</p>",
      onSubmit: async (form) => {
        const reason = suspend ? (form.querySelector("#reason").value.trim() || null) : null;
        const { error } = await sb.from("profiles").update({ account_status: suspend ? "suspended" : "active", suspended_reason: reason }).eq("id", p.id);
        if (error) throw error;
      }
    });
    if (res) { BP.toast(suspend ? "Account suspended" : "Account restored", "success"); openUser(p.id); loadUsers(); loaded.logs = false; }
  }

  async function changeRole(p) {
    const makeAdmin = p.role !== "admin";
    const ok = await BP.confirm({
      title: makeAdmin ? "Make " + (p.full_name || p.email) + " an admin?" : "Remove admin rights?",
      message: makeAdmin ? "Admins can view all users and their financial data, suspend users and change subscriptions. Only you can manage admins." : "They will go back to being a regular user.",
      confirmText: makeAdmin ? "Make admin" : "Remove admin", danger: !makeAdmin
    });
    if (!ok) return;
    const { error } = await sb.from("profiles").update({ role: makeAdmin ? "admin" : "user" }).eq("id", p.id);
    if (error) return BP.toast(BP.friendlyError(error), "error");
    BP.toast("Role updated", "success"); openUser(p.id); loadUsers(); loaded.logs = false;
  }

  async function changeSubscription(p, s) {
    const end = s.current_period_end && !String(s.current_period_end).startsWith("2999") ? s.current_period_end.slice(0, 10) : BP.todayISO();
    const res = await BP.modal({
      title: "Change subscription",
      submitText: "Save subscription",
      html: '<p class="muted small">Use this for manual corrections. Regular payments update subscriptions automatically through the payment webhook.</p>' +
        '<div class="field-row"><div class="field"><label class="label" for="sPlan">Plan</label><select class="input" id="sPlan">' +
        ["trial", "basic", "pro", "luxury"].map((x) => '<option value="' + x + '"' + (s.plan_id === x ? " selected" : "") + ">" + BP.planName(x) + "</option>").join("") + "</select></div>" +
        '<div class="field"><label class="label" for="sStatus">Status</label><select class="input" id="sStatus">' +
        ["trialing", "active", "past_due", "canceled", "expired"].map((x) => '<option' + (s.status === x ? " selected" : "") + ">" + x + "</option>").join("") + "</select></div></div>" +
        '<div class="field"><label class="label" for="sEnd">Access until</label><input class="input" id="sEnd" type="date" value="' + end + '"><p class="hint">For "active" plans, access lasts until this date. Trials keep their own end date.</p></div>',
      onSubmit: async (form) => {
        const row = { plan_id: form.querySelector("#sPlan").value, status: form.querySelector("#sStatus").value };
        const d = form.querySelector("#sEnd").value;
        if (row.status !== "trialing") {
          if (!d) { BP.fieldError(form.querySelector("#sEnd"), "Pick a date."); return false; }
          row.current_period_end = new Date(d + "T23:59:59").toISOString();
        }
        const { data, error } = await sb.from("subscriptions").update(row).eq("user_id", p.id).select();
        if (error) throw error;
        if (!data || !data.length) throw new Error("Not allowed to change this subscription.");
      }
    });
    if (res) { BP.toast("Subscription updated", "success"); openUser(p.id); loadUsers(); loaded.logs = false; }
  }

  /* ================= PAYMENTS ================= */
  async function loadPayments() {
    const { data, error } = await sb.rpc("admin_list_payments", { p_limit: 100 });
    const box = BP.$("#paymentList");
    if (error) { box.textContent = BP.friendlyError(error); return; }
    box.innerHTML = data.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>User</th><th>Plan</th><th>Status</th><th>Provider</th><th class="right">Amount</th></tr></thead><tbody>' +
      data.map((x) => "<tr><td class=\"small\">" + BP.dateTimeLabel(x.paid_at || x.created_at) + "</td><td>" + BP.escape(x.user_email) + "</td><td>" + BP.escape(BP.planName(x.plan_id)) + "</td>" +
        '<td><span class="pill ' + ({ paid: "good", failed: "bad", refunded: "warn" }[x.status] || "") + '">' + x.status + '</span></td><td class="muted small">' + BP.escape(x.provider) + '</td><td class="right num">' + BP.usd(x.amount_cents) + "</td></tr>").join("") + "</tbody></table></div>"
      : BP.emptyState("wallet", "No payments yet", "Payments will appear here once the payment gateway is connected and customers subscribe.");
  }

  /* ================= SUPPORT ================= */
  async function loadTickets() {
    const { data, error } = await sb.from("support_tickets").select("*, profiles(email, full_name)").order("created_at", { ascending: false }).limit(100);
    const box = BP.$("#ticketList");
    if (error) { box.textContent = BP.friendlyError(error); return; }
    box.innerHTML = data.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Ticket</th><th>From</th><th>Priority</th><th>Status</th><th></th></tr></thead><tbody>' +
      data.map((t) => "<tr><td><b>" + BP.escape(t.subject) + '</b><div class="muted small">' + BP.dateTimeLabel(t.created_at) + "</div></td>" +
        "<td class=\"small\">" + BP.escape(t.profiles ? t.profiles.email : "—") + "</td>" +
        '<td><span class="pill ' + (t.priority === "high" ? "warn" : "") + '">' + t.priority + '</span></td><td><span class="pill ' + (t.status === "resolved" || t.status === "closed" ? "good" : "brand") + '">' + t.status.replace("_", " ") + "</span></td>" +
        '<td><div class="row-actions"><button class="btn btn-ghost" type="button" data-ticket="' + t.id + '" style="padding:6px 12px">Open</button></div></td></tr>').join("") + "</tbody></table></div>"
      : BP.emptyState("check", "No support tickets", "Messages sent from users' Profile page appear here.");
    box.onclick = (e) => {
      const b = e.target.closest("[data-ticket]");
      if (!b) return;
      const t = data.find((x) => x.id === b.dataset.ticket);
      BP.modal({
        title: t.subject, submitText: "Save", wide: true,
        html: '<p class="muted small">From ' + BP.escape(t.profiles ? t.profiles.email : "") + " · " + BP.dateTimeLabel(t.created_at) + "</p>" +
          '<div class="panel" style="white-space:pre-wrap">' + BP.escape(t.message) + "</div>" +
          '<div class="field"><label class="label" for="tStatus">Status</label><select class="input" id="tStatus">' +
          ["open", "in_progress", "resolved", "closed"].map((x) => '<option value="' + x + '"' + (t.status === x ? " selected" : "") + ">" + x.replace("_", " ") + "</option>").join("") + "</select></div>" +
          '<div class="field"><label class="label" for="tReply">Internal note / reply summary</label><textarea class="input" id="tReply" rows="4" maxlength="5000">' + BP.escape(t.admin_reply || "") + "</textarea>" +
          '<p class="hint">Reply to the user by email at ' + BP.escape(t.profiles ? t.profiles.email : "") + ", then note it here.</p></div>",
        onSubmit: async (form) => {
          const { error: er } = await sb.from("support_tickets").update({ status: form.querySelector("#tStatus").value, admin_reply: form.querySelector("#tReply").value.trim() || null }).eq("id", t.id);
          if (er) throw er;
          BP.toast("Ticket updated", "success"); loadTickets();
        }
      });
    };
  }

  /* ================= LOGS ================= */
  async function loadLogs() {
    const { data, error } = await sb.from("admin_activity_logs")
      .select("*, admin:profiles!admin_activity_logs_admin_id_fkey(email), target:profiles!admin_activity_logs_target_user_id_fkey(email)")
      .order("created_at", { ascending: false }).limit(100);
    const box = BP.$("#logList");
    if (error) { box.textContent = BP.friendlyError(error); return; }
    const describe = (l) => {
      const b = (l.details && l.details.before) || {}, a = (l.details && l.details.after) || {};
      const ch = [];
      ["role", "account_status", "plan_id", "status", "current_period_end"].forEach((k) => { if (k in a && JSON.stringify(a[k]) !== JSON.stringify(b[k])) ch.push(k.replace(/_/g, " ") + ": " + (b[k] == null ? "—" : String(b[k]).slice(0, 10)) + " → " + String(a[k]).slice(0, 10)); });
      return ch.join(", ") || (l.action === "owner.setup" ? "Platform owner created" : "");
    };
    box.innerHTML = data.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Admin</th><th>Action</th><th>User</th><th>Change</th></tr></thead><tbody>' +
      data.map((l) => '<tr><td class="small" style="white-space:nowrap">' + BP.dateTimeLabel(l.created_at) + "</td><td class=\"small\">" + BP.escape(l.admin ? l.admin.email : "system") + "</td>" +
        "<td><span class=\"pill\">" + BP.escape(l.action) + "</span></td><td class=\"small\">" + BP.escape(l.target ? l.target.email : "—") + '</td><td class="small muted">' + BP.escape(describe(l)) + "</td></tr>").join("") + "</tbody></table></div>"
      : BP.emptyState("admin", "No admin activity yet", "Changes admins make to users and subscriptions are recorded here.");
  }

  showTab("overview");
})();
