# AccessLens: website accessibility auditor
Built an accessibility auditing tool with Playwright and axe-core, with custom checks, element screenshots, run history and HTML reports. Added regression testing in GitHub Actions that fails a pull request when new serious issues appear on a test page.

![Accessibility report](docs/report.png)

*The HTML report: trend table across runs, plus every finding with its element.*

![Regression check](docs/regress.png)

*The regression check: a new critical issue is caught and the build fails (exit code 1).*

## What it does
- Opens pages in a real browser and checks them against WCAG 2.0 to 2.2 rules
- Takes screenshots of the worst failing elements first
- Saves each run so results can be compared over time
- Generates an HTML report with a trend table
- Compares a run to a baseline and fails (exit code 1) on new critical or serious issues
- Optional: sends screenshots to Claude for plain-language explanations and fixes

## Quick start
```
npm install
npx playwright install chromium
node src/cli.js audit https://example.com --no-ai
node src/cli.js report
```

## Regression testing
```
node src/cli.js baseline    # save the current state as accepted
node src/cli.js audit <url> --no-ai
node src/cli.js regress     # exit code 1 if new critical/serious issues appear
```
A GitHub Actions workflow in `.github/workflows` runs this on pull requests.

## Optional AI analysis
Set `ANTHROPIC_API_KEY` and run the audit without `--no-ai`.
The tool works fully without it.

## Limitations
- Automated tools find only a portion of real accessibility problems.
  Manual testing with a keyboard and screen reader is still needed.
- AI explanations can be wrong, so they are labeled with a false-positive risk.
- Screenshots are limited to 10 elements per page and skip shadow DOM and iframes.
- Issues are matched by CSS selector, so a big markup change can show an old
  issue as new.

## Roadmap
- Keyboard and focus-order testing
- Sitemap crawling
- Summary score in the report

## Web page
Run `node src/server.js`, open http://localhost:3000, and paste a web address.
It runs only on your own computer.

## Accuracy test
`node src/evaluate.js` audits a test page with 8 planted problems.
AccessLens detected 8 of 8.

Two of the checks (useless image descriptions and mouse-only controls) are my own,
written for cases on this test page, so this score does not show
how the tool performs on other sites.

![GitHub Action catching a new issue](docs/ci-fail.png)