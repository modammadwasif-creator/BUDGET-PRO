/* BUDGET PRO · profile.js — profile, preferences, password, account info, notifications, support */
(async function () {
  let ctx;
  try { ctx = await BP.initShell(); } catch (e) { return; }
  const { user, profile, settings, access } = ctx;

  /* ----- profile ----- */
  const name = profile.full_name || "";
  BP.$("#bigAvatar").textContent = BP.initials(name || user.email);
  BP.$("#pName").textContent = name || "Add your name";
  BP.$("#pEmail").textContent = user.email;
  BP.$("#fullName").value = name;
  BP.$("#emailRO").value = user.email;

  BP.$("#profileForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget, input = BP.$("#fullName"), btn = BP.$("#saveProfile");
    BP.clearErrors(form);
    const v = input.value.trim();
    if (v.length < 2) return BP.fieldError(input, "Enter your full name.");
    BP.setLoading(btn, true, "Saving…");
    const { error } = await sb.from("profiles").update({ full_name: v }).eq("id", user.id);
    BP.setLoading(btn, false);
    if (error) return BP.formAlert(form, BP.friendlyError(error));
    BP.$("#pName").textContent = v;
    BP.$("#bigAvatar").textContent = BP.initials(v);
    BP.toast("Profile saved", "success");
  });

  /* ----- preferences ----- */
  BP.$("#currency").innerHTML = BP.currencies.map((c) => '<option value="' + c + '">' + c + " · " + BP.money(1000, c) + "</option>").join("");
  BP.$("#currency").value = settings.currency || "PKR";
  BP.$("#theme").value = settings.theme || "system";
  const pct = BP.$("#alertPct");
  pct.value = settings.budget_alert_percent || 80;
  const showPct = () => (BP.$("#alertPctVal").textContent = pct.value + "%");
  pct.addEventListener("input", showPct); showPct();
  BP.$("#emailNotif").checked = settings.email_notifications !== false;

  BP.$("#settingsForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget, btn = BP.$("#saveSettings");
    BP.clearErrors(form);
    const row = {
      currency: BP.$("#currency").value,
      theme: BP.$("#theme").value,
      budget_alert_percent: +pct.value,
      email_notifications: BP.$("#emailNotif").checked
    };
    BP.setLoading(btn, true, "Saving…");
    const { error } = await sb.from("user_settings").update(row).eq("user_id", user.id);
    BP.setLoading(btn, false);
    if (error) return BP.formAlert(form, BP.friendlyError(error));
    try { localStorage.setItem("bp-theme", row.theme); } catch (er) {}
    BP.applyTheme(row.theme);
    BP.currency = row.currency;
    Object.assign(ctx.settings, row);
    BP.toast("Preferences saved", "success");
  });

  /* ----- password ----- */
  BP.$("#passwordForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.currentTarget, a = BP.$("#newPw"), b = BP.$("#newPw2"), btn = BP.$("#savePw");
    BP.clearErrors(form);
    const problems = BP.passwordProblems(a.value);
    if (problems.length) return BP.fieldError(a, "Password needs " + problems.join(", ") + ".");
    if (a.value !== b.value) return BP.fieldError(b, "Passwords don't match.");
    BP.setLoading(btn, true, "Updating…");
    const { error } = await sb.auth.updateUser({ password: a.value });
    BP.setLoading(btn, false);
    if (error) return BP.formAlert(form, BP.friendlyError(error));
    a.value = b.value = "";
    BP.formAlert(form, "Password updated.", "success");
  });

  /* ----- account info ----- */
  const kv = (k, v) => "<dt>" + k + "</dt><dd>" + v + "</dd>";
  BP.$("#accountInfo").innerHTML =
    kv("User ID", '<span class="num small">' + BP.escape(user.id) + "</span>") +
    kv("Member since", BP.dateLabel(profile.created_at)) +
    kv("Account status", '<span class="pill ' + (access.account_status === "active" ? "good" : "bad") + '">' + BP.escape(access.account_status) + "</span>") +
    kv("Role", BP.escape(access.role.replace("_", " "))) +
    kv("Plan", BP.escape(BP.planName(access.effective_plan || access.subscription_plan)) + (access.has_access ? "" : ' <span class="pill bad">ended</span>')) +
    (access.subscription_status === "trialing"
      ? kv("Trial", BP.dateLabel(access.trial_start) + " → " + BP.dateLabel(access.trial_end) + " (" + access.trial_days_left + " days left)")
      : kv("Current period", access.period_start ? BP.dateLabel(access.period_start) + " → " + (String(access.period_end).startsWith("2999") ? "Lifetime" : BP.dateLabel(access.period_end)) : "—"));

  /* ----- notifications ----- */
  async function loadNotifs() {
    const { data, error } = await sb.from("notifications").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(30);
    const box = BP.$("#notifList");
    if (error) { box.textContent = BP.friendlyError(error); return; }
    if (!data.length) { box.innerHTML = BP.emptyState("check", "You're all caught up", "Budget alerts and account notices will appear here."); return; }
    box.innerHTML = '<div class="table-wrap"><table class="table"><tbody>' + data.map((n) =>
      "<tr><td style=\"width:14px\">" + (n.is_read ? "" : '<span class="cat-dot" style="background:var(--brand)" title="Unread"></span>') + "</td>" +
      "<td><b>" + BP.escape(n.title) + "</b>" + (n.body ? '<div class="muted small">' + BP.escape(n.body) + "</div>" : "") + "</td>" +
      '<td class="right muted small" style="white-space:nowrap">' + BP.dateTimeLabel(n.created_at) + "</td></tr>").join("") + "</tbody></table></div>";
  }
  BP.$("#markRead").onclick = async () => {
    const { error } = await sb.from("notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_read", false);
    if (error) return BP.toast(BP.friendlyError(error), "error");
    loadNotifs();
  };
  loadNotifs();

  /* ----- support ticket ----- */
  BP.$("#supportBtn").onclick = () => BP.modal({
    title: "Contact support",
    submitText: "Send message",
    html: (BP.feature("priority_support") ? '<p class="pill brand" style="align-self:flex-start">Priority support · Luxury plan</p>' : "") +
      '<div class="field"><label class="label" for="tSubject">Subject</label><input class="input" id="tSubject" maxlength="150" placeholder="What do you need help with?"></div>' +
      '<div class="field"><label class="label" for="tMsg">Message</label><textarea class="input" id="tMsg" rows="5" maxlength="5000" placeholder="Describe the problem or question"></textarea></div>',
    onSubmit: async (form) => {
      const s = form.querySelector("#tSubject"), m = form.querySelector("#tMsg");
      let ok = true;
      if (s.value.trim().length < 3) { BP.fieldError(s, "Add a short subject."); ok = false; }
      if (m.value.trim().length < 5) { BP.fieldError(m, "Tell us a bit more."); ok = false; }
      if (!ok) return false;
      const { error } = await sb.from("support_tickets").insert({ user_id: user.id, subject: s.value.trim(), message: m.value.trim() });
      if (error) throw error;
      BP.toast("Message sent. We'll reply by email.", "success");
    }
  });
})();
