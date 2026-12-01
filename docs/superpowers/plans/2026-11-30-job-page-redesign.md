# Job Page Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cards on the list, a job page of its own, and each posting's summary and requirement lines with the asks marked, for every field, without slowing the first load.

**Architecture:** The scan gains a rule-picked `summary` per row and the posting's must and nice lines. Summaries ride in `jobs.js` and `older.js`; the lines go to 128 shard files, `docs/text/<tx>.js`, which `load_previous()` reads back next scan. The browser loads a shard by script tag when a job opens. `docs/lines.js` marks a line, `docs/jobpage.js` renders the job page (moved out of `board.js`), and `board.js` renders cards and Applications rows.

**Tech Stack:** Python 3 standard library and `unittest`. Plain browser JS (classic scripts, no build). `node:test` with the stub DOM in `tests/page-stub.js`. CSS.

**Spec:** `docs/superpowers/specs/2026-11-27-job-page-redesign-design.md`. Mockup: https://claude.ai/artifact/R8SEVUiBn5r7WG363UGezQ

## Global Constraints

- No AI at runtime, no build step, Python standard library only.
- Every file stays under 500 lines. Today `app.js` is 474, `app.css` 420, `board.js` 408 and `rules.py` 396.
- `keywords.json` stays valid in both Python and JS. The new JS-only regexes (years, degree) live in `lines.js`.
- The page works from `file://`, so shards load by `<script>` tag, never `fetch`.
- The storage shapes don't change: `wradar-resume`, `wradar-tracker`, `wradar-clicked`, `wradar-filters`.
- Generated data is never committed by hand: `docs/jobs.js`, `docs/older.js`, `docs/scan.json` and `docs/text/`. After a local scan, restore it:
  1. `git checkout docs/jobs.js docs/older.js docs/scan.json`
  2. `rm -rf docs/text`
- The scripts share one global scope:
  - Every new top-level name must be unique across `docs/*.js`. Check with `grep -n "^\(const\|let\|function\) NAME\b" docs/*.js`.
  - No top-level name may be a window property (`top`, `name`, `location`, `status`…).
- Wording:
  - Never "you lack".
  - No scores, caps or weights in fit text.
  - The match is a plain number, never "%".
- Adzuna: every Adzuna job keeps two things, keyed on `fromAdzuna(j)`:
  - the "Jobs by Adzuna" link: at least 116 × 23 px, to adzuna.com or adzuna.ca by country;
  - the "Apply on Adzuna" button.
- Look:
  - Light only.
  - Marks:
    - on your resume: `#E2F4EB` background, `#075E40` text;
    - not on your resume: `#D98B5F` dashed underline, `#9A3A0B` text;
    - years and degree: `#FCF1D2` background, `#5F3E00` text.
  - All text is 4.5:1 or better.
- Keyboard: each list keeps one Tab stop, arrow keys move between items, Enter opens.
- Size budget:
  - `jobs.js` grows by 0.8 MB gzip or less;
  - the largest shard is 60 KB gzip or less.
- Commits:
  - authored by Sudharsan or Claude;
  - the message ends with `Co-Authored-By: claude-flow <ruv@ruv.net>`.
- Test commands:
  - `python3 -m unittest -q`
  - `node --test tests/*.test.js` (keep the glob)

## Review Focus

1. **A cold link to an older job** (`#older/<key>` before older.js and its shard arrive).
   - Expected: "Loading this job…", then the job, then its lines. Focus stays on the title, and the job is announced once.
   - Pinned in Task 5: `a cold link waits for older.js, then for its shard, and keeps focus on the title`.
2. **Data from before this change:** no `summary`, no `tx`, no `docs/text/`.
   - Expected: cards show the no-summary text, and the job page shows the couldn't-read text. Nothing throws.
   - Pinned in Task 3 (`load_previous` with no text folder) and Task 5 (row without `tx`).
3. **A line holding markup-like text:** `<5 years`, `R&D`, `"C#"`.
   - Expected: escaped text, marks that never nest, no stray tags.
   - Pinned in Task 4: `escapes text and never nests marks`.
4. **A shard that loads without the job's key.**
   - Expected: the couldn't-read text, not "Loading…" forever.
   - Pinned in Task 5: `a failed shard, a row without tx, or a key missing from its shard`.
5. **Back after Previous / Next has crossed a page.**
   - Expected: the list on that job's page, with focus on its card.
   - Pinned in Task 5: `Previous and Next step across pages, and Back lands on that job's page and card`.

## Rulings made while planning (spec silent or loose)

1. **Adzuna summaries:** the snippet goes through the same 220-character `fit()`. The spec says "used as it is" and also "at most 220 characters".
2. **Which skills are marked:** only those in the row's `skills[]`. The scan already blanks the employer's own name there, so a Datadog posting doesn't mark "Datadog", and the marks agree with the chips.
3. **"MS or PhD"** is two marks, "MS" and "PhD". "BA/BS" is one.
4. **Phone order:** "Skills in this posting" and "Read the full posting" go last, after Where it came from. The spec's phone list doesn't place them.
5. **The legend's resume entries** (on your resume / not on your resume) show only with a resume.
6. **"Read the full posting on …"** names the link's host, such as `job-boards.greenhouse.io`.
7. **Arrow keys on the list** move focus and the highlight only. Enter or a click opens the job.
8. **Mouse-only buttons:** the card's Save icon and Applications' Show again stay out of the Tab order. The job page's Save and Hide do the same for keyboard users.
9. **Dated marks:** Applications shows every mark dated ("Saved Nov 27", "Hidden Nov 25"). Elsewhere marks read as today.
10. **The six-chip cap** counts skill chips only. The years chip is extra.

---

### Task 1: Summary of a posting

**Files:**
- Modify: `extract.py`. Add after `split_sections()`:
  - constants `SUMMARY_MAX = 220`, `LINE_MAX = 240` and `ROLE_H`;
  - functions `cut()`, `fit()` and `summary()`.
- Modify: `rules.py:373-396`. `evaluate()` adds `summary=job.get("summary") or summary(body, title, sec)`.
- Modify: `sources.py:284-294`. `adzuna_job()` adds `summary=fit(text(j.get("description", "")))`.
- Test: `test_fetch_jobs.py`, new class `Summary`, and `test_sources.py` class `Adzuna`.
- Fixtures: `tests/fixtures/postings/{twitch,robinhood,checkr,zocdoc,affirm}.txt`. These are the `rich_text()` of the five captured Greenhouse postings, committed with this plan.

