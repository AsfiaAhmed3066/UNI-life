import { $, $$, h, mount, on, formData, fillForm, debounce } from "../lib/dom.js";
import { api } from "../lib/api.js";
import { icon, art, CATEGORY_ICONS, PALETTE } from "../lib/art.js";
import { money, friendlyDay, todayISO } from "../lib/format.js";
import { fillRings, meter, bars, donut, growDonut, linkDonut } from "../lib/charts.js";
import { toast, confirmDialog, openDialog, wireDialog, countUp } from "../lib/ui.js";

let data = null;
let month = "";
let editingId = null;
let quickCat = null;
let formCat = null;
let query = "";
let catFilter = "All";
let shown = 30;

const catMeta = (name) => (data.categories.find((c) => c.name === name) || { icon: "box", color: "sand" });

/* ---------- summary ---------- */
function summaryCard(d) {
  const status = d.status;
  const left = d.remaining;
  const headline = left >= 0 ? money(left) : money(-left);
  const sub = left >= 0 ? "left this month" : "over budget";
  const note = status === "over" ? "Take it easy for the rest of the month." : status === "warn" ? "Getting close. Keep an eye on it." : d.count ? "You're doing lovely." : "Nothing spent yet.";
  return h`<div class="piggy-art">${art("piggy")}</div>
    <div class="piggy-body">
      <p class="eyebrow">${d.month_label}</p>
      <div class="big-money"><b class="num" id="left-num">${headline}</b><span>${sub}</span></div>
      <div class="row between small" style="margin:12px 0 6px"><span><b class="num">${money(d.spent)}</b> spent</span>
        <button class="link-btn" id="budget-btn" aria-label="Change monthly budget">of ${money(d.budget)} ${icon("pencil")}</button></div>
      ${meter(Math.min(100, d.percent), status)}
      <p class="muted small" style="margin-top:10px">${note}${d.safe_daily !== null ? h` Around <b>${money(d.safe_daily)}</b> a day keeps you on track.` : ""}</p>
    </div>`;
}

/* ---------- quick add ---------- */
function quickCard(d) {
  if (!quickCat || !d.categories.find((c) => c.name === quickCat)) quickCat = d.categories[0].name;
  return h`<div class="card-title"><h2>Quick add</h2><span class="muted small">for today</span></div>
    <form id="quick" novalidate>
      <div class="input-affix"><span>${d.currency}</span><input name="amount" type="number" inputmode="decimal" step="any" min="0" placeholder="0" aria-label="Amount" required></div>
      <div class="tags" style="margin:12px 0">${d.categories.map((c) => h`<button type="button" class="tag ${c.name === quickCat ? "on" : ""}" style="--tone:var(--c-${c.color})" data-qcat="${c.name}" aria-pressed="${c.name === quickCat}">${icon(c.icon)}${c.name}</button>`)}</div>
      <input name="note" type="text" maxlength="120" placeholder="What was it for? (optional)" aria-label="Note" autocomplete="off">
      <p class="form-error" role="alert"></p>
      <button class="btn btn-main" type="submit" style="width:100%;margin-top:12px">${icon("plus")}Add expense</button>
    </form>`;
}

/* ---------- breakdown & daily ---------- */
function breakdownCard(d) {
  if (!d.breakdown.length) return h`<div class="card-title"><h2>Where it went</h2></div><div class="empty">${art("coin")}<b>No spending yet</b>Add an expense and your breakdown will appear.</div>`;
  const segs = d.breakdown.map((b) => ({ label: b.name, value: b.amount, color: `var(--c-${b.color})` }));
  return h`<div class="card-title"><h2>Where it went</h2><span class="muted small">${d.month_label}</span></div>
    <div class="row donut-row">${donut(segs, { size: 168, center: money(d.spent), sub: "spent" })}
    <div class="legend">${d.breakdown.map((b, i) => h`<div class="item" data-i="${i}"><span class="sw" style="--c:var(--c-${b.color})">${icon(b.icon)}</span><span>${b.name}</span><small>${b.percent}%</small><b>${money(b.amount)}</b></div>`)}</div></div>`;
}

function dailyCard(d) {
  const labels = d.daily.map((_, i) => `${d.month}-${String(i + 1).padStart(2, "0")}`);
  const values = d.daily.map((v) => v || null);
  return h`<div class="card-title"><h2>Day by day</h2><span class="muted small">avg ${money(d.average_day)} / day</span></div>
    ${bars({ labels, values, color: "var(--rose)", hi: "var(--rose-d)", format: money, every: 5, label: (l) => String(Number(l.slice(8))), height: 168, highlight: d.today_index })}`;
}

