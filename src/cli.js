#!/usr/bin/env node
import fs from 'node:fs/promises';
import { auditUrls } from './audit.js';
import { enrichPages } from './ai.js';
import { saveRun, listRuns, latestRun, setBaseline, getBaseline } from './store.js';
import { diffRuns, summarize } from './regress.js';
import { writeReport } from './report.js';

const cmd = process.argv[2];
const config = JSON.parse(await fs.readFile('config.json', 'utf8'));

if (cmd === 'audit') {
  const cliUrls = process.argv.slice(3).filter((a) => !a.startsWith('--'));
  const urls = cliUrls.length ? cliUrls : config.urls;
  const id = new Date().toISOString().replace(/[:.]/g, '-');
  const startedAt = new Date().toISOString();
  console.log(`Auditing ${urls.length} page(s)...`);
  let pages = await auditUrls(urls, { runId: id, maxShots: config.maxShotsPerPage });

  // A page that did not load has not been checked, so never save it as a clean result.
  const failed = pages.filter((p) => p.error);
  if (failed.length) {
    for (const p of failed) console.error(`Could not check ${p.url}: ${p.error.split('\n')[0]}`);
    console.error('Audit failed. Nothing was saved.');
    process.exit(2);
  }

  if (!process.argv.includes('--no-ai')) pages = await enrichPages(pages, { maxFindings: config.maxAiFindingsPerPage });
  const run = { id, startedAt, pages };
  await saveRun(run);
  console.log('Violations by impact:', summarize(run));
  console.log(`Saved run ${id}`);
} else if (cmd === 'report') {
  const runs = await listRuns();
  if (!runs.length) { console.error('No runs yet. Run `npm run audit` first.'); process.exit(2); }
  console.log('Wrote', await writeReport(runs, await getBaseline()));
} else if (cmd === 'baseline') {
  const run = await latestRun();
  if (!run) { console.error('No runs yet.'); process.exit(2); }
  await setBaseline(run.id);
  console.log('Baseline set to', run.id);
} else if (cmd === 'regress') {
  const baseline = await getBaseline();
  const current = await latestRun();
  if (!baseline || !current) { console.error('Need a baseline and a run.'); process.exit(2); }
  const { added, fixed } = diffRuns(baseline, current);
  const blocking = added.filter((v) => config.failOnImpact.includes(v.impact));
  console.log(`New: ${added.length} (blocking: ${blocking.length}), Fixed: ${fixed.length}`);
  for (const v of blocking) console.log(`  [${v.impact}] ${v.rule} @ ${v.fingerprint.split('|')[0]} -> ${v.selector}`);
  process.exit(blocking.length ? 1 : 0);
} else {
  console.log('Usage: a11y <audit [urls...] [--no-ai] | report | baseline | regress>');
}