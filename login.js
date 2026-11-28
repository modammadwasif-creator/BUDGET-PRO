/* BUDGET PRO · login.js */
(function () {
  const form = BP.$("#loginForm");
  const email = BP.$("#email");
  const password = BP.$("#password");
  const btn = BP.$("#loginBtn");
  const resendBtn = BP.$("#resendBtn");

  if (!BP.ensureConfigured()) { btn.disabled = true; return; }

  // messages passed in the URL by other pages
  const msg = BP.param("msg");
  const messages = {
    "suspended": ["Your account has been suspended. Contact support if you think this is a mistake.", "error"],
    "logged-out": ["You have been logged out.", "info"],
    "password-reset": ["Password updated. Log in with your new password.", "success"],
    "verified": ["Email verified. You can log in now.", "success"]
  };
  if (msg && messages[msg]) BP.formAlert(form, messages[msg][0], messages[msg][1]);

  // email-verification links land here with a session in the URL
  sb.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_IN" && session && window.location.hash.includes("access_token")) {
      goNext();
    }
  });

  BP.redirectIfLoggedIn(nextPage());

  function nextPage() {
    const next = BP.param("next");
    // only allow local page names, never full URLs (prevents open redirects)
    return next && /^[a-z0-9-]+\.html$/i.test(next) ? next : "dashboard.html";
  }
  function goNext() { window.location.replace(nextPage()); }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    BP.clearErrors(form);
    resendBtn.hidden = true;

    let ok = true;
    if (!BP.isEmail(email.value)) { BP.fieldError(email, "Enter a valid email address."); ok = false; }
    if (!password.value) { BP.fieldError(password, "Enter your password."); ok = false; }
    if (!ok) return;

    BP.setLoading(btn, true, "Logging in…");
    try {
      const { error } = await sb.auth.signInWithPassword({
        email: email.value.trim().toLowerCase(),
        password: password.value
      });
      if (error) throw error;

      // server-side check: is this account suspended?
      const access = await BP.loadAccess();
      if (!access || access.account_status === "suspended") {
        await sb.auth.signOut();
        BP.formAlert(form, "Your account has been suspended. Contact support if you think this is a mistake.");
        return;
      }
      sb.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", (await sb.auth.getUser()).data.user.id).then(() => {});
      goNext();
    } catch (err) {
      BP.formAlert(form, BP.friendlyError(err));
      if (String(err.message || "").toLowerCase().includes("email not confirmed")) resendBtn.hidden = false;
    } finally {
      BP.setLoading(btn, false);
    }
  });

  resendBtn.addEventListener("click", async () => {
    if (!BP.isEmail(email.value)) { BP.fieldError(email, "Enter your email above first."); return; }
    BP.setLoading(resendBtn, true, "Sending…");
    try {
      const { error } = await sb.auth.resend({
        type: "signup",
        email: email.value.trim().toLowerCase(),
        options: { emailRedirectTo: BP.pageUrl("login.html?msg=verified") }
      });
      if (error) throw error;
      BP.formAlert(form, "Verification email sent. Check your inbox and spam folder.", "success");
      resendBtn.hidden = true;
    } catch (err) {
      BP.formAlert(form, BP.friendlyError(err));
    } finally {
      BP.setLoading(resendBtn, false);
    }
  });
})();
