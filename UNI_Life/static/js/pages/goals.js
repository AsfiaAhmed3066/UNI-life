import { $, $$, h, mount, on, formData } from "../lib/dom.js";
import { api } from "../lib/api.js";
import { icon, art } from "../lib/art.js";
import { money, num, todayISO } from "../lib/format.js";
import { ring, fillRings, meter } from "../lib/charts.js";
import { toast, celebrate, confetti, confirmDialog, openDialog, wireDialog, countUp } from "../lib/ui.js";

let data = null;
let editingId = null;
const user = window.UNI.username;
const ICON = { study_hours: "book", water_glasses: "drop", sleep_hours: "bed", exercise_minutes: "run", monthly_budget: "wallet" };
const TONE = { study_hours: "var(--sage-d)", water_glasses: "var(--sky-d)", sleep_hours: "var(--c-sea)", exercise_minutes: "var(--clay-d)", monthly_budget: "var(--rose-d)" };
const LINK = { study_hours: ["/study?start=1", "Study now"], sleep_hours: ["/lifestyle", "Log sleep"], exercise_minutes: ["/lifestyle", "Log movement"], monthly_budget: ["/expenses", "Open wallet"] };

const fmt = (g) => (g.key === "monthly_budget" ? `${money(g.current)} of ${money(g.target)}` : `${num(g.current)} / ${num(g.target)} ${g.unit}`);

function heroCard(d) {
  const daily = d.goals.filter((g) => g.key !== "monthly_budget"), budget = d.goals.find((g) => g.key === "monthly_budget");
  const done = daily.filter((g) => g.done).length;
  return h`<div class="goals-head"><div class="hero-ring">${ring(d.overall, { size: 150, stroke: 14, tone: d.overall >= 100 ? "var(--sage-d)" : "var(--accent)", done: d.overall >= 100, content: h`<div><b class="num" style="font-size:30px;font-family:var(--font-display)">${d.overall}%</b><small>of today</small></div>` })}</div>
    <div><p class="kicker">today</p><h2 style="font-size:26px">${done === daily.length ? "Every goal done. Wow." : `${done} of ${daily.length} goals complete`}</h2>
    <p class="muted" style="margin-top:6px">${done === daily.length ? "Go enjoy something warm." : "Tap a card to log progress."}</p></div></div>
    <div class="goal-cards">${daily.map((g, i) => goalCard(g, i))}${goalCard(budget, 4)}</div>`;
}

function goalCard(g, i) {
  const budget = g.key === "monthly_budget";
  const label = budget ? "left in budget" : g.done ? "done" : "";
  const link = LINK[g.key];
  return h`<article class="goal-card ${g.done ? "done" : ""}" data-key="${g.key}" style="--i:${i}">
    ${ring(g.percent, { size: 84, stroke: 9, tone: TONE[g.key], done: g.done, content: h`<span class="g-ic">${icon(g.done ? "check" : ICON[g.key])}</span>` })}
    <div class="g-body"><b>${g.label}</b><span class="muted small num">${fmt(g)}</span>
      ${g.key === "water_glasses" ? h`<button class="btn btn-soft btn-sm" data-water>${icon("plus")}Glass</button>` : link ? h`<a class="btn btn-soft btn-sm" href="${link[0]}">${link[1]}</a>` : ""}</div></article>`;
}

/* ---------- milestones ---------- */
function dueChip(m) {
  if (m.days_left === null) return "";
  const t = m.days_left < 0 ? `${-m.days_left}d overdue` : m.days_left === 0 ? "due today" : m.days_left === 1 ? "tomorrow" : `${m.days_left} days left`;
  return h`<span class="badge-soft" style="--tone:var(${m.days_left < 0 ? "--rose" : m.days_left <= 3 ? "--sun" : "--sage"})">${icon("calendar")}${t}</span>`;
}
const step = (m) => (m.target > 20 ? Math.max(1, Math.round(m.target / 10)) : 1);

