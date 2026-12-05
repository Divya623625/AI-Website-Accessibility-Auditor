import fs from 'node:fs/promises';
import path from 'node:path';
import { summarize, diffRuns } from './regress.js';

const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function inline(p) {
  if (!p) return '';
  try { return `data:image/png;base64,${(await fs.readFile(p)).toString('base64')}`; } catch { return ''; }
}

export async function writeReport(runs, baseline, outPath = 'report/index.html') {
  const run = runs.at(-1);
  const diff = baseline && baseline.id !== run.id ? diffRuns(baseline, run) : null;
  const newSet = new Set(diff?.added.map((v) => v.fingerprint) || []);

  const trend = runs.slice(-15).map((r) => {
    const s = summarize(r);
    return `<tr><td>${esc(r.startedAt.slice(0, 16))}</td><td>${s.critical}</td><td>${s.serious}</td><td>${s.moderate}</td><td>${s.minor}</td></tr>`;
  }).join('');

  let body = '';
  for (const p of run.pages) {
    body += `<h2>${esc(p.url)}</h2>`;
    if (p.error) { body += `<p class="err">Failed: ${esc(p.error)}</p>`; continue; }
    if (p.visualReview) {
      body += `<div class="card"><b>Visual review (AI):</b> ${esc(p.visualReview.overall || '')}<ul>` +
        (p.visualReview.issues || []).map((i) => `<li>[${esc(i.severity)}] ${esc(i.issue)} <em>(${esc(i.where)})</em></li>`).join('') + '</ul></div>';
    }
    for (const v of p.violations) {
      const shot = await inline(v.shot);
      body += `<div class="card ${esc(v.impact)}">
        <span class="badge">${esc(v.impact)}</span> ${newSet.has(v.fingerprint) ? '<span class="badge new">NEW</span>' : ''}
        <b>${esc(v.rule)}</b> - ${esc(v.help)} <a href="${esc(v.helpUrl)}">docs</a>
        <div><code>${esc(v.selector)}</code></div>
        ${shot ? `<img src="${shot}" alt="Screenshot of failing element">` : ''}
        <pre>${esc(v.html)}</pre>
        ${v.ai ? `<div class="ai"><b>Context:</b> ${esc(v.ai.what_it_is)}<br><b>Impact:</b> ${esc(v.ai.user_impact)}<br>
          <b>Visual notes:</b> ${esc(v.ai.visual_notes)}<br><b>Suggested fix:</b><pre>${esc(v.ai.fix)}</pre>
          <small>False-positive risk: ${esc(v.ai.false_positive_risk)}</small></div>` : ''}
      </div>`;
    }
  }

  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Accessibility report</title>
<style>
:root{--bg:#fff;--fg:#1a1a1a;--card:#f5f5f7;--bd:#ddd}
@media(prefers-color-scheme:dark){:root{--bg:#161618;--fg:#eee;--card:#222226;--bd:#444}}
body{font:16px/1.5 system-ui,sans-serif;background:var(--bg);color:var(--fg);max-width:960px;margin:2rem auto;padding:0 1rem}
.card{background:var(--card);border:1px solid var(--bd);border-radius:8px;padding:1rem;margin:1rem 0}
.badge{padding:2px 8px;border-radius:4px;background:#555;color:#fff;font-size:12px;text-transform:uppercase}
.critical .badge:first-child{background:#b00020}.serious .badge:first-child{background:#c75000}
.new{background:#0b6bcb!important}.ai{border-top:1px dashed var(--bd);margin-top:.5rem;padding-top:.5rem}
pre{overflow-x:auto;background:rgba(127,127,127,.15);padding:.5rem;border-radius:4px}
img{max-width:100%;border:1px solid var(--bd)}table{border-collapse:collapse}td,th{border:1px solid var(--bd);padding:4px 10px}
</style>
<h1>Accessibility report</h1>
<p>Run ${esc(run.id)} - ${esc(run.startedAt)}</p>
${diff ? `<p><b>vs baseline:</b> ${diff.added.length} new, ${diff.fixed.length} fixed, ${diff.unchanged} unchanged</p>` : ''}
<h2>Trend</h2><table><tr><th>Run</th><th>Critical</th><th>Serious</th><th>Moderate</th><th>Minor</th></tr>${trend}</table>
${body}</html>`;
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, html);
  return outPath;
}