**Interfaces:**
- Produces `extract.cut(s: str, cap: int) -> str`.
  - Returns `s` when it fits in `cap`.
  - Otherwise cuts at the last space before `cap - 1`, strips trailing `,;:`, and adds `…`. The result is at most `cap` characters.
- Produces `extract.fit(s: str, cap: int = SUMMARY_MAX) -> str | None`.
  - Returns `None` for blank text.
  - Takes whole sentences, split on `(?<=[.!?])\s+(?=[A-Z])`, while they fit.
  - If the first sentence alone is too long, returns `cut(first, cap)`.
- Produces `extract.summary(body: str, title: str, sec: dict) -> str | None`.
- Produces the row field `summary: str | None`.

- [ ] **Step 1: Write the failing tests** in `test_fetch_jobs.py`

```python
POSTINGS = Path(__file__).parent / "tests" / "fixtures" / "postings"
TITLES = {"twitch": "Data Scientist, Discovery & Recommendations", "robinhood": "Crypto Compliance Lead, DeFi",
          "checkr": "Customer Success Implementation Manager", "zocdoc": "Principal Brand Marketing Manager, B2B",
          "affirm": "Senior Software Engineer, Backend (Trust Infra)"}


class Summary(unittest.TestCase):
    def pick(self, name):
        body = (POSTINGS / f"{name}.txt").read_text()
        return x.summary(body, TITLES[name], x.split_sections(body))

    def test_the_five_captured_postings(self):
        self.assertEqual(self.pick("twitch"), "We're looking for a data scientist with strong statistics and modeling skills to be the science partner for the machine learning and recommendation systems behind Twitch's discovery products.")
        self.assertEqual(self.pick("robinhood"), "As the Crypto Compliance Lead, Product, you will help shape how Robinhood approaches compliance for emerging DeFi products, including some that haven't been announced yet.")
        self.assertEqual(self.pick("checkr"), "As a Customer Success Implementation Manager reporting to the Director of Implementations, you will drive successful deployments for Checkr's most important customers and partners.")
        self.assertEqual(self.pick("zocdoc"), "Zocdoc's Principal Brand Marketing Manager for Provider is the steward of the Zocdoc brand for provider and business audiences.")
        self.assertEqual(self.pick("affirm"), "The Trust Infra team elevates the security posture of our infrastructure and services by embedding security in everything from provisioning to deployment, improving developer experience through automation, and building…")

    def test_fit_takes_whole_sentences_and_cuts_one_too_long_at_a_word(self):
        self.assertEqual(x.fit("One short sentence. Another one."), "One short sentence. Another one.")
        self.assertEqual(x.fit("A" * 50 + ". " + "B" * 200 + "."), "A" * 50 + ".")
        long = x.fit("word " * 60)
        self.assertTrue(long.endswith("word…") and len(long) <= 220)
        self.assertIsNone(x.fit("  "))
        self.assertEqual(x.cut("short", 240), "short")
        self.assertEqual(len(x.cut("word " * 80, 240)), 240 - 1)

    def test_headings_requirements_boilerplate_and_pay_are_never_picked(self):
        body = "\n".join(["About the role", "Minimum qualifications",
                          "You have 5+ years building data pipelines for a large consumer product and shipping them.",
                          "Equal opportunity employer: we welcome applicants from every background and walk of life.",
                          "The base salary range for this role is $150,000 to $200,000 per year, plus equity and benefits."])
        self.assertIsNone(x.summary(body, "Data Engineer", x.split_sections(body)))

    def test_title_words_and_role_phrasing_beat_mission_text_and_ties_go_to_the_first(self):
        body = "\n".join(["At Acme, our mission is to make payments honest and simple for every family in America.",
                          "The Ledger team builds the systems that move money between our partners and our customers.",
                          "About the role",
                          "You will design and run the services that keep balances correct across every product we offer."])
        self.assertEqual(x.summary(body, "Senior Engineer, Ledger", x.split_sections(body)),
                         "The Ledger team builds the systems that move money between our partners and our customers.")
```

Add to `test_sources.py` `class Adzuna`: `test_the_snippet_is_the_summary_cut_to_220`.
- `sources.adzuna_job(ad, "us", "USD", "contract")["summary"]` equals `x.fit(snippet)` for a 300-character snippet.
- It ends with `…`.

Add to `test_fetch_jobs.py`: `test_a_source_summary_wins`, asserting `rules.evaluate(job(summary="Given."), R, CUTOFF)["summary"] == "Given."`.

- [ ] **Step 2: Run the tests and watch them fail**

Run: `python3 -m unittest test_fetch_jobs.Summary test_sources.Adzuna -v`
Expected: FAIL with `AttributeError: module 'extract' has no attribute 'summary'`.

- [ ] **Step 3: Implement `cut`, `fit` and `summary` in `extract.py`**

The rule is fixed by the spec. Candidates are the lines of `sec["other"]` (whole lines outside the must, soft and nice sections) that are:
- 60 characters or longer;
- not headings (`heading(line)[0] is None`);
- not boilerplate (`not END.search(line)`);
- not pay lines (`salary(line, ["US"]) is None`).

Score each candidate:
- **+3** if it names the title, or one of the title's segments split on `,`, `-`, `–`, `|`, `/` or brackets. Match case-insensitively, segments of 4 or more characters only.
- **+2** if it starts with `As a`, `As an` or `As the`, or contains `you will` or `you'll`.
- **+1** if the last heading above it in `body` matches `ROLE_H`. That regex covers: about the role, the role, the opportunity, your role, role overview, position summary, job summary, your impact.
- **−2** if it is mission text, such as `\bour mission\b` or `^At [A-Z][\w&.' -]*, we\b`.

Pick the highest score; a tie goes to the first. Return `fit(best)`, or `None` with no candidates.

`rules.py` can't be imported here: it imports `extract`.

Tune only the heading list and regexes until the five postings pass. Write down every tuning choice as a comment beside the regex.

- [ ] **Step 4: Wire it in**
  1. `rules.evaluate()` gains `summary=job.get("summary") or summary(body, title, sec)`.
  2. `sources.adzuna_job()` gains `summary=fit(text(j.get("description", "")))`.
  3. Import `fit` beside `structured_pay`.

- [ ] **Step 5: Run the whole Python suite**

Run: `python3 -m unittest -q`
Expected: `OK`. `extract.py` stays under 500 lines (`wc -l extract.py`).

- [ ] **Step 6: Commit**

```bash
git add extract.py rules.py sources.py test_fetch_jobs.py test_sources.py
git commit -m "Pick a summary of each posting from its own lines"
```