function milestoneCard(m, i) {
  return h`<article class="card ms-card lift" data-id="${m.id}" style="--i:${i}">
    <div class="row between"><div class="ms-ring">${ring(m.percent, { size: 70, stroke: 8, tone: "var(--accent)", content: h`<b class="num small">${Math.round(m.percent)}%</b>` })}</div>
      <div class="tools"><button class="icon-btn" data-ms-edit="${m.id}" aria-label="Edit">${icon("pencil")}</button><button class="icon-btn danger" data-ms-del="${m.id}" aria-label="Delete">${icon("trash")}</button></div></div>
    <h3>${m.title}</h3><p class="muted small num">${num(m.current)} of ${num(m.target)} ${m.unit}</p>${dueChip(m)}
    <div class="ms-actions"><button class="btn btn-soft btn-sm" data-ms-step="${m.id}:${-step(m)}" aria-label="Less">${icon("minus")}</button><button class="btn btn-main btn-sm" data-ms-step="${m.id}:${step(m)}">${icon("plus")}${num(step(m))}</button></div></article>`;
}

function milestonesHTML(d) {
  const act = d.milestones.active;
  if (!act.length) return h`<div class="card empty" style="grid-column:1/-1">${art("plant")}<b>Plant your first goal</b>Finish a chapter, save for something, read ten books. Give it a number and a date.<div class="actions" style="justify-content:center"><button class="btn btn-main" data-new>${icon("plus")}New goal</button></div></div>`;
  return h`${act.map(milestoneCard)}`;
}

function doneHTML(d) {
  const done = d.milestones.done;
  if (!done.length) return "";
  return h`<details class="done-list card flat"><summary>${icon("trophy")} ${done.length} finished ${done.length === 1 ? "goal" : "goals"}</summary>
    ${done.map((m) => h`<div class="item-row"><div class="badge-ic" style="--c:var(--sage)">${icon("check")}</div><div class="meta"><b>${m.title}</b><span>${num(m.target)} ${m.unit} · finished ${m.done_at}</span></div>
      <div class="tools"><button class="icon-btn" data-ms-reopen="${m.id}" aria-label="Reopen">${icon("reset")}</button><button class="icon-btn danger" data-ms-del="${m.id}" aria-label="Delete">${icon("trash")}</button></div></div>`)}</details>`;
}

function stickers(d) {
  const tones = ["sage", "sky", "rose", "sun", "clay", "sea", "moss", "sage", "sun"];
  const icons = ["book", "flame", "sparkle", "book", "bed", "run", "drop", "wallet", "trophy"];
  return h`<div class="stickers">${d.badges.map((b, i) => h`<div class="sticker ${b.earned ? "earned" : ""}" style="--tone:var(--c-${tones[i]});--r:${(i % 3 - 1) * 4}deg" title="${b.hint}"><span class="s-disc">${icon(icons[i])}</span><b>${b.name}</b><small>${b.earned ? "earned" : b.hint}</small></div>`)}</div>`;
}

function render(d) {
  data = d;
  mount($("#today-goals"), heroCard(d));
  mount($("#milestones"), milestonesHTML(d));
  mount($("#done-wrap"), doneHTML(d));
  mount($("#stickers"), stickers(d));
  fillRings(document);
  celebrateNew(d);
}

/* celebrate goals completed since the last visit (once per day) */
function celebrateNew(d) {
  const key = `uni-celebrated:${user}:${todayISO()}`;
  let seen = [];
  try { seen = JSON.parse(localStorage.getItem(key)) || []; } catch (e) { /* ignore */ }
  const fresh = d.goals.filter((g) => g.done && !seen.includes(g.key));
  const all = d.overall >= 100 && !seen.includes("all");
  if (!fresh.length && !all) return;
  try { localStorage.setItem(key, JSON.stringify([...seen, ...fresh.map((g) => g.key), ...(all ? ["all"] : [])])); } catch (e) { /* ignore */ }
  setTimeout(() => {
    confetti($("#today-goals .ring"));
    fresh.forEach((g) => $(`[data-key="${g.key}"] .ring`)?.classList.add("pop"));
    toast(all ? "Every goal done today!" : `${fresh[0].label} goal complete!`, "cheer");
  }, 700);
}

