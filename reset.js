/* BUDGET PRO · reset.js
   The reset email link opens this page with a one-time token in the URL.
   supabase-js reads it automatically and fires PASSWORD_RECOVERY. */
(function () {
  const checking = BP.$("#checkingView");
  const resetView = BP.$("#resetView");
  const invalidView = BP.$("#invalidView");
  const form = BP.$("#resetForm");
  const password = BP.$("#password");
  const confirm = BP.$("#confirm");
  const btn = BP.$("#resetBtn");
  const strength = BP.$("#strength");
  let decided = false;

  if (!BP.ensureConfigured()) { checking.hidden = true; invalidView.hidden = false; return; }

  function show(view) {
    if (decided) return;
    decided = true;
    checking.hidden = true;
    view.hidden = false;
  }

  // link errors come back in the URL hash, e.g. #error=access_denied&error_code=otp_expired
  if (/error=|error_code=/.test(window.location.hash)) { show(invalidView); return; }

  sb.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY" && session) show(resetView);
  });

  // give the library a moment to read the token from the link
  setTimeout(async () => {
    if (decided) return;
    const { data } = await sb.auth.getSession();
    const cameFromLink = /access_token|type=recovery|code=/.test(window.location.href);
    show(data.session && cameFromLink ? resetView : invalidView);
  }, 1500);

  password.addEventListener("input", () => {
    strength.dataset.score = password.value ? Math.max(1, BP.passwordScore(password.value)) : 0;
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    BP.clearErrors(form);
    const problems = BP.passwordProblems(password.value);
    let ok = true;
    if (problems.length) { BP.fieldError(password, "Password needs " + problems.join(", ") + "."); ok = false; }
    if (confirm.value !== password.value) { BP.fieldError(confirm, "Passwords don't match."); ok = false; }
    if (!ok) return;

    BP.setLoading(btn, true, "Updating…");
    try {
      const { error } = await sb.auth.updateUser({ password: password.value });
      if (error) throw error;
      await sb.auth.signOut();
      window.location.replace("login.html?msg=password-reset");
    } catch (err) {
      BP.formAlert(form, BP.friendlyError(err));
    } finally {
      BP.setLoading(btn, false);
    }
  });
})();
