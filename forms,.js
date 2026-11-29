/* =====================================================================
   BUDGET PRO · forms.js
   Shared "Add / Edit expense" and "Add / Edit income" dialogs,
   used by the Dashboard and Transactions pages.
   ===================================================================== */
(function () {
  const BP = window.BP;
  const PAYMENT_METHODS = ["Cash", "Debit card", "Credit card", "Bank transfer", "JazzCash", "Easypaisa", "Other"];

  // budgets + categories for the month that contains `dateISO`
  async function loadMonthBudgets(dateISO) {
    const month = dateISO.slice(0, 7) + "-01";
    const { data, error } = await sb.from("budgets")
      .select("id, name, month, budget_categories(id, name, color)")
      .eq("user_id", BP.ctx.user.id)
      .eq("month", month)
      .order("created_at");
    if (error) throw error;
    return data || [];
  }

  function categoryOptions(budgets, selectedCat, selectedBudget) {
    if (!budgets.length) return '<option value="">No budget for this month</option>';
    let html = "";
    budgets.forEach((b) => {
      const cats = (b.budget_categories || []).slice().sort((a, c) => a.name.localeCompare(c.name));
      html += '<optgroup label="' + BP.escape(b.name) + '">';
      html += '<option value="' + b.id + '|"' + (selectedBudget === b.id && !selectedCat ? " selected" : "") + ">" + BP.escape(b.name) + " · Uncategorised</option>";
      cats.forEach((c) => {
        html += '<option value="' + b.id + "|" + c.id + '"' + (selectedCat === c.id ? " selected" : "") + ">" + BP.escape(c.name) + "</option>";
      });
      html += "</optgroup>";
    });
    return html;
  }

  BP.openExpenseModal = async function (expense, opts = {}) {
    if (!BP.canWrite()) return null;
    const e = expense || {};
    const date = e.expense_date || opts.date || BP.todayISO();

    return BP.modal({
      title: expense ? "Edit expense" : "Add expense",
      submitText: expense ? "Save changes" : "Add expense",
      html:
        '<div class="field-row">' +
          '<div class="field"><label class="label" for="exAmount">Amount (' + BP.escape(BP.currency) + ')</label>' +
          '<input class="input num" id="exAmount" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="0" value="' + (e.amount || "") + '" required></div>' +
          '<div class="field"><label class="label" for="exDate">Date</label>' +
          '<input class="input" id="exDate" type="date" value="' + date + '" required></div>' +
        "</div>" +
        '<div class="field"><label class="label" for="exDesc">Description</label>' +
        '<input class="input" id="exDesc" maxlength="200" placeholder="e.g. Weekly groceries" value="' + BP.escape(e.description || "") + '" required></div>' +
        '<div class="field"><label class="label" for="exCat">Budget category</label>' +
        '<select class="input" id="exCat"><option>Loading…</option></select>' +
        '<p class="hint" id="exCatHint"></p></div>' +
        '<div class="field"><label class="label" for="exMethod">Payment method <span class="muted">(optional)</span></label>' +
        '<select class="input" id="exMethod"><option value="">—</option>' +
        PAYMENT_METHODS.map((m) => '<option' + (e.payment_method === m ? " selected" : "") + ">" + m + "</option>").join("") + "</select></div>",
      onOpen: (form) => {
        const dateInput = form.querySelector("#exDate");
        const sel = form.querySelector("#exCat");
        const hint = form.querySelector("#exCatHint");
        async function refresh(first) {
          sel.disabled = true;
          try {
            const budgets = await loadMonthBudgets(dateInput.value || BP.todayISO());
            sel.innerHTML = categoryOptions(budgets, first ? e.category_id : null, first ? e.budget_id : null);
            hint.innerHTML = budgets.length ? "" :
              'You have no budget for ' + BP.escape(BP.monthLabel((dateInput.value || BP.todayISO()).slice(0, 7) + "-01")) +
              '. The expense will be saved without a budget. <a href="budgets.html?new=1">Create a budget</a>';
          } catch (err) { hint.textContent = BP.friendlyError(err); }
          sel.disabled = false;
        }
        dateInput.addEventListener("change", () => refresh(false));
        refresh(true);
      },
      onSubmit: async (form) => {
        const amount = parseFloat(form.querySelector("#exAmount").value);
        const desc = form.querySelector("#exDesc").value.trim();
        const dateV = form.querySelector("#exDate").value;
        const [budgetId, catId] = (form.querySelector("#exCat").value || "|").split("|");
        let ok = true;
        if (!(amount > 0)) { BP.fieldError(form.querySelector("#exAmount"), "Enter an amount greater than 0."); ok = false; }
        if (!desc) { BP.fieldError(form.querySelector("#exDesc"), "Add a short description."); ok = false; }
        if (!dateV) { BP.fieldError(form.querySelector("#exDate"), "Pick a date."); ok = false; }
        if (!ok) return false;

        const row = {
          user_id: BP.ctx.user.id,
          amount: Math.round(amount * 100) / 100,
          description: desc,
          expense_date: dateV,
          budget_id: budgetId || null,
          category_id: catId || null,
          payment_method: form.querySelector("#exMethod").value || null
        };
        const q = expense
          ? sb.from("expenses").update(row).eq("id", expense.id).select().single()
          : sb.from("expenses").insert(row).select().single();
        const { data, error } = await q;
        if (error) throw error;
        BP.toast(expense ? "Expense updated" : "Expense added", "success");
        if (opts.onSaved) await opts.onSaved(data);
        return data;
      }
    });
  };

  BP.openIncomeModal = async function (income, opts = {}) {
    if (!BP.canWrite()) return null;
    const i = income || {};
    return BP.modal({
      title: income ? "Edit income" : "Add income",
      submitText: income ? "Save changes" : "Add income",
      html:
        '<div class="field-row">' +
          '<div class="field"><label class="label" for="inAmount">Amount (' + BP.escape(BP.currency) + ')</label>' +
          '<input class="input num" id="inAmount" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="0" value="' + (i.amount || "") + '" required></div>' +
          '<div class="field"><label class="label" for="inDate">Date</label>' +
          '<input class="input" id="inDate" type="date" value="' + (i.income_date || opts.date || BP.todayISO()) + '" required></div>' +
        "</div>" +
        '<div class="field"><label class="label" for="inSource">Source</label>' +
        '<input class="input" id="inSource" list="incomeSources" maxlength="100" placeholder="e.g. Salary" value="' + BP.escape(i.source || "") + '" required>' +
        '<datalist id="incomeSources"><option>Salary</option><option>Freelance</option><option>Business</option><option>Rental income</option><option>Gift</option><option>Other</option></datalist></div>',
      onSubmit: async (form) => {
        const amount = parseFloat(form.querySelector("#inAmount").value);
        const source = form.querySelector("#inSource").value.trim();
        const dateV = form.querySelector("#inDate").value;
        let ok = true;
        if (!(amount > 0)) { BP.fieldError(form.querySelector("#inAmount"), "Enter an amount greater than 0."); ok = false; }
        if (!source) { BP.fieldError(form.querySelector("#inSource"), "Where did this money come from?"); ok = false; }
        if (!dateV) { BP.fieldError(form.querySelector("#inDate"), "Pick a date."); ok = false; }
        if (!ok) return false;
        const row = { user_id: BP.ctx.user.id, amount: Math.round(amount * 100) / 100, source, income_date: dateV };
        const q = income
          ? sb.from("income").update(row).eq("id", income.id).select().single()
          : sb.from("income").insert(row).select().single();
        const { data, error } = await q;
        if (error) throw error;
        BP.toast(income ? "Income updated" : "Income added", "success");
        if (opts.onSaved) await opts.onSaved(data);
        return data;
      }
    });
  };
})();