async function load() {
  try { render(await api.get("/api/goals")); } catch (e) { toast(e.message, "bad"); }
}

/* ---------- dialogs ---------- */
const msDlg = $("#ms-dlg"), msForm = $("#ms-form"), tDlg = $("#t-dlg");
[msDlg, tDlg].forEach(wireDialog);

function openMs(m) {
  editingId = m ? m.id : null;
  $("#ms-title").textContent = m ? "Edit goal" : "New goal";
  $("#ms-error").textContent = "";
  msForm.reset();
  if (m) { msForm.title.value = m.title; msForm.target.value = m.target; msForm.unit.value = m.unit; msForm.due.value = m.due; }
  openDialog(msDlg); msForm.title.focus();
}
msForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const body = formData(msForm);
  try {
    const res = editingId ? await api.put(`/api/milestones/${editingId}`, body) : await api.post("/api/milestones", body);
    msDlg.close(); toast(editingId ? "Goal updated." : "Goal planted."); if (res.celebrate) confetti(); load();
  } catch (err) { $("#ms-error").textContent = err.message; }
});

$("#targets-btn").addEventListener("click", () => {
  const fields = data.goals.map((g) => h`<div class="field"><label for="t-${g.key}">${g.label}${g.unit ? ` (${g.unit})` : ""}</label><input id="t-${g.key}" name="${g.key}" type="number" step="any" min="0" value="${g.target}" required></div>`);
  mount($("#t-fields"), h`${fields}`); $("#t-error").textContent = "";
  openDialog(tDlg);
});
$("#t-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  try { await api.put("/api/goals", formData(e.target)); tDlg.close(); toast("Targets saved."); load(); }
  catch (err) { $("#t-error").textContent = err.message; }
});

/* ---------- events ---------- */
const main = $("main");
on(main, "click", "[data-new]", () => openMs());
on(main, "click", "[data-ms-edit]", (e, b) => openMs([...data.milestones.active, ...data.milestones.done].find((m) => m.id === b.dataset.msEdit)));
on(main, "click", "[data-ms-del]", async (e, b) => {
  if (!(await confirmDialog("Delete this goal?", "This can't be undone."))) return;
  try { await api.del(`/api/milestones/${b.dataset.msDel}`); load(); } catch (err) { toast(err.message, "bad"); }
});
on(main, "click", "[data-ms-reopen]", async (e, b) => { try { await api.post(`/api/milestones/${b.dataset.msReopen}/reopen`); load(); } catch (err) { toast(err.message, "bad"); } });
on(main, "click", "[data-ms-step]", async (e, b) => {
  const [id, delta] = b.dataset.msStep.split(":");
  const card = b.closest(".ms-card");
  try {
    const res = await api.post(`/api/milestones/${id}/progress`, { delta: Number(delta) });
    if (res.celebrate) { confetti(card); toast("Goal complete! Beautiful.", "cheer"); setTimeout(load, 900); } else load();
  } catch (err) { toast(err.message, "bad"); }
});
on(main, "click", "[data-water]", async () => {
  try {
    const today = await api.get(`/api/lifestyle?date=${todayISO()}`);
    const res = await api.put(`/api/lifestyle/${todayISO()}`, { water: ((today.entry && today.entry.water) || 0) + 1 });
    celebrate(res.celebrations); load();
  } catch (err) { toast(err.message, "bad"); }
});
$("[data-primary]").addEventListener("click", () => openMs());
document.addEventListener("uni:refresh", load);
load();
if (new URLSearchParams(location.search).get("new")) { openMs(); history.replaceState(null, "", "/goals"); }
