import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { extraChecks } from './checks.js';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const RANK = { critical: 0, serious: 1, moderate: 2, minor: 3 };

export async function auditUrls(urls, { runId, dataDir = 'data', maxShots = 10 }) {
  const shotDir = path.join(dataDir, 'shots', runId);
  await fs.mkdir(shotDir, { recursive: true });
  const browser = await chromium.launch();
  const pages = [];
  try {
    for (const [i, url] of urls.entries()) {
      pages.push(await auditOne(browser, url, shotDir, i, maxShots));
    }
  } finally {
    await browser.close();
  }
  return pages;
}

// Worst impact first, and one example of each rule before any repeats.
function screenshotOrder(violations) {
  const sorted = violations
    .map((v, i) => ({ v, i }))
    .sort((a, b) => (RANK[a.v.impact] ?? 9) - (RANK[b.v.impact] ?? 9));
  const seenRules = new Set();
  const firstPass = [];
  const secondPass = [];
  for (const item of sorted) {
    if (!seenRules.has(item.v.rule)) {
      seenRules.add(item.v.rule);
      firstPass.push(item.i);
    } else {
      secondPass.push(item.i);
    }
  }
  return [...firstPass, ...secondPass];
}

async function auditOne(browser, url, shotDir, idx, maxShots) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 });
    const axe = await new AxeBuilder({ page }).withTags(TAGS).analyze();

    const pageShot = path.join(shotDir, `page-${idx}.png`);
    await page.screenshot({ path: pageShot });

    const violations = [];
    for (const v of axe.violations) {
      for (const node of v.nodes) {
        violations.push({
          fingerprint: `${url}|${v.id}|${node.target.join(' >> ')}`,
          rule: v.id,
          impact: v.impact,
          help: v.help,
          helpUrl: v.helpUrl,
          wcag: v.tags.filter((t) => t.startsWith('wcag')),
          selector: node.target.join(' >> '),
          html: node.html,
          summary: node.failureSummary,
          shot: null,
          ai: null,
          _target: node.target,
        });
      }
    }
    violations.push(...(await extraChecks(page, url)));

    let shots = 0;
    for (const i of screenshotOrder(violations)) {
      if (shots >= maxShots) break;
      const v = violations[i];
      if (v._target.length !== 1) continue; // skip shadow DOM / iframe selectors
      try {
        const loc = page.locator(v._target[0]).first();
        await loc.scrollIntoViewIfNeeded({ timeout: 2000 });
        const file = path.join(shotDir, `el-${idx}-${shots}.png`);
        await loc.screenshot({ path: file, timeout: 3000 });
        v.shot = file;
        shots++;
      } catch {
        // could not capture this element, try the next one
      }
    }
    for (const v of violations) delete v._target;

    return { url, title: await page.title(), pageShot, violations, passes: axe.passes.length, error: null };
  } catch (e) {
    return { url, title: null, pageShot: null, violations: [], passes: 0, error: String(e.message || e) };
  } finally {
    await ctx.close();
  }
}