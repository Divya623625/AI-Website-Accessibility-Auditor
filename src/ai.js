import Anthropic from '@anthropic-ai/sdk';
import fs from 'node:fs/promises';

const MODEL = process.env.A11Y_MODEL || 'claude-sonnet-5-5';
const ORDER = { critical: 0, serious: 1, moderate: 2, minor: 3 };

const SYSTEM = `You are a senior web accessibility engineer reviewing automated axe-core findings.
Respond with ONLY a JSON object, no prose, no markdown fences.`;

function parseJson(text) {
  const clean = text.replace(/```json|```/g, '').trim();
  try { return JSON.parse(clean); } catch { return null; }
}

async function img(p) {
  const data = (await fs.readFile(p)).toString('base64');
  return { type: 'image', source: { type: 'base64', media_type: 'image/png', data } };
}

export async function enrichPages(pages, { maxFindings = 8 } = {}) {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.warn('ANTHROPIC_API_KEY not set, skipping AI analysis.');
    return pages;
  }
  const client = new Anthropic();
  for (const p of pages) {
    if (p.error) continue;
    // 1) Per-violation contextual analysis (worst first, only ones with a screenshot)
    const ranked = p.violations
      .filter((v) => v.shot)
      .sort((a, b) => ORDER[a.impact] - ORDER[b.impact])
      .slice(0, maxFindings);
    for (const v of ranked) {
      try {
        const res = await client.messages.create({
          model: MODEL,
          max_tokens: 700,
          system: SYSTEM,
          messages: [{
            role: 'user',
            content: [
              await img(v.shot),
              { type: 'text', text:
`Page: ${p.url}
Rule: ${v.rule} (${v.impact}) - ${v.help}
WCAG: ${v.wcag.join(', ')}
Element HTML: ${v.html}
axe says: ${v.summary}

The image is a screenshot of this element. Return JSON:
{"what_it_is": "what this element is/does in context",
 "user_impact": "who is affected and how",
 "fix": "concrete corrected HTML/CSS snippet",
 "visual_notes": "anything visible in the screenshot that matters (contrast, size, icon-only, etc.)",
 "false_positive_risk": "low|medium|high"}` },
            ],
          }],
        });
        v.ai = parseJson(res.content.map((c) => c.text || '').join(''));
      } catch (e) {
        console.warn(`AI analysis failed for ${v.rule}: ${e.message}`);
      }
    }
    // 2) Page-level visual review for things axe can't detect
    try {
      const res = await client.messages.create({
        model: MODEL,
        max_tokens: 900,
        system: SYSTEM,
        messages: [{
          role: 'user',
          content: [
            await img(p.pageShot),
            { type: 'text', text:
`Screenshot of ${p.url}. Looking only at what is visible, flag likely accessibility
issues automated tools miss: information conveyed by color alone, tiny or low-prominence
text, unclear link/button affordance, confusing visual hierarchy or reading order,
cluttered layout, missing visible focus cues, text over busy imagery.
Return JSON: {"issues":[{"issue":"...","where":"...","severity":"low|medium|high"}],
"overall":"one sentence"}. Say so if you see nothing notable.` },
          ],
        }],
      });
      p.visualReview = parseJson(res.content.map((c) => c.text || '').join(''));
    } catch (e) {
      console.warn(`Visual review failed for ${p.url}: ${e.message}`);
    }
  }
  return pages;
}
