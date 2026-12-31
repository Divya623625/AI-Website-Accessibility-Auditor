// Checks a page and the pages it links to on the same site.
// Usage: node src/crawl.js <address> [number of pages]
import { chromium } from 'playwright';
import { auditUrls } from './audit.js';
import { writeReport } from './report.js';

const start = process.argv[2];
const limit = Math.min(Math.max(Number(process.argv[3]) || 5, 1), 25);
if (!/^https?:\/\//.test(start || '')) {
  console.error('Usage: node src/crawl.js https://example.com [number of pages]');
  process.exit(2);
}

async function findPages() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(start, { waitUntil: 'networkidle', timeout: 45000 });
    const home = new URL(page.url());
    const links = await page.$$eval('a[href]', (all) => all.map((a) => a.href));
    const found = new Set([home.href.split('#')[0]]);
    for (const link of links) {
      if (found.size >= limit) break;
      let next;
      try { next = new URL(link); } catch { continue; }
      if (next.origin !== home.origin) continue; // stay on the same site
      if (/\.(pdf|zip|png|jpe?g|gif|svg|mp4|docx?|xlsx?)$/i.test(next.pathname)) continue;
      next.hash = '';
      found.add(next.href);
    }
    return [...found];
  } finally {
    await browser.close();
  }
}

let urls;
try {
  urls = await findPages();
} catch (e) {
  console.error(`Could not open ${start}: ${e.message.split('\n')[0]}`);
  process.exit(2);
}

console.log(`Checking ${urls.length} page(s):`);
urls.forEach((u) => console.log(`  ${u}`));

// Saved apart from data/runs, so your regression baseline is not affected.
const id = new Date().toISOString().replace(/[:.]/g, '-');
const pages = await auditUrls(urls, { runId: id, dataDir: 'data/web', maxShots: 5 });
const run = { id, startedAt: new Date().toISOString(), pages };
const out = await writeReport([run], null, 'report/site.html');

const failed = pages.filter((p) => p.error).length;
const problems = pages.reduce((n, p) => n + p.violations.length, 0);
console.log(`\nChecked ${pages.length - failed} page(s), ${failed} failed, ${problems} problems found.`);
console.log(`Wrote ${out}`);
if (failed) process.exitCode = 2;