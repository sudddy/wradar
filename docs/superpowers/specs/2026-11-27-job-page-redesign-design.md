# Job page redesign: cards, a job page of its own, and what the recruiter asks for in bold

Mockup (7 screens, real US and Canada postings): https://claude.ai/artifact/R8SEVUiBn5r7WG363UGezQ

## Why

Sudharsan wants wradar to read the way freehire.me does: each job split into clear parts, where the link came from, a short description of the post, and the things the recruiter is looking for shown in bold. Today a row shows title, company, pay and place; the job's text isn't kept at all, so there's no description and nothing to highlight. wradar now lists every kind of job (sales, marketing, finance, healthcare, not only software), so the design has to work for all of them. It covers North America only, as now: the US, Canada and remote jobs open there.

## Goals

1. Each job card shows: company, how long ago it was posted, the match, the title, pay, place, a summary of 1–2 sentences taken from the posting, what they ask for, and where it came from.
2. Opening a job shows a page of its own: the summary, the requirement lines with the key words marked, the nice-to-haves, the facts, the match and where it came from.
3. The marks say, at a glance, which asks are on your resume and which aren't.
4. The flow stays three steps: 1 Your resume, 2 Matching jobs, 3 Applications.
5. It works on a phone as well as a laptop.

## Non-goals

- Multi-select filters, or counts on every filter option.
- Company logos.
- The full posting text. The page links to it on the company's site instead.
- New sources or hiring systems. That's separate work.
- Changing how the match is scored.

## Anti-goals (a failure even if it works)

- The first load gets noticeably slower. Budget: `jobs.js` grows by at most 0.8 MB compressed.
- Text that reads like it was written by an AI, or a summary about the company's mission rather than the job.
- Marks that tell someone "you lack" a skill. Missing from a resume isn't missing from a person.
- Anything that sends the resume or its text off the device.
- Breaking Adzuna's terms (the "Jobs by Adzuna" label and the Apply on Adzuna button).

## Constraints (from the repo's rules)

- No AI at runtime, no build step, Python standard library only, files under 500 lines.
- `keywords.json` regexes must stay valid in both Python and JavaScript.
- The page must still work from `file://`, as older.js does today (script tags, not `fetch`).
- The resume privacy rule and the tracker, clicked and filter storage shapes stay exactly as they are.
- Generated data is committed only by the workflow; JS tests run on fresh data before it's published.
- The list's keyboard model stays: one Tab stop, arrow keys between items, Enter opens.

## Approaches considered

**How much of the posting to show**
- *Short version (picked):* a summary plus the requirement lines. Enough to decide whether to open the posting, at a size the browser can hold.
- *Full posting:* the whole description on the job page. It needs either thousands of files or a server that fetches from each company's board, and it duplicates what the Apply link already opens.

**Opening a job**
- *Its own page (picked):* list, then job page, then back. There's room for everything, and it matches freehire.
- *Side by side (today):* faster for skimming on a laptop, but the right column is too narrow for the summary and the marked lines.

**Where the new text lives** (about 15,000 rows: 8,876 in jobs.js and 6,078 in older.js)
- *All of it in the rows:* adds about 19 MB raw and 6 MB compressed to the first load. Ruled out.
- *Summary in the rows, requirement lines in 128 shard files loaded when a job opens (picked):* the first load grows by an estimated 0.6 MB compressed, and opening a job loads one file of about 45 KB compressed.
- *One file per job:* about 15,000 files under `docs/`, rebuilt by Jekyll on every Pages build. Ruled out for build time and repository noise.

## The design

### Flow and routes

