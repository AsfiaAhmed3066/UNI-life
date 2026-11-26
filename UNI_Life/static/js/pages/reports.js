import { $, h, mount, on } from "../lib/dom.js";
import { api } from "../lib/api.js";
import { icon, art } from "../lib/art.js";
import { ring, fillRings, meter } from "../lib/charts.js";
import { toast, countUp } from "../lib/ui.js";

let period = "week";

function score(d) {
  return h`<div class="row" style="gap:18px;margin-bottom:14px">${ring(d.score, { size: 104, stroke: 10, content: h`<div><b class="num" style="font-size:28px;font-family:var(--font-display)">${d.score}</b><small>/ 100</small></div>` })}
    <div><p class="eyebrow">Balance score</p><h2 style="font-size:20px;margin-top:2px">${d.score_message}</h2><p class="muted small" style="margin-top:4px">Based on your last 7 days.</p></div></div>
    <div class="breakdown">${d.breakdown.map((b) => h`<div class="bd-row"><span>${b.name}</span>${meter(b.percent, b.percent >= 70 ? "ok" : b.percent >= 40 ? "warn" : "over")}<small class="num">${Math.round(b.earned)}/${b.possible}</small></div>`)}</div>`;
}

function notes(d) {
  if (!d.insights.length) return h`<div class="card-title"><h2>Gentle notes</h2></div><div class="empty small">${art("plant")}Keep logging. Notes appear after a few days.</div>`;
  return h`<div class="card-title"><h2>Gentle notes</h2>${icon("sparkle")}</div>${d.insights.slice(0, 5).map((t) => h`<div class="insight ${t.tone}"><span class="ins-ic">${icon(t.icon)}</span><div><b>${t.title}</b><p class="muted small">${t.why}</p></div></div>`)}`;
}

function notesSection(s) {
  const pairs = [];
  for (let i = 0; i < s.rows.length; i += 2) pairs.push([s.rows[i], s.rows[i + 1]]);
  return h`<section class="paper-sec paper-notes"><h3>${s.title}</h3>${pairs.map(([a, b]) => h`<p>${a.value}${b ? h` <span>(${b.value})</span>` : ""}</p>`)}</section>`;
}

function paper(d) {
  return h`<header class="paper-head"><div class="tape" aria-hidden="true"></div><p class="kicker">${d.period_label}</p><h2>${d.title.replace("UNI Life ", "")}</h2></header>
    ${d.sections.map((s) => s.title === "Gentle notes" ? notesSection(s) : h`<section class="paper-sec"><h3>${s.title}</h3><dl>${s.rows.map((r) => h`<div><dt>${r.label}</dt><dd>${r.value}</dd></div>`)}</dl></section>`)}`;
}

async function load() {
  $("#paper").style.opacity = 0.5;
  try {
    const d = await api.get(`/api/reports/preview?period=${period}`);
    mount($("#score-card"), score(d)); mount($("#notes-card"), notes(d)); mount($("#paper"), paper(d));
    $("#dl-txt").href = `/api/reports/${period}.txt`; $("#dl-csv").href = `/api/reports/${period}.csv`;
    fillRings(document);
  } catch (e) { toast(e.message, "bad"); }
  $("#paper").style.opacity = 1;
}

on($("#period"), "click", "[data-period]", (e, b) => {
  period = b.dataset.period;
  document.querySelectorAll("#period button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  load();
});
$("#print").addEventListener("click", () => window.print());
load();
