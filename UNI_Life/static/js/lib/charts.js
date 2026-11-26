/* charts.js - hand-drawn-feeling charts. Numbers come from the server; this only draws. */

import { esc, h, raw } from "./dom.js";
import { weekdayLetter } from "./format.js";

/** Rings start empty and fill once they're on screen. */
export function ring(percent, { size = 96, stroke = 10, tone = "var(--accent)", content = "", done = false } = {}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return raw(`<div class="ring ${done ? "done" : ""}" style="--size:${size}px;--tone:${tone}" role="img" aria-label="${Math.round(percent)} percent">
    <svg viewBox="0 0 ${size} ${size}"><circle class="track" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"/>
    <circle class="bar" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-p="${Math.max(0, Math.min(100, percent))}" data-c="${c}"/></svg>
    <div class="label">${content}</div></div>`);
}

export function fillRings(root = document) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    root.querySelectorAll(".ring .bar[data-p]").forEach((bar) => {
      const c = Number(bar.dataset.c);
      bar.style.strokeDashoffset = c * (1 - Number(bar.dataset.p) / 100);
    });
    root.querySelectorAll(".meter > i[data-w]").forEach((el) => { el.style.width = `${el.dataset.w}%`; });
  }));
}

export const meter = (percent, tone = "ok") =>
  raw(`<div class="meter tone-${tone}" role="progressbar" aria-valuenow="${Math.round(percent)}" aria-valuemin="0" aria-valuemax="100"><i data-w="${Math.max(0, Math.min(100, percent))}"></i></div>`);

/**
 * bars({labels, values, goal, color, format, highlight, label, height})
 * values may contain null (nothing logged).
 */
export function bars({ labels, values, goal, color = "var(--sage)", hi, format = (v) => v, label = (l) => weekdayLetter(l), height = 180, every = 1, highlight = null }) {
  const real = values.filter((v) => v !== null && v !== undefined);
  const top = Math.max(goal || 0, ...real, 0.0001) * 1.12;
  const lastIndex = values.length - 1, hl = highlight === null ? lastIndex : highlight;
  const cols = values.map((v, i) => {
    const has = v !== null && v !== undefined;
    const pct = has ? (v / top) * 100 : 0;
    const tip = has ? format(v) : "no entry";
    const text = every === 1 || (i + 1) % every === 0 || (i === 0 && every > 1) ? label(labels[i], i) : "";
    return `<div class="col ${has ? "" : "blank"} ${i === hl ? "today" : ""}" data-tip="${esc(tip)}" style="--v:${pct};--t:${pct / 100};--n:${i}">
      <div class="area"><div class="bar"></div></div><div class="x">${esc(text)}</div></div>`;
  }).join("");
  const goalLine = goal ? `<div class="goal" style="--g:${Math.min(1, goal / top)}"><span>goal</span></div>` : "";
  return raw(`<div class="bars" style="--h:${height}px;--bar:${color};--bar-hi:${hi || color}">${goalLine}${cols}</div>`);
}

/** Mood as a soft line with little faces. */
export function moodLine({ labels, values, height = 190 }) {
  const w = 600, pad = 34, top = 26, bottom = height - 40;
  const step = (w - pad * 2) / Math.max(1, values.length - 1);
  const y = (v) => bottom - ((v - 1) / 4) * (bottom - top);
  const points = values.map((v, i) => (v ? { x: pad + i * step, y: y(v), v } : null));
  let path = "";
  let pen = false;
  points.forEach((p) => { if (!p) { pen = false; return; } path += `${pen ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)} `; pen = true; });
  const grid = [1, 3, 5].map((v) => `<line x1="${pad - 10}" x2="${w - pad + 10}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-dasharray="3 6"/>`).join("");
  const faces = points.map((p) => (p ? `<use href="#mood-${p.v}" x="${p.x - 16}" y="${p.y - 16}" width="32" height="32" class="face"/>` : "")).join("");
  const days = labels.map((l, i) => `<text x="${pad + i * step}" y="${height - 12}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--ink-3)">${esc(weekdayLetter(l))}</text>`).join("");
  return raw(`<svg class="mood-line" viewBox="0 0 ${w} ${height}" role="img" aria-label="Mood this week">${grid}
    <path d="${path}" fill="none" stroke="var(--sage)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" pathLength="1" class="draw"/>${faces}${days}</svg>`);
}

/** Donut with a hover-able legend. segments: [{label, value, color, text}] */
export function donut(segments, { size = 190, center = "", sub = "" } = {}) {
  const total = segments.reduce((a, s) => a + s.value, 0) || 1;
  const r = 70, c = 2 * Math.PI * r, gap = segments.length > 1 ? 3 : 0;
  let offset = 0;
  const arcs = segments.map((s, i) => {
    const len = Math.max(0, (s.value / total) * c - gap);
    const el = `<circle class="seg" data-i="${i}" cx="100" cy="100" r="${r}" stroke="${s.color}" stroke-dasharray="0 ${c}" data-len="${len}" data-c="${c}" stroke-dashoffset="${-offset}"/>`;
    offset += (s.value / total) * c;
    return el;
  }).join("");
  return raw(`<div class="donut" style="--size:${size}px"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="${r}" fill="none" stroke="var(--bg-deep)" stroke-width="22"/>${arcs}</svg>
    <div class="center"><b>${esc(center)}</b><span>${esc(sub)}</span></div></div>`);
}

export function growDonut(root) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    root.querySelectorAll(".donut .seg").forEach((seg) => { seg.style.strokeDasharray = `${seg.dataset.len} ${seg.dataset.c}`; });
  }));
}

/** Link legend rows and donut segments so hovering one lights up the other. */
export function linkDonut(root, onChange) {
  const donutEl = root.querySelector(".donut");
  if (!donutEl) return;
  const set = (i) => {
    root.querySelectorAll("[data-i]").forEach((el) => el.classList.toggle("on", i !== null && el.dataset.i === String(i)));
    donutEl.classList.toggle("dim", i !== null);
    onChange(i);
  };
  root.querySelectorAll("[data-i]").forEach((el) => {
    el.addEventListener("pointerenter", () => set(Number(el.dataset.i)));
    el.addEventListener("pointerleave", () => set(null));
  });
}
