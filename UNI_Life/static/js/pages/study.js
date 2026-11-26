import { $, $$, h, mount, on, formData, fillForm } from "../lib/dom.js";
import { api } from "../lib/api.js";
import { icon, art, subjectTone } from "../lib/art.js";
import { duration, clock, friendlyDay, weekdayLetter, plural, todayISO } from "../lib/format.js";
import { ring, fillRings, bars, meter, donut, growDonut, linkDonut } from "../lib/charts.js";
import { toast, celebrate, confirmDialog, openDialog, wireDialog, countUp } from "../lib/ui.js";
import * as pomodoro from "../lib/pomodoro.js";
import { openSaveSession } from "../lib/save-session.js";

let data = null;
let editingId = null;
let filter = "All";
let shown = 25;
const MODES = [["focus", "Focus"], ["short", "Short break"], ["long", "Long break"]];
const RING = 2 * Math.PI * 118;

/* ---------- pomodoro room ---------- */
function pomoShell(v) {
  const cfg = v.config;
  const recent = (data ? data.known_subjects : []).slice(0, 4);
  return h`<div class="seg pomo-modes" role="tablist">${MODES.map(([key, label]) => h`<button role="tab" data-mode="${key}" aria-selected="${v.mode === key}">${label}</button>`)}</div>
    <div class="pomo-stage" id="pomo-stage">
      <div class="pomo-ring">
        <svg viewBox="0 0 260 260" aria-hidden="true"><circle class="p-track" cx="130" cy="130" r="118"/><circle class="p-bar" id="p-bar" cx="130" cy="130" r="118" stroke-dasharray="${RING}" stroke-dashoffset="${RING}"/></svg>
        <div class="pomo-center"><b class="p-time num" id="p-time">${clock(v.left)}</b><span id="p-label"></span><div class="rounds" id="p-rounds"></div></div>
      </div>
      <div class="pomo-desk" aria-hidden="true">${art("mug")}</div>
    </div>
    <div class="subject-pick"><label class="eyebrow" for="p-subject">Studying</label>
      <input id="p-subject" type="text" list="subjects-list" maxlength="60" placeholder="Pick or type a subject" autocomplete="off" value="${v.subject || cfg.default_subject || ""}">
      <div class="tags">${recent.map((s) => h`<button class="tag dot" style="--tone:var(--c-${subjectTone(s)})" data-subject="${s}">${s}</button>`)}</div></div>
    <div class="pomo-controls" id="p-controls"></div>
    <p class="muted small" style="text-align:center;margin-top:12px"><kbd>Space</kbd> start or pause</p>`;
}

function controls(v) {
  const running = v.status === "running";
  const label = running ? "Pause" : v.status === "paused" ? "Resume" : v.mode === "focus" ? "Start focus" : "Start break";
  if (v.status === "done") {
    return h`<div class="done-box">${art("mochi-cheer", "done-mochi")}<div><b>${v.pending.partial ? "Nice effort!" : "Round complete!"}</b><span class="muted">${v.pending.minutes} min ready to save</span></div>
      <button class="btn btn-main btn-lg" data-save>${icon("check")}Save to history</button><button class="btn btn-ghost" data-discard>Don't save</button></div>`;
  }
  return h`<button class="btn btn-ghost round-ctl" data-reset aria-label="Reset">${icon("reset")}<span>Reset</span></button>
    <button class="btn btn-main btn-lg play" data-toggle>${icon(running ? "pause" : "play")}${label}</button>
    <button class="btn btn-ghost round-ctl" data-skip aria-label="Skip">${icon("skip")}<span>Skip</span></button>`;
}

let lastKey = "";
function updatePomo(v) {
  const card = $("#pomo");
  if (!card) return;
  const structure = `${v.mode}|${v.status}|${v.cycle}`;
  if (!$("#pomo-stage", card)) { mount(card, pomoShell(v)); lastKey = ""; }
  if (structure !== lastKey) {
    lastKey = structure;
    $$("[data-mode]", card).forEach((b) => b.setAttribute("aria-selected", String(b.dataset.mode === v.mode)));
    mount($("#p-controls"), controls(v));
    const every = v.config.long_every, inSet = v.cycle % every;
    const filled = v.status === "done" && v.mode === "focus" ? inSet || every : inSet;
    mount($("#p-rounds"), h`${Array.from({ length: every }, (_, i) => h`<i class="${i < filled ? "on" : ""}"></i>`)}`);
    $("#p-label").textContent = v.status === "done" ? "complete" : v.mode === "focus" ? "focus" : "break";
    $("#pomo").dataset.phase = v.mode;
    $("#pomo").classList.toggle("is-paused", v.status !== "running");
    $(".pomo-stage").classList.toggle("running", v.status === "running");
  }
  $("#p-time").textContent = clock(v.status === "done" ? 0 : v.left);
  $("#p-bar").style.strokeDashoffset = RING * (1 - (v.status === "done" ? 1 : v.progress));
}

