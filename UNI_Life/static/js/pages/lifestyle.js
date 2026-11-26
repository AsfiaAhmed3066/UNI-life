import { $, $$, h, mount, on, debounce } from "../lib/dom.js";
import { api } from "../lib/api.js";
import { icon, art, mood, MOOD_NAMES } from "../lib/art.js";
import { friendlyDay, num, todayISO, parseDay, toISO, weekdayLetter } from "../lib/format.js";
import { bars, moodLine } from "../lib/charts.js";
import { toast, celebrate } from "../lib/ui.js";
import { markCheckedIn } from "../app.js";

let data = null;
let day = todayISO();
let entry = {};
let metric = "mood";
const pending = {};

const METRICS = {
  mood: { label: "Mood" },
  sleep: { label: "Sleep", unit: "h", color: "var(--sky)", hi: "var(--sky-d)", goalKey: "sleep" },
  water: { label: "Water", unit: "glasses", color: "var(--sea, #7fb5ae)", hi: "var(--c-sea)", goalKey: "water" },
  exercise: { label: "Move", unit: "min", color: "var(--sage)", hi: "var(--sage-d)", goalKey: "exercise" },
  screen: { label: "Screen", unit: "h", color: "var(--rose)", hi: "var(--rose-d)", goalKey: "screen" },
};
const val = (f) => (entry[f] === null || entry[f] === undefined ? null : entry[f]);

/* ---------- check-in tiles ---------- */
function tiles() {
  const t = data.targets;
  const sleep = val("sleep"), water = val("water") || 0, move = val("exercise"), screen = val("screen");
  const glasses = Array.from({ length: Math.max(t.water, water) }, (_, i) => h`<button class="glass ${i < water ? "full" : ""}" data-glass="${i + 1}" aria-label="Glass ${i + 1}"><i></i></button>`);
  return h`
  <section class="card tile mood-tile reveal" style="--i:0"><div class="card-title"><h2>Mood</h2><span class="muted small" id="mood-name">${val("mood") ? MOOD_NAMES[val("mood")] : "How are you feeling?"}</span></div>
    <div class="moods big">${[1, 2, 3, 4, 5].map((n) => h`<button class="mood-btn ${val("mood") === n ? "on" : ""}" data-mood="${n}" aria-label="${MOOD_NAMES[n]}" aria-pressed="${val("mood") === n}">${mood(n, 56)}<small>${MOOD_NAMES[n]}</small></button>`)}</div></section>

  <section class="card tile tint-sky reveal" style="--i:1"><div class="card-title"><h2>Sleep</h2><div class="tile-art">${art("moon")}</div></div>
    <div class="big-stepper"><button data-step="sleep" data-by="-0.5" aria-label="Less sleep">${icon("minus")}</button><div><b class="num">${sleep === null ? "–" : num(sleep)}</b><small>hours</small></div><button data-step="sleep" data-by="0.5" aria-label="More sleep">${icon("plus")}</button></div>
    <input type="range" class="slider" min="0" max="12" step="0.5" value="${sleep ?? 0}" data-slide="sleep" aria-label="Hours slept" style="--p:${((sleep ?? 0) / 12) * 100}%">
    <div class="tags center">${[6, 7, 8, 9].map((n) => h`<button class="tag" data-set="sleep:${n}" aria-pressed="${sleep === n}">${n} h</button>`)}</div>
    <p class="muted small center">Goal: ${num(t.sleep)} h</p></section>

  <section class="card tile reveal" style="--i:2"><div class="card-title"><h2>Water</h2><b class="num">${water} <span class="muted small">/ ${t.water}</span></b></div>
    <div class="glasses big">${glasses}</div>
    <div class="row" style="justify-content:center;margin-top:14px"><button class="btn btn-soft btn-sm" data-step="water" data-by="-1">${icon("minus")}</button><button class="btn btn-soft btn-sm" data-step="water" data-by="1">${icon("plus")}Glass</button></div></section>

  <section class="card tile reveal" style="--i:3"><div class="card-title"><h2>Movement</h2>${icon("run")}</div>
    <div class="big-stepper"><button data-step="exercise" data-by="-5" aria-label="Less">${icon("minus")}</button><div><b class="num">${move === null ? "–" : move}</b><small>minutes</small></div><button data-step="exercise" data-by="5" aria-label="More">${icon("plus")}</button></div>
    <div class="tags center">${[0, 15, 30, 45, 60].map((n) => h`<button class="tag" data-set="exercise:${n}" aria-pressed="${move === n}">${n === 0 ? "Rest" : n + " min"}</button>`)}</div>
    <p class="muted small center">Goal: ${t.exercise} min</p></section>

  <section class="card tile tint-rose reveal" style="--i:4"><div class="card-title"><h2>Screen time</h2>${icon("phone")}</div>
    <div class="big-stepper"><button data-step="screen" data-by="-0.5" aria-label="Less">${icon("minus")}</button><div><b class="num ${screen !== null && screen > t.screen ? "over" : ""}">${screen === null ? "–" : num(screen)}</b><small>hours</small></div><button data-step="screen" data-by="0.5" aria-label="More">${icon("plus")}</button></div>
    <div class="meter ${screen !== null && screen > t.screen ? "tone-over" : "tone-ok"}"><i style="width:${Math.min(100, ((screen || 0) / (t.screen * 1.6)) * 100)}%"></i></div>
    <p class="muted small center" style="margin-top:8px">${screen !== null && screen > t.screen ? "A little over your comfort limit" : `Comfort limit: ${t.screen} h`}</p></section>`;
}

