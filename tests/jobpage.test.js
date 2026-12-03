"use strict";
// The job page (docs/jobpage.js) on the stub DOM: a page of its own at every width, its lines from a shard, where it came from.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { daysAgo, read, row, pageData, openPage, withResume } = require("./page-stub.js");

const many = n => Array.from({ length: n }, (_, i) => row(i, { posted: daysAgo(1 + i / 10), first_seen: daysAgo(1 + i / 10) }));
const keyOf = i => `co${i}|backend engineer ${i}`;
const open = (page, key) => page.go(`#jobs/${encodeURIComponent(key)}`);
const click = (page, n) => page.$("#list").fire("click", { target: { closest: s => (s === ".jlink" ? { dataset: { n: String(n) } } : null) } });
const texts = page => page.scripts.filter(s => s.src.startsWith("text/"));
const CANT = /wradar couldn't read the requirements in this posting\. <a href="https:\/\/acme\.test\/1" target="_blank" rel="noopener noreferrer" data-do="visit">Read the full posting<\/a>\./;

test("a job opens on a page of its own at every width, and Back returns to the same list page, scroll and card", () => {
  const page = openPage({ data: pageData({ jobs: many(60) }) }), ys = [];
  page.context.scrollTo = (x, y) => ys.push(y);
  page.run("turnPage(1)");
  page.context.scrollY = 640;
  click(page, 30);
  assert.equal(page.hash(), `#jobs/${encodeURIComponent(keyOf(30))}`);
  assert.ok(page.$("#board").classList.contains("showing") && page.$("#view-jobs").classList.contains("jobopen"));
  assert.match(page.$("#detail").innerHTML, /<h1 id="dtitle" tabindex="-1">Backend Engineer 30<\/h1>/);
  assert.equal(ys.at(-1), 0);
  assert.equal(page.doc.activeElement, page.$("#dtitle"));
  page.run("act('back')");
  assert.equal(page.hash(), "#jobs");
  assert.ok(!page.$("#board").classList.contains("showing") && !page.$("#view-jobs").classList.contains("jobopen"));
  assert.equal(page.run("nav.jobs.pg"), 1);
  assert.equal(ys.at(-1), 640);
  assert.equal(page.doc.activeElement, page.$("#list .jlink[aria-current=true]"));
});

test("Previous and Next step across pages, and Back lands on that job's page and card", () => {
  const page = openPage({ data: pageData({ jobs: many(60) }) });
  open(page, keyOf(24));
  assert.equal(page.run("nav.jobs.pg"), 0);
  assert.match(page.$("#detail").innerHTML, /25 of 60/);
  page.run("act('next')");
  assert.equal(page.run("nav.jobs.pg"), 1);
  assert.equal(page.hash(), `#jobs/${encodeURIComponent(keyOf(25))}`);
  assert.match(page.$("#detail").innerHTML, /26 of 60[^]*>Backend Engineer 25<\/h1>/);
  assert.equal(page.doc.activeElement, page.$("#dtitle"));
  page.run("act('back')");
  assert.equal(page.hash(), "#jobs");
  assert.equal(page.run("nav.jobs.pg"), 1);
  assert.match(page.$("#list").innerHTML, /data-n="25" aria-current="true" tabindex="0"/);
  assert.equal(page.doc.activeElement, page.$("#list .jlink[aria-current=true]"));
});

test("Escape closes the job page at every width", () => {
  const page = openPage({ data: pageData() });
  open(page, keyOf(1));
  page.$("#toast").hidden = true;  // as the page starts; the stub's elements start shown
  page.fireDoc("keydown", { key: "Escape" });
  assert.equal(page.hash(), "#jobs");
  assert.ok(!page.$("#board").classList.contains("showing"));
});

