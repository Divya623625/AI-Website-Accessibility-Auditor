# a11y-auditor

AI-assisted accessibility auditing: Playwright + axe-core + Claude visual analysis,
with run history, HTML reports, and regression gating for CI.

## Setup
    npm install
    npx playwright install chromium
    export ANTHROPIC_API_KEY=sk-ant-...   # optional; use --no-ai to skip

## Use
    npm run audit                 # audit URLs in config.json (or pass URLs as args)
    npm run baseline              # mark the latest run as the accepted baseline
    npm run report                # writes report/index.html
    npm run regress               # exit 1 if NEW critical/serious issues vs baseline

Commit data/baseline.json and the baseline run JSON so CI can compare against it.
Note: automated tools catch only a portion of WCAG issues; manual testing is still required.
