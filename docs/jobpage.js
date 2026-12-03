"use strict";
// wradar job page: one job on a page of its own, at every width, for Matching jobs, Over 30 days ago and Applications.
// Loaded after lines.js; it reads board.js, lines.js, tracker.js and app.js at call time.
// Two columns on a laptop: .jp-side (the match, About this job, Where it came from) left of .jp-main. On a phone one column in
// the order .jp-main then .jp-side, with a short match under the header; cards.css moves the skills and the link to the end.

const fact = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
const NOT_LISTED = '<span class="na">Not listed</span>';
const LOOKING = "Loading this job…";  // until older.js is in, a job not found may be in it
const BACK_TO = { jobs: "jobs", older: "older jobs", mine: "Applications" };
const SLOW_SOURCES = ["remotive", "workable", "workday", "smartrecruiters", "jobicy", "adzuna"];  // scan_state.SLOW: run once per 6-hour slot
const BADGE = { site: "Company's own site", board: "Company's own board", feed: "Job board" };
const isLink = url => /^https?:\/\//.test(url);
const postingLink = (j, text) => (isLink(j.url) ? `<a href="${esc(j.url)}" target="_blank" rel="noopener noreferrer" data-do="visit">${text}</a>` : text);

function payFact(s) {
  if (!s) return NOT_LISTED;
  const sign = CURRENCY[s.cur] || s.cur + " ";
  return `${esc(payLabel(s))} a year${s.per === "hour" ? `, from ${esc(sign)}${s.min}–${s.max} an hour` : ""}`;
}

function gauge(j) {
  const c = 2 * Math.PI * 30, v = j.score / 100 * c;
  return `<div class="gauge ${tier(j.score)}">
    <svg width="76" height="76" viewBox="0 0 76 76" aria-hidden="true"><circle class="g-track" cx="38" cy="38" r="30" fill="none" stroke-width="7"/>
      <circle class="g-val" cx="38" cy="38" r="30" fill="none" stroke-width="7" stroke-linecap="round" stroke-dasharray="${v.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 38 38)"/>
      <text x="38" y="45" text-anchor="middle">${j.score}</text></svg></div>`;
}

const part = p => `<li${p.max ? "" : ' class="off"'}><b>${esc(p.name)}</b><i style="--w:${p.max ? Math.round(100 * p.got / p.max) : 0}%"></i><span>${esc(p.note)}</span></li>`;
const advice = (title, lines, cls) => (lines.length ? `<section class="card advice ${cls}"><h3>${title}</h3><ul>${lines.map(l => `<li>${esc(l)}</li>`).join("")}</ul></section>` : "");
const NUDGE = '<div class="nudge"><p><b>How well do you fit?</b> Add your resume to see your match for this job, and what to do before you apply.</p><a class="btn" href="#resume">Add your resume</a></div>';

function reading(j) {
  if (!j.fit) return NUDGE;
  return `<section class="card fitbox" aria-labelledby="fith">
      <div class="fithead">${gauge(j)}<div><h2 id="fith">${TIER[tier(j.score)]}, ${j.score}</h2><p class="note">From your role, seniority, years, skills and degree.</p></div></div>
      <ol class="parts">${j.fit.parts.map(part).join("")}</ol>
    </section>
    <div class="advicegrid">${advice("Why you fit", j.fit.fits, "fit")}${advice("Gaps", j.fit.gaps, "gaps")}${advice("Next steps", j.fit.next, "next")}</div>`;
}

// The phone's match: the number and tier, then two reasons you fit and the first gap.
function shortReading(j) {
  const body = !j.fit ? NUDGE : `<p class="score"><b>${j.score}</b> <span class="match ${tier(j.score)}">${TIER[tier(j.score)]}</span></p>
    <ul class="pts">${[...j.fit.fits.slice(0, 2), ...j.fit.gaps.slice(0, 1)].map(l => `<li>${esc(l)}</li>`).join("")}</ul>`;
  return `<section class="card jp-short" aria-labelledby="shorth"><h2 id="shorth">Your match</h2>${body}</section>`;
}

// Required, preferred and other skills, each marked against the resume when there is one.
function requirements(j) {
  const have = k => me.skills.includes(k);  // j.fit is there only with a resume
  const item = k => (j.fit ? `<li class="${have(k) ? "have" : "miss"}">${esc(k)}<span class="sr">, ${have(k) ? "on" : "not on"} your resume</span></li>` : `<li>${esc(k)}</li>`);
  const group = (title, a) => (a.length ? `<div class="req"><h3>${title}</h3><ul class="reqs">${a.map(item).join("")}</ul></div>` : "");
  const rest = j.skills.filter(k => !j.must.includes(k) && !j.nice.includes(k));
  const body = group("Must-haves", j.must) + group("Nice to have", j.nice) + group(j.must.length + j.nice.length ? "Also mentioned" : "Skills named", rest);
  const legend = j.fit ? '<p class="reqkey" aria-hidden="true"><span class="have">On your resume</span><span class="miss">Not on your resume</span></p>' : "";
  return `<section class="card jp-skills"><h2>Skills in this posting</h2>${body ? legend + body : '<p class="na">This posting names none of the skills wradar knows.</p>'}</section>`;
}

