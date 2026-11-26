/* pomodoro.js - the timer engine. State lives in localStorage so the timer keeps
   running while you move between pages (it stores an end time, not a countdown). */

import { api } from "./api.js";
import { nowClock } from "./format.js";

const KEY = () => `uni-pomodoro:${(window.UNI || {}).username}`;
const listeners = new Set();
let state = null;
let ticker = null;
let audio = null;

const cfg = () => (window.UNI || {}).pomodoro || { focus: 25, short_break: 5, long_break: 15, long_every: 4, auto_start: false, sound: true };
const seconds = (mode) => (mode === "focus" ? cfg().focus : mode === "short" ? cfg().short_break : cfg().long_break) * 60;

function fresh(mode = "focus", cycle = 0) {
  return { mode, status: "idle", total: seconds(mode), remaining: seconds(mode), endsAt: 0, cycle, subject: "", startClock: "", pending: null };
}

function load() {
  try { state = JSON.parse(localStorage.getItem(KEY())) || fresh(); } catch (e) { state = fresh(); }
  if (state.status === "idle") { state.total = state.remaining = seconds(state.mode); }
}
function persist() { try { localStorage.setItem(KEY(), JSON.stringify(state)); } catch (e) { /* private mode */ } }
function emit() { listeners.forEach((fn) => fn(view())); }

export function view() {
  const left = state.status === "running" ? Math.max(0, (state.endsAt - Date.now()) / 1000) : state.remaining;
  return { ...state, left, progress: state.total ? 1 - left / state.total : 0, elapsed: state.total - left, config: cfg() };
}

export function subscribe(fn) { listeners.add(fn); fn(view()); return () => listeners.delete(fn); }

function ensureTicker() {
  if (state.status === "running" && !ticker) ticker = setInterval(tick, 250);
  if (state.status !== "running" && ticker) { clearInterval(ticker); ticker = null; }
}

function tick() {
  if (state.status === "running" && Date.now() >= state.endsAt) complete();
  else emit();
}

function chime() {
  if (!cfg().sound) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime + i * 0.22;
      osc.type = "sine"; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(0.18, t + 0.03); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      osc.connect(gain).connect(audio.destination); osc.start(t); osc.stop(t + 1);
    });
  } catch (e) { /* no audio */ }
}

function notify(title, body) {
  const n = (window.UNI || {}).notifications;
  if (n && n.timer && "Notification" in window && Notification.permission === "granted") {
    try { new Notification(title, { body }); } catch (e) { /* ignore */ }
  }
}

function nextAfterFocus() {
  const long = state.cycle > 0 && state.cycle % cfg().long_every === 0;
  return long ? "long" : "short";
}

function go(mode, autostart = false) {
  const keep = { cycle: state.cycle, subject: state.subject };
  state = { ...fresh(mode, keep.cycle), subject: keep.subject };
  persist();
  if (autostart) start(); else { ensureTicker(); emit(); }
}

function complete() {
  if (state.mode === "focus") {
    state.cycle += 1;
    state.status = "done";
    state.pending = { minutes: Math.max(1, Math.round(state.total / 60)), subject: state.subject, start: state.startClock };
    state.remaining = 0;
    chime(); notify("Focus session complete", "Nice work. Save it to your study history.");
    persist(); ensureTicker(); emit();
  } else {
    chime(); notify("Break's over", "Ready for another round?");
    go("focus", cfg().auto_start);
  }
}

export function start() {
  if (state.status === "running" || state.status === "done") return;
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) { /* ignore */ }
  if (state.mode === "focus" && state.status === "idle") state.startClock = nowClock();
  state.status = "running";
  state.endsAt = Date.now() + state.remaining * 1000;
  persist(); ensureTicker(); emit();
}

export function pause() {
  if (state.status !== "running") return;
  state.remaining = Math.max(1, Math.ceil((state.endsAt - Date.now()) / 1000));
  state.status = "paused";
  persist(); ensureTicker(); emit();
}

export const toggle = () => (state.status === "running" ? pause() : start());

export function reset() { go(state.mode); }

export function skip() {
  const v = view();
  if (state.mode === "focus") {
    if (state.status !== "idle" && v.elapsed >= 60) {          // keep the work you already did
      state.status = "done"; state.remaining = 0;
      state.pending = { minutes: Math.floor(v.elapsed / 60), subject: state.subject, start: state.startClock, partial: true };
      state.cycle += 1;
      persist(); ensureTicker(); emit();
    } else go(nextAfterFocus());
  } else go("focus");
}

export function setMode(mode) { if (state.status !== "running") go(mode); }
export function setSubject(subject) { state.subject = subject; persist(); emit(); }

export async function savePending({ subject, minutes, notes, assignment_done }) {
  const pending = state.pending;
  const res = await api.post("/api/study", {
    subject, minutes, pomodoro: true, notes, assignment_done, start_time: pending ? pending.start : "",
  });
  state.subject = subject;
  go(nextAfterFocus(), cfg().auto_start);
  return res;
}

export function discardPending() { go(nextAfterFocus()); }

/** Pick up changes made in Settings while idle, and sync other tabs. */
export function refreshConfig() { if (state.status === "idle") go(state.mode); }

export function init() {
  load();
  ensureTicker();
  window.addEventListener("storage", (e) => { if (e.key === KEY()) { load(); ensureTicker(); emit(); } });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
  if (state.status === "running" && Date.now() >= state.endsAt) complete(); else emit();
}
