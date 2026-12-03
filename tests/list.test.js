"use strict";
// The job list on the stub DOM (tests/page-stub.js): the Job type chips, the pages, the Seen and Visited marks and the Adzuna badge.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const board = require("../docs/board.js");
const { daysAgo, read, row, pageData, openPage, withResume } = require("./page-stub.js");

// n rows, newest first as the list shows them with no resume: rows[k] is Backend Engineer k.
const many = n => Array.from({ length: n }, (_, i) => row(i, { posted: daysAgo(1 + i / 10), first_seen: daysAgo(1 + i / 10) }));
const keyOf = i => `co${i}|backend engineer ${i}`;
const turn = (page, pg) => page.$("#pager").fire("click", { target: { closest: () => ({ dataset: { pg: String(pg) } }) } });
const arrow = (page, key) => page.$("#list").fire("keydown", { key, target: { closest: () => true } });
const shows = (page, i) => page.$("#list").innerHTML.includes(`>Backend Engineer ${i}<`);

// ---- Job type chips ----
const kinds = () => pageData({ jobs: [row(0), row(1, { type: "Contract" }), row(2, { type: "Contract", where: ["Canada"] }), row(3, { type: "Part-time" }),
  row(4, { type: "Internship" }), row(5, { type: "Not specified" }), row(6, { salary: null })] });
const pickType = (page, v) => page.$("#types").fire("click", { target: { closest: () => ({ dataset: { v } }) } });
const typeCounts = page => ["any", "full-time", "contract", "part-time", "internship"].map(t => page.$("#n-t" + t).textContent);

test("each Job type chip counts what it would list, and one click lists it", () => {
  const page = openPage({ data: kinds() });
  assert.deepEqual(typeCounts(page), ["7", "2", "2", "1", "1"]);
  pickType(page, "Contract");
  assert.equal(page.$("#count").textContent, "2 of 7 jobs");
  assert.ok(shows(page, 1) && shows(page, 2) && !shows(page, 0));
  assert.deepEqual(typeCounts(page), ["7", "2", "2", "1", "1"]);  // the chips don't count the type chosen
  assert.equal(JSON.parse(page.storage.get("wradar-filters")).type, "Contract");
  pickType(page, "Part-time");
  assert.equal(page.$("#count").textContent, "1 of 7 jobs");
  pickType(page, "");
  assert.equal(page.$("#count").textContent, "7 jobs");  // Any keeps Not specified
});

test("the Job type counts follow the other filters", () => {
  const page = openPage({ data: kinds() });
  page.$("#where").fire("click", { target: { closest: () => ({ dataset: { v: "Canada" } }) } });
  assert.deepEqual(typeCounts(page), ["1", "0", "1", "0", "0"]);
  page.$("#where").fire("click", { target: { closest: () => ({ dataset: { v: "" } }) } });
  page.$("#pay").fire("change", { target: { value: "120000" } });
  assert.deepEqual(typeCounts(page), ["6", "1", "2", "1", "1"]);  // the job with no pay listed is left out
  pickType(page, "Full-time");
  assert.equal(page.$("#count").textContent.split(",")[0], "1 of 7 jobs");
});

test("a saved job type keeps working, a saved Not specified reads as Any, and Clear filters resets it", () => {
  const saved = type => openPage({ data: kinds(), storage: new Map([["wradar-filters", JSON.stringify({ v: 2, type })]]) });
  assert.equal(saved("Contract").$("#count").textContent, "2 of 7 jobs");
  const old = saved("Not specified");
  assert.equal(old.run("state.type"), "");
  assert.equal(old.$("#count").textContent, "7 jobs");
  const page = saved("Internship");
  assert.equal(page.$("#nfilters").textContent, "(1)");  // below 1000 px the chips sit behind Filters too, so they count
  page.$("#reset").fire("click");
  assert.equal(page.run("state.type"), "");
  assert.equal(page.$("#count").textContent, "7 jobs");
});

