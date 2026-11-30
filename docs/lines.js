"use strict";
// wradar lines: a posting's requirement lines, marked against the resume, and the shard files they load from.
// The first half never touches the page, so tests can load it. Loaded after board.js, before app.js.

// keywords.json's aliases as Python's skills() reads them: =Alias is case-sensitive, re: is a raw regex. flags "g" to find them all.
const rxEscape = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function compileSkills(keywords, flags = "") {
  return Object.entries(keywords).map(([name, aliases]) => [name, aliases.map(a => a.startsWith("re:")
    ? new RegExp(a.slice(3), flags)
    : new RegExp("(?<![A-Za-z0-9])" + rxEscape(a.replace(/^=/, "")) + "(?![A-Za-z0-9+#])", (a.startsWith("=") ? "" : "i") + flags))]);
}

// "3+ years", "5-7 years", "8 or more years"; not an age ("18 years of age") or a time ago.
const YEARS_MARK = /(?<![\d.$])\d{1,2}\s*(?:\+|plus)?\s*(?:(?:-|–|to)\s*\d{1,2}\s*\+?\s*)?(?:or more\s+)?(?:years?|yrs?)\b(?!\s+(?:old|of age|ago))/gi;
// Degrees as postings write them. The short ones are capitals only, so "ms" and "ba" in words don't count.
const DEGREE_MARK = /\b(?:BA\/BS|BS\/BA|BSc|BA|BS|MSc|MS|MBA|JD|MD|PhD)\b|\bPh\.D\.|\b[Bb]achelor(?:'s|s'|s)?(?: degree)?\b|\b[Mm]aster(?:'s|s'|s)(?: degree)?\b|\b[Aa]ssociate(?:'s)? degree\b/g;
const CHECK_ICON = '<svg class="ck" aria-hidden="true" viewBox="0 0 16 16" width="12" height="12"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const escHtml = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));  // app.js's esc, which loads later

// Every skill in names, every years phrase and degree, in order and never overlapping: where two overlap, the longer wins.
function findMarks(text, matchers, names) {
  const want = new Set(names), found = [];
  const scan = (rx, kind, name) => { for (const m of text.matchAll(rx)) if (m[0]) found.push({ start: m.index, end: m.index + m[0].length, kind, name }); };
  for (const [name, rxs] of matchers) if (want.has(name)) rxs.forEach(rx => scan(rx, "skill", name));
  scan(YEARS_MARK, "fact", "years");
  scan(DEGREE_MARK, "fact", "degree");
  found.sort((a, b) => (b.end - b.start) - (a.end - a.start) || a.start - b.start);
  const kept = [];
  for (const m of found) if (!kept.some(k => m.start < k.end && k.start < m.end)) kept.push(m);
  return kept.sort((a, b) => a.start - b.start);
}

// A check and words, not color alone, say a skill is on the resume. An alias also names its skill.
function markHtml(said, m, have) {
  if (m.kind === "fact") return `<b class="k fact">${escHtml(said)}</b>`;
  const on = have && have.has(m.name);
  const words = [said.toLowerCase() !== m.name.toLowerCase() && m.name, have && (on ? "on your resume" : "not on your resume")].filter(Boolean).join(", ");
  return `<b class="k${have ? (on ? " have" : " miss") : ""}">${escHtml(said)}${on ? CHECK_ICON : ""}${words ? `<span class="sr"> (${escHtml(words)})</span>` : ""}</b>`;
}

// One line as HTML: the text escaped, the marks the only markup added. have: the resume's skills, or null with no resume.
function markLine(text, { matchers, names, have }) {
  let out = "", at = 0;
  for (const m of findMarks(text, matchers, names)) {
    out += escHtml(text.slice(at, m.start)) + markHtml(text.slice(m.start, m.end), m, have);
    at = m.end;
  }
  return out + escHtml(text.slice(at));
}

if (typeof module !== "undefined") module.exports = { compileSkills, findMarks, markLine };

// ---- Shards: docs/text/<tx>.js holds wtext(tx, {key: {m, n}}) for the rows in shard tx, loaded when one of its jobs opens ----
const SHARD_TEXT = new Map(), SHARD_FAILED = new Set(), SHARD_ASKED = new Set();
function wtext(tx, keyed) { SHARD_TEXT.set(tx, keyed); }  // the call each shard file makes

// A row's lines: "loading" until its shard is in; null with none to show (delisted, data from before shards, a failed shard, no entry).
function textOf(j) {
  if (j.delisted || j.tx == null || SHARD_FAILED.has(j.tx)) return null;
  if (!SHARD_TEXT.has(j.tx)) return "loading";
  const keyed = SHARD_TEXT.get(j.tx);
  return Object.hasOwn(keyed, j.key) ? keyed[j.key] : null;  // a key may be "constructor"
}

// A script tag, as for older.js, so a file:// copy works; ?v= asks for this scan's shard. Each shard is asked for once,
// and one that loads without calling wtext counts as failed.
function loadText(j, done) {
  if (textOf(j) !== "loading" || SHARD_ASKED.has(j.tx)) return;
  SHARD_ASKED.add(j.tx);
  const end = () => { if (!SHARD_TEXT.has(j.tx)) SHARD_FAILED.add(j.tx); done(j.tx); };
  document.head.append(Object.assign(document.createElement("script"), { src: `text/${j.tx}.js?v=${encodeURIComponent(D.generated_at)}`, onload: end, onerror: end }));
}
