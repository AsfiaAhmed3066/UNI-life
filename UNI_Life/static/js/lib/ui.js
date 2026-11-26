/* ui.js - toasts, dialogs, confetti, count-up */

import { $, esc, h, mount } from "./dom.js";
import { icon } from "./art.js";

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- toasts ---------- */
export function toast(message, tone = "good", action) {
  const box = $("#toasts");
  if (!box) return;
  const item = document.createElement("div");
  item.className = `toast ${tone}`;
  item.setAttribute("role", "status");
  item.innerHTML = String(h`${icon(tone === "bad" ? "info" : "check")}<span>${message}</span>`);
  if (action) {
    const button = document.createElement("button");
    button.textContent = action.label;
    button.addEventListener("click", () => { action.run(); dismiss(); });
    item.appendChild(button);
  }
  box.appendChild(item);
  const dismiss = () => { item.classList.add("out"); setTimeout(() => item.remove(), 300); };
  if (!action || !action.sticky) setTimeout(dismiss, action ? 7000 : tone === "bad" ? 5200 : 3200);
  return dismiss;
}

export function celebrate(list, origin) {
  if (!list || !list.length) return;
  list.forEach((c, i) => setTimeout(() => toast(`${c.label} complete!`, "cheer"), i * 350));
  confetti(origin);
}

/* ---------- dialogs ---------- */
export function openDialog(dialog) { if (!dialog.open) dialog.showModal(); }
export function wireDialog(dialog) {
  dialog.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => dialog.close()));
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
}

export function confirmDialog(title, text, okLabel = "Delete") {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.innerHTML = String(h`<div class="sheet"><h2>${title}</h2><p class="sub">${text}</p>
      <div class="actions"><button class="btn btn-danger solid" data-ok>${okLabel}</button><button class="btn btn-soft" data-no>Keep it</button></div></div>`);
    document.body.appendChild(dialog);
    const finish = (answer) => { dialog.close(); dialog.remove(); resolve(answer); };
    dialog.querySelector("[data-ok]").addEventListener("click", () => finish(true));
    dialog.querySelector("[data-no]").addEventListener("click", () => finish(false));
    dialog.addEventListener("cancel", (e) => { e.preventDefault(); finish(false); });
    dialog.showModal();
  });
}

export async function busy(button, work) {
  button.classList.add("loading");
  try { return await work(); } finally { button.classList.remove("loading"); }
}

/* ---------- count up ---------- */
export function countUp(element, to, format = (n) => Math.round(n), ms = 900) {
  if (reduced()) { element.textContent = format(to); return; }
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / ms);
    element.textContent = format(to * (1 - Math.pow(1 - t, 3)));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ---------- confetti ---------- */
const COLORS = ["#8daa88", "#9cbfd8", "#d9a3a0", "#efcf84", "#db9172", "#7fb5ae"];
export function confetti(origin) {
  if (reduced()) return;
  let canvas = $("#confetti");
  if (!canvas) { canvas = document.createElement("canvas"); canvas.id = "confetti"; document.body.appendChild(canvas); }
  const dpr = window.devicePixelRatio || 1;
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  let x = innerWidth / 2, y = innerHeight * 0.38;
  if (origin && origin.getBoundingClientRect) { const r = origin.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
  const pieces = Array.from({ length: 70 }, () => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, speed = 5 + Math.random() * 7;
    return { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, size: 5 + Math.random() * 6, rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 0.3, color: COLORS[(Math.random() * COLORS.length) | 0], round: Math.random() > 0.6, life: 1 };
  });
  const began = performance.now();
  (function frame(now) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    const elapsed = now - began;
    pieces.forEach((p) => {
      p.vy += 0.28; p.vx *= 0.992; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      p.life = Math.max(0, 1 - elapsed / 2100);
      ctx.save(); ctx.globalAlpha = p.life; ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color;
      if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.size / 2, 0, 7); ctx.fill(); } else ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.6);
      ctx.restore();
    });
    if (elapsed < 2100) requestAnimationFrame(frame); else ctx.clearRect(0, 0, innerWidth, innerHeight);
  })(began);
}