/* ---------- transactions ---------- */
function txCard(d) {
  const q = query.trim().toLowerCase();
  const rows = d.transactions.filter((t) => (catFilter === "All" || t.category === catFilter) && (!q || `${t.note} ${t.category}`.toLowerCase().includes(q)));
  const used = ["All", ...new Set(d.transactions.map((t) => t.category))];
  let last = "";
  const list = rows.slice(0, shown).map((t, i) => {
    const meta = catMeta(t.category);
    const head = t.date !== last ? h`<div class="group-label"><span>${friendlyDay(t.date)}</span><span class="num">${money(d.transactions.filter((x) => x.date === t.date).reduce((a, x) => a + x.amount, 0))}</span></div>` : "";
    last = t.date;
    return h`${head}<div class="item-row" style="--i:${i % 12}"><div class="badge-ic" style="--c:var(--c-${meta.color})">${icon(meta.icon)}</div>
      <div class="meta"><b>${t.note || t.category}</b><span>${t.note ? t.category : ""}</span></div><b class="value">${money(t.amount)}</b>
      <div class="tools"><button class="icon-btn" data-edit="${t.id}" aria-label="Edit">${icon("pencil")}</button><button class="icon-btn danger" data-del="${t.id}" aria-label="Delete">${icon("trash")}</button></div></div>`;
  });
  return h`<div class="card-title"><h2>Transactions</h2><span class="muted small">${d.count} this month</span></div>
    <div class="tx-tools"><div class="search"><input type="search" id="tx-q" placeholder="Search notes" value="${query}" aria-label="Search transactions"></div>
      <div class="tags">${used.map((c) => h`<button class="tag" data-cf="${c}" aria-pressed="${catFilter === c}">${c}</button>`)}</div></div>
    ${rows.length ? list : h`<div class="empty">${art("piggy")}<b>${d.transactions.length ? "Nothing matches" : "A clean slate"}</b>${d.transactions.length ? "Try a different search." : "No expenses in this month yet."}</div>`}
    ${rows.length > shown ? h`<div class="actions" style="justify-content:center"><button class="btn btn-soft" data-more>Show more</button></div>` : ""}`;
}

function monthSwitch(d) {
  return h`<button class="icon-btn" data-month="${d.prev}" aria-label="Previous month">${icon("chev-l")}</button><b>${d.month_label}</b>
    <button class="icon-btn" data-month="${d.next || ""}" aria-label="Next month" ${d.next ? "" : "disabled"}>${icon("chev-r")}</button>`;
}

function render(d) {
  data = d; month = d.month;
  $$(".cur").forEach((el) => (el.textContent = d.currency));
  mount($("#month-switch"), monthSwitch(d));
  mount($("#summary"), summaryCard(d));
  mount($("#quick-card"), quickCard(d));
  const bc = $("#breakdown-card");
  mount(bc, breakdownCard(d)); growDonut(bc);
  const dn = $(".donut", bc);
  if (dn) linkDonut(bc, (i) => { const b = i === null ? null : d.breakdown[i]; $(".center b", dn).textContent = money(b ? b.amount : d.spent); $(".center span", dn).textContent = b ? b.name : "spent"; });
  mount($("#daily-card"), dailyCard(d));
  mount($("#tx-card"), txCard(d));
  fillRings(document);
}

async function load(m = month) {
  try { render(await api.get(`/api/expenses${m ? `?month=${m}` : ""}`)); } catch (e) { toast(e.message, "bad"); }
}

/* ---------- expense dialog ---------- */
const dlg = $("#dlg"), form = $("#form"), formError = $("#form-error");
[dlg, $("#budget-dlg"), $("#cats-dlg")].forEach(wireDialog);

function drawFormCats() {
  mount($("#f-cats"), h`${data.categories.concat(data.categories.find((c) => c.name === formCat) ? [] : [{ name: formCat, icon: "box", color: "sand" }]).map((c) => h`<button type="button" class="tag ${c.name === formCat ? "on" : ""}" style="--tone:var(--c-${c.color})" data-fcat="${c.name}" aria-pressed="${c.name === formCat}">${icon(c.icon)}${c.name}</button>`)}`);
}

function openForm(row) {
  editingId = row ? row.id : null;
  formError.textContent = "";
  form.reset();
  $("#dlg-title").textContent = row ? "Edit expense" : "Add an expense";
  formCat = row ? row.category : quickCat || data.categories[0].name;
  fillForm(form, row ? { amount: row.amount, date: row.date, note: row.note } : { date: todayISO() });
  drawFormCats(); openDialog(dlg); form.amount.focus();
}

on(dlg, "click", "[data-fcat]", (e, b) => { formCat = b.dataset.fcat; drawFormCats(); });
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const body = { ...formData(form), category: formCat };
  try {
    const res = editingId ? await api.put(`/api/expenses/${editingId}`, body) : await api.post("/api/expenses", body);
    dlg.close(); toast(res.message); if (res.warning) setTimeout(() => toast(res.warning, "bad"), 500); load();
  } catch (err) { formError.textContent = err.message; }
});