---

### Task 2: Requirement lines

**Files:**
- Modify: `extract.py`: add `req_lines(sec)` after `summary()`.
- Modify: `rules.py` `evaluate()`: add `lines=req_lines(sec)`.
- Test: `test_fetch_jobs.py`, new class `Lines`.

**Interfaces:**
- Consumes `cut()` and `LINE_MAX` from Task 1.
- Produces `extract.req_lines(sec: dict) -> dict | None`, returning `{"m": [≤ 8 str], "n": [≤ 5 str]}`, or `None` when both lists are empty.
  - `m` comes from `sec["must"]`.
  - `n` is `sec["soft"]` then `sec["nice"]`.
  - It drops these lines:
    - headings: `heading(line)[0]` is not None;
    - sub-headings: lines ending in `:` or `…`;
    - lines under 15 characters.
  - It then applies `cut(line, LINE_MAX)`.
- Produces the in-memory row field `lines`. Task 3 moves it out of the written rows.

- [ ] **Step 1: Write the failing tests**

```python
class Lines(unittest.TestCase):
    def test_twitch_and_checkr_lose_their_headings(self):
        def lines(name):
            body = (POSTINGS / f"{name}.txt").read_text()
            return x.req_lines(x.split_sections(body))
        tw, ck = lines("twitch"), lines("checkr")
        self.assertTrue(tw["m"][0].startswith("A BA/BS in Statistics"))  # "You Have:" is gone
        self.assertEqual(tw["m"][-1], "A track record of using data and models to influence product decisions and leadership.")
        self.assertEqual((len(tw["m"]), len(tw["n"]), tw["n"][0]), (5, 5, "An MS or PhD in a quantitative field."))  # "Bonus Points" gone, 7 capped at 5
        self.assertTrue(ck["m"][0].startswith("3+ years of project management experience"))  # "What you bring" is gone
        self.assertEqual(ck["n"], [])

    def test_headings_sub_headings_and_short_lines_are_dropped(self):
        sec = dict(must=["What We Look For", "You'll be successful in this role if you have…", "SQL",
                         "5+ years of experience with SQL and Python in production.", "Requirements:"],
                   soft=["Experience with dbt is a plus."], nice=["Nice to have", "Familiarity with Looker or Tableau dashboards."], other=[])
        self.assertEqual(x.req_lines(sec), {"m": ["5+ years of experience with SQL and Python in production."],
                                            "n": ["Experience with dbt is a plus.", "Familiarity with Looker or Tableau dashboards."]})

    def test_caps_8_must_5_nice_and_240_characters(self):
        long = "Experience shipping " + "very " * 70 + "large systems."
        got = x.req_lines(dict(must=[long] * 10, soft=[], nice=[long] * 9, other=[]))
        self.assertEqual((len(got["m"]), len(got["n"])), (8, 5))
        self.assertTrue(all(len(l) <= 240 and l.endswith("…") for l in got["m"] + got["n"]))

    def test_no_lines_is_none(self):
        self.assertIsNone(x.req_lines(dict(must=["Requirements"], soft=[], nice=[], other=["Anything."])))
```

- [ ] **Step 2: Run them and watch them fail**

Run: `python3 -m unittest test_fetch_jobs.Lines -v`
Expected: FAIL with `AttributeError: ... 'req_lines'`.

- [ ] **Step 3: Implement `req_lines(sec)` and add `lines=req_lines(sec)` to `evaluate()`**

- [ ] **Step 4: Run the whole Python suite**

Run: `python3 -m unittest -q`
Expected: `OK`.

- [ ] **Step 5: Commit**

```bash
git add extract.py rules.py test_fetch_jobs.py
git commit -m "Keep each posting's must and nice lines, without their headings"
```

---

### Task 3: Shards and carry-over

**Files:**
- Modify: `scan_state.py`:
  - add `SHARDS = 128`, `TEXT = "wtext("`, `shard_of()` and `read_shards()`;
  - `load_previous()` attaches `lines`;
  - `NEWER` gains `summary=None, lines=None`.
- Modify: `fetch_jobs.py`: `write_shards()`, and `main()` writes rows with `tx` and without `lines`.
- Modify: `.github/workflows/fetch-jobs.yml`: commit `docs/text/`.
- Modify: `CLAUDE.md`: the data contract and the restore step.
- Test: `test_scan_state.py` and `test_fetch_jobs.py` `Main`.

**Interfaces:**
- Consumes the row field `lines` from Task 2.
- Produces `scan_state.shard_of(j: dict) -> int`, which is `zlib.crc32(job_key(j).encode()) % SHARDS`.
- Produces `scan_state.read_shards(folder: Path) -> dict[str, dict]`, merging every `*.js` in the folder.
  - A missing folder or an unreadable file gives `{}` for that part.
  - Parse with `json.loads(s[s.index(",") + 1 : s.rindex(")")])`.
- Produces `load_previous(path)`:
  - each row gets `lines = read_shards(path.with_name("text")).get(job_key(row))`, or `None`;
  - the folder is read once per call.
- Produces `fetch_jobs.write_shards(jobs: list, folder: Path) -> None`:
  - writes one `wtext(<n>,<json>);\n` file per shard that holds at least one row with lines;
  - shard dicts are keyed by `job_key()`, values `{"m": [...], "n": [...]}`;
  - deletes every other `*.js` in the folder;
  - writes with `errors="replace"` like `write_js`.
- Produces the written row fields `tx: int` and `summary`. Written rows have no `lines` key.

- [ ] **Step 1: Write the failing tests**

In `test_scan_state.py`:

```python
class Shards(unittest.TestCase):
    def test_shard_of_is_crc32_of_the_job_key(self):
        self.assertEqual(s.shard_of(row(company="Acme ", title="SWE")), zlib.crc32(b"acme|swe") % s.SHARDS)

    def test_load_previous_reads_lines_back_and_copes_with_no_folder(self):
        with tempfile.TemporaryDirectory() as d:
            out = Path(d) / "jobs.js"
            out.write_text(s.PREFIX + json.dumps({"jobs": [row(title="A"), row(title="B")]}) + ";\n")
            self.assertEqual([j["lines"] for j in s.load_previous(out)["jobs"]], [None, None])
            (Path(d) / "text").mkdir()
            (Path(d) / "text" / "3.js").write_text('wtext(3,{"acme|a":{"m":["Go."],"n":[]}});\n')
            self.assertEqual([j["lines"] for j in s.load_previous(out)["jobs"]], [{"m": ["Go."], "n": []}, None])
```

