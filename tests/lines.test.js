"use strict";
// Marking one requirement line (docs/lines.js): skills on or not on the resume, years and degrees, escaped.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { compileSkills, findMarks, markLine } = require("../docs/lines.js");

const KW = { Python: ["Python"], R: ["=R"], SQL: ["SQL"], "A/B Testing": ["A/B testing", "online experiments"], "C#": ["C#"],
  "Machine Learning": ["machine learning"], Learning: ["learning"], "MS Office": ["MS Office"], Go: ["=Go", "golang"] };
const M = compileSkills(KW, "g"), ALL = Object.keys(KW);
const mark = (text, have = null, names = ALL) => markLine(text, { matchers: M, names, have });

test("a skill on the resume is green with a check and words, one not on it is dashed, and with no resume it is plain", () => {
  const html = mark("Expert SQL and Python or R.", new Set(["SQL", "Python"]));
  assert.match(html, /<b class="k have">SQL<svg class="ck" aria-hidden="true"[^>]*>.*?<\/svg><span class="sr"> \(on your resume\)<\/span><\/b>/);
  assert.match(html, /<b class="k miss">R<span class="sr"> \(not on your resume\)<\/span><\/b>/);
  assert.equal(mark("Expert SQL."), 'Expert <b class="k">SQL</b>.');
});

test("an alias is marked under its skill's name", () => {
  assert.match(mark("Run online experiments.", new Set(["A/B Testing"])), /<b class="k have">online experiments<svg[^]*?<span class="sr"> \(A\/B Testing, on your resume\)<\/span><\/b>/);
  assert.equal(mark("Run online experiments."), 'Run <b class="k">online experiments<span class="sr"> (A/B Testing)</span></b>.');
});

test("only the posting's own skills are marked", () => {
  assert.equal(mark("Python and Go.", null, ["Python"]), '<b class="k">Python</b> and Go.');
});

test("years and degrees are marked as facts, an age is not", () => {
  for (const t of ["3+ years", "5-7 years", "8 or more years", "BA/BS", "Bachelor's", "MBA", "PhD", "JD", "MD", "associate degree"])
    assert.ok(mark(`Has ${t} here.`, null, []).includes(`<b class="k fact">${t.replace("'", "&#39;")}</b>`), t);  // escaped like all text
  assert.equal(mark("An MS or PhD.", null, []), 'An <b class="k fact">MS</b> or <b class="k fact">PhD</b>.');
  assert.doesNotMatch(mark("Must be at least 18 years of age.", null, []), /k fact/);
});

test("where marks overlap the longer wins", () => {
  assert.equal(findMarks("Expert in machine learning and MS Office.", M, ALL).map(m => m.name).join(","), "Machine Learning,MS Office");
});

test("escapes text and never nests marks", () => {
  const html = mark('Use <script> & "C#" with <5 years in R&D.', null, ["C#"]);  // R left out: "R" in "R&D" isn't the language
  assert.equal(html, 'Use &lt;script&gt; &amp; &quot;<b class="k">C#</b>&quot; with &lt;<b class="k fact">5 years</b> in R&amp;D.');
});

test("the same matchers can be asked again: a global regex's lastIndex never leaks between lines", () => {
  assert.equal(mark("SQL."), '<b class="k">SQL</b>.');
  assert.equal(mark("SQL."), '<b class="k">SQL</b>.');
});
