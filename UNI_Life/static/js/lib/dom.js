/* dom.js - tiny helpers. `h` is a tagged template that escapes everything by default. */

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ESCAPES[c]);

class Safe { constructor(text) { this.text = text; } toString() { return this.text; } }
export const raw = (text) => new Safe(text);

function render(value) {
  if (value === null || value === undefined || value === false) return "";
  if (value instanceof Safe) return value.text;
  if (Array.isArray(value)) return value.map(render).join("");
  return esc(value);
}

/** h`<b>${userText}</b>` -> Safe HTML (userText is escaped, nested h`` is kept) */
export function h(strings, ...values) {
  let out = strings[0];
  values.forEach((value, i) => { out += render(value) + strings[i + 1]; });
  return new Safe(out);
}

export function mount(element, safeHtml) {
  element.innerHTML = String(safeHtml);
  return element;
}

export function on(root, event, selector, handler) {
  root.addEventListener(event, (e) => {
    const target = e.target.closest(selector);
    if (target && root.contains(target)) handler(e, target);
  });
}

export const debounce = (fn, wait = 450) => {
  let timer;
  const wrapped = (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), wait); };
  wrapped.flush = (...args) => { clearTimeout(timer); fn(...args); };
  return wrapped;
};

export function formData(form) {
  const out = {};
  Array.from(form.elements).forEach((el) => {
    if (!el.name) return;
    if (el.type === "checkbox") out[el.name] = el.checked;
    else if (el.type === "radio") { if (el.checked) out[el.name] = el.value; }
    else out[el.name] = el.value;
  });
  return out;
}

export function fillForm(form, values) {
  Array.from(form.elements).forEach((el) => {
    if (!el.name || !(el.name in values)) return;
    if (el.type === "checkbox") el.checked = !!values[el.name];
    else el.value = values[el.name] ?? "";
  });
}
