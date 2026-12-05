import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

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

async function auditOne(browser, url, shotDir, idx, maxShots) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 });
    const axe = await new AxeBuilder({ page }).withTags(TAGS).analyze();

    const pageShot = path.join(shotDir, `page-${idx}.png`);
    await page.screenshot({ path: pageShot });

    const violations = [];
    let shots = 0;
    for (const v of axe.violations) {
      for (const node of v.nodes) {
        const selector = node.target.join(' >> ');
        let shot = null;
        if (shots < maxShots) {
          try {
            // Only top-level selectors can be located directly (skips shadow/iframe chains)
            if (node.target.length === 1) {
              const loc = page.locator(node.target[0]).first();
              await loc.scrollIntoViewIfNeeded({ timeout: 2000 });
              shot = path.join(shotDir, `el-${idx}-${shots}.png`);
              await loc.screenshot({ path: shot, timeout: 3000 });
              shots++;
            }
          } catch { shot = null; }
        }
        violations.push({
          fingerprint: `${url}|${v.id}|${selector}`,
          rule: v.id,
          impact: v.impact,
          help: v.help,
          helpUrl: v.helpUrl,
          wcag: v.tags.filter((t) => t.startsWith('wcag')),
          selector,
          html: node.html,
          summary: node.failureSummary,
          shot,
          ai: null,
        });
      }
    }
    return { url, title: await page.title(), pageShot, violations, passes: axe.passes.length, error: null };
  } catch (e) {
    return { url, title: null, pageShot: null, violations: [], passes: 0, error: String(e.message || e) };
  } finally {
    await ctx.close();
  }
}