Also extend `test_one_row_per_company_and_title_in_todays_shape`: a merged row from older data has `summary` and `lines` both `None`.

In `test_fetch_jobs.py` `Main`:
- Extend `scan()`:
  - take `shards=None`, written as `text/<n>.js` before `main()` runs;
  - keep `self.text = {p.name: p.read_text() for p in (Path(d) / "text").glob("*.js")}`.
- Make the fake source rows carry `lines={"m": [f"Ask {task[1]}."], "n": []}` and `summary="Builds things."`.

```python
    def test_rows_carry_tx_and_summary_and_their_lines_go_to_shards(self):
        self.scan({})
        j = self.fresh["jobs"][0]
        self.assertEqual((j["tx"], j["summary"], "lines" in j), (s.shard_of(j), "Builds things.", False))
        body = self.text[f"{j['tx']}.js"]
        self.assertTrue(body.startswith(f"wtext({j['tx']},") and body.endswith(");\n"))
        self.assertIn(s.job_key(j), json.loads(body[body.index(",") + 1:body.rindex(")")]))

    def test_held_over_rows_keep_their_lines_and_stale_shards_go(self):
        held = row(source="Workday", title="Held", first_seen=days(3))
        prev = dict(slow_fetched_at=days(0), sources=[], jobs=[held])
        self.scan(prev, shards={s.shard_of(held): {s.job_key(held): {"m": ["Kept."], "n": []}}, 999: {}})
        self.assertIn('"Kept."', self.text[f"{s.shard_of(held)}.js"])
        self.assertNotIn("999.js", self.text)

    def test_a_row_without_lines_gets_no_shard_entry(self): ...  # a source row with lines=None leaves its key out of every shard
```

Write `days(0)` so the slot is closed. Keep the existing `test_closed_slot...` assumptions.

- [ ] **Step 2: Run the tests and watch them fail**

Run: `python3 -m unittest test_scan_state test_fetch_jobs.Main -v`
Expected: FAIL (`AttributeError: ... 'shard_of'`, `KeyError: 'tx'`).

- [ ] **Step 3: Implement the `scan_state.py` side:** `SHARDS`, `TEXT`, `shard_of`, `read_shards`, `NEWER` additions and `load_previous`.

- [ ] **Step 4: Implement the `fetch_jobs.py` side**
  1. Write `write_shards(jobs, folder)`.
  2. In `main()`, write `[dict({k: v for k, v in j.items() if k != "lines"}, tx=shard_of(j)) for j in jobs]`, split into `jobs.js` and `older.js` exactly as now.
  3. Then call `write_shards(jobs, OUT.with_name("text"))`.

- [ ] **Step 5: Update the workflow and CLAUDE.md**
  1. In `fetch-jobs.yml`, the commit step adds `git add -A docs/text` after `git add docs/jobs.js docs/older.js docs/scan.json`.
  2. In `CLAUDE.md` "Data contract", add:
     - `summary` (string or null, at most 220 characters);
     - `tx` (shard number);
     - a `docs/text/<tx>.js` paragraph: the `wtext(<tx>, {key: {m, n}})` shape, 128 shards, read back by `load_previous()`.
  3. In "Working rules", the restore step becomes `git checkout docs/jobs.js docs/older.js docs/scan.json` and `rm -rf docs/text`. Once the workflow has committed `docs/text`, it becomes `git checkout docs/text && git clean -fdq docs/text`.

- [ ] **Step 6: Run the Python suite**

Run: `python3 -m unittest -q`
Expected: `OK`.

- [ ] **Step 7: Commit**

```bash
git add scan_state.py fetch_jobs.py test_scan_state.py test_fetch_jobs.py .github/workflows/fetch-jobs.yml CLAUDE.md
git commit -m "Write requirement lines to 128 shard files and read them back next scan"
```

---

### Task 4: Marking a line (`docs/lines.js`, pure half)

**Files:**
- Create: `docs/lines.js`. Its first half is DOM-free and exported through `module.exports` like `board.js`. Task 5 adds the shard loader after it.
- Modify: `docs/app.js:33-36`.
  - Move `rxEscape` and the alias compile into `lines.js` as `compileSkills()`.
  - `SKILLS` becomes `compileSkills(D?.keywords || {})`.
- Modify: `docs/index.html`, and the `SCRIPTS` list in `tests/page-stub.js`. Load `lines.js` after `board.js`.
- Test: new `tests/lines.test.js`.

**Interfaces:**
- Produces `compileSkills(keywords: object, flags = "") -> [[name, RegExp[]]]`.
  - It compiles the same way `app.js` does today.
  - `flags` is added to each regex's own flags. Use `"g"` for marking.
- Produces `findMarks(text, matchers, names) -> [{start, end, kind, name}]`.
  - `kind` is `"skill"` or `"fact"`.
  - Only skills in `names` are matched.
  - Years and degree matches come from `YEARS_MARK` and `DEGREE_MARK`.
  - Results are sorted by `start` and never overlap. Where two overlap, the longer wins; at equal length, the earlier start wins.
- Produces `markLine(text, { matchers, names, have }) -> string` (HTML).
  - `have` is a `Set` of resume skills, or `null` with no resume.
  - All text is escaped with `esc`. `esc` lives in `app.js`, so `lines.js` defines its own `escHtml` with the same body. Don't name it `esc`, which clashes.
  - Marks render as follows:
    - skill on the resume: `<b class="k have">TEXT<svg class="ck" aria-hidden="true" …></svg><span class="sr"> (on your resume)</span></b>`;
    - skill not on it: `<b class="k miss">TEXT<span class="sr"> (not on your resume)</span></b>`;
    - no resume: `<b class="k">TEXT</b>`;
    - years or degree: `<b class="k fact">TEXT</b>`.
  - When the matched text isn't the skill's name (case-insensitively), the hidden text names it: `<span class="sr"> (A/B Testing, on your resume)</span>`. With no resume it is `<span class="sr"> (A/B Testing)</span>`.

- [ ] **Step 1: Write the failing tests** in `tests/lines.test.js`

