import { $, $$, h, mount, on, debounce, esc } from "../lib/dom.js";
import { api } from "../lib/api.js";
import { icon, art, mood, MOOD_NAMES, avatar } from "../lib/art.js";
import { money, duration, clock, greeting, friendlyDay, num, plural, todayISO } from "../lib/format.js";
import { ring, fillRings, meter } from "../lib/charts.js";
import { toast, celebrate, confetti, countUp } from "../lib/ui.js";
import * as pomodoro from "../lib/pomodoro.js";
import { openSaveSession } from "../lib/save-session.js";
import { markCheckedIn } from "../app.js";

let data = null;
let selectedCategory = null;
const GOAL_ICON = { study_hours: "book", water_glasses: "drop", sleep_hours: "bed", exercise_minutes: "run" };
const GOAL_NAME = { study_hours: "Study", water_glasses: "Water", sleep_hours: "Sleep", exercise_minutes: "Move" };

/* ---------- hero ---------- */
function heroCard(d) {
  const hour = new Date().getHours();
  const face = d.overall >= 100 ? "mochi-cheer" : hour >= 22 || hour < 6 ? "mochi-sleepy" : "mochi";
  const first = d.name.split(" ")[0];
  const dateText = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const message = d.overall >= 100 ? "Every goal done today. Wonderful." : d.overall >= 50 ? "More than halfway there." : d.overall > 0 ? "A gentle start is still a start." : "A fresh page is waiting.";
  return h`<div class="hero-mascot">${art(face)}</div>
    <div class="hero-text">
      <p class="kicker">${dateText}</p>
      <h1>${greeting()}, ${first}</h1>
      <label class="focus-line"><span class="eyebrow">Today's focus</span>
        <input id="focus-input" type="text" maxlength="90" placeholder="What matters most today?" value="${d.focus}" autocomplete="off"></label>
      ${d.tip ? h`<p class="tip-line">${icon("sparkle")}<span><b>${d.tip.title}.</b> ${d.tip.advice}</span></p>` : h`<p class="tip-line">${icon("sparkle")}<span>${message}</span></p>`}
    </div>
    <div class="hero-progress">
      ${ring(d.overall, { size: 128, stroke: 12, tone: d.overall >= 100 ? "var(--sage-d)" : "var(--accent)", done: d.overall >= 100,
        content: h`<div><b class="big num" id="overall-num">${d.overall}</b><small>% of today</small></div>` })}
      <div class="goal-dots">${d.goals.map((g) => h`<div class="goal-dot ${g.done ? "done" : ""}" title="${GOAL_NAME[g.key]}: ${num(g.current)} of ${num(g.target)} ${g.unit}">
        <span>${icon(g.done ? "check" : GOAL_ICON[g.key])}</span><i style="--p:${g.percent}"></i></div>`)}</div>
    </div>`;
}

/* ---------- pomodoro ---------- */
function pomoCard(v) {
  const label = v.mode === "focus" ? "Focus" : v.mode === "short" ? "Short break" : "Long break";
  const tone = v.mode === "focus" ? "var(--clay-d)" : "var(--sage-d)";
  if (v.status === "done") {
    return h`<div class="card-title"><h2>Round complete</h2>${art("tomato", "tiny")}</div>
      <p class="muted">${v.pending.minutes} minutes of ${v.pending.subject || "focus"}. Save it to your history.</p>
      <div class="actions"><button class="btn btn-main" data-save>${icon("check")}Save session</button></div>`;
  }
  const running = v.status === "running";
  return h`<div class="card-title"><h2>Focus timer</h2><a class="icon-btn" href="/study" title="Open the focus room" aria-label="Open the focus room">${icon("chev-r")}</a></div>
    <div class="pomo-mini ${running ? "" : "is-paused"}">
      ${ring(v.progress * 100, { size: 116, stroke: 9, tone, content: h`<div><b class="time num">${clock(v.left)}</b><small>${label}</small></div>` })}
      <div class="pomo-mini-side">
        <button class="btn btn-main" data-toggle>${icon(running ? "pause" : "play")}${running ? "Pause" : v.status === "paused" ? "Resume" : "Start"}</button>
        <div class="row"><button class="icon-btn" data-skip title="Skip" aria-label="Skip">${icon("skip")}</button><button class="icon-btn" data-reset title="Reset" aria-label="Reset">${icon("reset")}</button></div>
      </div></div>
    <div class="pomo-foot">${art("mug")}<span>${v.config.focus} min focus · ${v.config.short_break} min break</span></div>`;
}