/* ---------- stats ---------- */
function todayCard(d) {
  const pct = d.goal_hours ? Math.min(100, (d.today_hours / d.goal_hours) * 100) : 0;
  return h`<div class="card-title"><h2>Today</h2><span class="badge-soft" style="--tone:var(--clay)">${icon("flame")}${plural(d.streak, "day")}</span></div>
    <div class="row" style="gap:18px">${ring(pct, { size: 104, stroke: 10, done: pct >= 100, content: h`<div><b class="num" style="font-size:20px">${duration(d.today_hours)}</b></div>` })}
      <div class="grow"><p class="muted small">Goal</p><b style="font-size:18px">${duration(d.goal_hours)}</b>
        <p class="muted small" style="margin-top:8px">${plural(d.sessions_today, "session")}${d.pomodoros_today ? ` · ${plural(d.pomodoros_today, "pomodoro")}` : ""}</p></div></div>`;
}

function weekCard(d) {
  const top = Math.max(...d.week.map((x) => x.hours), 0.01);
  return h`<div class="card-title"><h2>This week</h2><b class="num">${duration(d.week_hours)}</b></div>
    <div class="week-dots">${d.week.map((x, i) => h`<div class="${i === 6 ? "today" : ""}" title="${duration(x.hours)}"><span class="dot" style="--s:${x.hours / top}">${x.hours > 0 ? icon("check") : ""}</span><small>${weekdayLetter(x.date)}</small></div>`)}</div>
    <p class="muted small" style="margin-top:12px">Best streak: ${plural(d.best_streak, "day")}</p>`;
}

function chartCard(d) {
  return h`<div class="card-title"><h2>Last 14 days</h2><span class="muted small">hours per day</span></div>
    ${bars({ labels: d.chart.labels, values: d.chart.values.map((v) => v || null), goal: d.goal_hours, color: "var(--sage)", hi: "var(--sage-d)", format: (v) => duration(v), every: 2, label: (l) => String(Number(l.slice(8))) })}`;
}

function subjectsCard(d) {
  const palette = (name) => `var(--c-${subjectTone(name)})`;
  const top = d.subjects.slice(0, 6);
  const segs = top.map((s) => ({ label: s.subject, value: s.hours, color: palette(s.subject) }));
  if (!top.length) return h`<div class="card-title"><h2>Subjects</h2></div><div class="empty">${art("books")}<b>No subjects yet</b>Log a session and they'll appear here.</div>`;
  const total = d.subjects.reduce((a, s) => a + s.hours, 0);
  return h`<div class="card-title"><h2>Where your time goes</h2><span class="muted small">all time</span></div>
    <div class="row donut-row">${donut(segs, { size: 168, center: duration(total), sub: "total" })}
      <div class="legend">${top.map((s, i) => h`<div class="item" data-i="${i}"><span class="sw" style="--c:${palette(s.subject)}">${icon("book")}</span><span>${s.subject}</span><small>${s.percent}%</small><b>${s.text}</b></div>`)}</div></div>`;
}

function historyCard(d) {
  const subjects = ["All", ...d.known_subjects];
  const rows = d.history.filter((r) => filter === "All" || r.subject === filter);
  let last = "";
  const list = rows.slice(0, shown).map((r, i) => {
    const heading = r.date !== last ? h`<div class="group-label"><span>${friendlyDay(r.date)}</span></div>` : "";
    last = r.date;
    return h`${heading}<div class="item-row" style="--i:${i % 12}"><div class="badge-ic" style="--c:var(--c-${subjectTone(r.subject)})">${icon(r.pomodoro ? "clock" : "book")}</div>
      <div class="meta"><b>${r.subject}</b><span>${r.start_time ? `${r.start_time} · ` : ""}${r.pomodoro ? h`<span class="badge-soft" style="--tone:var(--clay)">${art("tomato")}Pomodoro</span>` : "Manual"}${r.assignment_done === "yes" ? h`<span class="badge-soft" style="--tone:var(--sage)">${icon("check")}assignment</span>` : ""}${r.notes && !r.pomodoro ? ` · ${r.notes}` : ""}</span></div>
      <b class="value">${r.text}</b>
      <div class="tools"><button class="icon-btn" data-edit="${r.id}" aria-label="Edit">${icon("pencil")}</button><button class="icon-btn danger" data-del="${r.id}" aria-label="Delete">${icon("trash")}</button></div></div>`;
  });
  return h`<div class="card-title"><h2>History</h2><div class="tags">${subjects.slice(0, 7).map((s) => h`<button class="tag" data-filter="${s}" aria-pressed="${filter === s}">${s}</button>`)}</div></div>
    ${rows.length ? list : h`<div class="empty">${art("desk")}<b>${data.history.length ? "Nothing for this subject" : "Your history starts here"}</b>${data.history.length ? "Try another filter." : "Start the timer or log a session to fill this page."}</div>`}
    ${rows.length > shown ? h`<div class="actions" style="justify-content:center"><button class="btn btn-soft" data-more>Show more</button></div>` : ""}`;
}

