/* art.js - icons and illustrations from the SVG sprite in the page */

import { raw } from "./dom.js";

const SIZES = { mochi: [120, 120], "mochi-cheer": [120, 120], "mochi-sleepy": [120, 120], desk: [240, 170],
  piggy: [140, 110], plant: [80, 100], mug: [64, 64], books: [80, 64], tomato: [48, 48], moon: [64, 64], coin: [32, 32], leaf: [32, 32] };

export const icon = (name, cls = "") => raw(`<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`);

export function art(name, cls = "") {
  const [w, h] = SIZES[name] || [100, 100];
  return raw(`<svg class="art ${cls}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><use href="#art-${name}"/></svg>`);
}

export const mood = (n, size = 40) => raw(`<svg viewBox="0 0 40 40" width="${size}" height="${size}" aria-hidden="true"><use href="#mood-${n}"/></svg>`);
export const avatar = (name = "mochi") => raw(`<svg viewBox="0 0 48 48" aria-hidden="true"><use href="#av-${name}"/></svg>`);

const SUBJECT_TONES = ["sage", "sky", "rose", "sun", "clay", "sea", "moss", "sand"];
export function subjectTone(subject) {
  let hash = 0;
  for (const ch of subject) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return SUBJECT_TONES[hash % SUBJECT_TONES.length];
}
export const MOOD_NAMES = { 1: "Rough", 2: "Low", 3: "Okay", 4: "Good", 5: "Great" };
export const CATEGORY_ICONS = ["food", "bus", "bag", "game", "box", "coffee", "book", "home", "health", "gift", "phone", "music"];
export const PALETTE = ["sage", "sky", "rose", "sun", "clay", "sea", "sand", "moss"];