- `#resume`: step 1, unchanged content (what we read, your best matches, skills to add), restyled with the new cards.
- `#jobs`: the list page. `#jobs/<key>`: that job's page.
- Over 30 days ago is still `#older`, with its warning. `#older/<key>` is a job page with the older notice.
- `#mine`: Applications as a list. `#mine/<key>`: the job page, with a back link to Applications.
- The job page replaces the list at every width. Today's phone behaviour (the board's `showing` state, where system Back closes the job) becomes the behaviour everywhere.
- Back returns to the same list page and scroll position, with focus on the card that was opened.
- Previous / Next on the job page step through the list as filtered and sorted, across its pages, with "3 of 412" beside them.
- Apply opens the posting in a new tab. The "Did you apply? Yes / Not yet" prompt stays.

### List page

- **Laptop:** filters in a left column of about 260 px, cards on the right. Above the cards: the heading, the "Ranked for your PDF resume" line with Change, then the count, Hide applied and Sort.
- **Filters** keep their current controls and one-choice behaviour, laid out top to bottom in this order:
  1. Search
  2. Posted, Job type and Where (each keeps its chips)
  3. Role (grouped by field), Seniority and Work mode
  4. Pay at least, Source, Skills (with Any/All) and Match at least
  5. Clear filters
- **Below about 1,000 px:** a "Filters (n)" button opens the same controls as a sheet. Esc closes it and focus returns to the button.
- **Card**, top to bottom:
  1. A letter tile, company, "posted 3 days ago" or New, the mark tag (Applied / Saved / Hidden / Clicked, from `markTag()`), the match number and tier, and a Save icon button.
  2. Title, linked to the job page.
  3. Facts: pay in bold, work mode, place, seniority.
  4. Summary, cut to 2 lines. With no summary: "This listing has no summary. Open the posting to read it."
  5. **They ask for:** the years asked as an amber chip, then `must[]` skills, at most 6 chips plus "+N more". With no `must[]`, it reads **Skills mentioned** and uses `skills[]`.
  6. Footer: the source badge.
- **Chip marks:** with a resume, a skill on it is green with a check and one not on it has an orange dashed outline. Without a resume, chips are plain.
- **Keyboard:** the card's title is its one Tab stop. The Save icon stays out of the Tab order, as the Adzuna link already does; keyboard users save from the job page.
- **Source badge:** "[Source | Company's own board]" when the row's source is a hiring system (any `kind` in `sources[]` other than Job boards); "[Amazon Jobs | Company's own site]"; "[Name | Job board]" for feeds. Adzuna rows keep the required "Jobs by Adzuna" link and button exactly as now.

### Job page