/* ---------- budget ---------- */
$("#budget-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  try { await api.put("/api/budget", { amount: e.target.amount.value }); $("#budget-dlg").close(); toast("Budget updated."); load(); }
  catch (err) { $("#budget-error").textContent = err.message; }
});

/* ---------- categories ---------- */
let catDraft = [];
const iconOptions = (sel) => CATEGORY_ICONS.map((i) => h`<option value="${i}" ${i === sel ? "selected" : ""}>${i}</option>`);
const colorOptions = (sel) => PALETTE.map((c) => h`<option value="${c}" ${c === sel ? "selected" : ""}>${c}</option>`);
function drawCatRows() {
  mount($("#cat-rows"), h`${catDraft.map((c, i) => h`<div class="cat-row" data-row="${i}">
    <span class="sw" style="--c:var(--c-${c.color})">${icon(c.icon)}</span>
    <input type="text" data-f="name" value="${c.name}" maxlength="24" aria-label="Category name">
    <select data-f="icon" aria-label="Icon">${iconOptions(c.icon)}</select>
    <select data-f="color" aria-label="Colour">${colorOptions(c.color)}</select>
    <button type="button" class="icon-btn danger" data-rm="${i}" aria-label="Remove">${icon("trash")}</button></div>`)}`);
}
$("#cats-btn").addEventListener("click", () => { catDraft = data.categories.map((c) => ({ ...c, was: c.name })); $("#cats-error").textContent = ""; drawCatRows(); openDialog($("#cats-dlg")); });
$("#cat-add").addEventListener("click", () => { catDraft.push({ name: "", icon: "box", color: PALETTE[catDraft.length % PALETTE.length], was: "" }); drawCatRows(); $$("#cat-rows input").pop().focus(); });
on($("#cat-rows"), "input", "[data-f]", (e, el) => { const i = Number(el.closest("[data-row]").dataset.row); catDraft[i][el.dataset.f] = el.value; if (el.dataset.f !== "name") { drawCatRows(); } });
on($("#cat-rows"), "click", "[data-rm]", (e, b) => { catDraft.splice(Number(b.dataset.rm), 1); drawCatRows(); });
$("#cats-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  try { await api.put("/api/categories", { categories: catDraft }); $("#cats-dlg").close(); toast("Categories saved."); quickCat = null; load(); }
  catch (err) { $("#cats-error").textContent = err.message; }
});

/* ---------- page events ---------- */
const main = $("main");
on(main, "click", "[data-month]", (e, b) => { if (b.dataset.month) load(b.dataset.month); });
on(main, "click", "[data-qcat]", (e, b) => { quickCat = b.dataset.qcat; $$("[data-qcat]").forEach((t) => { t.classList.toggle("on", t === b); t.setAttribute("aria-pressed", t === b); }); });
on(main, "click", "#budget-btn", () => { $("#b-amount").value = data.budget; $("#budget-error").textContent = ""; openDialog($("#budget-dlg")); $("#b-amount").select(); });
on(main, "click", "[data-cf]", (e, b) => { catFilter = b.dataset.cf; shown = 30; mount($("#tx-card"), txCard(data)); });
on(main, "click", "[data-more]", () => { shown += 30; mount($("#tx-card"), txCard(data)); });
on(main, "click", "[data-edit]", (e, b) => openForm(data.transactions.find((t) => t.id === b.dataset.edit)));
on(main, "click", "[data-del]", async (e, b) => {
  if (!(await confirmDialog("Delete this expense?", "It will be removed from your totals."))) return;
  try { const res = await api.del(`/api/expenses/${b.dataset.del}`); toast(res.message); load(); } catch (err) { toast(err.message, "bad"); }
});
const search = debounce((value) => { query = value; shown = 30; mount($("#tx-card"), txCard(data)); const input = $("#tx-q"); input.focus(); input.setSelectionRange(value.length, value.length); }, 200);
main.addEventListener("input", (e) => { if (e.target.id === "tx-q") search(e.target.value); });

main.addEventListener("submit", async (e) => {
  if (e.target.id !== "quick") return;
  e.preventDefault();
  const f = e.target, err = $(".form-error", f);
  err.textContent = "";
  try {
    const res = await api.post("/api/expenses", { amount: f.amount.value, category: quickCat, note: f.note.value });
    toast(res.message); if (res.warning) setTimeout(() => toast(res.warning, "bad"), 600);
    await load(); $("#quick input[name=amount]").focus();
  } catch (e2) { err.textContent = e2.message; }
});

document.addEventListener("uni:action", (e) => { if (e.detail === "add-expense") { e.preventDefault(); openForm(); } });
$("[data-primary]").addEventListener("click", () => openForm());
load("");
if (new URLSearchParams(location.search).get("new")) { const t = setInterval(() => { if (data) { clearInterval(t); openForm(); history.replaceState(null, "", "/expenses"); } }, 80); }
