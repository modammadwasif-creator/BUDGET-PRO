/* BUDGET PRO · register.js */
(function () {
  const form = BP.$("#registerForm");
  const fullName = BP.$("#fullName");
  const email = BP.$("#email");
  const password = BP.$("#password");
  const confirm = BP.$("#confirm");
  const terms = BP.$("#terms");
  const btn = BP.$("#registerBtn");
  const strength = BP.$("#strength");
  let sentEmail = "";

  if (!BP.ensureConfigured()) { btn.disabled = true; return; }
  BP.redirectIfLoggedIn();

  password.addEventListener("input", () => {
    strength.dataset.score = password.value ? Math.max(1, BP.passwordScore(password.value)) : 0;
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    BP.clearErrors(form);

    const name = fullName.value.trim();
    const mail = email.value.trim().toLowerCase();
    let ok = true;

    if (name.length < 2) { BP.fieldError(fullName, "Enter your full name."); ok = false; }
    if (!BP.isEmail(mail)) { BP.fieldError(email, "Enter a valid email address."); ok = false; }
    const problems = BP.passwordProblems(password.value);
    if (problems.length) { BP.fieldError(password, "Password needs " + problems.join(", ") + "."); ok = false; }
    if (confirm.value !== password.value) { BP.fieldError(confirm, "Passwords don't match."); ok = false; }
    if (!terms.checked) { BP.formAlert(form, "Please accept the Terms of Service and Privacy Policy."); ok = false; }
    if (!ok) return;

    BP.setLoading(btn, true, "Creating account…");
    try {
      const { data, error } = await sb.auth.signUp({
        email: mail,
        password: password.value,
        options: {
          data: { full_name: name },                          // only the name; role is set by the database
          emailRedirectTo: BP.pageUrl("login.html?msg=verified")
        }
      });
      if (error) throw error;

      // Supabase returns a user with no identities when the email is already registered
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        BP.formAlert(form, "An account with this email already exists. Try logging in or reset your password.");
        return;
      }

      if (data.session) {
        // email confirmation is turned off in Supabase → user is logged in right away
        window.location.replace("dashboard.html");
        return;
      }

      sentEmail = mail;
      BP.$("#sentTo").textContent = mail;
      BP.$("#registerView").hidden = true;
      BP.$("#checkEmailView").hidden = false;
    } catch (err) {
      BP.formAlert(form, BP.friendlyError(err));
    } finally {
      BP.setLoading(btn, false);
    }
  });

  BP.$("#resendBtn").addEventListener("click", async (e) => {
    const b = e.currentTarget;
    const box = BP.$("#resendForm");
    BP.setLoading(b, true, "Sending…");
    try {
      const { error } = await sb.auth.resend({
        type: "signup",
        email: sentEmail,
        options: { emailRedirectTo: BP.pageUrl("login.html?msg=verified") }
      });
      if (error) throw error;
      BP.formAlert(box, "Sent again. Check your inbox and spam folder.", "success");
    } catch (err) {
      BP.formAlert(box, BP.friendlyError(err));
    } finally {
      BP.setLoading(b, false);
    }
  });
})();