- **Laptop:** two columns.
  - **Left, about 340 px:**
    1. *Your match:* number, tier, the part bars, why you fit, gaps and next steps (today's `reading()`).
    2. *About this job:* pay, work mode, where, location as posted, seniority, experience asked, degree, job type, posted. The Applicants row is gone, since no source gives it.
    3. *Where it came from:* the source badge plus one plain sentence, such as "Twitch posts this job on its own Greenhouse board. Apply opens it there." or "Himalayas is a job board that lists jobs from many companies." Then "wradar last checked it 2 hours ago", from `generated_at`, or from `slow_fetched_at` for the slow sources.
  - **Right:**
    1. Tile, company, posted and the mark tag.
    2. Title.
    3. Chips: pay, place, seniority, field.
    4. Actions: Apply on company site (or Apply on Adzuna), Applied, Save, Hide.
    5. Summary.
    6. **What they're looking for:** the must lines, with a legend above them (on your resume / not on your resume / years and degree).
    7. **Nice to have:** the nice lines.
    8. **Skills in this posting:** today's must / nice / also-mentioned chips.
    9. "Read the full posting on …"
- **Phone:** one column, in this order:
  1. Back and Previous / Next bar
  2. Header and actions
  3. Your match, shorter
  4. Summary
  5. What they're looking for
  6. Nice to have
  7. About this job
  8. Where it came from
- **While the lines load:** "Loading what they're looking for…". If the shard fails, or a row has no lines: "wradar couldn't read the requirements in this posting. Read the full posting." with the link. A tracker snapshot of a job that has left the feed shows its snapshot facts and "No longer listed", with no lines.
- **Marks in a line**, worked out in the browser because they depend on the resume:
  - *Skills:* the keyword matchers app.js already compiles from `keywords.json`. Each match is marked with its canonical name: green with a check if it's on the resume, orange dashed underline if not, plain bold if there's no resume.
  - *Years:* phrases such as "3+ years", "5-7 years", "8 or more years", marked amber.
  - *Degree:* words such as BA/BS, bachelor's, master's, MS, MBA, PhD, JD, MD, associate degree, marked amber.
  - *Overlaps:* where two marks overlap, the longer one wins. Every piece of text is escaped first; marks are the only markup added.
  - *Accessibility:* a check icon plus visually hidden text ("on your resume") carries the meaning, not color alone.
- **wradar-apply:** the private app adds its Your answers card through one hook (`window.privateDetail?.(j)`), today in board.js `detail()`. The job page keeps a single spot for it, so `pull-wradar.sh` still re-applies a one-line edit:
  - laptop: after the last section of the right column
  - phone: after Nice to have, before About this job

  The private app itself isn't changed in this work. It stays on its pinned wradar commit until a follow-up in its own repo, which needs:
  1. the new files in `pull-wradar.sh`'s list
  2. the new files in `app/private.js`'s script list
  3. a `/text/*` passthrough in its Worker, beside `/jobs.js` and `/older.js`
  4. the hook moved to wherever the job page now renders

### Applications page

- Rows, not cards. Each row has:
  1. The mark tag with its date ("Applied Nov 26")
  2. The title, linked to `#mine/<key>`
  3. Company, place and pay
  4. The match
  5. Show again, for a hidden job only
- Marks change on the job page, through Applied, Save and Hide, as now. There's no Change button or menu on the row.
- The All / Applied / Saved / Hidden switch and the "kept in this browser only" note stay.

### Look

wradar's current tokens stay: light only, as main is today; a cool off-white page; white cards with a 1 px hairline and 12 px corners; indigo for the next action; Instrument Sans; and the hot, warm, cool, have and miss colors. New pieces:
- the source badge
- the three marks: green `#E2F4EB` / `#075E40`; orange dashed `#D98B5F` with `#9A3A0B` text; amber `#FCF1D2` / `#5F3E00`
- the letter tile

All text meets 4.5:1. The marks differ in lightness and shape, not hue alone.

### Data

**The summary**, worked out in Python by a new function in `extract.py`:
1. Candidates are the posting's lines of 60 characters or more that aren't headings, aren't inside the must, soft or nice sections, and aren't boilerplate (`END`) or pay lines.
2. Each candidate scores:
   - +3 if it names the title or a segment of it ("Crypto Compliance Lead", "Trust Infra")
   - +2 if it starts with "As a / an / the" or says "you will" / "you'll"
   - +1 if it sits under a role heading (about the role, the role, the opportunity, your role, role overview, position or job summary, your impact)
   - −2 if it's about the company's mission ("At Affirm, we exist…", "Our mission is…")
3. The highest score wins; ties go to the first. No candidates means `summary` is null.
4. Whole sentences are taken from the chosen line while they fit in 220 characters. If the first sentence alone is longer, it's cut at a word and ends with "…".
5. Adzuna's snippet is used as it is.

The five captured postings set the expected results; each is a test:
- **Twitch:** "We're looking for a data scientist with strong statistics and modeling skills to be the science partner for the machine learning and recommendation systems behind Twitch's discovery products."
- **Robinhood:** "As the Crypto Compliance Lead, Product, you will help shape how Robinhood approaches compliance for emerging DeFi products, including some that haven't been announced yet."
- **Checkr:** "As a Customer Success Implementation Manager reporting to the Director of Implementations, you will drive successful deployments for Checkr's most important customers and partners."
- **Zocdoc:** "Zocdoc's Principal Brand Marketing Manager for Provider is the steward of the Zocdoc brand for provider and business audiences."
- **Affirm:** the Trust Infra sentence, cut at 220 characters with "…".

**The lines:**
- **Must:** `split_sections()`'s must lines, without heading lines (today the section's own heading lands in must, as in "What We Look For") or sub-headings ending in ":" or "…" ("You'll be successful in this role if you have…"), and without lines under 15 characters. At most 8 lines.
- **Nice:** the soft and nice lines, cleaned the same way. At most 5 lines.
- **Length:** each line at most 240 characters, cut at a word with "…".