test("the lines load from the job's shard once, by script tag for this scan, and are marked", () => {
  const page = openPage({ data: pageData({ jobs: [row(0, { tx: 7 }), row(1, { tx: 7 }), row(2, { tx: 9 })] }) });
  open(page, keyOf(0));
  assert.deepEqual(texts(page).map(s => s.src), [`text/7.js?v=${encodeURIComponent(page.run("D.generated_at"))}`]);
  assert.match(page.$("#detail").innerHTML, /Loading what they're looking for…/);
  open(page, keyOf(1));
  assert.equal(texts(page).length, 1);
  page.run(`wtext(7, ${JSON.stringify({ [keyOf(1)]: { m: ["3+ years of production work in Go."], n: ["Kubernetes experience is a plus."] } })})`);
  texts(page)[0].onload();
  const html = page.$("#jp-lines").innerHTML;
  assert.match(html, /<h2>What they're looking for<\/h2>/);
  assert.match(html, /<b class="k fact">3\+ years<\/b> of production work in <b class="k">Go<\/b>\./);
  assert.match(html, /<h2>Nice to have<\/h2>[^]*Kubernetes experience is a plus\./);
});

test("a failed shard, a row without tx, or a key missing from its shard says the requirements couldn't be read", () => {
  const page = openPage({ data: pageData({ jobs: [row(0, { tx: 3 }), row(1), row(2, { tx: 5 })] }) });  // row 1: data from before shards
  open(page, keyOf(0));
  texts(page)[0].onerror();
  assert.match(page.$("#jp-lines").innerHTML, CANT);
  open(page, keyOf(1));
  assert.match(page.$("#detail").innerHTML, CANT);
  assert.equal(texts(page).length, 1);
  open(page, keyOf(2));
  page.run("wtext(5, {})");
  texts(page)[1].onload();
  assert.match(page.$("#jp-lines").innerHTML, CANT);
});

test("a cold link waits for older.js, then for its shard, and keeps focus on the title", () => {
  const old = row(50, { tx: 4, posted: daysAgo(40), first_seen: daysAgo(40) });
  const page = openPage({ at: `#older/${encodeURIComponent(keyOf(50))}`, older: "wait" });
  assert.match(page.$("#detail").innerHTML, /Loading this job…/);
  assert.equal(texts(page).length, 0);
  page.older({ generated_at: page.run("D.generated_at"), jobs: [old] });
  assert.match(page.$("#detail").innerHTML, />Backend Engineer 50<\/h1>/);
  assert.equal(page.doc.activeElement, page.$("#dtitle"));
  assert.equal(page.$("#live").textContent, "Backend Engineer 50 at Co50");
  page.run(`wtext(4, ${JSON.stringify({ [keyOf(50)]: { m: ["Services written in Go, at scale."], n: [] } })})`);
  texts(page)[0].onload();
  assert.match(page.$("#jp-lines").innerHTML, /written in <b class="k">Go<\/b>, at scale/);
  assert.equal(page.doc.activeElement, page.$("#dtitle"));
});

test("a job no longer listed shows its snapshot and No longer listed, with no lines and no shard request", () => {
  const snap = { s: "saved", at: daysAgo(0), title: "Gone Job", company: "GoneCo", url: "https://gone.test/1", where: ["US"] };
  const page = openPage({ at: `#mine/${encodeURIComponent("goneco|gone job")}`, storage: new Map([["wradar-tracker", JSON.stringify({ "goneco|gone job": snap })]]) });
  const html = page.$("#detail").innerHTML;
  assert.match(html, /No longer listed/);
  assert.match(html, /Back to Applications/);
  assert.doesNotMatch(html, /What they're looking for|jp-lines/);
  assert.equal(texts(page).length, 0);
});

test("the job page's Apply says where it goes: a job board's listing first, or a site that needs an account", () => {
  const src = (name, kind) => ({ name, kind, url: name, ok: true, seen: 1, kept: 1 });
  const page = openPage({ data: pageData({ sources: [src("Co", "Greenhouse"), src("Himalayas", "Job boards"), src("Amazon Jobs", "Job boards"), src("NVIDIA", "Workday")],
    jobs: [row(0), row(1, { source: "Himalayas" }), row(2, { source: "Amazon Jobs", company: "Amazon" }), row(3, { source: "Workday" })] }) });
  const head = key => { open(page, key); const h = page.$("#detail").innerHTML; return h.slice(h.indexOf('class="dactions"'), h.indexOf("</header>")); };
  assert.match(head(keyOf(0)), /<span class="onwide">Apply on company site<\/span><span class="onphone">Apply<\/span>/);
  assert.doesNotMatch(head(keyOf(0)), /dnote/);
  assert.match(head(keyOf(1)), /<span class="onwide">Open on Himalayas<\/span><span class="onphone">Open<\/span>/);
  assert.match(head(keyOf(1)), /<p class="dnote">This opens the listing on Himalayas first; apply from there\.<\/p>/);
  assert.match(head("amazon|backend engineer 2"), /<p class="dnote">To apply, you&#39;ll sign in or create an account on Amazon Jobs\.<\/p>/);
  assert.match(head(keyOf(3)), /<p class="dnote">To apply, you&#39;ll sign in or create an account on Co3&#39;s Workday site\.<\/p>/);
});

test("Where it came from names the board or job board and when wradar last checked it", () => {
  const src = (name, kind) => ({ name, kind, url: name, ok: true, seen: 1, kept: 1 });
  const page = openPage({ data: pageData({ slow_fetched_at: new Date(Date.now() - 5 * 36e5).toISOString(),
    sources: [src("Co", "Greenhouse"), src("Himalayas", "Job boards"), src("Amazon Jobs", "Job boards"), src("NVIDIA", "Workday")],
    jobs: [row(0), row(1, { source: "Himalayas" }), row(2, { source: "Amazon Jobs", company: "Amazon" }), row(3, { source: "Workday" })] }) });
  const where = key => { open(page, key); const h = page.$("#detail").innerHTML; return h.slice(h.indexOf('id="jp-where"')); };
  assert.match(where(keyOf(0)), /<span class="badge"><b>Greenhouse<\/b><span>Company's own board<\/span><\/span>/);
  assert.match(where(keyOf(0)), /Co0 posts this job on its own Greenhouse board\. Apply opens it there\. wradar last checked it 2 hours ago\./);
  assert.match(where(keyOf(1)), /<b>Himalayas<\/b><span>Job board<\/span>[^]*Himalayas is a job board that lists jobs from many companies\./);
  assert.match(where("amazon|backend engineer 2"), /<span>Company's own site<\/span>[^]*Amazon posts this job on its own careers site\. Apply opens it there\./);
  assert.match(where(keyOf(3)), /wradar last checked it 5 hours ago\./);  // a slow source: when it last ran
  const slow = read("scan_state.py").match(/SLOW = \{([^}]*)\}/)[1].match(/\w+/g).sort();
  assert.deepEqual(JSON.parse(page.run("JSON.stringify(SLOW_SOURCES)")).sort(), slow);
});

test("About this job lists the spec's facts in order, with no Applicants row", () => {
  const page = openPage({ data: pageData() });
  open(page, keyOf(0));
  const html = page.$("#detail").innerHTML, about = html.slice(html.indexOf('id="jp-about"'), html.indexOf('id="jp-where"'));
  assert.deepEqual([...about.matchAll(/<dt>([^<]+)<\/dt>/g)].map(m => m[1]),
    ["Pay", "Work mode", "Where", "Location as posted", "Seniority", "Experience asked", "Degree", "Job type", "Posted"]);
  assert.doesNotMatch(html, /Applicants/);
});

test("the page reads in the phone's order: header, short match, summary, lines, skills, then the side cards", () => {
  const page = openPage({ data: pageData() });
  open(page, keyOf(0));
  const html = page.$("#detail").innerHTML, at = s => html.indexOf(s);
  const seq = ['class="jp-head', 'class="card jp-short"', 'id="jp-summary"', 'id="jp-lines"', 'class="card jp-skills"', 'class="jp-full"',
    'class="jp-side"', 'class="jp-match"', 'id="jp-about"', 'id="jp-where"'];
  seq.slice(1).forEach((s, i) => assert.ok(at(seq[i]) >= 0 && at(seq[i]) < at(s), `${seq[i]} before ${s}`));
  assert.match(read("docs/jobpage.js"), /privateDetail/);  // wradar-apply's one spot for its Your answers card
});

test("with no summary the job page says so and links the posting; with one it shows it", () => {
  const page = openPage({ data: pageData({ jobs: [row(0), row(1, { summary: "Builds payment systems." })] }) });
  open(page, keyOf(0));
  assert.match(page.$("#detail").innerHTML, /This listing has no summary\. <a href="https:\/\/acme\.test\/1" target="_blank" rel="noopener noreferrer" data-do="visit">Read the full posting<\/a>\./);
  open(page, keyOf(1));
  assert.match(page.$("#detail").innerHTML, /<p class="sum">Builds payment systems\.<\/p>/);
  assert.match(page.$("#detail").innerHTML, /<p class="jp-full">Read the full posting on <a href="https:\/\/acme\.test\/1"[^>]*>acme\.test/);
});

test("an older job's page carries the older notice and a way back to the older jobs", () => {
  const page = openPage({ data: pageData() });
  page.go(`#older/${encodeURIComponent(keyOf(40))}`);
  assert.match(page.$("#detail").innerHTML, /Posted 41 days ago\. Check the job is still open before you spend time on it\./);
  assert.match(page.$("#detail").innerHTML, /<dt>Posted<\/dt><dd>[A-Z][a-z]{2}\s\d{1,2}, (\d{4}, )?\d{1,2}:\d\d\s[AP]M \(41 days ago\)<\/dd>/);
  assert.match(page.$("#detail").innerHTML, /Back to older jobs/);
});

test("with a resume a line's skills read on or not on it, and the legend says so; without one only years and degree are keyed", () => {
  const page = withResume(openPage({ data: pageData({ jobs: [row(0, { tx: 1 })] }) }));
  const named = "SKILLS.filter(([n, rxs]) => rxs.some(rx => rx.test(n))).map(([n]) => n)";
  const on = page.run(`${named}.find(k => me.skills.includes(k))`), off = page.run(`${named}.find(k => !me.skills.includes(k))`);
  page.run(`D.all[0].skills = ${JSON.stringify([on, off])}`);
  open(page, keyOf(0));
  page.run(`wtext(1, ${JSON.stringify({ [keyOf(0)]: { m: [`Strong ${on} and ${off} together.`], n: [] } })})`);
  texts(page)[0].onload();
  const html = page.$("#jp-lines").innerHTML;
  assert.ok(html.includes(`<b class="k have">${on}<svg`), html);
  assert.ok(html.includes(`<b class="k miss">${off}<span class="sr"> (not on your resume)</span></b>`), html);
  assert.match(html, /<span class="have">On your resume<\/span><span class="miss">Not on your resume<\/span><span class="fact">Years and degree<\/span>/);
  page.run("me = null; refresh()");
  assert.match(page.$("#detail").innerHTML, /<span class="fact">Years and degree<\/span>/);  // the stub's #jp-lines is a copy; #detail is redrawn
  assert.doesNotMatch(page.$("#detail").innerHTML, /On your resume/);
});

test("Hide on a scrolled job page draws the next job at the top, and hiding the last one goes back to the list in one step", () => {
  const page = openPage({ data: pageData({ jobs: many(3) }) }), ys = [];
  page.context.scrollTo = (x, y) => ys.push(y);
  page.$("#toast").hidden = true;
  click(page, 0);
  page.context.scrollY = 900;
  page.run("act('hidden')");
  assert.equal(page.hash(), `#jobs/${encodeURIComponent(keyOf(1))}`);
  assert.equal(ys.at(-1), 0);  // the next job starts at its top; focus is on the toast's Undo
  const one = openPage({ data: pageData({ jobs: many(1) }) }), back = [], { history } = one.context;
  let backs = 0;
  one.context.history = { ...history, back: () => { backs++; history.back(); } };
  one.context.scrollTo = (x, y) => back.push(y);
  one.context.scrollY = 300;
  click(one, 0);
  one.run("act('hidden')");
  assert.equal(one.hash(), "#jobs");
  assert.equal(back.at(-1), 300);  // the list's own spot
  assert.equal(backs, 1);  // it used up the Back step the job page added, so the next Back leaves the list as it should
});

test("a posting link with no host doesn't break the job page", () => {
  const page = openPage({ data: pageData({ jobs: [row(0, { url: "https:///x" })] }) });
  open(page, keyOf(0));
  assert.match(page.$("#detail").innerHTML, /<h1 id="dtitle"/);
  assert.doesNotMatch(page.$("#detail").innerHTML, /Read the full posting on/);
});
