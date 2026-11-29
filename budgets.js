/* BUDGET PRO · budgets.js
   Monthly budgets with categories: create (auto-generate / copy last month / empty),
   edit, delete, category CRUD, and month comparison. */
(async function () {
  let ctx;
  try { ctx = await BP.initShell(); } catch (e) { return; }
  const uid = ctx.user.id;
  let month = BP.param("month") && /^\d{4}-\d{2}-01$/.test(BP.param("month")) ? BP.param("month") : BP.monthKey();
  let budgets = [];
  let spentByCat = {}, spentByBudget = {}, uncategorisedByBudget = {};

  const maxBudgets = BP.limit("max_budgets");
  const maxCats = BP.limit("max_categories");
  BP.$("#limitNote").textContent = ctx.access.has_access
    ? BP.planName(ctx.access.effective_plan) + " plan: " + (maxBudgets ? "up to " + maxBudgets + " budget" + (maxBudgets > 1 ? "s" : "") + " per month" : "unlimited budgets") +
      ", " + (maxCats ? "up to " + maxCats + " categories per budget." : "unlimited categories.")
    : "Your plan has ended. Budgets are read-only until you choose a plan.";

  BP.$("#prevMonth").onclick = () => { month = BP.addMonths(month, -1); load(); };
  BP.$("#nextMonth").onclick = () => { month = BP.addMonths(month, 1); load(); };
  BP.$("#newBudgetBtn").onclick = () => openBudgetModal();
  BP.$("#cmpRange").onchange = loadCompare;
  BP.onThemeChange(loadCompare);

  /* ---------------- load & render ---------------- */
  async function load() {
    BP.$("#monthLabel").textContent = BP.monthLabel(month);
    BP.$("#budgetList").innerHTML = '<div class="panel"><div class="skeleton" style="height:22px;width:40%"></div><div class="skeleton" style="height:60px;margin-top:14px"></div></div>';
    try {
      const [b, e] = await Promise.all([
        sb.from("budgets").select("*, budget_categories(*)").eq("user_id", uid).eq("month", month).order("created_at"),
        sb.from("expenses").select("amount, budget_id, category_id").eq("user_id", uid).gte("expense_date", month).lte("expense_date", BP.monthEnd(month))
      ]);
      if (b.error) throw b.error;
      if (e.error) throw e.error;
      budgets = b.data || [];
      spentByCat = {}; spentByBudget = {}; uncategorisedByBudget = {};
      (e.data || []).forEach((x) => {
        const a = Number(x.amount);
        if (x.budget_id) spentByBudget[x.budget_id] = (spentByBudget[x.budget_id] || 0) + a;
        if (x.category_id) spentByCat[x.category_id] = (spentByCat[x.category_id] || 0) + a;
        else if (x.budget_id) uncategorisedByBudget[x.budget_id] = (uncategorisedByBudget[x.budget_id] || 0) + a;
      });
      render();
    } catch (err) {
      BP.$("#budgetList").innerHTML = '<div class="panel">' + BP.escape(BP.friendlyError(err)) + "</div>";
    }
  }

  function render() {
    const list = BP.$("#budgetList");
    if (!budgets.length) {
      list.innerHTML = '<section class="panel">' + BP.emptyState("budgets", "No budget for " + BP.monthLabel(month),
        "Create a budget for this month. We can set up categories for you automatically or copy last month's plan.",
        ctx.access.has_access ? '<button class="btn btn-primary" type="button" id="emptyCreate">Create budget</button>' : '<a class="btn btn-primary" href="plans.html">Choose a plan</a>') + "</section>";
      const btn = BP.$("#emptyCreate");
      if (btn) btn.onclick = () => openBudgetModal();
      return;
    }
    list.innerHTML = budgets.map(budgetCard).join("");
  }

  function budgetCard(b) {
    const total = Number(b.total_amount);
    const spent = spentByBudget[b.id] || 0;
    const remaining = total - spent;
    const pct = total ? (spent / total) * 100 : 0;
    const level = pct > 100 ? "over" : pct >= (ctx.settings.budget_alert_percent || 80) ? "warn" : "";
    const cats = (b.budget_categories || []).slice().sort((a, c) => Number(c.allocated_amount) - Number(a.allocated_amount) || a.name.localeCompare(c.name));
    const allocated = cats.reduce((s, c) => s + Number(c.allocated_amount), 0);
    const unalloc = total - allocated;
    const canWrite = ctx.access.has_access;

    const catRows = cats.map((c) => {
      const s = spentByCat[c.id] || 0;
      const a = Number(c.allocated_amount);
      const p = a ? (s / a) * 100 : 0;
      return '<div class="cat-row" style="--c:' + BP.escape(c.color) + '">' +
        '<span class="cat-name"><span class="cat-dot" style="background:' + BP.escape(c.color) + '"></span><span title="' + BP.escape(c.name) + '">' + BP.escape(c.name) + "</span></span>" +
        '<div class="bar' + (p > 100 ? " over" : "") + '" title="' + Math.round(p) + '% used"><i style="width:' + Math.min(p, 100) + '%"></i></div>' +
        '<span class="cat-amt">' + BP.money(s) + ' <span class="muted">/ ' + BP.money(a) + "</span></span>" +
        '<span class="row-actions">' + (canWrite ?
          '<button class="mini-btn" type="button" data-act="edit-cat" data-b="' + b.id + '" data-id="' + c.id + '" aria-label="Edit ' + BP.escape(c.name) + '">' + BP.icons.edit + "</button>" +
          '<button class="mini-btn danger" type="button" data-act="del-cat" data-b="' + b.id + '" data-id="' + c.id + '" aria-label="Delete ' + BP.escape(c.name) + '">' + BP.icons.trash + "</button>" : "") + "</span></div>";
    }).join("");
    const uncat = uncategorisedByBudget[b.id] || 0;

    return '<article class="budget-card">' +
      '<div class="budget-top"><div style="min-width:0">' +
        '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><h2>' + BP.escape(b.name) + '</h2><span class="pill ' + (level === "over" ? "bad" : level === "warn" ? "warn" : "good") + '">' + (level === "over" ? "Over budget" : level === "warn" ? "Close to limit" : "On track") + "</span></div>" +
        (b.notes ? '<p class="muted small" style="margin-top:4px">' + BP.escape(b.notes) + "</p>" : "") +
        '<div class="budget-figs">' +
          "<div><span>Budget</span><b>" + BP.money(total) + "</b></div>" +
          "<div><span>Spent</span><b>" + BP.money(spent) + "</b></div>" +
          '<div><span>Remaining</span><b style="color:var(' + (remaining < 0 ? "--danger" : "--success") + ')">' + BP.money(remaining) + "</b></div>" +
        "</div></div>" +
        '<div class="row-actions">' + (canWrite ?
          '<button class="btn btn-ghost" type="button" data-act="edit-budget" data-id="' + b.id + '" style="padding:8px 12px">' + BP.icons.edit.replace("<svg", '<svg width="16" height="16"') + " Edit</button>" +
          '<button class="mini-btn danger" type="button" data-act="del-budget" data-id="' + b.id + '" aria-label="Delete budget">' + BP.icons.trash + "</button>" : "") + "</div>" +
      "</div>" +
      '<div class="budget-progress"><div class="bar ' + level + '"><i style="width:' + Math.min(pct, 100) + '%"></i></div>' +
        '<div class="meta"><span>' + pct.toFixed(1) + "% used</span><span>" +
        (unalloc > 0.009 ? BP.money(unalloc) + " not assigned to a category" : unalloc < -0.009 ? '<span style="color:var(--warning)">Categories exceed budget by ' + BP.money(-unalloc) + "</span>" : "Fully assigned to categories") +
        "</span></div></div>" +
      '<div class="cat-table"><div class="cat-head"><h3>Categories (' + cats.length + (maxCats ? " of " + maxCats : "") + ")</h3>" +
        (canWrite ? '<span style="display:flex;gap:8px;flex-wrap:wrap">' +
          (cats.length === 0 ? '<button class="btn btn-ghost" type="button" data-act="auto-cats" data-id="' + b.id + '" style="padding:6px 12px">' + BP.icons.sparkle.replace("<svg", '<svg width="16" height="16"') + " Auto-generate</button>" : "") +
          '<button class="btn btn-ghost" type="button" data-act="add-cat" data-id="' + b.id + '" style="padding:6px 12px">+ Category</button></span>' : "") + "</div>" +
        (catRows || '<p class="muted small" style="padding:8px 0">No categories yet. Use Auto-generate to add common ones, or add your own.</p>') +
        (uncat ? '<div class="cat-row"><span class="cat-name"><span class="cat-dot" style="background:#94a3b8"></span><span>Uncategorised</span></span><span></span><span class="cat-amt">' + BP.money(uncat) + "</span><span></span></div>" : "") +
      "</div></article>";
  }

  /* ---------------- actions ---------------- */
  BP.$("#budgetList").addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const id = btn.dataset.id;
    const b = budgets.find((x) => x.id === (btn.dataset.b || id));
    switch (btn.dataset.act) {
      case "edit-budget": return openBudgetModal(b);
      case "del-budget": return deleteBudget(b);
      case "add-cat": return openCategoryModal(b);
      case "edit-cat": return openCategoryModal(b, b.budget_categories.find((c) => c.id === id));
      case "del-cat": return deleteCategory(b.budget_categories.find((c) => c.id === id));
      case "auto-cats": return openAutoCategories(b);
    }
  });

  /* ----- create / edit budget ----- */
  async function openBudgetModal(budget) {
    if (!BP.canWrite()) return;
    const isEdit = !!budget;
    let prevBudget = null;
    if (!isEdit) {
      if (maxBudgets && budgets.length >= maxBudgets) {
        BP.toast("Your " + BP.planName(ctx.access.effective_plan) + " plan allows " + maxBudgets + " budget" + (maxBudgets > 1 ? "s" : "") + " per month. Upgrade for more.", "warning");
        return;
      }
      const { data } = await sb.from("budgets").select("*, budget_categories(*)").eq("user_id", uid).eq("month", BP.addMonths(month, -1)).order("created_at").limit(1);
      prevBudget = data && data[0];
    }
    const tplLimit = maxCats || BP.CATEGORY_TEMPLATES.length;
    const tplHtml = BP.CATEGORY_TEMPLATES.map((t, i) =>
      '<label><input type="checkbox" name="tpl" value="' + i + '"' + (t.pct > 0 && i < tplLimit ? " checked" : "") + '><span class="cat-dot" style="background:' + t.color + '"></span>' + t.name + (t.pct ? ' <span class="muted small">' + t.pct + "%</span>" : "") + "</label>").join("");

    await BP.modal({
      title: isEdit ? "Edit budget" : "New budget for " + BP.monthLabel(month),
      submitText: isEdit ? "Save changes" : "Create budget",
      wide: !isEdit,
      html:
        '<div class="field-row">' +
          '<div class="field"><label class="label" for="bName">Budget name</label><input class="input" id="bName" maxlength="80" value="' + BP.escape(isEdit ? budget.name : "Monthly budget") + '" required></div>' +
          '<div class="field"><label class="label" for="bAmount">Total amount (' + BP.escape(BP.currency) + ')</label><input class="input num" id="bAmount" type="number" min="0" step="1" inputmode="decimal" placeholder="e.g. 80000" value="' + (isEdit ? budget.total_amount : (prevBudget ? prevBudget.total_amount : "")) + '" required></div>' +
        "</div>" +
        '<div class="field"><label class="label" for="bNotes">Notes <span class="muted">(optional)</span></label><input class="input" id="bNotes" maxlength="500" placeholder="e.g. Eid month, extra shopping" value="' + BP.escape(isEdit ? budget.notes || "" : "") + '"></div>' +
        (isEdit ? "" :
          '<div class="field"><span class="label">How should we set up categories?</span><div class="choice-cards">' +
            '<label><input type="radio" name="setup" value="auto" checked><b>Auto-generate</b>Common categories, split by percentage</label>' +
            '<label><input type="radio" name="setup" value="copy"' + (prevBudget ? "" : " disabled") + "><b>Copy last month</b>" + (prevBudget ? "Same categories as " + BP.escape(BP.monthLabel(prevBudget.month)) : "No budget last month") + "</label>" +
            '<label><input type="radio" name="setup" value="empty"><b>Start empty</b>Add your own categories later</label>' +
          "</div></div>" +
          '<div class="field" id="tplBox"><span class="label">Pick categories <span class="muted small" id="tplCount"></span></span><div class="template-grid">' + tplHtml + "</div>" +
          '<p class="hint">Amounts are split from your total using the percentages shown. You can change any category afterwards.</p></div>'),
      onOpen: (form) => {
        if (isEdit) return;
        const box = form.querySelector("#tplBox");
        const count = () => {
          const n = form.querySelectorAll("[name=tpl]:checked").length;
          form.querySelector("#tplCount").textContent = "(" + n + " selected" + (maxCats ? ", your plan allows " + maxCats : "") + ")";
        };
        form.querySelectorAll("[name=setup]").forEach((r) => r.addEventListener("change", () => { box.hidden = form.querySelector("[name=setup]:checked").value !== "auto"; }));
        form.querySelectorAll("[name=tpl]").forEach((c) => c.addEventListener("change", count));
        count();
      },
      onSubmit: async (form) => {
        const name = form.querySelector("#bName").value.trim();
        const amount = parseFloat(form.querySelector("#bAmount").value);
        const notes = form.querySelector("#bNotes").value.trim() || null;
        let ok = true;
        if (!name) { BP.fieldError(form.querySelector("#bName"), "Give this budget a name."); ok = false; }
        if (!(amount >= 0) || isNaN(amount)) { BP.fieldError(form.querySelector("#bAmount"), "Enter the total amount for the month."); ok = false; }
        if (!ok) return false;

        if (isEdit) {
          const { error } = await sb.from("budgets").update({ name, total_amount: amount, notes }).eq("id", budget.id);
          if (error) throw error;
          BP.toast("Budget updated", "success");
        } else {
          const setup = form.querySelector("[name=setup]:checked").value;
          let catRows = [];
          if (setup === "auto") {
            const picked = Array.from(form.querySelectorAll("[name=tpl]:checked")).map((c) => BP.CATEGORY_TEMPLATES[+c.value]);
            if (maxCats && picked.length > maxCats) { BP.formAlert(form, "Your plan allows " + maxCats + " categories per budget. Untick a few."); return false; }
            catRows = splitByPercent(picked, amount);
          } else if (setup === "copy" && prevBudget) {
            const prevTotal = Number(prevBudget.total_amount) || 0;
            catRows = (prevBudget.budget_categories || []).slice(0, maxCats || 999).map((c) => ({
              name: c.name, color: c.color,
              allocated_amount: prevTotal ? Math.round((Number(c.allocated_amount) / prevTotal) * amount) : Number(c.allocated_amount)
            }));
          }
          const { data: nb, error } = await sb.from("budgets").insert({ user_id: uid, name, month, total_amount: amount, notes }).select().single();
          if (error) throw error;
          if (catRows.length) {
            const { error: ce } = await sb.from("budget_categories").insert(catRows.map((c) => ({ ...c, user_id: uid, budget_id: nb.id })));
            if (ce) { BP.toast("Budget created, but categories could not be added: " + BP.friendlyError(ce), "warning"); }
          }
          BP.toast("Budget created" + (catRows.length ? " with " + catRows.length + " categories" : ""), "success");
        }
        await load(); loadCompare();
      }
    });
  }

  function splitByPercent(templates, total) {
    if (!templates.length) return [];
    let weights = templates.map((t) => t.pct);
    const sum = weights.reduce((a, b) => a + b, 0);
    if (!sum) weights = templates.map(() => 1);
    const wSum = weights.reduce((a, b) => a + b, 0);
    let used = 0;
    return templates.map((t, i) => {
      let amt = i === templates.length - 1 ? Math.max(0, Math.round(total - used)) : Math.round((weights[i] / wSum) * total);
      used += amt;
      return { name: t.name, color: t.color, allocated_amount: amt };
    });
  }

  async function deleteBudget(b) {
    if (!BP.canWrite()) return;
    const spent = spentByBudget[b.id] || 0;
    const ok = await BP.confirm({
      title: "Delete \"" + b.name + "\"?",
      message: "This deletes the budget, its " + (b.budget_categories || []).length + " categories" +
        (spent ? " and the expenses recorded in it (" + BP.money(spent) + ")" : "") + ". This can't be undone.",
      confirmText: "Delete budget"
    });
    if (!ok) return;
    const { error } = await sb.from("budgets").delete().eq("id", b.id);
    if (error) return BP.toast(BP.friendlyError(error), "error");
    BP.toast("Budget deleted", "success");
    load(); loadCompare();
  }

  /* ----- categories ----- */
  async function openCategoryModal(budget, cat) {
    if (!BP.canWrite()) return;
    if (!cat && maxCats && (budget.budget_categories || []).length >= maxCats) {
      BP.toast("Your plan allows " + maxCats + " categories per budget. Upgrade for more.", "warning");
      return;
    }
    const color = cat ? cat.color : BP.COLORS[(budget.budget_categories || []).length % BP.COLORS.length];
    const allocated = (budget.budget_categories || []).filter((c) => !cat || c.id !== cat.id).reduce((s, c) => s + Number(c.allocated_amount), 0);
    const free = Number(budget.total_amount) - allocated;
    await BP.modal({
      title: cat ? "Edit category" : "Add category to " + budget.name,
      submitText: cat ? "Save changes" : "Add category",
      html:
        '<div class="field"><label class="label" for="cName">Category name</label><input class="input" id="cName" maxlength="50" placeholder="e.g. Groceries" value="' + BP.escape(cat ? cat.name : "") + '" required></div>' +
        '<div class="field"><label class="label" for="cAmt">Planned amount (' + BP.escape(BP.currency) + ')</label><input class="input num" id="cAmt" type="number" min="0" step="1" value="' + (cat ? cat.allocated_amount : Math.max(0, Math.round(free))) + '">' +
        '<p class="hint">' + (free > 0 ? BP.money(free) + " of this budget is not assigned yet." : "All of this budget is already assigned to categories.") + "</p></div>" +
        '<div class="field"><span class="label">Color</span><div class="color-row">' +
        BP.COLORS.map((c) => '<label><input type="radio" name="color" value="' + c + '"' + (c === color ? " checked" : "") + '><span style="background:' + c + '"></span></label>').join("") + "</div></div>",
      onSubmit: async (form) => {
        const name = form.querySelector("#cName").value.trim();
        const amt = parseFloat(form.querySelector("#cAmt").value) || 0;
        const col = (form.querySelector("[name=color]:checked") || {}).value || color;
        if (!name) { BP.fieldError(form.querySelector("#cName"), "Enter a name."); return false; }
        if (amt < 0) { BP.fieldError(form.querySelector("#cAmt"), "Amount can't be negative."); return false; }
        const row = { name, allocated_amount: amt, color: col };
        const { error } = cat
          ? await sb.from("budget_categories").update(row).eq("id", cat.id)
          : await sb.from("budget_categories").insert({ ...row, user_id: uid, budget_id: budget.id });
        if (error) {
          if (/duplicate|unique/i.test(error.message)) { BP.fieldError(form.querySelector("#cName"), "This budget already has a category with that name."); return false; }
          throw error;
        }
        BP.toast(cat ? "Category updated" : "Category added", "success");
        await load();
      }
    });
  }

  async function deleteCategory(cat) {
    if (!BP.canWrite()) return;
    const spent = spentByCat[cat.id] || 0;
    const ok = await BP.confirm({
      title: "Delete \"" + cat.name + "\"?",
      message: spent ? "Expenses in this category (" + BP.money(spent) + ") will be kept and marked as uncategorised." : "This category has no expenses.",
      confirmText: "Delete category"
    });
    if (!ok) return;
    const { error } = await sb.from("budget_categories").delete().eq("id", cat.id);
    if (error) return BP.toast(BP.friendlyError(error), "error");
    BP.toast("Category deleted", "success");
    load();
  }

  async function openAutoCategories(budget) {
    if (!BP.canWrite()) return;
    const tplLimit = maxCats || BP.CATEGORY_TEMPLATES.length;
    await BP.modal({
      title: "Auto-generate categories",
      submitText: "Add categories",
      html: '<p class="muted">We\'ll split ' + BP.money(budget.total_amount) + " across the categories you pick.</p>" +
        '<div class="template-grid">' + BP.CATEGORY_TEMPLATES.map((t, i) =>
          '<label><input type="checkbox" name="tpl" value="' + i + '"' + (t.pct > 0 && i < tplLimit ? " checked" : "") + '><span class="cat-dot" style="background:' + t.color + '"></span>' + t.name + (t.pct ? ' <span class="muted small">' + t.pct + "%</span>" : "") + "</label>").join("") + "</div>",
      onSubmit: async (form) => {
        const picked = Array.from(form.querySelectorAll("[name=tpl]:checked")).map((c) => BP.CATEGORY_TEMPLATES[+c.value]);
        if (!picked.length) { BP.formAlert(form, "Pick at least one category."); return false; }
        if (maxCats && picked.length > maxCats) { BP.formAlert(form, "Your plan allows " + maxCats + " categories per budget."); return false; }
        const rows = splitByPercent(picked, Number(budget.total_amount)).map((c) => ({ ...c, user_id: uid, budget_id: budget.id }));
        const { error } = await sb.from("budget_categories").insert(rows);
        if (error) throw error;
        BP.toast(rows.length + " categories added", "success");
        await load();
      }
    });
  }

  /* ---------------- compare months ---------------- */
  async function loadCompare() {
    const n = +BP.$("#cmpRange").value;
    const { data, error } = await sb.rpc("get_monthly_overview", { p_months: n });
    if (error) { BP.$("#compareBody").innerHTML = '<tr><td colspan="5">' + BP.escape(BP.friendlyError(error)) + "</td></tr>"; return; }
    const rows = data || [];
    const brand = BP.cssVar("--brand"), line = BP.cssVar("--line"), danger = BP.cssVar("--danger");
    BP.chart("compareChart", {
      type: "bar",
      data: { labels: rows.map((r) => BP.monthLabel(r.month, true)), datasets: [
        { label: "Budget", data: rows.map((r) => Number(r.budget)), backgroundColor: line, borderRadius: 6, maxBarThickness: 26 },
        { label: "Spent", data: rows.map((r) => Number(r.spent)), backgroundColor: rows.map((r) => Number(r.budget) && Number(r.spent) > Number(r.budget) ? danger : brand), borderRadius: 6, maxBarThickness: 26 }] },
      options: { responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: "bottom", labels: { boxWidth: 12, boxHeight: 12 } }, tooltip: { callbacks: { label: (c) => c.dataset.label + ": " + BP.money(c.raw) } } },
        scales: { y: { beginAtZero: true, ticks: { callback: (v) => BP.money(v) } }, x: { grid: { display: false } } } }
    });
    BP.$("#compareBody").innerHTML = rows.slice().reverse().map((r) => {
      const b = Number(r.budget), s = Number(r.spent), rem = b - s, p = b ? (s / b) * 100 : null;
      return '<tr><td><a href="budgets.html?month=' + r.month + '" data-month="' + r.month + '">' + BP.monthLabel(r.month) + "</a></td>" +
        '<td class="right num">' + (b ? BP.money(b) : "—") + '</td><td class="right num">' + BP.money(s) + "</td>" +
        '<td class="right num" style="color:var(' + (rem < 0 ? "--danger" : "--ink") + ')">' + (b ? BP.money(rem) : "—") + "</td>" +
        '<td class="right">' + (p === null ? '<span class="muted">—</span>' : '<span class="pill ' + (p > 100 ? "bad" : p >= 80 ? "warn" : "good") + '">' + p.toFixed(0) + "%</span>") + "</td></tr>";
    }).join("");
  }
  BP.$("#compareBody").addEventListener("click", (e) => {
    const a = e.target.closest("[data-month]");
    if (!a) return;
    e.preventDefault();
    month = a.dataset.month;
    load();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  await load();
  loadCompare();
  if (BP.param("new") === "1" && !budgets.length) openBudgetModal();
})();