let pomoNode = null;
function updatePomo(v) {
  const card = $("#pomo-card");
  if (!card) return;
  const key = `${v.status}|${v.mode}`;
  if (pomoNode !== key) {                       // structure changed: rebuild
    pomoNode = key;
    mount(card, pomoCard(v));
    const bar = $(".ring .bar", card);
    if (bar) { bar.style.transition = "none"; }
    fillRings(card);
  }
  const time = $(".time", card), bar = $(".ring .bar", card);
  if (time) time.textContent = clock(v.left);
  if (bar) { const c = Number(bar.dataset.c); bar.style.strokeDashoffset = c * (1 - v.progress); }
}

/* ---------- habits ---------- */
const state = { habits: {} };
function habitsCard(d) {
  const t = d.targets, hb = state.habits;
  const glasses = Array.from({ length: Math.max(t.water, hb.water || 0) }, (_, i) => h`<button class="glass ${i < (hb.water || 0) ? "full" : ""}" data-glass="${i + 1}" aria-label="Glass ${i + 1}"><i></i></button>`);
  return h`<div class="card-title"><h2>Today's habits</h2><a class="icon-btn" href="/lifestyle" title="Full check-in" aria-label="Full check-in">${icon("chev-r")}</a></div>
    <div class="habit"><span class="eyebrow">Water <b class="num" id="water-count">${hb.water || 0}/${t.water}</b></span><div class="glasses">${glasses}</div></div>
    <div class="habit"><span class="eyebrow">Mood</span><div class="moods">${[1, 2, 3, 4, 5].map((n) => h`<button class="mood-btn ${hb.mood === n ? "on" : ""}" data-mood="${n}" title="${MOOD_NAMES[n]}" aria-label="${MOOD_NAMES[n]}" aria-pressed="${hb.mood === n}">${mood(n, 38)}</button>`)}</div></div>
    <div class="habit two">
      <div><span class="eyebrow">Sleep</span><div class="stepper small-stepper"><button data-step="sleep" data-by="-0.5" aria-label="Less sleep">${icon("minus")}</button><output id="sleep-out">${hb.sleep === null || hb.sleep === undefined ? "–" : num(hb.sleep) + " h"}</output><button data-step="sleep" data-by="0.5" aria-label="More sleep">${icon("plus")}</button></div></div>
      <div><span class="eyebrow">Move</span><div class="stepper small-stepper"><button data-step="exercise" data-by="-15" aria-label="Less movement">${icon("minus")}</button><output id="exercise-out">${hb.exercise === null || hb.exercise === undefined ? "–" : hb.exercise + " min"}</output><button data-step="exercise" data-by="15" aria-label="More movement">${icon("plus")}</button></div></div>
    </div>`;
}

const pending = {};
const flushHabits = debounce(async () => {
  const body = { ...pending };
  Object.keys(pending).forEach((k) => delete pending[k]);
  try {
    const res = await api.put(`/api/lifestyle/${todayISO()}`, body);
    markCheckedIn();
    celebrate(res.celebrations, $("#hero"));
    refresh(false);
  } catch (e) { toast(e.message, "bad"); }
}, 500);

function setHabit(field, value) {
  state.habits[field] = value; pending[field] = value;
  mount($("#habits-card"), habitsCard(data));
  flushHabits();
}

/* ---------- quick expense ---------- */
function expenseCard(d) {
  const cats = d.categories;
  if (!selectedCategory || !cats.find((c) => c.name === selectedCategory)) selectedCategory = cats[0].name;
  const pct = d.budget.budget ? Math.min(100, (d.budget.spent / d.budget.budget) * 100) : 0;
  const tone = pct >= 100 ? "over" : pct >= 80 ? "warn" : "ok";
  return h`<div class="card-title"><h2>Quick add expense</h2><a class="icon-btn" href="/expenses" title="Open wallet" aria-label="Open wallet">${icon("chev-r")}</a></div>
    <form id="quick-expense" novalidate>
      <div class="input-affix"><span>${window.UNI.currency}</span><input name="amount" type="number" inputmode="decimal" min="0" step="any" placeholder="0" aria-label="Amount" required></div>
      <div class="tags" style="margin:12px 0">${cats.map((c) => h`<button type="button" class="tag ${c.name === selectedCategory ? "on" : ""}" style="--tone:var(--c-${c.color})" data-cat="${c.name}" aria-pressed="${c.name === selectedCategory}">${icon(c.icon)}${c.name}</button>`)}</div>
      <input name="note" type="text" maxlength="120" placeholder="Note (optional)" aria-label="Note" autocomplete="off">
      <p class="form-error" role="alert"></p>
      <button class="btn btn-main" type="submit" style="width:100%;margin-top:12px">${icon("plus")}Add expense</button>
    </form>
    <div class="mini-budget"><div class="row between small"><span class="muted">This month</span><b class="num">${money(d.budget.left)} left</b></div>${meter(pct, tone)}</div>`;
}

