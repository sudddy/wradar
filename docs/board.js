"use strict";
// wradar board: Matching jobs (#jobs and #older) and Applications share one list; a job opens on its own page (jobpage.js).
// The first half never touches the page, so tests can load it. The rest reads app.js and tracker.js at call time.
const DAY = 864e5, FRESH_DAYS = 30, WORK_HOURS_A_YEAR = 2080;
const BOARDS = ["jobs", "older", "mine"], PAGES = [...BOARDS, "resume", "insights", "sources"];
const CURRENCY = { USD: "$", CAD: "CA$", GBP: "£", EUR: "€" };

const postedAt = j => (j.ms ??= +new Date(j.posted || j.first_seen));  // read once per row: sorting and counts ask for it often
const age = (j, now = Date.now()) => (now - postedAt(j)) / DAY;
const isOlder = (j, now) => age(j, now) > FRESH_DAYS;
const within = (j, days) => Math.floor(age(j)) <= days;  // whole days, as a row's "2 days ago" reads
const isNew = j => within(j, 2);  // posted in the last 2 days, as Posted reads it
const jobKey = j => `${j.company}|${j.title}`.toLowerCase();
const splitAge = (jobs, now = Date.now()) => ({ older: jobs.filter(j => isOlder(j, now)), fresh: jobs.filter(j => !isOlder(j, now)) });

