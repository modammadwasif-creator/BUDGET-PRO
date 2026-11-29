/* BUDGET PRO · plans.js — current plan, pricing cards (from the database), payment history.
   Checkout is connected in the payments step; until then the buttons say so honestly. */
(async function () {
  let ctx;
  try { ctx = await BP.initShell(); } catch (e) { return; }
  const { access, user } = ctx;
  const PAYMENTS_LIVE = false;   // becomes true once the payment gateway is connected (Step 5)

  /* ----- current plan ----- */
  const cur = BP.$("#currentPlan");
  let status, detail;
  if (access.subscription_status === "trialing" && access.has_access) {
    status = '<span class="pill brand">Free trial</span>';
    detail = "<b>" + access.trial_days_left + " days left.</b> Your trial ends on " + BP.dateLabel(access.trial_end) + ". Pick a plan before then to keep adding budgets and expenses.";
  } else if (access.has_access) {
    status = '<span class="pill good">' + BP.escape(BP.planName(access.effective_plan)) + "</span>";
    detail = String(access.period_end).startsWith("2999") ? "Lifetime access (platform owner)."
      : (access.cancel_at_period_end ? "Cancelled. Access continues until " : "Renews on ") + BP.dateLabel(access.period_end) + ".";
  } else {
    status = '<span class="pill bad">No active plan</span>';
    detail = "Your trial or subscription has ended. Your data is safe and readable. Choose a plan to start adding again.";
  }
  cur.innerHTML = '<div class="panel-head" style="margin:0"><div><h2>Your plan ' + status + '</h2><p style="margin-top:6px">' + detail + "</p></div></div>";

  /* ----- plan cards from the database ----- */
  const { data: plans, error } = await sb.from("subscription_plans").select("*").eq("is_public", true).order("sort_order");
  if (error) { BP.$("#plans").innerHTML = '<div class="panel">' + BP.escape(BP.friendlyError(error)) + "</div>"; }
  else {
    const check = BP.icons.check, x = BP.icons.x;
    const lim = (v, one, many) => v ? "Up to " + v + " " + (v === 1 ? one : many) : "Unlimited " + many;
    BP.$("#plans").innerHTML = plans.map((p) => {
      const f = p.features || {};
      const isCurrent = access.has_access && access.effective_plan === p.id;
      const items = [
        [true, lim(p.max_budgets, "budget", "budgets") + " per month"],
        [true, lim(p.max_categories, "category", "categories") + " per budget"],
        [true, p.history_months ? p.history_months + " months of reports" : "Full report history"],
        [true, "Expense & income tracking"],
        [!!f.advanced_analytics, "Advanced analytics"],
        [!!f.export, "Report export (CSV)"],
        [!!f.premium_analytics, "Premium analytics"],
        [!!f.priority_support, "Priority support"]
      ];
      return '<article class="plan' + (p.id === "pro" ? " featured" : "") + '">' +
        (p.id === "pro" ? '<span class="pill brand ribbon">Most popular</span>' : "") +
        "<div><h3>" + BP.escape(p.name) + '</h3><div class="price">' + BP.usd(p.price_cents).replace(".00", "") + "<small> / month</small></div></div>" +
        "<ul>" + items.map(([on, t]) => '<li class="' + (on ? "" : "off") + '">' + (on ? check : x) + "<span>" + t + "</span></li>").join("") + "</ul>" +
        (isCurrent ? '<button class="btn btn-ghost btn-block" type="button" disabled>Current plan</button>'
          : '<button class="btn ' + (p.id === "pro" ? "btn-primary" : "btn-ghost") + ' btn-block" type="button" data-plan="' + p.id + '">Choose ' + BP.escape(p.name) + "</button>") +
        "</article>";
    }).join("");
  }

  BP.$("#plans").addEventListener("click", (e) => {
    const b = e.target.closest("[data-plan]");
    if (!b) return;
    if (!PAYMENTS_LIVE) {
      BP.modal({
        title: "Online payments are being set up",
        hideSubmit: true,
        html: "<p>Card payments for the " + BP.escape(BP.planName(b.dataset.plan)) + " plan will open here very soon.</p>" +
          (access.has_access ? '<p class="muted">You can keep using Budget Pro on your current plan in the meantime.</p>' : '<p class="muted">Contact support from your Profile page if you need access now.</p>')
      });
    }
  });

  /* ----- payment history ----- */
  const { data: pays } = await sb.from("payments").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50);
  BP.$("#payments").innerHTML = (pays && pays.length)
    ? '<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Plan</th><th>Status</th><th class="right">Amount</th></tr></thead><tbody>' +
      pays.map((p) => "<tr><td>" + BP.dateLabel(p.paid_at || p.created_at) + "</td><td>" + BP.escape(BP.planName(p.plan_id)) + "</td>" +
        '<td><span class="pill ' + ({ paid: "good", failed: "bad", refunded: "warn" }[p.status] || "") + '">' + BP.escape(p.status) + "</span></td>" +
        '<td class="right num">' + BP.usd(p.amount_cents) + "</td></tr>").join("") + "</tbody></table></div>"
    : BP.emptyState("wallet", "No payments yet", "Your invoices and receipts will appear here after your first payment.");
})();
