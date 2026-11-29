/* BUDGET PRO · transactions.js
   Expenses and income: list, search, filter, sort, paginate, add/edit/delete, CSV export. */
(async function () {
  let ctx;
  try { ctx = await BP.initShell(); } catch (e) { return; }
  const uid = ctx.user.id;
  const PAGE = 20;
  let tab = BP.param("tab") === "income" ? "income" : "expenses";
  let page = 0;
  let rows = [];
  let catsByName = {};      // name -> [ids]
  let searchTimer;

  /* ----- filters setup ----- */
  const fMonth = BP.$("#fMonth");
  let opts = '<option value="">All time</option>';
  for (let i = 0; i < 24; i++) { const k = BP.addMonths(BP.monthKey(), -i); opts += '<option value="' + k + '">' + BP.monthLabel(k) + "</option>"; }
  fMonth.innerHTML = opts;
  fMonth.value = BP.monthKey();

  const { data: cats } = await sb.from("budget_categories").select("id, name, color").eq("user_id", uid);
  (cats || []).forEach((c) => { (catsByName[c.name] = catsByName[c.name] || { ids: [], color: c.color }).ids.push(c.id); });
  BP.$("#fCategory").innerHTML = '<option value="">All categories</option><option value="__none">Uncategorised</option>' +
    Object.keys(catsByName).sort().map((n) => '<option value="' + BP.escape(n) + '">' + BP.escape(n) + "</option>").join("");

  ["fMonth", "fCategory", "fMin", "fMax", "fSort"].forEach((id) => BP.$("#" + id).addEventListener("change", () => { page = 0; load(); }));
  BP.$("#search").addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { page = 0; load(); }, 300); });
  BP.$("#prevPage").onclick = () => { if (page > 0) { page--; load(); } };
  BP.$("#nextPage").onclick = () => { page++; load(); };
  BP.$$("[data-tab]").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
  BP.$("#addExpenseBtn").onclick = () => BP.openExpenseModal(null, { onSaved: () => { setTab("expenses"); } });
  BP.$("#addIncomeBtn").onclick = () => BP.openIncomeModal(null, { onSaved: () => { setTab("income"); } });
  BP.$("#exportBtn").onclick = exportCsv;

  function setTab(t) {
    tab = t; page = 0;
    BP.$$("[data-tab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === t ? "true" : "false"));
    BP.$("#fCategory").hidden = t !== "expenses";
    load();
  }

  /* ----- query builder ----- */
  function buildQuery(forExport) {
    const isEx = tab === "expenses";
    const table = isEx ? "expenses" : "income";
    const dateCol = isEx ? "expense_date" : "income_date";
    const textCol = isEx ? "description" : "source";
    let q = sb.from(table)
      .select(isEx ? "*, budget_categories(name, color), budgets(name)" : "*", { count: "exact" })
      .eq("user_id", uid);
    const m = fMonth.value;
    if (m) q = q.gte(dateCol, m).lte(dateCol, BP.monthEnd(m));
    const s = BP.$("#search").value.trim();
    if (s) q = q.ilike(textCol, "%" + s.replace(/[%_]/g, "\\$&") + "%");
    const min = parseFloat(BP.$("#fMin").value), max = parseFloat(BP.$("#fMax").value);
    if (!isNaN(min)) q = q.gte("amount", min);
    if (!isNaN(max)) q = q.lte("amount", max);
    if (isEx) {
      const c = BP.$("#fCategory").value;
      if (c === "__none") q = q.is("category_id", null);
      else if (c && catsByName[c]) q = q.in("category_id", catsByName[c].ids);
    }
    const sort = BP.$("#fSort").value;
    if (sort.startsWith("amt")) q = q.order("amount", { ascending: sort === "amt_asc" });
    else q = q.order(dateCol, { ascending: sort === "date_asc" }).order("created_at", { ascending: sort === "date_asc" });
    if (!forExport) q = q.range(page * PAGE, page * PAGE + PAGE - 1);
    else q = q.limit(5000);
    return q;
  }

  async function load() {
    const isEx = tab === "expenses";
    BP.$("#txHead").innerHTML = isEx
      ? '<tr><th>Date</th><th>Description</th><th>Category</th><th>Method</th><th class="right">Amount</th><th></th></tr>'
      : '<tr><th>Date</th><th>Source</th><th class="right">Amount</th><th></th></tr>';
    BP.$("#txBody").innerHTML = '<tr><td colspan="6"><div class="skeleton" style="height:18px"></div></td></tr>';
    loadStats();
    const { data, error, count } = await buildQuery(false);
    if (error) { BP.$("#txBody").innerHTML = '<tr><td colspan="6">' + BP.escape(BP.friendlyError(error)) + "</td></tr>"; return; }
    rows = data || [];
    const total = count || 0;
    if (!rows.length) {
      const filtered = BP.$("#search").value || BP.$("#fMin").value || BP.$("#fMax").value || (isEx && BP.$("#fCategory").value);
      BP.$("#txBody").innerHTML = '<tr><td colspan="6">' + (filtered
        ? BP.emptyState("transactions", "No matches", "Try a different search or clear some filters.")
        : BP.emptyState(isEx ? "down" : "up", isEx ? "No expenses here yet" : "No income recorded",
            isEx ? "Add an expense to start tracking where your money goes." : "Add your salary or other income to see your monthly savings.")) + "</td></tr>";
    } else {
      BP.$("#txBody").innerHTML = rows.map((r) => isEx ? expenseRow(r) : incomeRow(r)).join("");
    }
    BP.$("#pageInfo").textContent = total ? "Showing " + (page * PAGE + 1) + "–" + Math.min(total, page * PAGE + rows.length) + " of " + total : "";
    BP.$("#prevPage").disabled = page === 0;
    BP.$("#nextPage").disabled = (page + 1) * PAGE >= total;
  }

  const actions = (id) => ctx.access.has_access
    ? '<td><div class="row-actions"><button class="mini-btn" type="button" data-edit="' + id + '" aria-label="Edit">' + BP.icons.edit + '</button><button class="mini-btn danger" type="button" data-del="' + id + '" aria-label="Delete">' + BP.icons.trash + "</button></div></td>"
    : "<td></td>";

  function expenseRow(e) {
    const c = e.budget_categories;
    return '<tr><td class="small" style="white-space:nowrap">' + BP.dateLabel(e.expense_date) + "</td>" +
      "<td><b>" + BP.escape(e.description) + "</b>" + (e.budgets ? '<div class="muted small">' + BP.escape(e.budgets.name) + "</div>" : "") + "</td>" +
      '<td><span class="cell-cat"><span class="cat-dot" style="background:' + BP.escape(c ? c.color : "#94a3b8") + '"></span>' + BP.escape(c ? c.name : "Uncategorised") + "</span></td>" +
      '<td class="muted small">' + BP.escape(e.payment_method || "—") + "</td>" +
      '<td class="right num">' + BP.money(e.amount) + "</td>" + actions(e.id) + "</tr>";
  }
  function incomeRow(i) {
    return '<tr><td class="small" style="white-space:nowrap">' + BP.dateLabel(i.income_date) + "</td><td><b>" + BP.escape(i.source) + "</b></td>" +
      '<td class="right num amount-pos">+' + BP.money(i.amount) + "</td>" + actions(i.id) + "</tr>";
  }

  async function loadStats() {
    const m = fMonth.value;
    let ex = sb.from("expenses").select("amount").eq("user_id", uid);
    let inc = sb.from("income").select("amount").eq("user_id", uid);
    if (m) { ex = ex.gte("expense_date", m).lte("expense_date", BP.monthEnd(m)); inc = inc.gte("income_date", m).lte("income_date", BP.monthEnd(m)); }
    const [a, b] = await Promise.all([ex, inc]);
    const spent = (a.data || []).reduce((s, x) => s + Number(x.amount), 0);
    const earned = (b.data || []).reduce((s, x) => s + Number(x.amount), 0);
    const net = earned - spent;
    const label = m ? BP.monthLabel(m) : "All time";
    BP.$("#txStats").innerHTML =
      '<div class="stat"><span class="stat-label">' + BP.icons.down + "Expenses · " + label + '</span><span class="stat-value">' + BP.money(spent) + '</span><span class="stat-sub">' + (a.data || []).length + " transactions</span></div>" +
      '<div class="stat"><span class="stat-label">' + BP.icons.up + "Income · " + label + '</span><span class="stat-value">' + BP.money(earned) + '</span><span class="stat-sub">' + (b.data || []).length + " entries</span></div>" +
      '<div class="stat ' + (earned ? (net < 0 ? "bad" : "good") : "") + '"><span class="stat-label">' + BP.icons.piggy + 'Savings</span><span class="stat-value">' + (earned ? BP.money(net) : "—") + '</span><span class="stat-sub">' + (earned ? "Income minus expenses" : "Add income to see savings") + "</span></div>";
  }

  /* ----- edit / delete ----- */
  BP.$("#txBody").addEventListener("click", async (e) => {
    const ed = e.target.closest("[data-edit]"), del = e.target.closest("[data-del]");
    if (ed) {
      const r = rows.find((x) => x.id === ed.dataset.edit);
      if (tab === "expenses") BP.openExpenseModal(r, { onSaved: load });
      else BP.openIncomeModal(r, { onSaved: load });
    }
    if (del) {
      const r = rows.find((x) => x.id === del.dataset.del);
      const ok = await BP.confirm({
        title: tab === "expenses" ? "Delete this expense?" : "Delete this income entry?",
        message: (tab === "expenses" ? r.description : r.source) + " · " + BP.money(r.amount) + " · " + BP.dateLabel(tab === "expenses" ? r.expense_date : r.income_date),
        confirmText: "Delete"
      });
      if (!ok) return;
      const { error } = await sb.from(tab === "expenses" ? "expenses" : "income").delete().eq("id", r.id);
      if (error) return BP.toast(BP.friendlyError(error), "error");
      BP.toast("Deleted", "success");
      if (rows.length === 1 && page > 0) page--;
      load();
    }
  });

  /* ----- CSV export (Pro, Luxury and trial) ----- */
  async function exportCsv() {
    if (!BP.feature("export")) {
      BP.toast("Report export is included in the Pro and Luxury plans.", "warning");
      return;
    }
    const btn = BP.$("#exportBtn");
    BP.setLoading(btn, true, "Preparing…");
    try {
      const { data, error } = await buildQuery(true);
      if (error) throw error;
      const isEx = tab === "expenses";
      const head = isEx ? ["Date", "Description", "Budget", "Category", "Payment method", "Amount (" + BP.currency + ")"] : ["Date", "Source", "Amount (" + BP.currency + ")"];
      const lines = (data || []).map((r) => isEx
        ? [r.expense_date, r.description, r.budgets ? r.budgets.name : "", r.budget_categories ? r.budget_categories.name : "Uncategorised", r.payment_method || "", r.amount]
        : [r.income_date, r.source, r.amount]);
      const csv = [head, ...lines].map((row) => row.map((v) => {
        let s = String(v == null ? "" : v);
        if (/^[=+\-@]/.test(s)) s = "'" + s;           // stop spreadsheet formula injection
        return '"' + s.replace(/"/g, '""') + '"';
      }).join(",")).join("\r\n");
      const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "budget-pro-" + tab + "-" + (fMonth.value ? fMonth.value.slice(0, 7) : "all") + ".csv";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      BP.toast("Exported " + lines.length + " rows", "success");
    } catch (err) {
      BP.toast(BP.friendlyError(err), "error");
    } finally { BP.setLoading(btn, false); }
  }

  setTab(tab);
})();