**Row and shard shapes:**
- Each row gains `summary` (a string or null) and `tx`: `zlib.crc32(job_key) % SHARDS`, the shard number, so the browser needn't hash. `SHARDS` is a Python constant, 128 to start; the browser only reads `tx`, so changing it needs no page change.
- `docs/text/<tx>.js` holds `wtext(<tx>, {"<key>": {"m": [must lines], "n": [nice lines]}, …})` for every row in both data files. The page defines `wtext` and loads a shard with a script tag (`text/<tx>.js?v=<generated_at>`) the first time a job in it opens, then keeps it in memory.
- Rows with no lines get no entry.

**Carry-over:** in memory a row holds its lines as `lines`; writing moves them to the shards.
- `load_previous()` reads the shards back into the rows. Held-over slow sources and failed sources then keep their lines, with no other change to `held_over()` or `failed_over()`.
- When `merge()` keeps the previous scan's row for a job this scan also fetched, `summary` and `lines` follow the same rule as `skills`, `must` and `nice`.

**Workflow and repo:**
- The workflow commits `docs/text/` with `git add -A docs/text`, so deleted shards go too.
- The CLAUDE.md data contract and its "restore generated data" step gain `summary`, `tx` and `docs/text/`.
- The JS tests that read `docs/jobs.js` still pass before publishing.

## How we'll know it worked

Measured on one full local scan, not committed. Gates 1, 2 and 5 must pass before merging; 3 and 4 get one round of tuning, then the numbers are reported and the work ships.
1. `jobs.js` compressed grows by 0.8 MB or less. If not, the summary cap drops to 160 characters.
2. The largest shard is 60 KB compressed or less. If not, `SHARDS` goes to 256.
3. 80% or more of company-board rows have a summary, and 70% or more have at least one must line. Feeds are reported apart.
4. In 20 random summaries checked by hand, at least 16 describe the job rather than the company.
5. The page: both widths, keyboard only, a resume and no resume, `file://`, an older job, a delisted job from Applications, and an Adzuna job's label and button.

A local scan can't read Adzuna, since its key lives only in Actions. Its snippet summaries are checked on the first workflow scan after merging.

## Left to the builder

- File splits to stay under 500 lines. board.js is 408 and app.css 420 today; the job page and the marking code probably want their own files, such as `docs/jobpage.js` and `docs/lines.js`.
- The exact heading list and regexes for the summary, years and degree marks, held to the five expected summaries and the mark rules above.
- Breakpoints, spacing and the filter sheet's markup, matching the mockup.
- How `merge()` already chooses description-derived fields, which `summary` and `lines` must follow.

## Calls made without asking (please check)

1. Filters keep their one-choice behaviour. The mockup's checkboxes with counts become today's controls in a left column.
2. The summary is the posting's own sentence about the role, picked by rules, at most 220 characters. No AI.
3. Summaries ride in the main data file; requirement lines load when a job opens.
4. Light only, as main is today.
5. The resume and Insights pages only get restyled; their content stays.
6. The card's Save icon is for mouse and touch; keyboard users save on the job page.
7. A letter tile instead of logos, and no Applicants row.
8. Applications rows have no Change button: the title opens the job page, where marks change as now.
9. The private app (wradar-apply) keeps today's design until a follow-up pulls this in.