const DEGREE = { bachelor: "Bachelor's", master: "Master's", phd: "PhD" };
function about(j) {
  const degree = j.degree ? `${esc(DEGREE[j.degree.level] || j.degree.level)}, ${esc(j.degree.req)}` : "Not stated";
  return `<section class="card" id="jp-about"><h2>About this job</h2><dl class="facts">${fact("Pay", payFact(j.salary))}${fact("Work mode", j.mode ? esc(j.mode) : NOT_LISTED)}
      ${fact("Where", esc(j.where.join(" / ")))}${fact("Location as posted", esc(j.location || "Not listed"))}${fact("Seniority", esc(j.level))}
      ${fact("Experience asked", j.years_required ? j.years_required + "+ years" : "Not stated")}${fact("Degree", degree)}${fact("Job type", esc(j.type))}
      ${fact("Posted", esc(postedOn(j)) + (j.posted_approx || within(j, 1) ? "" : ` (${postedText(j)})`))}</dl></section>`;
}

// ---- Where it came from ----
let ownKinds = null;  // the hiring systems companies run their own boards on: every source kind but Job boards
const sourceKind = j => (j.source === "Amazon Jobs" ? "site" : (ownKinds ??= new Set(D.sources.filter(s => s.kind !== "Job boards").map(s => s.kind))).has(j.source) ? "board" : "feed");
const sourceBadge = j => (j.source ? `<span class="badge"><b>${esc(j.source)}</b><span>${BADGE[sourceKind(j)]}</span></span>` : "");  // a snapshot has no source
// Where the link goes before the application: a job board's own listing (Adzuna's button already says so), or a site that asks for an account.
const viaBoard = j => !!j.source && !fromAdzuna(j) && sourceKind(j) === "feed";  // a snapshot has no source
const SIGN_IN = ["Workday", "Amazon Jobs"];
const accessNote = j => (SIGN_IN.includes(j.source) ? "Needs an account to apply" : viaBoard(j) ? `Opens on ${j.source} first` : "");
const accessText = j => (j.source === "Workday" ? `To apply, you'll sign in or create an account on ${j.company}'s Workday site.`
  : SIGN_IN.includes(j.source) ? `To apply, you'll sign in or create an account on ${j.source}.` : viaBoard(j) ? `This opens the listing on ${j.source} first; apply from there.` : "");
const tile = j => `<span class="tile" aria-hidden="true">${esc((j.company.trim()[0] || "?").toUpperCase())}</span>`;

// The slow sources ran at slow_fetched_at, the rest at generated_at.
function checkedAgo(j) {
  const iso = (SLOW_SOURCES.includes(j.source.toLowerCase()) && D.slow_fetched_at) || D.generated_at;
  const m = Math.floor((Date.now() - new Date(iso)) / 6e4);
  return m < 60 ? `${plural(Math.max(m, 1), "minute")} ago` : m < 1440 ? `${plural(Math.floor(m / 60), "hour")} ago` : ago(iso);
}

function whereFrom(j) {
  const kind = sourceKind(j);
  const said = kind === "feed" ? `${esc(j.source)} is a job board that lists jobs from many companies.`
    : `${esc(j.company)} posts this job on its own ${kind === "site" ? "careers site" : `${esc(j.source)} board`}. Apply opens it there.`;
  return `<section class="card" id="jp-where"><h2>Where it came from</h2><p>${sourceBadge(j)}</p><p>${said} wradar last checked it ${checkedAgo(j)}.</p></section>`;
}

// ---- The posting's own words: summary and requirement lines ----
function summaryCard(j) {
  return `<section class="card" id="jp-summary"><h2>Summary</h2>${j.summary ? `<p class="sum">${esc(j.summary)}</p>`
    : `<p class="na">This listing has no summary. ${postingLink(j, "Read the full posting")}.</p>`}</section>`;
}

let lineRx = null;  // keywords.json compiled once with "g", to find every match in a line
const LEGEND = j => `<p class="reqkey" aria-hidden="true">${j.fit ? '<span class="have">On your resume</span><span class="miss">Not on your resume</span>' : ""}<span class="fact">Years and degree</span></p>`;

// What goes in #jp-lines: What they're looking for and Nice to have, or why there's nothing to show.
function linesInner(j) {
  const t = textOf(j), head = "<h2>What they're looking for</h2>";
  if (t === "loading") return `<section class="card">${head}<p class="na">Loading what they're looking for…</p></section>`;
  const opts = { matchers: (lineRx ??= compileSkills(D.keywords, "g")), names: j.skills, have: j.fit ? new Set(me.skills) : null };
  const list = lines => `<ul class="lines">${lines.map(l => `<li>${markLine(l, opts)}</li>`).join("")}</ul>`;
  const must = t?.m?.length ? LEGEND(j) + list(t.m) : `<p class="na">wradar couldn't read the requirements in this posting. ${postingLink(j, "Read the full posting")}.</p>`;
  return `<section class="card">${head}${must}</section>${t?.n?.length ? `<section class="card"><h2>Nice to have</h2>${list(t.n)}</section>` : ""}`;
}

