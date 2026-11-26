import { $, $$, h, mount, on, debounce } from "../lib/dom.js";
import { api } from "../lib/api.js";
import { icon, avatar } from "../lib/art.js";
import { toast } from "../lib/ui.js";
import { applyTheme } from "../app.js";
import * as pomodoro from "../lib/pomodoro.js";

let s = window.UNI;
let goals = {};
const THEMES = [["cream", "Cream", "#f8f2e7", "#8daa88"], ["sage", "Sage", "#eef2e6", "#4f7350"], ["blush", "Blush", "#faf0ec", "#d9a3a0"], ["dusk", "Dusk", "#1f1c18", "#8fb489"]];
const AVATARS = ["mochi", "cat", "bear", "bunny"];
const SECTIONS = [["theme", "Theme", "palette"], ["profile", "Profile", "user"], ["account", "Account", "lock"], ["money", "Money", "wallet"], ["study", "Study", "book"], ["pomodoro", "Pomodoro", "clock"], ["notify", "Notifications", "bell"], ["export", "Your data", "download"]];

const num = (id, label, value, min, max, step = 1, suffix = "") => h`<div class="field"><label for="${id}">${label}</label><div class="input-affix suffix"><input id="${id}" type="number" min="${min}" max="${max}" step="${step}" value="${value}" data-save="${id}">${suffix ? h`<em>${suffix}</em>` : ""}</div></div>`;
const toggle = (id, label, hint, on) => h`<div class="toggle-row"><div><b>${label}</b>${hint ? h`<p class="muted small">${hint}</p>` : ""}</div><label class="switch"><input type="checkbox" id="${id}" data-save="${id}" ${on ? "checked" : ""}><i></i></label></div>`;

function view() {
  const p = s.pomodoro, n = s.notifications;
  const perm = "Notification" in window ? Notification.permission : "unsupported";
  return h`
  <section class="card set-sec" id="sec-theme"><div class="card-title"><h2>Theme</h2></div>
    <div class="theme-grid">${THEMES.map(([key, name, bg, ac]) => h`<button class="theme-swatch" data-set-theme="${key}" aria-pressed="${s.theme === key}"><span style="background:${bg}"><i style="background:${ac}"></i><i style="background:${ac};opacity:.4"></i></span><b>${name}</b></button>`)}</div></section>

  <section class="card set-sec" id="sec-profile"><div class="card-title"><h2>Profile</h2></div>
    <div class="field"><label for="display_name">What should we call you?</label><input id="display_name" type="text" maxlength="24" value="${s.profile.display_name}" placeholder="${s.username}" data-save="display_name" autocomplete="off"></div>
    <p class="label" style="margin:16px 0 8px">Your buddy</p>
    <div class="avatar-grid">${AVATARS.map((a) => h`<button class="avatar-opt" data-avatar="${a}" aria-pressed="${s.profile.avatar === a}" aria-label="${a}">${avatar(a)}</button>`)}</div></section>

  <section class="card set-sec" id="sec-account"><div class="card-title"><h2>Account</h2></div>
    <div class="field"><label>Username</label><input type="text" value="${s.username}" disabled></div>
    <form id="pw-form" novalidate><p class="label" style="margin:18px 0 8px">Change password</p>
      <div class="form-grid"><div class="field wide"><label for="pw-cur">Current password</label><input id="pw-cur" name="current" type="password" autocomplete="current-password"></div>
      <div class="field"><label for="pw-new">New password</label><input id="pw-new" name="new" type="password" autocomplete="new-password"></div>
      <div class="field"><label for="pw-conf">Confirm</label><input id="pw-conf" name="confirm" type="password" autocomplete="new-password"></div></div>
      <p class="form-error" id="pw-error" role="alert"></p><div class="actions"><button class="btn btn-soft" type="submit">Update password</button></div></form></section>

  <section class="card set-sec" id="sec-money"><div class="card-title"><h2>Monthly budget</h2></div>
    <div class="form-grid"><div class="field"><label for="currency">Currency</label><select id="currency" data-save="currency">${["₹", "$", "€", "£", "¥"].map((c) => h`<option ${c === s.currency ? "selected" : ""}>${c}</option>`)}</select></div>
      <div class="field"><label for="monthly_budget">Budget per month</label><div class="input-affix"><span>${s.currency}</span><input id="monthly_budget" type="number" min="0" step="any" value="${goals.monthly_budget ?? ""}" data-goal="monthly_budget"></div></div></div>
    <p class="muted small" style="margin-top:10px">Categories can be changed from the Wallet page.</p></section>

  <section class="card set-sec" id="sec-study"><div class="card-title"><h2>Study preferences</h2></div>
    <div class="form-grid">${num("study_hours", "Daily study goal", goals.study_hours ?? "", 0.25, 24, 0.25, "hours")}
      <div class="field"><label for="default_subject">Default subject</label><input id="default_subject" type="text" maxlength="60" value="${s.study.default_subject}" placeholder="Optional" data-save="default_subject"></div>
      <div class="field"><label for="week_starts">Week starts on</label><select id="week_starts" data-save="week_starts"><option value="mon" ${s.study.week_starts === "mon" ? "selected" : ""}>Monday</option><option value="sun" ${s.study.week_starts === "sun" ? "selected" : ""}>Sunday</option></select></div></div></section>

  <section class="card set-sec" id="sec-pomodoro"><div class="card-title"><h2>Pomodoro preferences</h2></div>
    <div class="form-grid">${num("focus", "Focus", p.focus, 1, 180, 1, "min")}${num("short_break", "Short break", p.short_break, 1, 60, 1, "min")}${num("long_break", "Long break", p.long_break, 1, 90, 1, "min")}${num("long_every", "Long break after", p.long_every, 2, 10, 1, "rounds")}</div>
    ${toggle("auto_start", "Start the next phase automatically", "Breaks and focus rounds flow into each other.", p.auto_start)}${toggle("sound", "Play a soft chime", "When a round or break finishes.", p.sound)}</section>

  <section class="card set-sec" id="sec-notify"><div class="card-title"><h2>Notifications</h2></div>
    ${toggle("timer", "Timer alerts", "A nudge when a focus round or break ends.", n.timer)}
    ${toggle("checkin", "Evening check-in reminder", "A gentle prompt while UNI Life is open in a tab.", n.checkin)}
    <div class="field" style="max-width:200px;margin-top:6px"><label for="checkin_time">Remind me at</label><input id="checkin_time" type="time" value="${n.checkin_time}" data-save="checkin_time"></div>
    ${perm === "default" ? h`<div class="note" style="margin-top:14px">${icon("bell")}<div>Your browser needs permission first.<div class="actions" style="margin-top:8px"><button class="btn btn-soft btn-sm" id="perm">Allow notifications</button></div></div></div>` : perm === "denied" ? h`<div class="note bad" style="margin-top:14px">${icon("info")}Notifications are blocked in your browser settings.</div>` : ""}</section>

  <section class="card set-sec" id="sec-export"><div class="card-title"><h2>Your data</h2></div>
    <p class="muted">Everything you've logged belongs to you. Take a copy any time.</p>
    <div class="actions"><a class="btn btn-main" href="/api/export.zip">${icon("download")}Export everything</a>
      <a class="btn" href="/api/export/study.csv">Study</a><a class="btn" href="/api/export/expenses.csv">Spending</a><a class="btn" href="/api/export/habits.csv">Check-ins</a></div>
    <div class="logout-row"><div><b>Done for now?</b><p class="muted small">You stay signed in on this device until you log out.</p></div><button class="btn btn-danger" data-logout>${icon("logout")}Log out</button></div></section>`;
}

