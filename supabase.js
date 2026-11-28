/* =====================================================================
   BUDGET PRO · supabase.js
   Creates ONE Supabase client for the whole app: window.sb
   Load order on every page:
     1. supabase-js CDN   2. js/config.js   3. js/supabase.js   4. js/app.js
   ===================================================================== */
(function () {
  const cfg = window.BP_CONFIG || {};
  const notConfigured =
    !cfg.SUPABASE_URL || cfg.SUPABASE_URL.startsWith("PASTE_") ||
    !cfg.SUPABASE_ANON_KEY || cfg.SUPABASE_ANON_KEY.startsWith("PASTE_");

  window.BP_NOT_CONFIGURED = notConfigured;

  if (notConfigured) {
    console.error("[Budget Pro] Supabase is not configured. Open js/config.js and paste your Project URL and anon key.");
    window.sb = null;
    return;
  }
  if (!window.supabase || !window.supabase.createClient) {
    console.error("[Budget Pro] supabase-js did not load. Check your internet connection.");
    window.sb = null;
    return;
  }

  window.sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true   // reads tokens from email links (verify / reset password)
    }
  });
})();