/* ---------- recent study ---------- */
function studyCard(d) {
  const goal = d.goals.find((g) => g.key === "study_hours");
  const last = d.last_session;
  return h`<div class="card-title"><h2>Study</h2><span class="badge-soft" style="--tone:var(--clay)">${icon("flame")}${plural(d.streak, "day")} streak</span></div>
    <div class="study-today"><div class="row between"><span class="muted small">Today</span><b class="num">${duration(goal.current)} <span class="muted small">of ${duration(goal.target)}</span></b></div>${meter(goal.percent, goal.done ? "ok" : "ok")}</div>
    ${last ? h`<div class="item-row" style="margin-top:14px"><div class="badge-ic" style="--c:var(--sage)">${icon(last.pomodoro ? "clock" : "book")}</div>
        <div class="meta"><b>${last.subject}</b><span>${last.text} · ${friendlyDay(last.date)}${last.start_time ? ` · ${last.start_time}` : ""}${last.pomodoro ? h`<span class="badge-soft" style="--tone:var(--clay)">${art("tomato")}Pomodoro</span>` : ""}</span></div></div>`
      : h`<div class="empty small" style="padding:14px 0">${art("books")}<b>No sessions yet</b>Your first one is a click away.</div>`}
    <div class="actions"><a class="btn btn-soft" href="/study?start=1">${icon("play")}Study now</a><a class="btn btn-ghost" href="/study?new=1">${icon("plus")}Log one</a></div>`;
}

/* ---------- upcoming goals ---------- */
function upcomingCard(d) {
  const due = (m) => (m.days_left === null ? "" : m.days_left < 0 ? `${-m.days_left}d overdue` : m.days_left === 0 ? "due today" : m.days_left === 1 ? "due tomorrow" : `in ${m.days_left} days`);
  return h`<div class="card-title"><h2>Upcoming goals</h2><a class="icon-btn" href="/goals" title="All goals" aria-label="All goals">${icon("chev-r")}</a></div>
    ${d.upcoming.length ? d.upcoming.map((m) => h`<div class="up-item"><div class="row between"><b>${m.title}</b><span class="small ${m.days_left !== null && m.days_left < 0 ? "late" : "muted"}">${due(m)}</span></div>
        ${meter(m.percent, "ok")}<span class="muted small num">${num(m.current)} of ${num(m.target)} ${m.unit}</span></div>`)
      : h`<div class="empty small">${art("plant")}<b>Nothing on the horizon</b>Set a goal with a date and it will show up here.<div class="actions" style="justify-content:center"><a class="btn btn-soft btn-sm" href="/goals?new=1">${icon("plus")}Add a goal</a></div></div>`}`;
}

/* ---------- calendar ---------- */
function calendarCard(c) {
  const letters = c.week_starts === "mon" ? ["M", "T", "W", "T", "F", "S", "S"] : ["S", "M", "T", "W", "T", "F", "S"];
  const cells = [];
  for (let i = 0; i < c.offset; i++) cells.push(h`<span></span>`);
  for (let day = 1; day <= c.days; day++) {
    const cls = ["day", c.today === day ? "today" : "", c.study.includes(day) ? "s" : "", c.checkin.includes(day) ? "c" : "", c.due[day] ? "due" : ""].join(" ");
    cells.push(h`<span class="${cls}" ${c.due[day] ? `title="${esc(c.due[day].join(", "))}"` : ""}>${day}<i></i></span>`);
  }
  return h`<div class="card-title"><h2>${c.label}</h2><div class="row" style="gap:2px"><button class="icon-btn" data-cal="${c.prev}" aria-label="Previous month">${icon("chev-l")}</button><button class="icon-btn" data-cal="${c.next}" aria-label="Next month">${icon("chev-r")}</button></div></div>
    <div class="cal-grid">${letters.map((l) => h`<span class="dow">${l}</span>`)}${cells}</div>
    <div class="cal-key"><span style="--k:var(--sage)">studied</span><span style="--k:var(--sky)">checked in</span><span style="--k:var(--clay)">goal due</span></div>`;
}