/* ---------- week, insights, history ---------- */
function weekCard() {
  const m = METRICS[metric], series = data.series[metric], avg = data.averages[metric];
  const labels = data.week;
  let chart;
  if (metric === "mood") chart = moodLine({ labels, values: series.map((v) => v || null) });
  else chart = bars({ labels, values: series, goal: data.targets[m.goalKey], color: m.color, hi: m.hi, format: (v) => `${num(v)} ${m.unit}`, height: 190 });
  let note = "Log a few days and your trend will show up here.";
  if (avg.value !== null) {
    const unit = m.unit ? ` ${m.unit}` : " / 5";
    note = `Average ${num(avg.value)}${unit}`;
    if (avg.previous !== null) { const d = avg.value - avg.previous; note += Math.abs(d) < 0.05 ? ", same as last week." : `, ${d > 0 ? "up" : "down"} ${num(Math.abs(d))} from last week.`; }
  }
  return h`<div class="card-title"><h2>Your week</h2></div>
    <div class="seg" style="margin-bottom:16px;flex-wrap:wrap">${Object.entries(METRICS).map(([k, v]) => h`<button data-metric="${k}" aria-pressed="${metric === k}">${v.label}</button>`)}</div>
    ${chart}<p class="muted small" style="margin-top:12px">${note}</p>`;
}

function insightsCard() {
  const list = data.insights;
  return h`<div class="card-title"><h2>What I'm noticing</h2>${icon("sparkle")}</div>
    ${list.length ? list.map((t, i) => h`<div class="insight ${t.tone}" style="--i:${i}"><span class="ins-ic">${icon(t.icon)}</span><div><b>${t.title}</b><p>${t.why}</p><p class="muted small">${t.advice}</p></div></div>`)
      : h`<div class="empty">${art("plant")}<b>Still getting to know you</b>Check in for a few days and I'll point out what I see.</div>`}`;
}

function historyCard() {
  const rows = data.history;
  return h`<div class="card-title"><h2>Recent check-ins</h2></div>
    ${rows.length ? rows.map((r, i) => h`<div class="item-row" style="--i:${i % 10}"><div class="badge-ic face">${r.mood ? mood(r.mood, 38) : icon("sun")}</div>
        <div class="meta"><b>${friendlyDay(r.date)}</b><span>${[r.sleep ? `${num(r.sleep)} h sleep` : "", r.water !== null ? `${r.water} water` : "", r.exercise !== null ? `${r.exercise} min move` : "", r.screen !== null ? `${num(r.screen)} h screen` : ""].filter(Boolean).join(" · ")}</span></div>
        <div class="tools"><button class="icon-btn" data-open="${r.date}" aria-label="Open this day">${icon("pencil")}</button><button class="icon-btn danger" data-del="${r.date}" aria-label="Delete">${icon("trash")}</button></div></div>`)
      : h`<div class="empty">${art("desk")}<b>No check-ins yet</b>Tap a face above to log your first day.</div>`}`;
}