// When a job was posted, in the viewer's own time zone: "today, 9:14 AM", "Oct 24, 11:21 PM". The day alone where the source gives no time:
// Workday says "Posted 3 days ago", so its time is the scan's; Amazon Jobs and Workable give a date, at midnight UTC, read in UTC so it doesn't shift.
const MIDNIGHT_UTC = /T00:00:00(?:\.0+)?(?:Z|\+00:00)$/;
const calendarDay = (t, timeZone) => Date.parse(new Date(t).toLocaleDateString("en-CA", { timeZone }));  // YYYY-MM-DD, as that day's midnight UTC
function postedOn(j, now = Date.now()) {
  if (j.posted_approx) return "30+ days ago";
  const iso = j.posted || j.first_seen, zone = MIDNIGHT_UTC.test(iso) ? "UTC" : undefined;
  const day = calendarDay(iso, zone), days = Math.round((calendarDay(now) - day) / DAY);
  const date = days <= 0 ? "today" : days === 1 ? "yesterday" : new Date(iso).toLocaleDateString("en-US",
    { month: "short", day: "numeric", timeZone: zone, year: new Date(day).getUTCFullYear() === new Date(calendarDay(now)).getUTCFullYear() ? undefined : "numeric" }).replace(" ", "\u00a0");  // "Nov 18" never splits
  return zone || j.source === "Workday" ? date : `${date}, ${new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
}

const annualPay = s => {
  if (!s) return null;
  const x = s.per === "hour" ? WORK_HOURS_A_YEAR : 1;
  return { min: s.min * x, max: s.max * x, cur: s.cur };
};

function payLabel(s) {
  const pay = annualPay(s);
  if (!pay) return "";
  const [lo, hi] = [pay.min, pay.max].map(n => Math.round(n / 1000));
  return `${CURRENCY[pay.cur] || pay.cur + " "}${lo}k${hi > lo ? `–${hi}k` : ""}`;
}

// Pay and work mode drop jobs that don't state them, and the list says how many went.
function knownOnly(jobs, pay, work) {
  const kept = [];
  let noPay = 0, noMode = 0;
  for (const j of jobs) {
    const yearly = annualPay(j.salary);
    const payOk = !pay || (yearly && yearly.max >= pay), modeOk = !work || j.mode === work;
    if (pay && !yearly && modeOk) noPay++;
    if (work && !j.mode && payOk) noMode++;
    if (payOk && modeOk) kept.push(j);
  }
  return { kept, noPay, noMode };
}

const hasTech = (j, f) => !f.techs.length || (f.mode === "all" ? f.techs.every(t => j.skills.includes(t)) : f.techs.some(t => j.skills.includes(t)));
const searchText = j => (j.text ??= [j.title, j.company, j.location, j.role, j.field, ...j.skills].join(" ").toLowerCase());
const hasRole = (j, role) => !role || (role.startsWith("field:") ? j.field === role.slice(6) : j.role === role);  // "field:Sales" is every Sales family

function matches(j, f, { tech = true } = {}) {
  const q = f.q.toLowerCase();
  return (j.score == null || j.score >= f.min)
    && (!tech || hasTech(j, f))
    && hasRole(j, f.role)
    && (!f.level || j.level === f.level)
    && (!f.where || j.where.includes(f.where))
    && (!f.type || j.type === f.type)
    && (!f.src || j.source === f.src)
    && (!q || searchText(j).includes(q));
}

// The first n of a sorted copy, without sorting everything. Not "top": that is window.top in a browser.
function topN(a, n, cmp) {
  const best = [];
  for (const x of a) {
    if (best.length === n && cmp(x, best[n - 1]) >= 0) continue;
    let i = best.length;
    while (i && cmp(x, best[i - 1]) < 0) i--;
    best.splice(i, 0, x);
    if (best.length > n) best.pop();
  }
  return best;
}

// A saved minimum match was on the old scale, so it resets the first time this version loads.
const savedFilters = (saved, defaults) => ({ ...defaults, ...saved, ...(saved?.v === defaults.v ? {} : { v: defaults.v, min: defaults.min }) });

function parseHash(hash) {
  const [name, raw] = hash.slice(1).split("/");
  const view = PAGES.includes(name) ? name : "jobs";
  if (view !== name || !raw || !BOARDS.includes(view)) return { view, key: null };
  try { return { view, key: decodeURIComponent(raw) }; } catch { return { view, key: null }; }
}
const hashFor = (view, key) => `#${view}/${encodeURIComponent(key)}`;

// ---- Pages: 25 rows each ----
const PER_PAGE = 25;
const pageOf = n => Math.floor(n / PER_PAGE);  // -1 for a job not in the list

// Page numbers from 1, null for a gap: the first, the last and the current one's neighbours, in seven places at most so the pager keeps its width.
function pageList(cur, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (cur <= 4) return [1, 2, 3, 4, 5, null, total];
  if (cur >= total - 3) return [1, null, total - 4, total - 3, total - 2, total - 1, total];
  return [1, null, cur - 1, cur, cur + 1, null, total];
}

// An Adzuna job's link is an adzuna.com or adzuna.ca redirect. A tracker snapshot keeps the link but not the source, so the link decides.
const fromAdzuna = j => /^https?:\/\/([\w-]+\.)*adzuna\.(com|ca)([/?#:]|$)/i.test(j.url);

if (typeof module !== "undefined") module.exports = { jobKey, age, within, isNew, splitAge, postedOn, annualPay, payLabel, knownOnly, matches, topN, savedFilters, parseHash, hashFor, PER_PAGE, pageList, fromAdzuna };

// ---- Loading: jobs.js at init, then older.js, the rows past 30 days, after the first paint ----
let olderIn = false;  // until older.js has loaded or failed, a job not found may be in it

// One row per key: an older.js from another scan may repeat a row of jobs.js.
function addRows(rows) {
  const added = rows.filter(j => !byKey.has(jobKey(j)));
  added.forEach(j => {
    Object.assign(j, { i: D.all.length, key: jobKey(j), field: fieldOf(j.role) });
    j.must ||= []; j.nice ||= [];
    byKey.set(j.key, j);
    D.all.push(j);
  });
  const { fresh, older } = splitAge(added);
  D.jobs = D.jobs.concat(fresh);
  D.older = D.older.concat(older);
  return added.length;
}

// A script tag, unlike fetch, also works from a file:// copy. ?v= asks for the older.js of this scan, not a cached one.
// Data from before older.js has none, so a failed load just means no older rows.
function loadOlder() {
  document.head.append(Object.assign(document.createElement("script"), { src: "older.js?v=" + encodeURIComponent(D.generated_at),
    onload: () => joinOlder(window.JOB_OLDER?.jobs || []), onerror: () => joinOlder([]) }));
}

// The match stats count every row, so they are built again and every job scored again.
// Only what the older rows change is drawn again, with focus kept: Your resume keeps its own pane, which may hold text being pasted.
// The new scores may reorder the list, so the selected job keeps its place and the page turns to it.
function joinOlder(rows) {
  const sel = BOARDS.includes(page) && tab().sel, waited = sel && !byKey.has(sel);
  olderIn = true;
  if (addRows(rows)) { stats = null; scoreJobs(); }
  if (BOARDS.includes(page)) return redrawBoard(sel, waited);
  renderCounts();
  if (page === "insights") renderInsights();  // its hot and warm counts; Sources shows nothing older.js brings
  if (page !== "resume") return;
  const i = $("#mybest").contains(document.activeElement) && document.activeElement.dataset.i;  // Your best matches may reorder
  renderSide();
  if (i) ($(`#mybest [data-i="${i}"]`) || $("#mybest button"))?.focus({ preventScroll: true });
}

// A job the detail waited for is announced, and on a phone a link opened there gets the focus route() gives it.
function redrawBoard(sel, waited) {
  const was = document.activeElement, inList = $("#list").contains(was), inDetail = $("#detail").contains(was);
  const lost = $("#board").classList.contains("showing") && (!was || was === document.body);  // a job page that waited had nothing to focus
  renderBoard(true);
  if (inDetail || lost) $("#dtitle")?.focus({ preventScroll: true });
  else if (inList) focusBoard();
  if (!waited) return;
  $("#list .jlink[aria-current=true]")?.scrollIntoView({ block: "nearest" });
  announce(byKey.has(sel) ? `${byKey.get(sel).title} at ${byKey.get(sel).company}` : "This job is no longer listed.");
}

// ---- Rows ----
const nav = Object.fromEntries(BOARDS.map(v => [v, { sel: null, pg: 0, y: 0 }]));  // each tab keeps its own place; pg, its page from 0, lasts until a reload
let page = "jobs", rows = [], pushed = false, drawn = null;  // drawn: the key whose job page #detail holds
const tab = () => nav[page];
const announce = text => { $("#live").textContent = text; };
const postedText = j => (j.posted_approx ? "30+ days ago" : ago(j.posted));
const rowOf = key => byKey.get(key) || (Object.hasOwn(tracker, key) ? { ...tracker[key], key, delisted: true } : null);  // a link's key may be "constructor"

const rowPlace = j => j.where.filter(w => w !== j.mode).join(" / ");
const rowWhen = j => (j.delisted ? (olderIn ? "No longer listed" : "") : `Posted ${postedOn(j)}`);  // a delisted job may still be in older.js
// Adzuna's terms: each of its jobs shows the word Adzuna, linked to its site for the job's country, at 116 × 23 px or more.
const adzuna = (j, attrs = "") => (!fromAdzuna(j) ? "" : `<a class="adz" href="https://www.adzuna.${j.where.includes("Canada") && !j.where.includes("US") ? "ca" : "com"}" target="_blank" rel="noopener"${attrs}>Jobs by Adzuna<span class="sr"> (opens in a new tab)</span></a>`);
const rowLabel = j => [`${j.title} at ${j.company}`, j.score != null && `match ${j.score}, ${tier(j.score)}`, payLabel(j.salary), j.mode, rowPlace(j), isNew(j) && "new", rowWhen(j), markText(j)].filter(Boolean).join(", ");

const SAVE_ICON = '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18"><path d="M6.5 3.5h11v17l-5.5-3.8-5.5 3.8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';

// A skill chip, marked against the resume when there is one: a check and words, not color alone.
function chip(j, k) {
  if (!j.fit) return `<span class="chip">${esc(k)}</span>`;
  return me.skills.includes(k) ? `<span class="chip have">${esc(k)}${CHECK_ICON}<span class="sr">, on your resume</span></span>`
    : `<span class="chip miss">${esc(k)}<span class="sr">, not on your resume</span></span>`;
}

// They ask for: the years, then up to 6 must-haves. A posting with none names Skills mentioned instead.
function asks(j) {
  const must = j.must || [], list = must.length ? must : j.skills || [], years = j.years_required ? `<span class="chip fact">${j.years_required}+ years</span>` : "";
  if (!list.length && !years) return "";
  return `<div class="asks"><span class="asklabel">${must.length ? "They ask for" : "Skills mentioned"}</span>${years}${list.slice(0, 6).map(k => chip(j, k)).join("")}${list.length > 6 ? `<span class="more">+${list.length - 6} more</span>` : ""}</div>`;
}

// The posted time; a job from the last 2 days gets the logo's orange ping before it.
const whenTag = j => `<span class="jwhen${isNew(j) ? " fresh" : ""}">${isNew(j) ? '<span class="sr">New, </span>' : ""}${esc(rowWhen(j))}</span>`;
const matchPill = j => (j.score == null ? "" : `<span class="match ${tier(j.score)}"><b>${j.score}</b> ${TIER[tier(j.score)].split(" ")[0]}</span>`);

// The title is the card's one Tab stop; the Save icon and the Adzuna badge are for pointer and touch, beside it.
function card(j, n, stop) {
  const s = statusOf(j), pay = payLabel(j.salary);
  const facts = [j.mode, rowPlace(j), j.level].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join("");
  return `<li class="jcard${fromAdzuna(j) ? " adzrow" : ""}${s === "applied" ? " applied" : visitedOn(j) ? " visited" : ""}"><div class="jtop">${tile(j)}<span class="jco"><b>${esc(j.company)}</b> ${whenTag(j)}</span>${markTag(j)}${matchPill(j)}${s === "applied" ? "" : `<button type="button" class="jsave" data-n="${n}" tabindex="-1" aria-pressed="${s === "saved"}" aria-label="Save ${esc(j.title)} at ${esc(j.company)}">${SAVE_ICON}</button>`}</div>
    <h3 class="jt"><a class="jlink" href="${esc(hashFor(page, j.key))}" data-n="${n}" aria-current="${j.key === tab().sel}" tabindex="${j.key === stop ? 0 : -1}" aria-label="${esc(rowLabel(j))}">${esc(j.title)}</a></h3>
    <p class="jfacts">${pay ? `<b>${esc(pay)}</b>` : ""}${facts}</p>
    ${j.summary ? `<p class="jsum">${esc(j.summary)}</p>` : '<p class="jsum none">This listing has no summary. Open the posting to read it.</p>'}
    ${asks(j)}
    <div class="jfoot">${sourceBadge(j)}${accessNote(j) ? `<span class="jnote">${esc(accessNote(j))}</span>` : ""}${adzuna(j, ' tabindex="-1"')}</div></li>`;
}

// Applications: a row per job, its mark dated first. Marks change on the job page; a hidden job can also be shown again here.
function mineRow(j, n, stop) {
  const what = [j.company, j.where.join(" / "), payLabel(j.salary), j.delisted ? rowWhen(j) : `posted ${postedOn(j)}`].filter(Boolean).join(", ");  // a job that left the feed says so
  return `<li class="mrow${fromAdzuna(j) ? " adzrow" : ""}">${datedTag(j)}<div class="mwhat"><a class="jlink" href="${esc(hashFor("mine", j.key))}" data-n="${n}" aria-current="${j.key === tab().sel}" tabindex="${j.key === stop ? 0 : -1}">${esc(j.title)}</a><p>${esc(what)}</p></div>${matchPill(j)}${statusOf(j) === "hidden" ? `<button type="button" class="btn line mshow" data-n="${n}" tabindex="-1">Show again</button>` : ""}${adzuna(j, ' tabindex="-1"')}</li>`;
}

function emptyText() {
  if (page === "mine") return MINE_EMPTY[mineSeg];
  if (page === "older") return olderIn ? "No older jobs match these filters. Try clearing one." : "Loading the older jobs…";
  if (state.days < FRESH_DAYS && listed({ jobs: unhidden(D.jobs) }).kept.length) return `No jobs posted in the last ${state.days} days match these filters. Try a longer time under Posted.`;
  const n = listed({ jobs: unhidden(D.older) }).kept.length;
  return n ? `No jobs match these filters. <a href="#older">${plural(n, "older job")} ${n === 1 ? "does" : "do"}.</a>` : "No jobs match these filters. Try clearing one.";
}

function renderList() {
  const t = tab(), first = t.pg * PER_PAGE, shown = rows.slice(first, first + PER_PAGE);
  const stop = shown.some(j => j.key === t.sel) ? t.sel : shown[0]?.key;  // the one row Tab lands on; arrows do the rest
  $("#list").innerHTML = shown.map((j, n) => (page === "mine" ? mineRow : card)(j, first + n, stop)).join("") || `<li class="empty">${emptyText()}</li>`;
  renderPager();
}

const showingText = () => { const first = tab().pg * PER_PAGE; return `Showing ${(first + 1).toLocaleString()}–${Math.min(first + PER_PAGE, rows.length).toLocaleString()} of ${rows.length.toLocaleString()}`; };

// Previous, the range shown and Next, then the page numbers: two rows, so it fits a narrow list and a phone, in the order Tab takes.
function renderPager() {
  const t = tab(), pages = Math.ceil(rows.length / PER_PAGE);
  $("#pager").hidden = pages < 2;
  const end = (pg, label, text) => `<button type="button" class="btn line" data-pg="${pg}" aria-label="${label}"${pg < 0 || pg >= pages ? " disabled" : ""}>${text}</button>`;
  const num = n => (n ? `<li><button type="button" class="btn line" data-pg="${n - 1}" aria-label="Page ${n}"${n - 1 === t.pg ? ' aria-current="page"' : ""}>${n.toLocaleString()}</button></li>`
    : '<li class="gap" aria-hidden="true">…</li>');
  $("#pager").innerHTML = `${end(t.pg - 1, "Previous page", "Previous")}<p class="prange">${showingText()}</p>${end(t.pg + 1, "Next page", "Next")}
    <ol class="pages">${pageList(t.pg + 1, pages).map(num).join("")}</ol>`;
}

// Focus goes to the new page's first row, which a wide screen also selects, after any page change.
function turnPage(pg) {
  tab().pg = pg;
  history.replaceState(null, "", "#" + page);  // a key in the hash would turn the page back to that job
  renderBoard();
  const first = $("#list .jlink");
  first?.scrollIntoView({ block: "nearest" });
  first?.focus({ preventScroll: true });
  announce(showingText());
}

function countText(total, noPay, noMode) {
  const left = (n, what) => (n ? `, ${n.toLocaleString()} more ${n === 1 ? "doesn't" : "don't"} list ${what}` : "");
  return (rows.length === total ? plural(total, "job") : `${rows.length.toLocaleString()} of ${plural(total, "job")}`) + left(noPay, "pay") + left(noMode, "work mode");
}

// follow: the page turns to the selected job, as it does for a link.
function renderBoard(follow = false) {
  const t = tab(), mine = page === "mine";
  store.set("wradar-filters", state);
  $("#boardtitle").textContent = mine ? "Applications" : me ? "Matching jobs" : "All jobs";
  $("#filters").hidden = mine;
  $("#minebar").hidden = !mine;
  $("#nores").hidden = (me && !unread()) || mine;  // a resume saved by an older version reads less, so it's asked for again
  $("#norestext").innerHTML = me
    ? "<b>Add your resume again for better scores.</b> It was saved before wradar read jobs and projects apart, so matches use less of it."
    : "<b>Add your resume to rank these jobs by fit.</b> Each job then shows why you fit, what's missing from your resume, and what to do before you apply.";
  $("#olderwarn").hidden = page !== "older";
  const old = askClear && !mine ? oldFilters() : [];
  $("#clearask").hidden = !old.length;
  if (old.length) $("#clearasktext").innerHTML = `<b>These filters were set before your new resume:</b> ${esc(old.join(", "))}.`;
  $("#ranked").hidden = !me || mine;
  if (me) $("#ranked").innerHTML = `Ranked for your <b>${esc(me.name.replace(/^(Text|Pasted) /, w => w.toLowerCase()))}</b>. <a href="#resume">Change</a>`;
  $("#sortwrap").hidden = $("#hideappliedwrap").hidden = mine;
  renderCounts();
  const got = mine ? { kept: mineRows(tracker, mineSeg, byKey), noPay: 0, noMode: 0 } : listed();
  rows = got.kept;
  const link = !!parseHash(location.hash).key, at = rows.findIndex(j => j.key === t.sel);
  if (at >= 0 && (link || follow)) t.pg = pageOf(at);
  t.pg = Math.max(0, Math.min(t.pg, pageOf(rows.length - 1)));  // fewer rows, fewer pages
  if (!link && pageOf(at) !== t.pg) t.sel = null;  // a job off this page, or not listed, gives way
  if (!mine) renderFilters(got);
  $("#count").textContent = countText(mine ? rows.length : pool().length, got.noPay, got.noMode);
  renderList();
  if (link) drawJob(rowOf(t.sel)); else { $("#detail").innerHTML = ""; drawn = null; }
}

// ---- Moving between jobs ----
// On the job page: that job, at the top of the page, with focus on its title. On the list: the roving focus moves, nothing opens.
function select(key) {
  const t = tab(), at = rows.findIndex(j => j.key === key), open = $("#board").classList.contains("showing");
  t.sel = key;
  if (at >= 0 && pageOf(at) !== t.pg) { t.pg = pageOf(at); renderList(); }  // stepping past either end of a page turns it
  document.querySelectorAll("#list .jlink").forEach(b => {
    const on = +b.dataset.n === at;
    b.setAttribute("aria-current", on);
    b.tabIndex = on ? 0 : -1;
  });
  if (open) {
    drawJob(rowOf(key));
    history.replaceState(null, "", hashFor(page, key));
    scrollTo(0, 0);
    $("#dtitle")?.focus({ preventScroll: true });
  } else {
    const row = $("#list .jlink[aria-current=true]");
    row?.scrollIntoView({ block: "nearest" });
    row?.focus({ preventScroll: true });
  }
  announce(`${at + 1} of ${rows.length.toLocaleString()}, ${rowOf(key)?.title}`);
}

function step(d) {
  const t = tab(), at = rows.findIndex(j => j.key === t.sel);
  const next = at < 0 ? rows[t.pg * PER_PAGE + Math.max(d, 0)] : rows[at + d];  // with nothing selected, focus is on this page's first card
  if (next) select(next.key);
}

// A row's hash is pushed, so the system Back button closes the job page.
// The key may be in the hash already, so the page's own hash goes first and the push always lands.
function openRow(j) {
  history.replaceState(null, "", "#" + page);
  pushed = true;
  location.hash = hashFor(page, j.key);
}

// A row opened by click, tap or Enter is marked Seen; arrow keys, Previous and Next, and links don't mark.
function clickRow(j) {
  markClicked(j);
  renderList();  // its tag shows at once, and select() puts focus back on the row
  openRow(j);
}

function closeDetail() {
  if (pushed) history.back(); else location.replace("#" + page);
}

// After a job leaves the list or comes back: the job page shows that job, the list moves its focus there.
function moveTo(key) {
  tab().sel = key;
  const open = parseHash(location.hash).key;
  if (open && !key) return closeDetail();  // the last job went: back to the list, using up the Back step its page added
  history.replaceState(null, "", key && open ? hashFor(page, key) : "#" + page);
  route();
}

function focusBoard() {
  ($("#board").classList.contains("showing") ? $("#dtitle") : $("#list .jlink[aria-current=true]"))?.focus({ preventScroll: true });
}

function act(name) {
  const j = rowOf(tab().sel);
  const visit = () => { markVisited(j); $("#jp-mark").innerHTML = markTag(j, true); };  // the header's mark alone, so Did you apply? stays open
  const run = {
    back: closeDetail, prev: () => step(-1), next: () => step(1),
    visit, open: () => { visit(); const ask = $("#dask"); if (ask) { ask.hidden = false; announce("Did you apply?"); } },
    yes: () => setMark(j, "applied"), no: () => { $("#dask").hidden = true; },
    applied: () => setMark(j, "applied"), saved: () => setMark(j, "saved"), hidden: () => hideJob(j),
  };
  run[name]?.();
}