test("the list shows 25 rows a page, with Previous, the page numbers and Next under it", () => {
  const page = openPage({ data: pageData({ jobs: many(60) }) }), pager = page.$("#pager").innerHTML;
  assert.equal(page.$("#pager").hidden, false);
  assert.equal(page.$("#list").innerHTML.match(/class="jlink/g).length, 25);
  assert.ok(shows(page, 24) && !shows(page, 25));
  assert.match(pager, /<p class="prange">Showing 1–25 of 60<\/p>/);
  assert.doesNotMatch(read("docs/app.css"), /(^|[\s,}])\.showing\s*[{,]/);  // "showing" is the board's open-detail state, so no rule may style it alone
  assert.match(pager, /data-pg="-1" aria-label="Previous page" disabled>Previous<\/button>/);
  assert.match(pager, /data-pg="1" aria-label="Next page">Next<\/button>/);
  assert.match(pager, /aria-label="Page 1" aria-current="page">1<\/button>/);
  assert.match(pager, /aria-label="Page 3">3<\/button>/);
  assert.equal(page.$("#count").textContent, "60 jobs");
});

test("the pager replaced Show more jobs, and its old rule is gone: on How it works' details.more it set the summary beside the list", () => {
  assert.doesNotMatch(read("docs/index.html"), /id="more"/);
  assert.doesNotMatch(read("docs/app.css"), /(^|[\s,}])\.more\s*[{,]/);
});

test("a page change shows its rows and selects nothing at any width; focus goes to its first row, where an arrow key starts", () => {
  for (const wide of [true, false]) {
    const page = openPage({ wide, data: pageData({ jobs: many(60) }) });
    turn(page, 2);
    assert.equal(page.run("nav.jobs.pg"), 2);
    assert.ok(shows(page, 50) && shows(page, 59) && !shows(page, 49));
    assert.match(page.$("#list").innerHTML, /data-n="50" aria-current="false" tabindex="0"/);  // a click reads rows[data-n]
    assert.match(page.$("#pager").innerHTML, /Showing 51–60 of 60.*data-pg="3" aria-label="Next page" disabled/s);
    assert.equal(page.run("nav.jobs.sel"), null);
    assert.equal(page.$("#detail").innerHTML, "");
    assert.equal(page.doc.activeElement, page.$("#list .jlink"));
    assert.equal(page.$("#live").textContent, "Showing 51–60 of 60");
    assert.equal(page.hash(), "#jobs");
    arrow(page, "ArrowDown");  // from the page's first card, where focus is
    assert.equal(page.run("nav.jobs.sel"), keyOf(51));
  }
});


test("a filter, search or sort change goes back to page 1, and one page needs no pager", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const page = withResume(openPage({ data: pageData({ jobs: many(60) }) }));
  const changes = [
    () => page.$("#where").fire("click", { target: { closest: () => ({ dataset: { v: "US" } }) } }),
    () => page.$("#sort").fire("change", { target: { value: "new" } }),
    () => page.$("#hideapplied").fire("change", { target: { checked: true } }),
    () => page.$("#reset").fire("click"),
  ];
  for (const change of changes) {
    turn(page, 2);
    change();
    assert.equal(page.run("nav.jobs.pg"), 0);
    assert.match(page.$("#pager").innerHTML, /Showing 1–25 of 60/);
  }
  turn(page, 1);
  const q = page.$("#q");
  q.value = "engineer 5";
  q.fire("input", { target: q });
  t.mock.timers.tick(150);
  assert.equal(page.run("nav.jobs.pg"), 0);
  assert.equal(page.$("#count").textContent, "11 of 60 jobs");  // 5 and 50 to 59
  assert.equal(page.$("#pager").hidden, true);
});

test("a link to a job on page 4 shows page 4, on a wide screen and a phone", () => {
  for (const wide of [true, false]) {
    const page = openPage({ wide, data: pageData({ jobs: many(120) }), at: board.hashFor("jobs", keyOf(80)) });
    assert.equal(page.run("nav.jobs.pg"), 3);
    assert.ok(shows(page, 80) && shows(page, 75) && !shows(page, 74));
    assert.match(page.$("#pager").innerHTML, /Showing 76–100 of 120.*aria-label="Page 4" aria-current="page"/s);
    assert.match(page.$("#detail").innerHTML, /<span class="dpos">81 of 120<\/span>/);
  }
});

test("arrow keys on the list and Previous and Next on the job page step through every job, turning the page past either end", () => {
  const page = openPage({ data: pageData({ jobs: many(60) }) });
  page.run(`select(${JSON.stringify(keyOf(24))})`);
  arrow(page, "ArrowDown");
  assert.equal(page.run("nav.jobs.pg"), 1);
  assert.equal(page.run("nav.jobs.sel"), keyOf(25));
  assert.ok(shows(page, 25) && !shows(page, 24));
  assert.match(page.$("#pager").innerHTML, /Showing 26–50 of 60/);
  assert.equal(page.doc.activeElement, page.$("#list .jlink[aria-current=true]"));
  assert.equal(page.hash(), "#jobs");  // arrows move the list's focus; nothing opens
  arrow(page, "ArrowUp");
  assert.equal(page.run("nav.jobs.pg"), 0);
  assert.equal(page.run("nav.jobs.sel"), keyOf(24));
  page.go(board.hashFor("jobs", keyOf(24)));
  page.run("act('next')");
  assert.equal(page.run("nav.jobs.pg"), 1);
  assert.match(page.$("#detail").innerHTML, /<span class="dpos">26 of 60<\/span>/);
  page.run("act('prev')");
  assert.equal(page.run("nav.jobs.pg"), 0);
});

test("older.js joining keeps the selected job and turns to the page it moved to", () => {
  const fresh = { generated_at: "x", jobs: [row(99, { posted: daysAgo(0.1), first_seen: daysAgo(0.1) })] };  // the newest row, so every other moves down one
  const phone = openPage({ wide: false, data: pageData({ jobs: many(50) }), older: "wait" });
  phone.run("openRow(rows[24])");
  phone.run("act('back')");  // the list again, with the job still selected
  phone.older(fresh);
  assert.equal(phone.run("nav.jobs.sel"), keyOf(24));
  assert.equal(phone.run("nav.jobs.pg"), 1);
  assert.match(phone.$("#list").innerHTML, /data-n="25" aria-current="true"/);
  const wide = openPage({ data: pageData({ jobs: many(50) }), older: "wait" });
  wide.run(`select(${JSON.stringify(keyOf(24))})`);
  wide.older(fresh);
  assert.equal(wide.run("nav.jobs.pg"), 1);
  assert.equal(wide.run("nav.jobs.sel"), keyOf(24));
});

test("each list keeps its page until a reload, and nothing stores it", () => {
  const page = openPage({ data: pageData({ jobs: many(60) }) });
  turn(page, 2);
  page.go("#resume");
  page.go("#jobs");
  assert.equal(page.run("nav.jobs.pg"), 2);
  assert.match(page.$("#pager").innerHTML, /Showing 51–60 of 60/);
  for (const v of page.storage.values()) assert.doesNotMatch(v, /"pg"/);
  assert.equal(openPage({ storage: page.storage, data: pageData({ jobs: many(60) }) }).run("nav.jobs.pg"), 0);
  withResume(page);
  assert.equal(page.run("nav.jobs.pg"), 0);  // the list now sorts by match
});

test("picking Saved or All under Applications keeps the Matching jobs page", () => {
  const page = openPage({ data: pageData({ jobs: many(60) }) });
  turn(page, 2);
  page.go("#mine");
  ["saved", "all"].forEach(v => page.$("#mineseg").fire("click", { target: { closest: () => ({ dataset: { v } }) } }));
  page.go("#jobs");
  assert.equal(page.run("nav.jobs.pg"), 2);
  assert.match(page.$("#pager").innerHTML, /Showing 51–60 of 60/);
});

test("Applications pages a long list too", () => {
  const marks = Object.fromEntries(many(30).map((j, i) => [keyOf(i), { s: "saved", at: daysAgo(i / 100), title: j.title, company: j.company, url: j.url, where: j.where }]));
  const page = openPage({ data: pageData({ jobs: many(30) }), storage: new Map([["wradar-tracker", JSON.stringify(marks)]]), at: "#mine" });
  assert.equal(page.$("#pager").hidden, false);
  assert.match(page.$("#pager").innerHTML, /Showing 1–25 of 30/);
  turn(page, 1);
  assert.ok(shows(page, 29) && !shows(page, 0));
});

// ---- Seen ----
const open = (page, n) => page.$("#list").fire("click", { target: { closest: () => ({ dataset: { n: String(n) } }) } });  // a click, a tap or Enter on the row
const clicks = page => JSON.parse(page.storage.get("wradar-clicked") || "{}");
const rowHtml = (page, i) => page.$("#list").innerHTML.split("<li").find(li => li.includes(`>Backend Engineer ${i}<`));

test("opening a row marks it Seen: a tag in the row, and the date at the top of its detail", () => {
  for (const wide of [true, false]) {
    const page = openPage({ wide, data: pageData({ jobs: many(30) }) });
    open(page, 3);
    const stored = clicks(page), day = page.run("shortDate(new Date().toISOString())");
    assert.deepEqual(Object.keys(stored), [keyOf(3)]);
    assert.ok(Date.now() - Date.parse(stored[keyOf(3)]) < 6e4);
    assert.match(rowHtml(page, 3), /<\/span><\/span><span class="tag clicked">Seen<\/span>/);  // after the company and age
    assert.match(rowHtml(page, 3), /aria-label="[^"]*, Seen"/);
    assert.doesNotMatch(rowHtml(page, 4), /Seen/);
    assert.match(page.$("#detail").innerHTML, new RegExp(`<p class="dco"><span class="tile" aria-hidden="true">C</span><span><b>Co3</b> <span class="jwhen[^"]*">(<span class="sr">New, </span>)?[^<]*</span></span><span id="jp-mark"><span class="tag clicked">Seen ${day}</span></span></p>`));
  }
});

test("a job opened from Your best matches is marked Seen too", () => {
  const page = withResume(openPage({ data: pageData({ jobs: many(5) }), at: "#resume" }));
  page.$("#mybest").fire("click", { target: { closest: () => ({ dataset: { i: "3" } }) } });
  assert.deepEqual(Object.keys(clicks(page)), [keyOf(3)]);
  assert.equal(page.hash(), board.hashFor("jobs", keyOf(3)));
  assert.match(page.$("#detail").innerHTML, /<span class="tag clicked">Seen [A-Z][a-z]{2} \d{1,2}<\/span>/);
});

test("arrow keys, the detail's Previous and Next, a page change and a link don't mark a job", () => {
  const page = openPage({ data: pageData({ jobs: many(30) }), at: board.hashFor("jobs", keyOf(5)) });
  arrow(page, "ArrowDown");
  page.run("act('next')");
  page.run("act('prev')");
  turn(page, 1);
  page.go(board.hashFor("jobs", keyOf(2)));
  assert.equal(page.storage.has("wradar-clicked"), false);
  assert.doesNotMatch(page.$("#list").innerHTML + page.$("#detail").innerHTML, /Seen/);
});

test("Saved, Applied or Hidden shows instead of Seen, in the row and the detail alike", () => {
  const page = openPage({ data: pageData({ jobs: many(5) }) });
  open(page, 0);
  page.run("setMark(rows[0], 'saved')");
  assert.match(rowHtml(page, 0), /<span class="tag saved">Saved<\/span>/);
  assert.match(page.$("#detail").innerHTML, /<span><b>Co0<\/b> <span class="jwhen[^"]*">(<span class="sr">New, <\/span>)?[^<]*<\/span><\/span><span id="jp-mark"><span class="tag saved">Saved<\/span><\/span>/);
  assert.doesNotMatch(rowHtml(page, 0) + page.$("#detail").innerHTML, /Seen/);
  page.run("setMark(rows[0], 'applied')");
  assert.match(rowHtml(page, 0), /<span class="tag applied">Applied [A-Z][a-z]{2} \d{1,2}<\/span>/);
  page.run("setMark(rows[0], 'applied')");  // unmarked: Seen shows again
  assert.match(rowHtml(page, 0), /<span class="tag clicked">Seen<\/span>/);
});

test("wradar-clicked holds job keys and dates only, the latest 2,000, and keeps what another tab marked", () => {
  const minute = i => new Date(Date.UTC(2026, 0, 1) + i * 6e4).toISOString();
  const before = { ...Object.fromEntries(Array.from({ length: 2000 }, (_, i) => [`old${i}|job`, minute(i)])), "bad|number": 5, "bad|text": "soon" };
  const storage = new Map([["wradar-clicked", JSON.stringify(before)]]);
  const a = openPage({ storage, data: pageData({ jobs: many(5) }) }), b = openPage({ storage, data: pageData({ jobs: many(5) }) });
  open(a, 0);
  open(b, 1);
  const stored = clicks(a);
  assert.equal(Object.keys(stored).length, 2000);
  assert.ok(Object.hasOwn(stored, keyOf(0)) && Object.hasOwn(stored, keyOf(1)));
  assert.ok(!Object.hasOwn(stored, "old0|job") && !Object.hasOwn(stored, "old1|job") && Object.hasOwn(stored, "old2|job"));
  assert.ok(Object.entries(stored).every(([k, v]) => k.includes("|") && !k.startsWith("bad") && typeof v === "string" && !isNaN(Date.parse(v))));
  assert.equal(a.run("clickedOn(rows[2])"), null);
});

test("where storage throws, as with site data blocked, every row opened stays Seen until a reload", () => {
  const fail = () => { throw new Error("SecurityError"); };
  const page = openPage({ storage: { get: fail, set: fail, delete: fail }, data: pageData({ jobs: many(5) }) });
  open(page, 0);
  open(page, 1);
  assert.match(rowHtml(page, 0), /<span class="tag clicked">Seen<\/span>/);
  assert.match(rowHtml(page, 1), /<span class="tag clicked">Seen<\/span>/);
});

test("a row opened in another tab shows Seen here", () => {
  const storage = new Map(), a = openPage({ storage, data: pageData({ jobs: many(5) }) }), b = openPage({ storage, data: pageData({ jobs: many(5) }) });
  open(a, 2);
  b.fireWindow("storage", { key: "wradar-clicked" });
  assert.match(rowHtml(b, 2), /<span class="tag clicked">Seen<\/span>/);
});

// ---- Visited ----
const visits = page => JSON.parse(page.storage.get("wradar-visited") || "{}");

test("Apply marks the job Visited: dated at the top of its page, which still asks Did you apply?, and its card's title goes gray", () => {
  const page = openPage({ data: pageData({ jobs: many(5) }), at: board.hashFor("jobs", keyOf(2)) });
  assert.match(page.$("#detail").innerHTML, /<a class="btn" href="[^"]+" target="_blank" rel="noopener noreferrer" data-do="open">/);
  page.run("act('open')");
  const day = page.run("shortDate(new Date().toISOString())");
  assert.deepEqual(Object.keys(visits(page)), [keyOf(2)]);
  assert.ok(Date.now() - Date.parse(visits(page)[keyOf(2)]) < 6e4);
  assert.equal(page.$("#jp-mark").innerHTML, `<span class="tag visited">Visited ${day}</span>`);
  assert.equal(page.$("#dask").hidden, false);
  page.go("#jobs");
  assert.match(rowHtml(page, 2), /^ class="jcard visited">/);
  assert.match(rowHtml(page, 2), /<span class="tag visited">Visited<\/span>/);
  assert.match(rowHtml(page, 2), /aria-label="[^"]*, Visited"/);
  assert.doesNotMatch(rowHtml(page, 1), /Visited|jcard visited/);
});

test("Read the full posting marks the job Visited without asking Did you apply?", () => {
  const page = openPage({ data: pageData({ jobs: many(5) }), at: board.hashFor("jobs", keyOf(1)) });
  assert.match(page.$("#detail").innerHTML, /<p class="jp-full">Read the full posting on <a href="[^"]+" target="_blank" rel="noopener noreferrer" data-do="visit">/);
  page.$("#dask").hidden = true;
  page.run("act('visit')");
  assert.deepEqual(Object.keys(visits(page)), [keyOf(1)]);
  assert.equal(page.$("#dask").hidden, true);
  assert.match(page.$("#jp-mark").innerHTML, /^<span class="tag visited">Visited [A-Z][a-z]{2} \d{1,2}<\/span>$/);
});

test("Visited shows over Seen, and Saved over Visited, while the card stays gray", () => {
  const page = openPage({ data: pageData({ jobs: many(5) }) });
  open(page, 0);
  page.run("act('visit')");
  page.go("#jobs");
  assert.match(rowHtml(page, 0), /<span class="tag visited">Visited<\/span>/);
  assert.doesNotMatch(rowHtml(page, 0), /Seen/);
  page.run("setMark(rows[0], 'saved')");
  assert.match(rowHtml(page, 0), /^ class="jcard visited">[^]*<span class="tag saved">Saved<\/span>/);
});

test("wradar-visited holds job keys and dates only, and a visit in another tab shows here", () => {
  const storage = new Map([["wradar-visited", JSON.stringify({ "bad|number": 5, "bad|text": "soon", "old|job": "2026-01-01T00:00:00.000Z" })]]);
  const a = openPage({ storage, data: pageData({ jobs: many(5) }), at: board.hashFor("jobs", keyOf(2)) }), b = openPage({ storage, data: pageData({ jobs: many(5) }) });
  a.run("act('visit')");
  assert.deepEqual(Object.keys(visits(a)).sort(), [keyOf(2), "old|job"]);
  b.fireWindow("storage", { key: "wradar-visited" });
  assert.match(rowHtml(b, 2), /<span class="tag visited">Visited<\/span>/);
});

// ---- After a new resume ----
const change = (page, id, value) => page.$("#" + id).fire("change", { target: { value } });
const filters = page => JSON.parse(page.storage.get("wradar-filters"));

test("a new resume asks once whether to clear the filters set before it, naming them", () => {
  const page = openPage({ data: pageData({ jobs: many(5) }) });
  change(page, "pay", "100000");
  page.$("#where").fire("click", { target: { closest: () => ({ dataset: { v: "US" } }) } });
  assert.equal(page.$("#clearask").hidden, true);
  withResume(page);
  assert.equal(page.$("#clearask").hidden, false);
  assert.equal(page.$("#clearasktext").innerHTML, "<b>These filters were set before your new resume:</b> US, Pay 100k+.");  // not the Role the resume set
  page.$("#clearno").fire("click");
  assert.equal(page.$("#clearask").hidden, true);
  assert.equal(filters(page).pay, 100000);
  page.go("#resume");
  page.go("#jobs");
  assert.equal(page.$("#clearask").hidden, true);
});

test("Clear filters clears them all and sets Role to the new resume's field, even a Role picked by hand", () => {
  const page = openPage({ data: pageData({ jobs: many(5) }) });
  change(page, "role", "Backend");
  change(page, "pay", "100000");
  page.$("#techs").fire("click", { target: { closest: () => ({ dataset: { k: "Go" } }) } });
  withResume(page);
  assert.equal(page.$("#clearasktext").innerHTML, "<b>These filters were set before your new resume:</b> Backend, Pay 100k+, Go.");
  page.$("#clearyes").fire("click");
  const f = filters(page);
  assert.deepEqual([f.role, f.autoRole, f.pay, f.where, f.techs], ["field:Engineering", "field:Engineering", 0, "", []]);
  assert.equal(page.$("#clearask").hidden, true);
});

test("no filters on, no question; a filter changed after the resume ends it", () => {
  const plain = withResume(openPage({ data: pageData({ jobs: many(5) }) }));
  assert.equal(plain.$("#clearask").hidden, true);
  const page = openPage({ data: pageData({ jobs: many(5) }) });
  change(page, "pay", "100000");
  withResume(page);
  change(page, "pay", "120000");
  assert.equal(page.$("#clearask").hidden, true);
});

// ---- Adzuna ----
const ad = (site, n) => `https://www.adzuna.${site}/land/ad/${n}?se=x&utm_medium=api`;  // its redirect_url

test("a saved Adzuna job that left the feed keeps its badge and Apply on Adzuna, though its snapshot has no source", () => {
  const gone = row(7, { url: ad("ca", 7), where: ["Canada"] }), snap = { s: "saved", at: daysAgo(0), title: gone.title, company: gone.company, url: gone.url, where: gone.where };
  const page = openPage({ data: pageData({ jobs: many(3) }), storage: new Map([["wradar-tracker", JSON.stringify({ [keyOf(7)]: snap })]]), at: "#mine" });
  assert.ok(rowHtml(page, 7).startsWith(' class="mrow adzrow">'));
  assert.match(rowHtml(page, 7), /<a class="adz" href="https:\/\/www\.adzuna\.ca"/);
  page.go(board.hashFor("mine", keyOf(7)));
  assert.match(page.$("#detail").innerHTML, /<a class="adz" href="https:\/\/www\.adzuna\.ca"/);
  assert.match(page.$("#detail").innerHTML, /<span class="onwide">Apply on Adzuna<\/span>/);
});

test("an Adzuna job carries the word Adzuna, linked to its site for the job's country, beside the row's button and atop its detail, and applies on Adzuna", () => {
  const jobs = [row(0, { source: "Adzuna", url: ad("com", 0), where: ["US"] }), row(1, { source: "Adzuna", url: ad("ca", 1), where: ["Canada"] }),
    row(2, { source: "Adzuna", url: ad("com", 2), where: ["Remote", "US", "Canada"] }), row(3)];
  const page = withResume(openPage({ data: pageData({ jobs }) }));
  page.run("state.sort = 'new'; renderBoard()");
  const badge = site => `<a class="adz" href="https://www.adzuna.${site}" target="_blank" rel="noopener"`;
  const label = '>Jobs by Adzuna<span class="sr"> (opens in a new tab)</span></a>';
  assert.ok(rowHtml(page, 0).startsWith(' class="jcard adzrow">'));
  assert.ok(rowHtml(page, 0).endsWith(`${badge("com")} tabindex="-1"${label}</div></li>`));  // a link of its own in the card's foot, out of the list's one Tab stop
  assert.ok(rowHtml(page, 1).includes(`${badge("ca")} tabindex="-1"${label}`));
  assert.ok(rowHtml(page, 2).includes(badge("com")));
  assert.doesNotMatch(rowHtml(page, 3), /adz/i);
  page.go(board.hashFor("jobs", page.run("rows[1].key")));
  assert.match(page.$("#detail").innerHTML, new RegExp(`<p class="dco"><span class="tile" aria-hidden="true">C</span><span><b>Co1</b> <span class="jwhen[^"]*">(<span class="sr">New, </span>)?[^<]*</span></span><span id="jp-mark"></span>${badge("ca")}${label.replace(/[()]/g, "\\$&")}</p>`));
  assert.match(page.$("#detail").innerHTML, /<span class="onwide">Apply on Adzuna<\/span>/);  // its link is an Adzuna redirect
  assert.doesNotMatch(page.$("#detail").innerHTML, /Apply on company site/);
  assert.match(page.$("#detail").innerHTML, /<span class="badge"><b>Adzuna<\/b><span>Job board<\/span><\/span>/);  // text: the badge above is the link
  page.go(board.hashFor("jobs", page.run("rows[3].key")));
  assert.doesNotMatch(page.$("#detail").innerHTML, /adzuna/i);
  assert.match(page.$("#detail").innerHTML, /<span class="onwide">Apply on company site<\/span>/);
  page.go("#resume");
  assert.match(page.$("#mybest").innerHTML, new RegExp(`</button>${badge("ca")}>`));
  assert.match(read("docs/app.css"), /\.adz \{[^}]*min-width: 116px; min-height: 23px;/);
});