function daySwitch() {
  const next = toISO(new Date(parseDay(day).getTime() + 86400000)), prev = toISO(new Date(parseDay(day).getTime() - 86400000));
  return h`<button class="icon-btn" data-day="${prev}" aria-label="Previous day">${icon("chev-l")}</button><b>${friendlyDay(day)}</b>
    <button class="icon-btn" data-day="${next}" aria-label="Next day" ${day >= todayISO() ? "disabled" : ""}>${icon("chev-r")}</button>`;
}

function drawTiles() { mount($("#checkin"), tiles()); }
function drawRest() { mount($("#week-card"), weekCard()); mount($("#insights-card"), insightsCard()); mount($("#history-card"), historyCard()); mount($("#day-switch"), daySwitch()); $("#checkin-title").textContent = day === todayISO() ? "How was today?" : `How was ${friendlyDay(day).toLowerCase()}?`; }

async function load(keepTiles = false) {
  try {
    data = await api.get(`/api/lifestyle?date=${day}`);
    entry = { ...(data.entry || {}) };
    if (!keepTiles) drawTiles();
    drawRest();
    if (day === todayISO() && data.entry) markCheckedIn();
  } catch (e) { toast(e.message, "bad"); }
}

/* ---------- saving ---------- */
const flash = (text) => { const el = $("#saved"); el.textContent = text; el.classList.toggle("show", !!text); };
const flush = debounce(async () => {
  const body = { ...pending };
  Object.keys(pending).forEach((k) => delete pending[k]);
  flash("Saving…");
  try {
    const res = await api.put(`/api/lifestyle/${day}`, body);
    flash("Saved"); setTimeout(() => flash(""), 1600);
    if (day === todayISO()) markCheckedIn();
    celebrate(res.celebrations);
    load(true);
  } catch (e) { flash(""); toast(e.message, "bad"); }
}, 600);

function change(field, value) {
  entry[field] = value; pending[field] = value;
  if (field === "mood" && !("sleep" in pending)) { /* mood alone is a valid check-in */ }
  drawTiles(); flush();
}

const max = { sleep: 24, exercise: 600, water: 50, screen: 24 };
const root = $("#checkin");
on(root, "click", "[data-mood]", (e, b) => change("mood", Number(b.dataset.mood)));
on(root, "click", "[data-glass]", (e, b) => { const n = Number(b.dataset.glass); change("water", (val("water") || 0) === n ? n - 1 : n); });
on(root, "click", "[data-step]", (e, b) => {
  const f = b.dataset.step, base = val(f) ?? (f === "sleep" ? data.targets.sleep - 1 : 0);
  change(f, Math.max(0, Math.min(max[f], base + Number(b.dataset.by))));
});
on(root, "click", "[data-set]", (e, b) => { const [f, v] = b.dataset.set.split(":"); change(f, Number(v)); });
root.addEventListener("input", (e) => {
  if (e.target.dataset.slide) { const v = Number(e.target.value); entry.sleep = v; pending.sleep = v; e.target.style.setProperty("--p", `${(v / 12) * 100}%`); const out = $(".big-stepper b", e.target.closest(".tile")); if (out) out.textContent = num(v); flush(); }
});
root.addEventListener("change", (e) => { if (e.target.dataset.slide) drawTiles(); });

on($("main"), "click", "[data-metric]", (e, b) => { metric = b.dataset.metric; mount($("#week-card"), weekCard()); });
on($("main"), "click", "[data-day]", (e, b) => { if (b.disabled) return; day = b.dataset.day; load(); });
on($("main"), "click", "[data-open]", (e, b) => { day = b.dataset.open; load(); scrollTo({ top: 0, behavior: "smooth" }); });
on($("main"), "click", "[data-del]", async (e, b) => {
  try { await api.del(`/api/lifestyle/${b.dataset.del}`); toast("Check-in removed."); load(); } catch (err) { toast(err.message, "bad"); }
});
document.addEventListener("uni:refresh", () => load());
load();
