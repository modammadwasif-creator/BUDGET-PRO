/* BUDGET PRO · forgot.js */
(function () {
  const form = BP.$("#forgotForm");
  const email = BP.$("#email");
  const btn = BP.$("#forgotBtn");

  if (!BP.ensureConfigured()) { btn.disabled = true; return; }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    BP.clearErrors(form);
    const mail = email.value.trim().toLowerCase();
    if (!BP.isEmail(mail)) { BP.fieldError(email, "Enter a valid email address."); return; }

    BP.setLoading(btn, true, "Sending…");
    try {
      const { error } = await sb.auth.resetPasswordForEmail(mail, {
        redirectTo: BP.pageUrl("reset-password.html")
      });
      // Rate-limit errors are shown; "user not found" is never revealed (privacy)
      if (error && /rate|too many|security purposes/i.test(error.message)) throw error;

      BP.$("#sentTo").textContent = mail;
      BP.$("#forgotView").hidden = true;
      BP.$("#sentView").hidden = false;
    } catch (err) {
      BP.formAlert(form, BP.friendlyError(err));
    } finally {
      BP.setLoading(btn, false);
    }
  });
})();