```js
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
});
test("only the posting's own skills are marked", () => {
  assert.equal(mark("Python and Go.", null, ["Python"]), '<b class="k">Python</b> and Go.');
});
test("years and degrees are marked as facts, an age is not", () => {
  for (const t of ["3+ years", "5-7 years", "8 or more years", "BA/BS", "Bachelor's", "MBA", "PhD", "JD", "MD", "associate degree"])
    assert.ok(mark(`Has ${t} here.`).includes(`<b class="k fact">${t}</b>`), t);
  assert.equal(mark("An MS or PhD."), 'An <b class="k fact">MS</b> or <b class="k fact">PhD</b>.');
  assert.doesNotMatch(mark("Must be at least 18 years of age."), /k fact/);
});
test("where marks overlap the longer wins", () => {
  assert.equal(findMarks("Expert in machine learning and MS Office.", M, ALL).map(m => m.name).join(","), "Machine Learning,MS Office");
});
test("escapes text and never nests marks", () => {
  const html = mark('Use <script> & "C#" with <5 years in R&D.', null, ["C#"]);  // R left out: "R" in "R&D" isn't the language
  assert.equal(html, 'Use &lt;script&gt; &amp; &quot;<b class="k">C#</b>&quot; with &lt;<b class="k fact">5 years</b> in R&amp;D.');
});
```

Builder's call: if `"<5 years"` makes `YEARS_MARK` start inside `<`, that's fine as long as the escape stays outside the mark, as in the expected string.

- [ ] **Step 2: Run and watch it fail**

Run: `node --test tests/lines.test.js`
Expected: FAIL with `Cannot find module '../docs/lines.js'`.

- [ ] **Step 3: Implement `docs/lines.js` (first half), move the compile out of `app.js`, and add the script tag and stub entry**

- [ ] **Step 4: Run all JS tests**

Run: `node --test tests/*.test.js`
Expected: all pass. `keywords.test.js` and the page tests still compile every alias through `compileSkills`.

- [ ] **Step 5: Commit**

```bash
git add docs/lines.js docs/app.js docs/index.html tests/lines.test.js tests/page-stub.js
git commit -m "Mark a requirement line: skills on or not on the resume, years and degrees"
```

---

### Task 5: The job page

**Files:**
- Create: `docs/jobpage.js`.
  - Move these from `board.js:259-341`: `fact`, `NOT_LISTED`, `payFact`, `gauge`, `part`, `advice`, `reading`, `requirements` (retitled "Skills in this posting"), `DEGREE`, `about`, `actions`, `dnav`, `LOOKING` and `detail` (renamed `jobPage`).
  - Add `tile`, `sourceBadge`, `whereFrom`, `checkedAgo`, `shortReading`, `chips`, `linesBlock`, `readFull` and `SLOW_SOURCES`.
- Modify: `docs/lines.js`, second half: the shard loader.
- Modify: `docs/board.js`:
  - `renderBoard`, `select`, `step`, `openRow`, `closeDetail`, `focusBoard` and `redrawBoard`;
  - delete the moved functions.
- Modify: `docs/app.js`:
  - `route()`;
  - the Escape handler;
  - delete `wide()` and the `matchMedia(...).addEventListener` line.
- Modify: `docs/index.html`: load `jobpage.js` after `lines.js`.
- Modify: `tests/page-stub.js`: add `jobpage.js` to `SCRIPTS`.
- Create: `docs/cards.css`, linked after `app.css`. Remove `.board`'s two-column grid and the `.detail` sticky and phone-overlay rules from `app.css`.
- Test: new `tests/jobpage.test.js`; update `tests/page.test.js` and `tests/list.test.js`.

**Interfaces:**
- Consumes `markLine` and `compileSkills` from Task 4, and the row fields `tx`, `summary` and `skills`.
- Produces in `lines.js`:
  - `textOf(j) -> "loading" | null | {m, n}`. It is `null` for a delisted row, a row with no `tx`, a failed shard, or a key missing from a loaded shard.
  - `loadText(j, done)`. It appends `<script src="text/${j.tx}.js?v=${encodeURIComponent(D.generated_at)}">` once per shard and calls `done(tx)` on load or error.
  - `window.wtext = (tx, rows) => TEXT.set(tx, rows)`.
- Produces in `jobpage.js`:
  - `jobPage(j) -> string`, written into `#detail`;
  - `sourceBadge(j) -> string`, also used by Task 6's cards;
  - `tile(j) -> string`;
  - `refreshText(tx)`, which redraws `#jp-lines` only when the open job is in shard `tx`.
