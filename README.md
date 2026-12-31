# AccessLens: website accessibility auditor

A tool that checks web pages for accessibility problems using Playwright and axe-core, and warns when a change adds new ones.

![Accessibility report](docs/report.png)

*The HTML report: counts by severity, a trend table and problems grouped by type.*

## What it does
- Opens pages in a real browser and checks them with axe-core (WCAG 2.0 to 2.2 A and AA rules, plus best practices)
- Adds its own checks for useless image descriptions, mouse-only controls and invisible keyboard focus
- Takes screenshots of failing elements, most serious first
- Saves command-line audits so results can be compared over time
- Creates an HTML report with problems grouped and sorted by severity

## Quick start
```
npm install
npx playwright install chromium
node src/cli.js audit https://example.com --no-ai
node src/cli.js report
```
The report is in `report/index.html`.

## Web page
Run `node src/server.js`, open http://localhost:3000 and paste a web address.
It runs only on your own computer.

## Check several pages
`node src/crawl.js https://example.com 5` checks the starting page and pages it
links to on the same site (up to 25). Results are in `report/site.html`.

## Regression testing
```
node src/cli.js audit <url> --no-ai
node src/cli.js baseline    # accept the current state
node src/cli.js audit <url> --no-ai
node src/cli.js regress     # exit code 1 if new critical or serious issues appear
```
Use the same address each time.

![Regression check](docs/regress.png)

GitHub Actions runs the automated tests and this check on the test page for every push and pull request.

![GitHub Action catching a new issue](docs/ci-fail.png)

## Accuracy test
`node src/evaluate.js` audits a test page with 9 planted problems.
AccessLens detected 9 of 9.

Three of the checks are my own, written for cases on this test page,
so this score does not show how the tool performs on other sites.

## Optional AI analysis
The code can send screenshots to Claude for explanations if `ANTHROPIC_API_KEY`
is set (run the audit without `--no-ai`). I have not tested this feature yet.

## Limitations
- Automated checks find only some accessibility problems. Keyboard and screen reader testing by a person is still needed.
- The keyboard check covers up to 100 Tab presses, does not judge focus order and can report false positives.
- Multi-page checking only follows links found on the starting page.
- A large change to a page's markup can make old problems look new.