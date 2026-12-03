"use strict";
// The list as cards on the stub DOM (tests/page-stub.js): what a card shows, its keyboard model, the filters column.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { read, row, pageData, openPage, withResume } = require("./page-stub.js");

const cardOf = (page, i) => page.$("#list").innerHTML.split("<li").find(li => li.includes(`>Backend Engineer ${i}<`));
const keyOf = i => `co${i}|backend engineer ${i}`;
const fire = (page, sel, n) => page.$("#list").fire("click", { target: { closest: s => (s === sel ? { dataset: { n: String(n) } } : null) } });
const arrow = (page, key) => page.$("#list").fire("keydown", { key, target: { closest: () => true } });
const src = (name, kind) => ({ name, kind, url: name, ok: true, seen: 1, kept: 1 });

test("a card shows the tile, company, age, match and tier, linked title, facts, summary and source badge", () => {
  const page = withResume(openPage({ data: pageData({ jobs: [row(0, { summary: "Builds the payments ledger." })] }) }));
  const html = cardOf(page, 0);
  assert.match(html, /^ class="jcard"><div class="jtop"><span class="tile" aria-hidden="true">C<\/span><span class="jco"><b>Co0<\/b> <span class="jwhen fresh"><span class="sr">New, <\/span>Posted yesterday, \d{1,2}:\d\d\s[AP]M<\/span><\/span>/);
  assert.match(html, /<span class="match (hot|warm|cool)"><b>\d+<\/b> (Hot|Warm|Cool)<\/span>/);
  assert.match(html, /<h3 class="jt"><a class="jlink" href="#jobs\/co0%7Cbackend%20engineer%200" data-n="0" aria-current="false" tabindex="0" aria-label="Backend Engineer 0 at Co0, match \d+[^"]*">Backend Engineer 0<\/a><\/h3>/);
  assert.match(html, /<p class="jfacts"><b>\$100k–150k<\/b><span>Remote<\/span><span>US<\/span><span>Mid<\/span><\/p>/);
  assert.match(html, /<p class="jsum">Builds the payments ledger\.<\/p>/);
  assert.match(html, /<div class="jfoot"><span class="badge"><b>Greenhouse<\/b><span>Company's own board<\/span><\/span><\/div>/);
});

test("a card with no summary says so", () => {
  const page = openPage({ data: pageData() });
  assert.match(cardOf(page, 0), /<p class="jsum none">This listing has no summary\. Open the posting to read it\.<\/p>/);
});

test("They ask for shows the years, then at most 6 must-haves and +N more; with no must-haves it reads Skills mentioned", () => {
  const eight = ["Go", "SQL", "AWS", "Kafka", "Docker", "Kubernetes", "Terraform", "Python"];
  const page = openPage({ data: pageData({ jobs: [row(0, { must: eight, skills: eight, years_required: 5 }), row(1, { must: [], skills: ["Go", "SQL"], years_required: null })] }) });
  const first = cardOf(page, 0), second = cardOf(page, 1);
  assert.match(first, /<div class="asks"><span class="asklabel">They ask for<\/span><span class="chip fact">5\+ years<\/span><span class="chip">Go<\/span>/);
  assert.equal(first.match(/<span class="chip">/g).length, 6);
  assert.match(first, /<span class="chip">Kubernetes<\/span><span class="more">\+2 more<\/span><\/div>/);
  assert.match(second, /<div class="asks"><span class="asklabel">Skills mentioned<\/span><span class="chip">Go<\/span><span class="chip">SQL<\/span><\/div>/);
});

test("with a resume chips say on or not on it, in words too; without one they're plain", () => {
  const page = withResume(openPage({ data: pageData({ jobs: [row(0)] }) }));
  const on = page.run("me.skills[0]"), off = page.run("ALL_SKILLS.find(k => !me.skills.includes(k))");
  page.run(`D.all[0].must = D.all[0].skills = ${JSON.stringify([on, off])}; refresh()`);
  const html = cardOf(page, 0);
  assert.ok(html.includes(`<span class="chip have">${on}<svg class="ck"`), html);
  assert.ok(html.includes(`<span class="sr">, on your resume</span></span><span class="chip miss">${off}<span class="sr">, not on your resume</span></span>`), html);
  page.run("me = null; refresh()");
  assert.ok(cardOf(page, 0).includes(`<span class="chip">${on}</span><span class="chip">${off}</span>`));
});

test("the title link is the card's one Tab stop, the Save icon stays out of the Tab order, and arrow keys move focus without opening", () => {
  const page = openPage({ data: pageData() });
  const html = page.$("#list").innerHTML;
  assert.equal(html.match(/class="jlink"[^>]*tabindex="0"/g).length, 1);
  assert.doesNotMatch(html, /class="jsave"[^>]*tabindex="0"/);
  assert.match(html, /<button type="button" class="jsave" data-n="0" tabindex="-1" aria-pressed="false" aria-label="Save Backend Engineer 0 at Co0">/);
  arrow(page, "ArrowDown");  // focus starts on the first card, the Tab stop, so the first press moves to the second
  arrow(page, "ArrowDown");
  assert.equal(page.hash(), "#jobs");
  assert.ok(!page.$("#board").classList.contains("showing"));
  assert.equal(page.run("nav.jobs.sel"), page.run("rows[2].key"));
  arrow(page, "ArrowUp");
  assert.equal(page.run("nav.jobs.sel"), page.run("rows[1].key"));
  assert.equal(page.doc.activeElement, page.$("#list .jlink[aria-current=true]"));
});

test("a click or Enter on a title marks the job Clicked and opens its page", () => {
  const page = openPage({ data: pageData() });
  fire(page, ".jlink", 2);
  const key = page.run("rows[2].key");
  assert.equal(page.hash(), `#jobs/${encodeURIComponent(key)}`);
  assert.ok(page.$("#board").classList.contains("showing"));
  assert.deepEqual(Object.keys(JSON.parse(page.storage.get("wradar-clicked"))), [key]);
});

test("the Save icon saves the job and the card shows Saved", () => {
  const page = openPage({ data: pageData() });
  fire(page, ".jsave", 0);
  const key = page.run("rows[0].key");
  assert.equal(JSON.parse(page.storage.get("wradar-tracker"))[key].s, "saved");
  assert.match(cardOf(page, 0), /<span class="tag saved">Saved<\/span>/);
  assert.match(cardOf(page, 0), /class="jsave" data-n="0" tabindex="-1" aria-pressed="true"/);
  assert.equal(page.hash(), "#jobs");  // saving doesn't open the job
});

test("the source badge reads Company's own board, Company's own site for Amazon Jobs, or Job board", () => {
  const page = openPage({ data: pageData({ sources: [src("Co", "Greenhouse"), src("Himalayas", "Job boards"), src("Amazon Jobs", "Job boards")],
    jobs: [row(0), row(1, { source: "Himalayas" }), row(2, { source: "Amazon Jobs" })] }) });
  assert.match(cardOf(page, 0), /<span class="badge"><b>Greenhouse<\/b><span>Company's own board<\/span><\/span>/);
  assert.match(cardOf(page, 1), /<span class="badge"><b>Himalayas<\/b><span>Job board<\/span><\/span>/);
  assert.match(cardOf(page, 2), /<span class="badge"><b>Amazon Jobs<\/b><span>Company's own site<\/span><\/span>/);
});

test("a card says when applying needs an account, or when its link opens a job board first", () => {
  const page = openPage({ data: pageData({ sources: [src("Co", "Greenhouse"), src("Himalayas", "Job boards"), src("Amazon Jobs", "Job boards"), src("NVIDIA", "Workday")],
    jobs: [row(0), row(1, { source: "Himalayas" }), row(2, { source: "Amazon Jobs", company: "Amazon" }), row(3, { source: "Workday" })] }) });
  assert.doesNotMatch(cardOf(page, 0), /jnote/);
  assert.match(cardOf(page, 1), /<\/span><\/span><span class="jnote">Opens on Himalayas first<\/span><\/div>/);  // after the badge
  assert.match(cardOf(page, 2), /<span class="jnote">Needs an account to apply<\/span>/);
  assert.match(cardOf(page, 3), /<span class="jnote">Needs an account to apply<\/span>/);
});

test("the filters sit in one column in the spec's order, and every control keeps its id", () => {
  const html = read("docs/index.html"), at = id => html.indexOf(`id="${id}"`);
  const order = ["q", "ages", "types", "where", "role", "level", "work", "pay", "src", "mode", "techq", "min", "reset"];
  order.slice(1).forEach((id, i) => assert.ok(at(order[i]) >= 0 && at(order[i]) < at(id), `${order[i]} before ${id}`));
  assert.match(html, /Pay at least/);
  assert.ok(at("filters") < at("ranked") && at("ranked") < at("board"), "the filters column comes before the cards");
});

test("Filters (n) counts every active filter", () => {
  const page = openPage({ data: pageData() });
  page.run("state.where = 'US'; state.level = 'Mid'; state.pay = 100000; renderBoard()");
  assert.equal(page.$("#nfilters").textContent, "(3)");
});

test("the Ranked for line names the resume's label and links to Your resume, only with a resume", () => {
  const page = openPage({ data: pageData() });
  assert.equal(page.$("#ranked").hidden, true);
  withResume(page);
  page.go("#jobs");
  assert.equal(page.$("#ranked").hidden, false);
  assert.equal(page.$("#ranked").innerHTML, 'Ranked for your <b>pasted resume</b>. <a href="#resume">Change</a>');
  page.go("#mine");
  assert.equal(page.$("#ranked").hidden, true);
});

test("below 1000 px Filters opens the sheet, and Escape closes it with focus back on the button", () => {
  const page = openPage({ data: pageData() });
  page.$("#toast").hidden = true;  // as the page starts; the stub's elements start shown
  page.$("#filtersbtn").fire("click");
  assert.ok(page.$("#filters").classList.contains("open"));
  page.fireDoc("keydown", { key: "Escape" });
  assert.ok(!page.$("#filters").classList.contains("open"));
  assert.equal(page.doc.activeElement, page.$("#filtersbtn"));
  assert.match(read("docs/index.html"), /<div class="fmore" id="fmore" role="group" aria-label="Filters">/);  // no hidden: [hidden] is !important, and the column must show
});

// ---- Applications rows ----
const snap = (i, s, at, more = {}) => ({ s, at, title: `Backend Engineer ${i}`, company: `Co${i}`, url: "https://acme.test/1", where: ["US"], ...more });
const tracked = t => ({ at: "#mine", data: pageData(), storage: new Map([["wradar-tracker", JSON.stringify(t)]]) });

test("an Applications row shows the dated mark, the title linked to its job page, company, place and pay, and the match", () => {
  const page = withResume(openPage(tracked({ [keyOf(0)]: snap(0, "applied", "2026-11-26T15:00:00Z"), [keyOf(1)]: snap(1, "saved", "2026-11-27T15:00:00Z") })));
  page.go("#mine");
  const first = cardOf(page, 0);
  assert.match(first, /^ class="mrow"><span class="tag applied">Applied Nov 26<\/span><div class="mwhat"><a class="jlink" href="#mine\/co0%7Cbackend%20engineer%200" data-n="\d+" aria-current="(true|false)" tabindex="(0|-1)">Backend Engineer 0<\/a><p>Co0, US, \$100k–150k, posted yesterday, \d{1,2}:\d\d\s[AP]M<\/p><\/div><span class="match (hot|warm|cool)"><b>\d+<\/b> (Hot|Warm|Cool)<\/span><\/li>/);
  assert.match(cardOf(page, 1), /<span class="tag saved">Saved Nov 27<\/span>/);
});

test("only a hidden job has Show again, and it brings back the mark it had", () => {
  const before = snap(2, "applied", "2026-11-20T15:00:00Z");
  const page = openPage(tracked({ [keyOf(0)]: snap(0, "saved", "2026-11-27T15:00:00Z"), [keyOf(2)]: snap(2, "hidden", "2026-11-25T15:00:00Z", { was: before }) }));
  assert.doesNotMatch(cardOf(page, 0), /Show again/);
  page.run("mineSeg = 'hidden'; renderBoard()");
  assert.match(cardOf(page, 2), /<span class="tag hidden">Hidden Nov 25<\/span>[^]*<button type="button" class="btn line mshow" data-n="0" tabindex="-1">Show again<\/button>/);
  fire(page, ".mshow", 0);
  assert.equal(JSON.parse(page.storage.get("wradar-tracker"))[keyOf(2)].s, "applied");
});

test("an Applications row has no Change button, and a delisted job shows its snapshot company and place and says it left the feed", () => {
  const page = openPage(tracked({ "goneco|gone job": { s: "saved", at: "2026-11-27T15:00:00Z", title: "Gone Job", company: "GoneCo", url: "https://gone.test/1", where: ["Canada"] } }));
  const html = page.$("#list").innerHTML;
  assert.match(html, /<a class="jlink" href="#mine\/goneco%7Cgone%20job"[^>]*>Gone Job<\/a><p>GoneCo, Canada, No longer listed<\/p>/);
  assert.doesNotMatch(html, /Change/);
});

// ---- The look ----
test("the mark colors keep text at 4.5:1 or better", () => {
  const css = read("docs/app.css"), token = name => css.match(new RegExp(`--${name}: (#[0-9A-Fa-f]{6})`))[1];
  const lum = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  for (const [ink, bg] of [["have-ink", "have-bg"], ["miss-ink", "pane"], ["fact-ink", "fact-bg"]])
    assert.ok(ratio(token(ink), token(bg)) >= 4.5, `${ink} on ${bg}: ${ratio(token(ink), token(bg)).toFixed(2)}`);
  assert.doesNotMatch(read("docs/cards.css"), /#075E40|#9A3A0B|#5F3E00/i);  // the marks read the tokens
});

test("Your best matches shows a tile and the match with its tier", () => {
  const page = withResume(openPage({ data: pageData() }));
  page.go("#resume");
  assert.match(page.$("#mybest").innerHTML, /<button type="button" data-i="\d+"><span class="tile" aria-hidden="true">C<\/span><span class="jtext">[^]*<\/span><span class="match (hot|warm|cool)"><b>\d+<\/b> (Hot|Warm|Cool)<\/span><\/button>/);
});

test("an applied card offers no Save icon, so one click can't turn Applied into Saved", () => {
  const page = openPage({ data: pageData() });
  page.run("setMark(rows[0], 'applied')");
  assert.doesNotMatch(cardOf(page, 0), /class="jsave"/);
  assert.match(cardOf(page, 1), /class="jsave"/);
});

test("long unbroken text wraps instead of pushing the page sideways", () => {
  const css = read("docs/cards.css");
  assert.match(css, /\.lines, \.sum, \.jsum, \.jp-full \{ overflow-wrap: anywhere; \}/);
});
