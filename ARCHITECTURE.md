# How Massachusetts Question 7 is built

A static site: HTML, CSS and plain JavaScript, no framework and no bundler. Everything runs in the browser.

## Runtime

| Piece | What it uses |
|---|---|
| Charts | d3 7.9.0 from cdnjs (pinned, with SRI) |
| Data | `data.js`, generated from three CSVs in `data/` |
| Math | `q7.js`, plain functions, also loaded by the tests in Node |

Dev only: Node's test runner (unit tests), Playwright + axe-core (browser and accessibility tests).

## Files

```
index.html             the explainer: text with numbers filled in by data-v paths, one <figure class="chart"> per chart
help.html              notes: how the numbers are worked out, and the sources
style.css              both pages' styles and theme tokens (light and dark)
data/*.csv             the source data: votes and Census measures by town, age, education
scripts/build_data.py  data/*.csv → data.js (npm run data)
data.js                TOWNS, AGES, EDU (generated)
q7.js                  pure: derive() per-town measures, stats() r and partial r, summary(), statewide(),
                       groups() equal-voter groups, median(), overlap(), matrix(), analyze(), FMT
app.js                 fills in the numbers, draws every scatter plot and the correlation table, tooltips, toggle
tests/, e2e/           unit tests (node --test) and browser tests (Playwright, desktop + phone, axe)
```

## How it fits together

```mermaid
flowchart LR
  C[data/*.csv] -->|build_data.py| D[data.js]
  D --> Q[q7.js analyze]
  Q --> T[numbers in the text: data-v]
  Q --> P[charts: data-x / data-y]
  Q --> M[correlation table]
```

## Core techniques

- **Numbers in the prose come from the data.** Each figure in the text is a `<span data-v="stats.owner_pct.r"
  data-fmt="r">`; `app.js` looks the path up in `analyze()`'s result. A unit test checks every path resolves to a
  finite number, and the q7 tests pin the values the prose describes, so a data change that breaks a sentence's
  claim fails the build.
- **Unweighted correlations, voter-weighted trend.** r and partial r count every town once (income and density
  logged); partial r uses the three pairwise r's. The gray line instead cuts towns, sorted by the measure, into ten
  groups of about equal Q7 turnout, so each point speaks for the same number of voters. The median-voter line is
  the town where the running vote total passes half.
- **One chart function.** `data-x`, optional `data-y` (default the Q7 margin), and optional reference lines
  (`data-xline`, `data-yline`). Log scales are padded rather than `nice()`d, which would round out to powers of ten.
  Charts not against the Q7 margin skip the trend line and median voter.
- **The split by partisanship.** Charts that cite a partial r (`data-split`) get four small panels underneath, one per
  band of Healey's margin (`BANDS` in `q7.js`: Minogue won, +0–20, +20–40, +40 or more), on the main chart's scales,
  each with its own r (`bands()`). It shows what "holding partisanship constant" means without a regression.
- **Sections.** A static list of links (`#toc`) is a sticky sidebar from 1100px up; below that it's a bar pinned to the
  top with a Sections button that opens the list. `app.js` marks the section on screen (`aria-current`, the last one
  whose top has passed a third of the way down) and names it in the phone bar.
- **Find a town.** One town at a time, the usual pattern for a long piece where every chart has the same dots.
  `matchTowns()` (every typed word starts a word of the name, then any substring) feeds an ARIA combobox in the
  sidebar; picking, or clicking a dot (a second tap on touch), sets `?town=`, rings and labels the town on every main
  chart and split panel (`markTown()`), and fades the rest.
- **Gosnold and Monroe** are left out of everything but the statewide totals (under 50 households, no income).

## Testing and deploy

- `npm test`: data integrity (351 towns in all three files, sane counts), a town worked by hand, every figure the
  prose states, partial r checked against a residual regression, groups that hold every vote, the table's symmetry.
- `npm run test:e2e`: Playwright at desktop and phone size: every number filled in, chart and dot counts, tooltips,
  the table, no sideways scrolling, a phone tap, axe on both pages.
- Pushing to `main` runs both in GitHub Actions (the shared workflow in
  [csciuto/app-template](https://github.com/csciuto/app-template)); only if they pass is the site stamped with
  a version and published to GitHub Pages.

## Known limits

- ACS five-year estimates are noisy in small towns (Truro's 25–34 count is 2), and median income is top-coded at
  $250,001.
- Town-level patterns say nothing certain about how individuals voted.
- Charts' tooltips work by pointer or tap; the figures they show are summarized in the text, not reachable by
  keyboard dot by dot.