function draw() { mount($("#settings"), view()); }
mount($("#set-nav"), h`${SECTIONS.map(([id, label, ic]) => h`<a href="#sec-${id}" class="tag">${icon(ic)}${label}</a>`)}`);

const flash = (text) => { const el = $("#saved"); el.textContent = text; el.classList.toggle("show", !!text); };
async function save(patch) {
  flash("Saving…");
  try {
    const res = await api.put("/api/settings", patch);
    s = window.UNI = res.settings;
    flash("Saved"); setTimeout(() => flash(""), 1400);
    pomodoro.refreshConfig();
    return true;
  } catch (e) { flash(""); toast(e.message, "bad"); return false; }
}

const PATHS = {
  display_name: (v) => ({ profile: { display_name: v } }), currency: (v) => ({ currency: v }),
  default_subject: (v) => ({ study: { default_subject: v } }), week_starts: (v) => ({ study: { week_starts: v } }),
  focus: (v) => ({ pomodoro: { focus: v } }), short_break: (v) => ({ pomodoro: { short_break: v } }), long_break: (v) => ({ pomodoro: { long_break: v } }), long_every: (v) => ({ pomodoro: { long_every: v } }),
  auto_start: (v) => ({ pomodoro: { auto_start: v } }), sound: (v) => ({ pomodoro: { sound: v } }),
  timer: (v) => ({ notifications: { timer: v } }), checkin: (v) => ({ notifications: { checkin: v } }), checkin_time: (v) => ({ notifications: { checkin_time: v } }),
};

const root = $("#settings");
const commit = debounce(async (el) => {
  if (el.dataset.goal) {
    try { await api.put("/api/goals", { [el.dataset.goal]: el.value }); flash("Saved"); setTimeout(() => flash(""), 1400); } catch (e) { toast(e.message, "bad"); }
  } else if (el.id === "study_hours") {
    try { await api.put("/api/goals", { study_hours: el.value }); flash("Saved"); setTimeout(() => flash(""), 1400); } catch (e) { toast(e.message, "bad"); }
  } else if (PATHS[el.id]) {
    const ok = await save(PATHS[el.id](el.type === "checkbox" ? el.checked : el.type === "number" ? Number(el.value) : el.value));
    if (ok && (el.id === "currency")) draw();
    if (ok && el.id === "checkin" && el.checked && "Notification" in window && Notification.permission === "default") draw();
  }
}, 500);

root.addEventListener("input", (e) => { if (e.target.matches("input[type=text], input[type=number], input[type=time]")) commit(e.target); });
root.addEventListener("change", (e) => { if (e.target.matches("select, input[type=checkbox]")) commit.flush(e.target); });

on(root, "click", "[data-set-theme]", async (e, b) => {
  applyTheme(b.dataset.setTheme);
  $$("[data-set-theme]", root).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  await save({ theme: b.dataset.setTheme });
});
on(root, "click", "[data-avatar]", async (e, b) => {
  $$("[data-avatar]", root).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  if (await save({ profile: { avatar: b.dataset.avatar } })) $("#avatar-btn svg use").setAttribute("href", `#av-${b.dataset.avatar}`);
});
on(root, "click", "#perm", async () => { await Notification.requestPermission(); draw(); });

root.addEventListener("submit", async (e) => {
  if (e.target.id !== "pw-form") return;
  e.preventDefault();
  const f = e.target;
  try {
    await api.post("/api/account/password", { current: f.current.value, new: f.new.value, confirm: f.confirm.value });
    f.reset(); $("#pw-error").textContent = ""; toast("Password updated.");
  } catch (err) { $("#pw-error").textContent = err.message; }
});

(async function start() {
  try { goals = Object.fromEntries((await api.get("/api/goals")).goals.map((g) => [g.key, g.target])); } catch (e) { /* fields stay empty */ }
  draw();
})();