- Produces the DOM contract:
  1. `dnav`.
  2. Then `<div class="jp">` holding two columns:
     - **`.jp-main`:**
       1. `<header class="jp-head">`: tile, company, posted, mark tag, `<h1 id="dtitle" tabindex="-1">`, chips, actions and notes;
       2. `<section class="card jp-short">` (phone match);
       3. `<section class="card" id="jp-summary">`;
       4. `<div id="jp-lines">`: What they're looking for and Nice to have;
       5. `<section class="card jp-skills">`;
       6. `<p class="jp-full">`;
       7. a JS comment before `.jp-main` closes, naming the wradar-apply `privateDetail` spot.
     - **`.jp-side`:**
       1. `<section class="card jp-match">` (today's `reading()`);
       2. `<section class="card" id="jp-about">`;
       3. `<section class="card" id="jp-where">`.
  3. `route()` toggles `showing` on `#board` and `jobopen` on `#view-jobs`.
  4. CSS hides `.boardhead`, `#nores`, `#filters`, `#olderwarn` and `.results` under `.jobopen`, and keeps nothing `inert`. Task 6 adds `#ranked` to that list.

**Exact wording** (from the spec):
- "Loading what they're looking for…"
- `wradar couldn't read the requirements in this posting. <a href="URL" target="_blank" rel="noopener noreferrer">Read the full posting</a>.`
- Where it came from:
  - own board: `{Company} posts this job on its own {Source} board. Apply opens it there.`
  - `Amazon Jobs`: `{Company} posts this job on its own careers site. Apply opens it there.`
  - job board: `{Source} is a job board that lists jobs from many companies.`
  - then: `wradar last checked it {N minutes|hours ago, or ago()}.`
- `checkedAgo` reads `D.slow_fetched_at` when `j.source.toLowerCase()` is in `SLOW_SOURCES`, else `D.generated_at`. `SLOW_SOURCES` is `["remotive", "workable", "workday", "smartrecruiters", "jobicy", "adzuna"]`, as in `scan_state.SLOW`.
- Source badge `<span class="src"><b>{source}</b><span>{label}</span></span>`, where the label is:
  - "Company's own site" when `source === "Amazon Jobs"`;
  - "Company's own board" when `D.sources` has a source of that `kind` whose kind isn't `"Job boards"`;
  - else "Job board".
  - A delisted row shows no badge.
- About this job, in this order: Pay, Work mode, Where, Location as posted, Seniority, Experience asked, Degree, Job type, Posted. There is no Applicants, Role or Found on row.
- Chips: pay, place, seniority, field.
- The back button reads "Back to jobs", "Back to older jobs" or "Back to Applications".
- Position text: `{at+1} of {rows.length}`.

- [ ] **Step 1: Write the failing tests** in `tests/jobpage.test.js`

Use `openPage` and `row` from `page-stub.js`. Each test name below is the behaviour it asserts.

```js
const open = (page, key) => page.go(`#jobs/${encodeURIComponent(key)}`);
test("a job opens on a page of its own at every width, and Back returns to the same list page, scroll and card", ...);
//   wide: true, 60 rows. Turn to page 1, run("scrollY = 640"), click row 30's .jitem (today's row button; Task 6 renames it .jlink).
//   #board has "showing", #view-jobs has "jobopen", #detail has '<h1 id="dtitle" tabindex="-1">Backend Engineer 30</h1>'.
//   After act('back'): hash "#jobs", nav.jobs.pg === 1, scrollTo called with (0, 640), activeElement === $("#list .jitem[aria-current=true]").
test("Previous and Next step across pages, and Back lands on that job's page and card", ...);
//   Open row 24. Next gives row 25, nav.jobs.pg === 1, #detail includes "26 of 60", hash "#jobs/co25%7Cbackend%20engineer%2025" (hashFor), then Back.
test("Escape closes the job page at every width", ...);
test("the lines load from the job's shard once, by script tag for this scan, and are marked", ...);
//   rows with tx 7. Open one: scripts has src `text/7.js?v=${encodeURIComponent(generated_at)}`. #detail says "Loading what they're looking for…".
//   Open another tx-7 row: still one text/ script. Then run('wtext(7, {...})') and scriptTag.onload().
//   #jp-lines innerHTML has <h2>What they're looking for</h2>, a <b class="k"> mark and <h2>Nice to have</h2>.
test("a failed shard, a row without tx, or a key missing from its shard says the requirements couldn't be read", ...);
test("a cold link waits for older.js, then for its shard, and keeps focus on the title", ...);
//   at "#older/<key>", older: "wait". "Loading this job…", then page.older({...}). Title focused, then the shard: still focused, #live announced once.
test("a job no longer listed shows its snapshot and No longer listed, with no lines and no shard request", ...);
test("Where it came from names the board or job board and when wradar last checked it", ...);
//   Greenhouse row with "2 hours ago". Himalayas row. Amazon Jobs row. Workday row reading slow_fetched_at 5h ago with "5 hours ago".
test("About this job lists the spec's facts in order, with no Applicants row", ...);
test("the page reads in the phone's order: header, short match, summary, lines, skills, then the side cards", ...);
//   indexOf of jp-head < jp-short < jp-summary < jp-lines < jp-skills < jp-full < jp-side < jp-match < jp-about < jp-where.
//   read("docs/jobpage.js") matches /privateDetail/.
test("with no summary the job page says so and links the posting", ...);
test("an older job's page carries the older notice", ...);
```

Then update the tests that assert the old side-by-side behaviour:
- auto-select on a wide screen;
- `select()` filling `#detail` while the list shows;
- `#detail` beside the list.

Open the job by its hash instead. Known ones:
- `list.test.js`: "a page change shows its rows, a wide screen selects the first…". It becomes "a page change selects nothing at any width…"; merge it with the phone variant.
- `list.test.js` tests that call `select(rows[n].key)` before reading `#detail`.
- `page.test.js`: 17, 52, 60, 237, 247, 394, 403 and 414.

Rewrite each to the new behaviour. Never drop its Adzuna, Clicked, older.js or storage assertions.

- [ ] **Step 2: Run and watch the new tests fail**

Run: `node --test tests/jobpage.test.js`
Expected: FAIL. `jobpage.js` doesn't exist yet, so the page stub throws on `SCRIPTS`.

- [ ] **Step 3: Implement**

`jobpage.js` and the shard loader, per the Interfaces. Then the `board.js` and `app.js` changes:

1. **`renderBoard()`:**
   - drop the wide-screen auto-select;
   - write `jobPage()` into `#detail` only while a key is in the hash.
2. **`select(key)`:**
   - while the job page shows: render it, `replaceState` the hash, and focus `#dtitle`;
   - otherwise: move the list's roving focus only (`aria-current`, `tabindex`), turning the page if needed.
3. **`openRow(j)`:** the phone path at every width.
4. **`route()`:**
   - save `nav[page].ly = scrollY` when a job opens, then `scrollTo(0, 0)`;
   - when one closes, `scrollTo(0, nav[page].ly)` and focus the card;
   - call `loadText(j, refreshText)` when the job's text is `"loading"`.
5. **Escape:** closes the job page at any width.
6. **`wide()`:** delete it; nothing reads it now.

`cards.css` lays out the job page:
- **Laptop (≥ 900 px):** `.jp` is a grid with `340px minmax(0,1fr)`. `.jp-side` takes column 1 and `.jp-main` column 2, both in row 1. `.jp-short` is hidden.
- **Phone:**
  - `.jp` is a flex column;
  - `.jp-main` and `.jp-side` are `display: contents`;
  - `.jp-side > .jp-match` is hidden;
  - `.jp-skills` and `.jp-full` get `order: 1`.
- Marks and the legend use the Global Constraints colors.

Keep `board.js` and `app.js` under 500 lines.

- [ ] **Step 4: Run all JS tests**

Run: `node --test tests/*.test.js`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add docs/jobpage.js docs/lines.js docs/board.js docs/app.js docs/index.html docs/app.css docs/cards.css tests/
git commit -m "Open each job on a page of its own, with its marked requirement lines"
```

---

### Task 6: Cards on the list, and the filters column

**Files:**
- Modify: `docs/board.js`:
  - replace `item()` with `card(j, n, stop)`;
  - list click and keyboard handling: move the `#list` listeners from `app.js` if `app.js` needs the room.
- Modify: `docs/app.js`:
  - `activeFilters()` drops `roomy()` and counts every active filter; delete `roomy()`;
  - add the "Ranked for" line in `renderBoard`'s header code.
- Modify: `docs/index.html`: `#filters` markup in the spec's order, and a `#ranked` line.
- Modify: `docs/cards.css` and `docs/app.css`.
- Test: new `tests/cards.test.js`; update `list.test.js` for the `.jitem` to `.jlink` change.

**Interfaces:**
- Consumes `sourceBadge(j)` and `tile(j)` from Task 5, and `markTag`, `rowWhen`, `payLabel`, `rowPlace`, `adzuna` and `hashFor` as they are today.
- Produces the card markup, one `<li class="jcard">` per job, with `adzrow` added for Adzuna:
  1. `.jtop`: tile, `<b>{company}</b>`, `rowWhen`, `markTag(j)`, the match `<span class="match {tier}"><b>{score}</b> {Tier}</span>` (with a score only), and the save button `<button type="button" class="jsave" data-n tabindex="-1" aria-pressed aria-label="Save {title} at {company}">`.
  2. `<h3 class="jt"><a class="jlink" href="{hashFor(page,key)}" data-n="{n}" aria-current tabindex="0|-1">{title}</a></h3>`.
  3. `.jfacts`: `<b>{pay}</b>`, mode, place, level.
  4. `<p class="jsum">{summary}</p>`, or `<p class="jsum none">This listing has no summary. Open the posting to read it.</p>`.
  5. `.asks`:
     - the label "They ask for" when `must.length`, else "Skills mentioned";
     - the years chip `<span class="k fact">{n}+ years</span>` when `years_required` is set;
     - at most 6 skill chips from `must` (else `skills`);
     - `<span class="more">+{N} more</span>`;
     - chips use the `have` / `miss` / plain classes with `<span class="sr">, on your resume</span>` or `, not on your resume`.
  6. `.jfoot`: `sourceBadge(j)` and `adzuna(j, ' tabindex="-1"')`.
- Produces list behaviour:
  - A click or Enter on `.jlink` runs `e.preventDefault()`, then `clickRow(rows[n])`, which marks Clicked and opens.
  - A click on `.jsave` runs `setMark(rows[n], "saved")`.
  - Arrow keys run `step(d)`, which in list mode moves focus only (Task 5). The hash doesn't change.
- Produces the filters markup.
  - `#filters` holds `.frow` (`#q`, plus `#filtersbtn` "Filters `<span id="nfilters">`") and then `#fmore`.
  - `#fmore` holds, in order: `#ages`, `#types`, `#where`, `#role`, `#level`, `#work`, `#pay` (label "Pay at least"), `#src`, `#mode` + `#techq` + `#techs`, `#min`, `#reset`.
  - Every id stays.
  - At 1000 px and wider, `#filtersbtn` is hidden and `#fmore` always shows. Override `[hidden]` in that media query.
  - Below 1000 px, `#fmore` is a sheet opened by `#filtersbtn`, using today's `showMore` and Escape code.
- Produces `#ranked`: `Ranked for your {me.name}. <a href="#resume">Change</a>`, shown with a resume on `#jobs` and `#older` only, and hidden under `.jobopen` like the rest of the list page.
- Renames the list's focus target from `.jitem` to `.jlink` in `board.js` (`select`, `focusBoard`, `redrawBoard`, `turnPage`) and in every test that reads it, `tests/jobpage.test.js` included.

- [ ] **Step 1: Write the failing tests** in `tests/cards.test.js`

```js
test("a card shows the tile, company, age, match and tier, linked title, facts, summary and source badge", ...);
test("a card with no summary says so", ...);  // exact: "This listing has no summary. Open the posting to read it."
test("They ask for shows the years, then at most 6 must-haves and +N more; with no must-haves it reads Skills mentioned", ...);
test("with a resume chips say on or not on it, in words too; without one they're plain", ...);
test("the title link is the card's one Tab stop, the Save icon stays out of the Tab order, and arrow keys move focus without opening", ...);
//   exactly one 'tabindex="0"' among .jlink. After ArrowDown: hash still "#jobs", #board lacks "showing", focus on the next .jlink.
test("a click or Enter on a title marks the job Clicked and opens its page", ...);
test("the Save icon saves the job and the card shows Saved", ...);
test("the source badge reads Company's own board, Company's own site for Amazon Jobs, or Job board", ...);
test("the filters sit in one column in the spec's order, and every control keeps its id", () => {
  const html = read("docs/index.html"), at = id => html.indexOf(`id="${id}"`);
  const order = ["q", "ages", "types", "where", "role", "level", "work", "pay", "src", "mode", "techq", "min", "reset"];
  order.slice(1).forEach((id, i) => assert.ok(at(order[i]) < at(id), `${order[i]} before ${id}`));
  assert.match(html, /Pay at least/);
});
test("Filters (n) counts every active filter", ...);
test("the Ranked for line names the resume's label and links to Your resume, only with a resume", ...);
```

Update `list.test.js`:
- its helpers `shows`, `arrow` and `rowHtml`;
- the Adzuna tests, now `adzuna(j, ' tabindex="-1"')` inside `.jfoot`, and the Clicked tests, against the card markup.

Keep each assertion's intent.

- [ ] **Step 2: Run and watch them fail**

Run: `node --test tests/cards.test.js`
Expected: FAIL (no `.jcard` markup).

- [ ] **Step 3: Implement** `card()`, the list handlers, the filters markup, `#ranked`, and the card and filters CSS in `cards.css`. Remove the replaced `.jitem` / `.jlist` rules from `app.css`.

- [ ] **Step 4: Run all JS tests**

Run: `node --test tests/*.test.js`
Expected: all pass. `wc -l docs/*.js docs/*.css` shows every file under 500.

- [ ] **Step 5: Commit**

```bash
git add docs/ tests/
git commit -m "Show jobs as cards with a summary and what they ask for, and filters in a left column"
```

---

### Task 7: Applications rows

**Files:**
- Modify: `docs/board.js`: `mineRow(j, n, stop)`, used by `renderList()` when `page === "mine"`.
- Modify: `docs/tracker.js`:
  - `STATUS_TEXT` takes `dated`;
  - `markText(j, true)` dates Saved and Hidden as well;
  - Applied stays dated always.
- Modify: `docs/cards.css`.
- Test: `tests/cards.test.js` and `tests/board.test.js`.

**Interfaces:**
- Consumes `hideJob(j)`. On a hidden job, it toggles back to the mark it had.
- Produces the row `<li class="mrow">` with, in order:
  1. `markTag(j, true)`;
  2. `<div class="mwhat"><a class="jlink" href="#mine/{key}" data-n aria-current tabindex>{title}</a><p>{company}, {place}, {pay}</p></div>` (parts the row lacks are left out);
  3. the match;
  4. for a hidden job only, `<button type="button" class="btn line mshow" data-n tabindex="-1">Show again</button>`.
- There is no Change button.

- [ ] **Step 1: Write the failing tests**

```js
test("an Applications row shows the dated mark, the title linked to its job page, company, place and pay, and the match", ...);
//   "Applied Nov 26", "Saved Nov 27" and "Hidden Nov 25", with fixed dates in wradar-tracker.
test("only a hidden job has Show again, and it brings back the mark it had", ...);
test("an Applications row has no Change button, and a delisted job shows its snapshot company and place", ...);
```

In `board.test.js`: `markText` with `dated` gives "Saved Nov 27"; without it gives "Saved".

- [ ] **Step 2: Run and watch them fail**

Run: `node --test tests/cards.test.js tests/board.test.js`
Expected: FAIL.

- [ ] **Step 3: Implement** `mineRow`, the Show again click (`hideJob(rows[n])`) and dated `markText`.

- [ ] **Step 4: Run all JS tests**

Run: `node --test tests/*.test.js`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add docs/board.js docs/tracker.js docs/cards.css tests/
git commit -m "List Applications as rows with dated marks and Show again for hidden jobs"
```

---

### Task 8: Look: tokens, contrast, Your resume and Insights

**Files:**
- Modify: `docs/app.css` `:root`:
  - add `--have-ink: #075E40; --miss-line: #D98B5F; --miss-ink: #9A3A0B; --fact-bg: #FCF1D2; --fact-ink: #5F3E00`;
  - use them in `cards.css`;
  - `.pane` gets the card look: white, 1 px `var(--line)`, 12 px corners.
- Modify: `docs/app.js` `renderSide()`: Your best matches rows show `tile(j)` and the match with its tier, as cards do.
- Test: `tests/cards.test.js`.

- [ ] **Step 1: Write the failing tests**

```js
test("the mark colors keep text at 4.5:1 or better", () => {
  // Parse the five tokens from app.css with --have-bg and --pane. Compute the WCAG contrast ratio of each text color on its background
  // (have-ink on have-bg, miss-ink on pane, fact-ink on fact-bg). Assert each is 4.5 or more.
});
test("Your best matches shows a tile and the match with its tier", ...);
```

- [ ] **Step 2: Run and watch them fail**

Run: `node --test tests/cards.test.js`
Expected: FAIL (the tokens are missing).

- [ ] **Step 3: Implement** the tokens, the `.pane` restyle and the `renderSide()` change.

- [ ] **Step 4: Run all JS tests**

Run: `node --test tests/*.test.js`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add docs/app.css docs/cards.css docs/app.js tests/cards.test.js
git commit -m "Give the marks their colors and restyle Your resume and Insights with cards"
```

---

### Task 9: Docs, a real scan, and the gates

**Files:**
- Modify: `CLAUDE.md`.
  - "How it fits together": add `lines.js`, `jobpage.js` and `cards.css`, and the script order `jobs.js, match.js, resume.js, board.js, lines.js, jobpage.js, tracker.js, scan.js, app.js`.
  - Rewrite the `board.js` paragraph: cards, the job page at every width, Back restores the page, scroll and focus.
  - Add a `jobpage.js` / `lines.js` paragraph: the shard loader, marks, and the `privateDetail` spot.
  - Commands: the new test files.
- No other files. Generated data is restored before committing.

- [ ] **Step 1: Run one full local scan**

Run it in the background; it takes about 7 minutes: `SSL_CERT_FILE=/etc/ssl/cert.pem python3 fetch_jobs.py > "$SCRATCH/scan.log" 2>&1`
Expected: the last line reads `N jobs kept from M seen; K/L sources OK`, and `ls docs/text | wc -l` is 128.

- [ ] **Step 2: Gate 1, `jobs.js` growth**

Compress `docs/jobs.js` with and without each row's `summary` and `tx`, using the same scan's rows:

```bash
python3 -I -c "import json,gzip,sys; p='docs/jobs.js'; s=open(p).read(); pre='window.JOB_DATA = '; d=json.loads(s[len(pre):].rstrip(';\n')); a=len(gzip.compress(s.encode(),9)); [j.pop(k,None) for j in d['jobs'] for k in ('summary','tx')]; b=len(gzip.compress((pre+json.dumps(d,ensure_ascii=False,separators=(',',':'))+';\n').encode(),9)); print(a-b, 'bytes gz added')"
```

Expected: 838,861 bytes (0.8 MB) or less. If it's over, set `SUMMARY_MAX = 160`, run the tests, scan again, and measure again.

- [ ] **Step 3: Gate 2, the largest shard**

Run: `for f in docs/text/*.js; do gzip -9 < "$f" | wc -c; done | sort -n | tail -1`
Expected: 61,440 or less. If it's over, set `SHARDS = 256`, run the tests, scan again, and measure again.

- [ ] **Step 4: Measures 3 and 4, then one round of tuning**

1. Count company-board rows: rows whose `source` is a `kind` in `sources[]` other than `Job boards`, plus `Amazon Jobs`.
2. Measure 3: what share of them have a `summary` (at least 80%), and what share have a key in the shards with a non-empty `m` (at least 70%). Report feeds separately.
3. Measure 4: print 20 summaries chosen with `random.seed(1)` and judge each by hand. At least 16 must describe the job, not the company.
4. If either misses, make one round of changes to `ROLE_H` and the mission rule in `extract.py`, keeping Task 1's tests green. Then measure again and record both runs' numbers.

- [ ] **Step 5: Gate 5, the page in a browser**

1. Serve `python3 -m http.server -d docs`.
2. Check each of these at 1440 × 900 and at 390 × 844:
   - keyboard only;
   - with a resume and with none;
   - opened as `file://`;
   - an older job (`#older/<key>`);
   - a delisted job from Applications;
   - an Adzuna job's label and button. A local scan has no Adzuna rows, so add a tracker entry whose `url` is an adzuna.com redirect and open it from Applications.
3. Check the job page's phone order and that nothing scrolls sideways at 390 px.

- [ ] **Step 6: Restore the generated data, and run both suites**
  1. `git checkout docs/jobs.js docs/older.js docs/scan.json`
  2. `rm -rf docs/text`
  3. `python3 -m unittest -q`
  4. `node --test tests/*.test.js`

Expected: both `OK`, and `git status` shows only `CLAUDE.md` changed.

- [ ] **Step 7: Commit**

```bash
git add CLAUDE.md
git commit -m "Describe the cards, job page and shard files in CLAUDE.md"
```

Record the gate numbers (1–4) and the page check results in the final message. Adzuna's snippet summaries are checked on the first workflow scan after merging, since its key lives only in Actions.
