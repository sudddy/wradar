# wradar Hi-vis look

Approved by Sudharsan on 2026-12-01 ("Love the hi vis. Implement it"), picked from three orange looks on the design canvas.

## Why

The indigo look felt generic. Sudharsan asked for orange, a real logo, a good font, a filter column that stays put with no scrollbar of its own, and each job's posting time.

## The look

Orange marks only what deserves a look: Hot matches, the main button, the current step, skills you have. Everything else stays graphite on cool gray. As on hi-vis gear, buttons put dark text on orange.

| Token | Hex | Use |
|---|---|---|
| Signal | `#FF5F1F` | Fills: main button, Hot match, current step, selected skill marks |
| Signal hover | `#F04E0C` | Main button hover (graphite text still passes 4.5:1) |
| Signal text | `#C2410C` | Links, focus ring, orange text on white (5.2:1) |
| Signal tint | `#FFE8DC` / line `#F6CDB6` / text `#8A3208` | Warm match, skills on your resume, Saved |
| Graphite | `#191C21` | Text, selected filter chips, Applied mark, text on orange |
| Slate | `#5B6270` | Secondary text |
| Line | `#E1E4E9` | Borders |
| Soft | `#EEF0F3` | Tiles, hover, facts |
| Ground | `#F2F3F5` | Page |
| Error | `#B42318` | Error text only, so it isn't confused with the signal |

- **Match tiers:** Hot is graphite on Signal, Warm is Signal text on tint, Cool is slate on soft.
- **Marks:** on your resume is the tint with a check; not on it is a slate dashed outline; years and degrees are soft with a solid line. They differ in shape and lightness, not hue alone.
- **Type:** Schibsted Grotesk (Google Fonts, 400 to 800), one family. Built for news sites, so it stays clear at small sizes. Titles 650 to 800, tight tracking on large sizes, tabular numbers for matches and pay.
- **Logo:** a "w" drawn as a signal line whose last stroke ends in an orange dot, the ping when a job matches. The wordmark is lowercase "wradar" at 800. The same mark is the favicon.

## Filter column

- **Size:** it fits about 730 px. It is sticky when the window is at least 830 px tall; below that it scrolls with the page. It never scrolls on its own.
- **Posted:** one 5-part row, 2d 3d 7d 30d Older. The counts stay for screen readers.
- **Job type:** chips with their counts.
- **Where:** one row: Any, US, Canada, Remote.
- **Dropdowns:** Role full width, then Seniority, Work mode, Pay at least and Source two to a row. Their empty choice reads "Any".
- **Pay note:** shows only once a pay floor is picked.
- **Skills:** Add a skill and Any | All share one row, then the top 4 suggestions plus any you picked. Their counts are read out but not shown, so two fit a row.

## Posting time

- **On cards:** "Posted today, 9:14 AM", "Posted yesterday, 7:21 PM", "Posted Nov 24, 7:21 PM", in the viewer's own time zone. The year shows only when it isn't this year.
- **Date only:** for Workday (its time is the scan's, not the posting's) and for dates at midnight UTC (Amazon Jobs and Workable give a date only, read in UTC so the day doesn't shift). Workday's "30+ days" stays "30+ days ago".
- **New jobs:** posted in the last 2 days, they get an orange ping dot before the time instead of the word New.
- **Job page:** About this job adds how long ago, e.g. "Nov 24, 7:21 PM (7 days ago)".

## Approaches considered

- A Hi-vis (picked): safety orange and graphite. It reads best in a long, dense list.
- B Daybreak: tangerine and plum, Bricolage Grotesque and Figtree. Warmer, but rounder and less dense.
- C Night scope: amber on dark slate, Barlow. Dark first, a bigger change and a second theme to keep.

## Not in this change

- The full job post on the job page. It needs the storage decision first.
- A dark theme.
