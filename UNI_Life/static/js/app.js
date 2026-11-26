/* app.js - the shell shared by every page: dock, menus, timer pill, shortcuts, palette, reminders */

import { $, $$, h, mount, esc } from "./lib/dom.js";
import { api } from "./lib/api.js";
import { icon, art } from "./lib/art.js";
import { clock, todayISO } from "./lib/format.js";
import { toast, celebrate, openDialog, wireDialog } from "./lib/ui.js";
import * as pomodoro from "./lib/pomodoro.js";
import { openSaveSession } from "./lib/save-session.js";

const U = window.UNI || {};
const THEMES = ["cream", "sage", "blush", "dusk"];

/* ---------- theme ---------- */
export function applyTheme(name) {
  document.documentElement.dataset.theme = name;
  try { localStorage.setItem("uni-theme", name); } catch (e) { /* ignore */ }
}

/* ---------- logout ---------- */
async function logout() {
  try { await api.post("/api/logout"); } catch (e) { /* still leave */ }
  location.href = "/login";
}
document.addEventListener("click", (e) => { if (e.target.closest("[data-logout]")) logout(); });

/* ---------- dock indicator that glides between pages ---------- */
function setupDock() {
  const dock = $(".dock"), active = $('.dock a[aria-current="page"]'), pill = $(".dock-pill");
  if (!dock || !pill) return;
  const place = (animate) => {
    if (!active) { pill.style.opacity = 0; return; }
    pill.style.width = `${active.offsetWidth}px`;
    pill.style.transform = `translateX(${active.offsetLeft}px)`;
    pill.style.transition = animate ? "" : "none";
  };
  let from = null;
  try { from = JSON.parse(sessionStorage.getItem("uni-dock")); } catch (e) { /* ignore */ }
  if (from && active) { pill.style.transition = "none"; pill.style.width = `${from.w}px`; pill.style.transform = `translateX(${from.x}px)`; pill.getBoundingClientRect(); requestAnimationFrame(() => place(true)); }
  else place(false);
  dock.addEventListener("click", (e) => {
    const link = e.target.closest("a");
    if (link) try { sessionStorage.setItem("uni-dock", JSON.stringify({ x: link.offsetLeft, w: link.offsetWidth })); } catch (err) { /* ignore */ }
  });
  addEventListener("resize", () => place(false));
}