function quoteCard(d) {
  return h`<div class="quote-art">${art("mug")}</div><blockquote class="hand">“${d.quote}”</blockquote><div class="quote-art r">${art("plant")}</div>`;
}

/* ---------- render ---------- */
function renderAll(d) {
  data = d;
  state.habits = { ...d.habits };
  mount($("#hero"), heroCard(d));
  mount($("#habits-card"), habitsCard(d));
  mount($("#expense-card"), expenseCard(d));
  mount($("#study-card"), studyCard(d));
  mount($("#upcoming-card"), upcomingCard(d));
  mount($("#calendar-card"), calendarCard(d.calendar));
  mount($("#quote-card"), quoteCard(d));
  pomoNode = null; updatePomo(pomodoro.view());
  fillRings(document);
  if (d.checked_in) markCheckedIn();
}

async function refresh(full = true) {
  try {
    const d = await api.get("/api/today");
    if (full) renderAll(d);
    else {
      data = { ...d, habits: state.habits };
      mount($("#hero"), heroCard(d));
      mount($("#study-card"), studyCard(d));
      mount($("#expense-card"), expenseCard(d));
      fillRings($("#hero")); fillRings($("#study-card"));
    }
  } catch (e) { toast(e.message, "bad"); }
}

/* ---------- events ---------- */
const root = document.querySelector("main");
on(root, "click", "[data-glass]", (e, b) => { const n = Number(b.dataset.glass); setHabit("water", (state.habits.water || 0) === n ? n - 1 : n); });
on(root, "click", "[data-mood]", (e, b) => setHabit("mood", Number(b.dataset.mood)));
on(root, "click", "[data-step]", (e, b) => {
  const field = b.dataset.step, by = Number(b.dataset.by);
  const next = Math.max(0, Math.min(field === "sleep" ? 24 : 600, (state.habits[field] ?? (field === "sleep" ? data.targets.sleep - 1 : 0)) + by));
  setHabit(field, next);
});
on(root, "click", "[data-cat]", (e, b) => { selectedCategory = b.dataset.cat; $$("[data-cat]").forEach((t) => { const on = t === b; t.classList.toggle("on", on); t.setAttribute("aria-pressed", on); }); });
on(root, "click", "[data-toggle]", () => pomodoro.toggle());
on(root, "click", "[data-skip]", () => pomodoro.skip());
on(root, "click", "[data-reset]", () => pomodoro.reset());
on(root, "click", "[data-save]", () => openSaveSession(() => refresh()));
on(root, "click", "[data-cal]", async (e, b) => {
  try { const res = await api.get(`/api/calendar?month=${b.dataset.cal}`); mount($("#calendar-card"), calendarCard(res.calendar)); } catch (err) { toast(err.message, "bad"); }
});

root.addEventListener("submit", async (e) => {
  if (e.target.id !== "quick-expense") return;
  e.preventDefault();
  const form = e.target, error = $(".form-error", form);
  error.textContent = "";
  try {
    const res = await api.post("/api/expenses", { amount: form.amount.value, category: selectedCategory, note: form.note.value });
    toast(res.message);
    if (res.warning) setTimeout(() => toast(res.warning, "bad"), 600);
    await refresh(false);
    $("#quick-expense input[name=amount]").focus();
  } catch (err) { error.textContent = err.message; }
});

const saveFocus = debounce(async (text) => { try { await api.put("/api/focus", { text }); } catch (e) { toast(e.message, "bad"); } }, 600);
root.addEventListener("input", (e) => { if (e.target.id === "focus-input") saveFocus(e.target.value); });

document.addEventListener("uni:action", (e) => { if (e.detail === "add-expense") { e.preventDefault(); const a = $("#quick-expense input[name=amount]"); if (a) { a.scrollIntoView({ behavior: "smooth", block: "center" }); a.focus(); } } });
document.addEventListener("uni:refresh", () => refresh());
pomodoro.subscribe(updatePomo);
refresh();
