# Massachusetts Question 7

Who voted against Question 7? Massachusetts towns, 2026.

**Live:** [corey.sciu.to/ma-question-7](https://corey.sciu.to/ma-question-7/)

How it's built: [ARCHITECTURE.md](ARCHITECTURE.md).

Built with [Claude Code](https://claude.com/claude-code).

An explainer of how all 351 Massachusetts towns voted on 2026's Question 7 (cutting minimum lot sizes for
single-family homes), set against Healey's margin for governor, the share of owner-occupied homes, income, density,
distance to Boston, median age, the share of residents aged 25–34 and education. Each chart plots every town, a
voter-weighted trend line and the median voter; a table shows how the measures move together.

## Development

No build step: plain HTML, CSS and JavaScript, with d3 from a CDN. Each push to `main` runs the tests in GitHub
Actions and, if they pass, publishes to GitHub Pages with a version stamp.

```bash
npm run serve                                     # http://localhost:8096
npm install && npx playwright install chromium   # first time only
npm test                                          # unit tests (node --test)
npm run test:e2e                                  # browser tests, desktop and phone, with accessibility checks
npm run screenshot                                # refreshes preview.png, used for link previews
npm run data                                      # rebuilds data.js from data/*.csv
```

Data: Massachusetts Secretary of the Commonwealth (2026 election results by town) and U.S. Census Bureau, ACS
2020–24 five-year estimates via Census Reporter. The CSVs in `data/` are the source; see `help.html` for details.
