/* save-session.js - the "Save this Pomodoro?" dialog, usable from any page */

import { h } from "./dom.js";
import { art, icon } from "./art.js";
import { toast, celebrate, confetti } from "./ui.js";
import * as pomodoro from "./pomodoro.js";
import { api } from "./api.js";

let open = false;

export async function openSaveSession(onSaved) {
  const v = pomodoro.view();
  if (!v.pending || open) return;
  open = true;
  let subjects = [];
  try { subjects = (await api.get("/api/study")).known_subjects; } catch (e) { /* offline is fine */ }
  const defaultSubject = v.pending.subject || (window.UNI.study || {}).default_subject || "";

  const dialog = document.createElement("dialog");
  dialog.innerHTML = String(h`<form class="sheet" novalidate>
    <div class="row" style="gap:16px;margin-bottom:10px"><div style="width:84px;flex:none">${art("mochi-cheer")}</div>
      <div><h2>${v.pending.partial ? "Save what you did?" : "Round complete!"}</h2>
      <p class="muted">Add it to your study history so it counts toward today.</p></div></div>
    <div class="form-grid">
      <div class="field wide"><label for="ps-subject">What did you study?</label>
        <input id="ps-subject" name="subject" list="ps-list" maxlength="60" value="${defaultSubject}" required autocomplete="off">
        <datalist id="ps-list">${subjects.map((s) => h`<option value="${s}">`)}</datalist></div>
      <div class="field"><label for="ps-min">Minutes</label><input id="ps-min" name="minutes" type="number" min="1" max="600" value="${v.pending.minutes}" required></div>
      <label class="check" style="align-self:end;padding-bottom:10px"><input type="checkbox" name="assignment_done"><i>${icon("check")}</i> Assignment finished</label>
      <div class="field wide"><label for="ps-notes">Note (optional)</label><input id="ps-notes" name="notes" maxlength="150" placeholder="What went well?"></div>
    </div>
    <p class="form-error" role="alert"></p>
    <div class="actions"><button class="btn btn-main" type="submit">Save to history</button>
      <button class="btn btn-ghost" type="button" data-skip>Don't save</button></div></form>`);
  document.body.appendChild(dialog);
  const form = dialog.querySelector("form"), error = dialog.querySelector(".form-error");
  const done = () => { open = false; dialog.close(); dialog.remove(); };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    try {
      const res = await pomodoro.savePending({ subject: data.subject, minutes: data.minutes, notes: data.notes, assignment_done: !!form.assignment_done.checked });
      done();
      toast(res.message);
      celebrate(res.celebrations);
      if (!res.celebrations.length) confetti(document.querySelector(".fab"));
      if (onSaved) onSaved(res);
    } catch (err) { error.textContent = err.message; }
  });
  dialog.querySelector("[data-skip]").addEventListener("click", () => { pomodoro.discardPending(); done(); });
  dialog.addEventListener("cancel", () => { open = false; dialog.remove(); });
  dialog.showModal();
  form.subject.focus();
}