function readFull(j) {
  const host = isLink(j.url) && j.url.match(/^https?:\/\/([^/?#:]+)/i)?.[1].replace(/^www\./i, "");  // "https:///x" has none
  return host ? `<p class="jp-full">Read the full posting on ${postingLink(j, `${esc(host)}<span class="sr"> (opens in a new tab)</span>`)}</p>` : "";
}

// The shard a job waited on is in: only its lines are drawn again, so focus and scroll stay.
function refreshText(tx) {
  const j = parseHash(location.hash).key && rowOf(tab().sel);
  if (j && j.tx === tx && !j.delisted) $("#jp-lines").innerHTML = linesInner(j);
}

// ---- The page ----
function chips(j) {
  const pay = payLabel(j.salary);
  return `<ul class="pills">${[pay ? `<li class="pay">${esc(pay)}</li>` : '<li class="na">Pay not listed</li>', `<li>${esc(j.where.join(" / "))}</li>`,
    j.level && `<li>${esc(j.level)}</li>`, j.field && `<li>${esc(j.field)}</li>`].filter(Boolean).join("")}</ul>`;
}

function actions(j) {  // an Adzuna job's link is an Adzuna redirect, so its button says so
  const link = isLink(j.url)
    ? `<a class="btn" href="${esc(j.url)}" target="_blank" rel="noopener noreferrer" data-do="open"><span class="onwide">${fromAdzuna(j) ? "Apply on Adzuna" : viaBoard(j) ? `Open on ${esc(j.source)}` : "Apply on company site"}</span><span class="onphone">${viaBoard(j) ? "Open" : "Apply"}</span><span class="sr"> (opens in a new tab)</span></a>`
    : '<span class="na">No link for this posting</span>';
  const mark = (s, label) => `<button type="button" class="btn line mark" data-do="${s}" aria-pressed="${statusOf(j) === s}">${label}</button>`;
  const ask = statusOf(j) === "applied" ? "" : `<p class="dask" id="dask" hidden><span>Did you apply?</span>
    <button type="button" class="btn" data-do="yes">Yes, mark applied</button><button type="button" class="btn line" data-do="no">Not yet</button></p>`;
  return `<div class="dactions">${link}${mark("applied", "Applied")}${mark("saved", "Save")}${mark("hidden", "Hide")}${ask}</div>`;
}

function dnav(j) {
  const at = j ? rows.findIndex(r => r.key === j.key) : -1;
  const moves = at < 0 ? "" : `<span class="dpos">${at + 1} of ${rows.length.toLocaleString()}</span>
    <button type="button" class="btn line" data-do="prev"${at ? "" : " disabled"}>Previous</button>
    <button type="button" class="btn line" data-do="next"${at + 1 < rows.length ? "" : " disabled"}>Next</button>`;
  return `<div class="dnav"><button type="button" class="btn line back" data-do="back">Back to ${BACK_TO[page]}</button>${moves}</div>`;
}

function head(j) {
  const note = text => `<p class="dnote">${text}</p>`, when = j.delisted ? esc(rowWhen(j)) : whenTag(j);
  return `<header class="jp-head card">
      <p class="dco">${tile(j)}<span><b>${esc(j.company)}</b> ${when}</span><span id="jp-mark">${markTag(j, true)}</span>${adzuna(j)}</p>
      <h1 id="dtitle" tabindex="-1">${esc(j.title)}</h1>${j.delisted ? "" : chips(j)}
      ${actions(j)}${accessText(j) ? note(esc(accessText(j))) : ""}
      ${rows.some(r => r.key === j.key) ? "" : note("This job isn't in the current list.")}
      ${j.delisted ? note(olderIn ? "This job wasn't in the last scan, so it may be closed." : LOOKING) : isOlder(j) ? note(`Posted ${postedText(j)}. Check the job is still open before you spend time on it.`) : ""}
    </header>`;
}

function jobPage(j) {
  if (!j) return `${dnav()}<div class="card empty">${olderIn ? "This job is no longer listed." : LOOKING}</div>`;
  if (j.delisted) return `${dnav(j)}<div class="jp"><div class="jp-main">${head(j)}<section class="card"><dl class="facts">${fact("Where", esc(j.where.join(" / ")))}</dl></section></div></div>`;
  const main = [head(j), shortReading(j), summaryCard(j), `<div id="jp-lines">${linesInner(j)}</div>`, requirements(j), readFull(j)];
  // wradar-apply's one spot: pull-wradar.sh adds its Your answers card, window.privateDetail?.(j), as the last item of main.
  return `${dnav(j)}<div class="jp"><div class="jp-main">${main.join("")}</div>
    <div class="jp-side"><div class="jp-match">${reading(j)}</div>${about(j)}${whereFrom(j)}</div></div>`;
}

// The job page goes into #detail, and its shard is asked for if it isn't in yet.
function drawJob(j) {
  $("#detail").innerHTML = jobPage(j);
  drawn = j?.key ?? null;
  if (j && textOf(j) === "loading") loadText(j, refreshText);
}
