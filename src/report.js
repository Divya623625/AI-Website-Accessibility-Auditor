import fs from 'node:fs/promises';
import path from 'node:path';
import { summarize, diffRuns } from './regress.js';

const LEVELS = ['critical', 'serious', 'moderate', 'minor'];
const rank = (v) => LEVELS.indexOf(v.impact);
const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function inline(p) {
  if (!p) return '';
  try { return `data:image/png;base64,${(await fs.readFile(p)).toString('base64')}`; } catch { return ''; }
}

async function itemHtml(v, isNew) {
  const shot = await inline(v.shot);
  return `<div class="item">${isNew ? '<span class="badge new">NEW</span> ' : ''}<code>${esc(v.selector)}</code>
    ${shot ? `<p><img src="${shot}" alt="Screenshot of failing element"></p>` : ''}
    <pre>${esc(v.html)}</pre>
    ${v.ai ? `<div><b>Context:</b> ${esc(v.ai.what_it_is)}<br><b>Impact:</b> ${esc(v.ai.user_impact)}<br>
      <b>Visual notes:</b> ${esc(v.ai.visual_notes)}<br><b>Suggested fix:</b><pre>${esc(v.ai.fix)}</pre>
      <small>False-positive risk: ${esc(v.ai.false_positive_risk)}</small></div>` : ''}
  </div>`;
}

// One group per rule, worst first, then the most repeated.
async function groupsHtml(violations, newSet) {
  const groups = new Map();
  for (const v of violations) groups.set(v.rule, [...(groups.get(v.rule) || []), v]);
  const sorted = [...groups.values()].sort((a, b) => rank(a[0]) - rank(b[0]) || b.length - a.length);

  let out = '';
  for (const list of sorted) {
    const first = list[0];
    const newCount = list.filter((v) => newSet.has(v.fingerprint)).length;
    let items = '';
    for (const v of list) items += await itemHtml(v, newSet.has(v.fingerprint));
    out += `<details class="${esc(first.impact)}"${newCount ? ' open' : ''}>
      <summary><span class="badge level">${esc(first.impact)}</span> ${esc(first.help)} (${list.length})
      ${newCount ? `<span class="badge new">${newCount} NEW</span>` : ''}</summary>
      <p>Rule: ${esc(first.rule)}. <a href="${esc(first.helpUrl)}">How to fix it</a></p>${items}</details>`;
  }
  return out;
}

export async function writeReport(runs, baseline, outPath = 'report/index.html') {
  const run = runs.at(-1);
  const diff = baseline && baseline.id !== run.id ? diffRuns(baseline, run) : null;
  const newSet = new Set(diff?.added.map((v) => v.fingerprint) || []);
  const totals = summarize(run);

  const cards = [['Pages checked', run.pages.filter((p) => !p.error).length],
    ...LEVELS.map((l) => [l[0].toUpperCase() + l.slice(1), totals[l] || 0])]
    .map(([name, n]) => `<div><b>${n}</b>${name}</div>`).join('');

  const trend = runs.slice(-15).map((r) => {
    const s = summarize(r);
    return `<tr><td>${esc(r.startedAt.slice(0, 16))}</td>${LEVELS.map((l) => `<td>${s[l] || 0}</td>`).join('')}</tr>`;
  }).join('');

  let body = '';
  for (const p of run.pages) {
    body += `<h2>${esc(p.url)}</h2>`;
    if (p.error) { body += `<p>Failed: ${esc(p.error)}</p>`; continue; }
    if (p.visualReview) {
      body += `<p><b>Visual review (AI):</b> ${esc(p.visualReview.overall || '')}</p><ul>` +
        (p.visualReview.issues || []).map((i) => `<li>[${esc(i.severity)}] ${esc(i.issue)} <em>(${esc(i.where)})</em></li>`).join('') + '</ul>';
    }
    body += p.violations.length ? await groupsHtml(p.violations, newSet) : '<p>No automatic problems found.</p>';
  }

  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Accessibility report</title>
<style>
:root{--bg:#fff;--fg:#1a1a1a;--card:#f5f5f7;--bd:#ddd}
@media(prefers-color-scheme:dark){:root{--bg:#161618;--fg:#eee;--card:#222226;--bd:#444}}
body{font:16px/1.5 system-ui,sans-serif;background:var(--bg);color:var(--fg);max-width:960px;margin:2rem auto;padding:0 1rem}
a{color:inherit}
.cards{display:flex;flex-wrap:wrap;gap:1rem}.cards div{background:var(--card);border:1px solid var(--bd);border-radius:8px;padding:.75rem 1.25rem}.cards b{display:block;font-size:2rem}
details{background:var(--card);border:1px solid var(--bd);border-radius:8px;padding:.75rem 1rem;margin:.75rem 0}summary{cursor:pointer;font-weight:600}
.item{border-top:1px solid var(--bd);padding-top:.75rem;margin-top:.75rem}
.badge{padding:2px 8px;border-radius:4px;background:#555;color:#fff;font-size:12px;text-transform:uppercase}
.critical .level{background:#b00020}.serious .level{background:#9a4a00}.badge.new{background:#0b6bcb}
code{overflow-wrap:anywhere}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:rgba(127,127,127,.15);padding:.5rem;border-radius:4px}
img{max-width:100%;border:1px solid var(--bd)}table{border-collapse:collapse}td,th{border:1px solid var(--bd);padding:4px 10px}
</style>
<h1>Accessibility report</h1>
<p>Run ${esc(run.id)} - ${esc(run.startedAt)}</p>
${diff ? `<p><b>vs baseline:</b> ${diff.added.length} new, ${diff.fixed.length} fixed, ${diff.unchanged} unchanged</p>` : ''}
<div class="cards">${cards}</div>
<h2>Trend</h2><table><tr><th>Run</th><th>Critical</th><th>Serious</th><th>Moderate</th><th>Minor</th></tr>${trend}</table>
${body}</html>`;
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, html);
  return outPath;
}