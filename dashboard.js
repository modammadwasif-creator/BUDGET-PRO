/* BUDGET PRO · dashboard.js */
(async function () {
  let ctx;
  try { ctx = await BP.initShell(); } catch (e) { return; }
  const uid = ctx.user.id;
  let month = BP.monthKey();
  let cache = {};

  BP.$("#prevMonth").onclick = () => { month = BP.addMonths(month, -1); load(); };
  BP.$("#nextMonth").onclick = () => { month = BP.addMonths(month, 1); load(); };
  BP.$("#addExpenseBtn").onclick = () => BP.openExpenseModal(null, {
    date: month === BP.monthKey() ? BP.todayISO() : month, onSaved: load
  });
  BP.onThemeChange(() => drawCharts());

  async function load() {
    BP.$("#monthLabel").textContent = BP.monthLabel(month);
    const end = BP.monthEnd(month);
    try {
      const [budgets, expenses, income, overview, recentEx, recentIn, anyBudget] = await Promise.all([
        sb.from("budgets").select("id, name, total_amount, budget_categories(id, name, color, allocated_amount)").eq("user_id", uid).eq("month", month),
        sb.from("expenses").select("id, amount, category_id, budget_id").eq("user_id", uid).gte("expense_date", month).lte("expense_date", end),
        sb.from("income").select("amount").eq("user_id", uid).gte("income_date", month).lte("income_date", end),
        sb.rpc("get_monthly_overview", { p_months: 6 }),
        sb.from("expenses").select("id, amount, description, expense_date, budget_categories(name, color)").eq("user_id", uid).order("expense_date", { ascending: false }).order("created_at", { ascending: false }).limit(8),
        sb.from("income").select("id, amount, source, income_date").eq("user_id", uid).order("income_date", { ascending: false }).limit(5),
        sb.from("budgets").select("id", { count: "exact", head: true }).eq("user_id", uid)
      ]);
      for (const r of [budgets, expenses, income, overview, recentEx, recentIn, anyBudget]) if (r.error) throw r.error;
      cache = { budgets: budgets.data, expenses: expenses.data, income: income.data, overview: overview.data,
                recentEx: recentEx.data, recentIn: recentIn.data, budgetCount: anyBudget.count || 0 };
      render();
    } catch (err) {
      BP.toast(BP.friendlyError(err), "error");
    }
  }

  function render() {
    const { budgets, expenses, income } = cache;
    const totalBudget = budgets.reduce((s, b) => s + Number(b.total_amount), 0);
    const spent = expenses.reduce((s, e) => s + Number(e.amount), 0);
    const earned = income.reduce((s, i) => s + Number(i.amount), 0);
    const remaining = totalBudget - spent;
    const pct = totalBudget ? (spent / totalBudget) * 100 : 0;
    const savings = earned - spent;
    const level = !totalBudget ? "" : pct > 100 ? "bad" : pct >= (ctx.settings.budget_alert_percent || 80) ? "warn" : "good";

    // onboarding
    const ob = BP.$("#onboarding");
    if (cache.budgetCount === 0) {
      ob.hidden = false;
      ob.innerHTML = '<section class="panel">' + BP.emptyState("sparkle", "Create your first monthly budget",
        "Set how much you plan to spend this month. We can create categories like Rent, Food and Bills for you automatically, split by sensible percentages.",
        '<a class="btn btn-primary" href="budgets.html?new=1">Create my budget</a>') + "</section>";
    } else ob.hidden = true;

    const stat = (icon, label, value, sub, cls) =>
      '<div class="stat ' + (cls || "") + '"><span class="stat-label">' + BP.icons[icon] + label + '</span><span class="stat-value">' + value + '</span><span class="stat-sub">' + sub + "</span></div>";
    BP.$("#stats").innerHTML =
      stat("wallet", "Total monthly budget", BP.money(totalBudget), budgets.length + " budget" + (budgets.length === 1 ? "" : "s") + " this month") +
      stat("down", "Total expenses", BP.money(spent), expenses.length + " transaction" + (expenses.length === 1 ? "" : "s")) +
      stat("budgets", "Remaining balance", totalBudget ? BP.money(remaining) : "—", totalBudget ? (remaining < 0 ? "Over budget" : "Left to spend") : "No budget set", totalBudget ? (remaining < 0 ? "bad" : "good") : "") +
      stat("gauge", "Budget utilization", totalBudget ? pct.toFixed(1) + "%" : "—", totalBudget ? "of budget used" : "No budget set", level) +
      stat("piggy", "Monthly savings", earned ? BP.money(savings) : "—", earned ? "Income " + BP.money(earned) + " − expenses" : '<a href="transactions.html?tab=income">Add income</a> to see savings', earned ? (savings < 0 ? "bad" : "good") : "");

    // utilization bar
    const bar = BP.$("#utilBar");
    bar.className = "bar " + (level === "bad" ? "over" : level === "warn" ? "warn" : "");
    bar.firstElementChild.style.width = Math.min(pct, 100) + "%";
    bar.setAttribute("aria-valuenow", Math.round(Math.min(pct, 100)));
    const pill = BP.$("#utilPill");
    pill.className = "pill " + level;
    pill.textContent = !totalBudget ? "No budget" : level === "bad" ? "Over budget" : level === "warn" ? "Close to limit" : "On track";
    BP.$("#utilLeft").textContent = BP.money(spent) + " spent";
    BP.$("#utilRight").textContent = totalBudget ? BP.money(totalBudget) + " budget" : "";

    // recent transactions (expenses + income merged)
    const rows = [
      ...cache.recentEx.map((e) => ({ date: e.expense_date, text: e.description, cat: e.budget_categories, amount: -Number(e.amount) })),
      ...cache.recentIn.map((i) => ({ date: i.income_date, text: i.source, cat: { name: "Income", color: "#16a34a" }, amount: Number(i.amount) }))
    ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
    BP.$("#recentBody").innerHTML = rows.length ? rows.map((r) =>
      "<tr><td><b>" + BP.escape(r.text) + '</b><div class="muted small">' + BP.dateLabel(r.date) + "</div></td>" +
      '<td><span class="cell-cat"><span class="cat-dot" style="background:' + BP.escape((r.cat && r.cat.color) || "#94a3b8") + '"></span>' + BP.escape((r.cat && r.cat.name) || "Uncategorised") + "</span></td>" +
      '<td class="right num ' + (r.amount < 0 ? "" : "amount-pos") + '">' + (r.amount > 0 ? "+" : "") + BP.money(r.amount) + "</td></tr>").join("")
      : '<tr><td>' + BP.emptyState("transactions", "No transactions yet", "Add your first expense and it will show up here.") + "</td></tr>";

    // category budgets health
    const spentByCat = {};
    expenses.forEach((e) => { if (e.category_id) spentByCat[e.category_id] = (spentByCat[e.category_id] || 0) + Number(e.amount); });
    const cats = budgets.flatMap((b) => b.budget_categories || []);
    BP.$("#health").innerHTML = cats.length ? cats
      .map((c) => ({ ...c, spent: spentByCat[c.id] || 0 }))
      .sort((a, b) => b.spent - a.spent)
      .slice(0, 8)
      .map((c) => {
        const alloc = Number(c.allocated_amount);
        const p = alloc ? (c.spent / alloc) * 100 : 0;
        return '<div class="cat-row" style="--c:' + BP.escape(c.color) + ';grid-template-columns:minmax(0,1.3fr) minmax(0,1.5fr) auto">' +
          '<span class="cat-name"><span class="cat-dot" style="background:' + BP.escape(c.color) + '"></span><span>' + BP.escape(c.name) + "</span></span>" +
          '<div class="bar' + (p > 100 ? " over" : "") + '"><i style="width:' + Math.min(p, 100) + '%"></i></div>' +
          '<span class="cat-amt">' + BP.money(c.spent) + (alloc ? ' <span class="muted">/ ' + BP.money(alloc) + "</span>" : "") + "</span></div>";
      }).join("")
      : BP.emptyState("budgets", "No categories this month", "Create a budget for " + BP.monthLabel(month) + " to track spending by category.", '<a class="btn btn-ghost" href="budgets.html?new=1">Create budget</a>');

    drawCharts();
  }

  function drawCharts() {
    if (!cache.overview) return;
    const brand = BP.cssVar("--brand"), line = BP.cssVar("--line"), danger = BP.cssVar("--danger");
    BP.chart("overviewChart", {
      type: "bar",
      data: {
        labels: cache.overview.map((r) => BP.monthLabel(r.month, true)),
        datasets: [
          { label: "Budget", data: cache.overview.map((r) => Number(r.budget)), backgroundColor: line, borderRadius: 6, maxBarThickness: 28 },
          { label: "Spent", data: cache.overview.map((r) => Number(r.spent)), backgroundColor: cache.overview.map((r) => Number(r.budget) && Number(r.spent) > Number(r.budget) ? danger : brand), borderRadius: 6, maxBarThickness: 28 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: "bottom", labels: { boxWidth: 12, boxHeight: 12 } },
                   tooltip: { callbacks: { label: (c) => c.dataset.label + ": " + BP.money(c.raw) } } },
        scales: { y: { beginAtZero: true, ticks: { callback: (v) => BP.money(v) }, grid: { color: line } }, x: { grid: { display: false } } }
      }
    });

    // categories doughnut for selected month
    const byCat = {};
    const catInfo = {};
    cache.budgets.forEach((b) => (b.budget_categories || []).forEach((c) => (catInfo[c.id] = c)));
    cache.expenses.forEach((e) => {
      const key = e.category_id && catInfo[e.category_id] ? e.category_id : "_none";
      byCat[key] = (byCat[key] || 0) + Number(e.amount);
    });
    const entries = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((s, [, v]) => s + v, 0);
    const box = BP.$("#catChartBox");
    if (!entries.length) {
      box.innerHTML = BP.emptyState("budgets", "Nothing spent yet", "Category totals appear once you add expenses for " + BP.monthLabel(month) + ".");
      BP.$("#catLegend").innerHTML = "";
      return;
    }
    if (!BP.$("#categoryChart")) box.innerHTML = '<canvas id="categoryChart" aria-label="Doughnut chart of spending by category"></canvas>';
    const labels = entries.map(([k]) => (k === "_none" ? "Uncategorised" : catInfo[k].name));
    const colors = entries.map(([k]) => (k === "_none" ? "#94a3b8" : catInfo[k].color));
    BP.chart("categoryChart", {
      type: "doughnut",
      data: { labels, datasets: [{ data: entries.map(([, v]) => v), backgroundColor: colors, borderColor: BP.cssVar("--surface"), borderWidth: 2 }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: "68%",
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => c.label + ": " + BP.money(c.raw) } } } }
    });
    BP.$("#catLegend").innerHTML = entries.slice(0, 6).map(([, v], i) =>
      '<div style="display:flex;justify-content:space-between;gap:10px"><span class="cell-cat"><span class="cat-dot" style="background:' + BP.escape(colors[i]) + '"></span>' + BP.escape(labels[i]) + '</span><span class="num muted">' + BP.money(v) + " · " + Math.round((v / total) * 100) + "%</span></div>").join("");
  }

  load();
})();