function render(d) {
  data = d;
  mount($("#today-card"), todayCard(d));
  mount($("#week-card"), weekCard(d));
  mount($("#chart-card"), chartCard(d));
  const sc = $("#subjects-card");
  mount(sc, subjectsCard(d));
  growDonut(sc);
  const donutEl = $(".donut", sc);
  if (donutEl) linkDonut(sc, (i) => {
    const total = d.subjects.reduce((a, s) => a + s.hours, 0), s = i === null ? null : d.subjects[i];
    $(".center b", donutEl).textContent = duration(s ? s.hours : total);
    $(".center span", donutEl).textContent = s ? s.subject : "total";
  });
  mount($("#history-card"), historyCard(d));
  mount($("#subjects-list"), h`${d.known_subjects.map((s) => h`<option value="${s}">`)}`);
  fillRings(document);
  const subjectInput = $("#p-subject");
  if (subjectInput && !subjectInput.dataset.touched && d.known_subjects[0] && !subjectInput.value) subjectInput.placeholder = `e.g. ${d.known_subjects[0]}`;
}

async function load() {
  try { render(await api.get("/api/study")); } catch (e) { toast(e.message, "bad"); }
}

/* ---------- dialog ---------- */
const dialog = $("#dlg"), form = $("#form"), formError = $("#form-error");
wireDialog(dialog);

function openForm(row) {
  editingId = row ? row.id : null;
  formError.textContent = "";
  form.reset();
  $("#dlg-title").textContent = row ? "Edit session" : "Log a study session";
  fillForm(form, row ? { subject: row.subject, hours: +(row.hours).toFixed(3), date: row.date, start_time: row.start_time, assignment_done: row.assignment_done === "yes", notes: row.pomodoro ? row.notes.replace(/^pomodoro\s*/i, "") : row.notes }
    : { date: todayISO(), subject: (window.UNI.study || {}).default_subject || "" });
  form.dataset.pomodoro = row && row.pomodoro ? "1" : "";
  openDialog(dialog);
  form.subject.focus();
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const body = formData(form);
  if (form.dataset.pomodoro) body.pomodoro = true;
  try {
    const res = editingId ? await api.put(`/api/study/${editingId}`, body) : await api.post("/api/study", body);
    dialog.close(); toast(res.message); celebrate(res.celebrations); load();
  } catch (err) { formError.textContent = err.message; }
});

/* ---------- events ---------- */
const room = $("#pomo");
on(room, "click", "[data-toggle]", () => pomodoro.toggle());
on(room, "click", "[data-skip]", () => pomodoro.skip());
on(room, "click", "[data-reset]", () => pomodoro.reset());
on(room, "click", "[data-mode]", (e, b) => pomodoro.setMode(b.dataset.mode));
on(room, "click", "[data-save]", () => openSaveSession(load));
on(room, "click", "[data-discard]", () => pomodoro.discardPending());
on(room, "click", "[data-subject]", (e, b) => { $("#p-subject").value = b.dataset.subject; pomodoro.setSubject(b.dataset.subject); });
room.addEventListener("input", (e) => { if (e.target.id === "p-subject") { e.target.dataset.touched = "1"; pomodoro.setSubject(e.target.value.trim()); } });

const hist = $("#history-card");
on(hist, "click", "[data-filter]", (e, b) => { filter = b.dataset.filter; shown = 25; mount(hist, historyCard(data)); });
on(hist, "click", "[data-more]", () => { shown += 25; mount(hist, historyCard(data)); });
on(hist, "click", "[data-edit]", (e, b) => openForm(data.history.find((r) => r.id === b.dataset.edit)));
on(hist, "click", "[data-del]", async (e, b) => {
  if (!(await confirmDialog("Delete this session?", "It will be removed from your history and totals."))) return;
  try { const res = await api.del(`/api/study/${b.dataset.del}`); toast(res.message); load(); } catch (err) { toast(err.message, "bad"); }
});

document.addEventListener("uni:action", (e) => { if (e.detail === "add-study") { e.preventDefault(); openForm(); } });
$("[data-primary]").addEventListener("click", () => openForm());
document.addEventListener("keydown", (e) => {
  if (e.code === "Space" && !e.target.closest("input, textarea, select, button, a, dialog")) { e.preventDefault(); pomodoro.toggle(); }
});

pomodoro.subscribe(updatePomo);
load();
const params = new URLSearchParams(location.search);
if (params.get("new")) openForm();
if (params.get("start")) setTimeout(() => { if (pomodoro.view().status === "idle" || pomodoro.view().status === "paused") pomodoro.start(); }, 250);
if (params.has("new") || params.has("start")) history.replaceState(null, "", "/study");