/* ---------- avatar menu ---------- */
function setupMenu() {
  const button = $("#avatar-btn"), menu = $("#user-menu");
  if (!button) return;
  const close = () => { menu.hidden = true; button.setAttribute("aria-expanded", "false"); };
  button.addEventListener("click", (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; button.setAttribute("aria-expanded", String(!menu.hidden)); });
  document.addEventListener("click", (e) => { if (!menu.contains(e.target)) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
}

/* ---------- timer pill in the top bar ---------- */
function setupTimerPill() {
  const pill = $("#timer-pill");
  if (!pill) return;
  const baseTitle = document.title;
  pomodoro.subscribe((v) => {
    const onStudy = location.pathname === "/study";
    const active = v.status === "running" || v.status === "paused" || v.status === "done";
    pill.hidden = !active || (onStudy && v.status !== "done");
    pill.classList.toggle("done", v.status === "done");
    pill.classList.toggle("is-break", v.mode !== "focus");
    if (v.status === "done") mount(pill, h`${icon("check")}<span>Save session</span>`);
    else mount(pill, h`${art("tomato")}<span class="num">${clock(v.left)}</span>${v.status === "paused" ? h`<span class="label-long">paused</span>` : ""}`);
    if (v.status === "running") document.title = `${clock(v.left)} · ${v.mode === "focus" ? "Focus" : "Break"} · UNI Life`;
    else document.title = baseTitle;
  });
  pill.addEventListener("click", () => {
    if (pomodoro.view().status === "done") openSaveSession();
    else location.href = "/study";
  });
  let wasDone = pomodoro.view().status === "done";
  pomodoro.subscribe((v) => {
    if (v.status === "done" && !wasDone && !$("dialog[open]")) {
      toast("Round complete! Save it to your history.", "cheer", { label: "Save", run: () => openSaveSession() });
    }
    wasDone = v.status === "done";
  });
}

/* ---------- quick actions ---------- */
async function addWater() {
  try {
    const today = await api.get(`/api/lifestyle?date=${todayISO()}`);
    const next = ((today.entry && today.entry.water) || 0) + 1;
    const res = await api.put(`/api/lifestyle/${todayISO()}`, { water: next });
    toast(`Water ${next} of ${today.targets.water}`);
    celebrate(res.celebrations);
    document.dispatchEvent(new CustomEvent("uni:refresh"));
  } catch (e) { toast(e.message, "bad"); }
}

function trigger(name, fallbackUrl) {
  const event = new CustomEvent("uni:action", { detail: name, cancelable: true });
  document.dispatchEvent(event);
  if (!event.defaultPrevented) location.href = fallbackUrl;
}

function nextTheme() {
  const now = document.documentElement.dataset.theme;
  const next = THEMES[(THEMES.indexOf(now) + 1) % THEMES.length];
  applyTheme(next);
  api.put("/api/settings", { theme: next }).catch(() => {});
  document.dispatchEvent(new CustomEvent("uni:theme", { detail: next }));
  toast(`Theme: ${next}`);
}

const ACTIONS = [
  { label: "Add a study session", icon: "book", run: () => trigger("add-study", "/study?new=1"), hint: "A" },
  { label: "Add an expense", icon: "wallet", run: () => trigger("add-expense", "/expenses?new=1") },
  { label: "Log a glass of water", icon: "drop", run: addWater },
  { label: "Start or pause the timer", icon: "play", run: () => { if (location.pathname === "/study" || location.pathname === "/") pomodoro.toggle(); else location.href = "/study?start=1"; } },
  { label: "Go to Today", icon: "sprout", run: () => (location.href = "/"), hint: "G T" },
  { label: "Go to Study", icon: "book", run: () => (location.href = "/study"), hint: "G S" },
  { label: "Go to Wallet", icon: "wallet", run: () => (location.href = "/expenses"), hint: "G E" },
  { label: "Go to Check-in", icon: "sun", run: () => (location.href = "/lifestyle"), hint: "G L" },
  { label: "Go to Goals", icon: "target", run: () => (location.href = "/goals"), hint: "G O" },
  { label: "Go to Reports", icon: "page", run: () => (location.href = "/reports"), hint: "G R" },
  { label: "Go to Settings", icon: "sliders", run: () => (location.href = "/settings"), hint: "G ," },
  { label: "Switch theme", icon: "palette", run: nextTheme },
  { label: "Keyboard shortcuts", icon: "keyboard", run: () => showShortcuts(), hint: "?" },
  { label: "Log out", icon: "logout", run: logout },
];

/* ---------- command palette ---------- */
function openPalette() {
  if ($("#palette")) return;
  const dialog = document.createElement("dialog");
  dialog.id = "palette"; dialog.className = "palette";
  dialog.innerHTML = '<div class="sheet"><input type="search" placeholder="Type to find an action…" aria-label="Quick actions" autocomplete="off"><ul role="listbox"></ul></div>';
  document.body.appendChild(dialog);
  const input = $("input", dialog), list = $("ul", dialog);
  let shown = ACTIONS, index = 0;
  const draw = () => mount(list, h`${shown.map((a, i) => h`<li role="option" data-i="${i}" aria-selected="${i === index}">${icon(a.icon)}<span>${a.label}</span>${a.hint ? h`<small>${a.hint}</small>` : ""}</li>`)}`);
  const run = (a) => { dialog.close(); a.run(); };
  input.addEventListener("input", () => { const q = input.value.trim().toLowerCase(); shown = ACTIONS.filter((a) => a.label.toLowerCase().includes(q)); index = 0; draw(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { index = Math.min(shown.length - 1, index + 1); draw(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { index = Math.max(0, index - 1); draw(); e.preventDefault(); }
    else if (e.key === "Enter" && shown[index]) run(shown[index]);
  });
  list.addEventListener("click", (e) => { const li = e.target.closest("li"); if (li) run(shown[Number(li.dataset.i)]); });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => dialog.remove());
  draw(); dialog.showModal(); input.focus();
}

function showShortcuts() {
  const dialog = document.createElement("dialog");
  const rows = [["⌘/Ctrl K", "or /", "Quick actions"], ["G", "then T S E L O R ,", "Jump to a page"], ["A", "", "Add something on this page"],
    ["Space", "", "Start or pause the timer (Study)"], ["?", "", "Show this list"], ["Esc", "", "Close anything"]];
  dialog.innerHTML = String(h`<div class="sheet"><h2>Keyboard shortcuts</h2><p class="sub">Everything is a keystroke away.</p>
    <dl class="shortcut-list">${rows.map(([k, extra, text]) => h`<dt>${k.split(" ").map((x) => h`<kbd>${x}</kbd>`)} ${extra ? h`<span class="muted small">${extra}</span>` : ""}</dt><dd>${text}</dd>`)}</dl>
    <div class="actions"><button class="btn btn-soft" data-close>Got it</button></div></div>`);
  document.body.appendChild(dialog);
  wireDialog(dialog);
  dialog.addEventListener("close", () => dialog.remove());
  openDialog(dialog);
}

/* ---------- floating button ---------- */
function setupFab() {
  const wrap = $("#fab-wrap");
  if (!wrap) return;
  const toggle = $("[data-dial-toggle]", wrap), dial = $(".dial", wrap);
  if (toggle && dial) {
    const set = (open) => { dial.hidden = !open; wrap.classList.toggle("open", open); toggle.setAttribute("aria-expanded", String(open)); };
    toggle.addEventListener("click", (e) => { e.stopPropagation(); set(dial.hidden); });
    document.addEventListener("click", (e) => { if (!wrap.contains(e.target)) set(false); });
    $$("button[data-act]", dial).forEach((b) => b.addEventListener("click", () => { set(false); ACTIONS[Number(b.dataset.act)].run(); }));
  }
}

/* ---------- keyboard ---------- */
function setupKeys() {
  const routes = { t: "/", s: "/study", e: "/expenses", w: "/expenses", l: "/lifestyle", c: "/lifestyle", o: "/goals", g: "/goals", r: "/reports", ",": "/settings" };
  let prefix = 0;
  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey) { if (e.key.toLowerCase() === "k") { e.preventDefault(); openPalette(); } return; }
    if (e.altKey) return;
    const tag = (e.target.tagName || "").toLowerCase();
    if (["input", "textarea", "select"].includes(tag) || e.target.isContentEditable || $("dialog[open]")) return;
    const key = e.key.toLowerCase();
    if (Date.now() < prefix) { prefix = 0; if (routes[key]) { e.preventDefault(); location.href = routes[key]; } return; }
    if (key === "g") prefix = Date.now() + 1200;
    else if (key === "/") { e.preventDefault(); openPalette(); }
    else if (key === "?") showShortcuts();
    else if (key === "a") { const primary = $("[data-primary]"); if (primary) { e.preventDefault(); primary.click(); } }
  });
}

/* ---------- gentle check-in reminder (works while the app is open) ---------- */
function setupReminder() {
  const n = U.notifications;
  if (!n || !n.checkin || !("Notification" in window) || Notification.permission !== "granted") return;
  const doneKey = `uni-checkin:${U.username}`, askedKey = `uni-reminded:${U.username}`;
  const check = () => {
    const now = new Date(), hhmm = now.toTimeString().slice(0, 5);
    if (hhmm < n.checkin_time) return;
    if (localStorage.getItem(doneKey) === todayISO() || localStorage.getItem(askedKey) === todayISO()) return;
    localStorage.setItem(askedKey, todayISO());
    try { new Notification("How was today?", { body: "A quick check-in takes ten seconds." }); } catch (e) { /* ignore */ }
  };
  check(); setInterval(check, 30000);
}

export function markCheckedIn() { try { localStorage.setItem(`uni-checkin:${U.username}`, todayISO()); } catch (e) { /* ignore */ } }

$("#palette-btn") && $("#palette-btn").addEventListener("click", openPalette);

/* ---------- start ---------- */
pomodoro.init();
setupDock(); setupMenu(); setupTimerPill(); setupFab(); setupKeys(); setupReminder();
if (U.theme) { try { localStorage.setItem("uni-theme", U.theme); } catch (e) { /* ignore */ } }
