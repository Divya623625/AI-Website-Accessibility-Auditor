// Run "node src/evaluate.js" from the a11y-auditor folder.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { auditUrls } from './audit.js';

// The answer key: every problem planted in test/planted.html.
const planted = [
  { name: 'Page has no language', rule: 'html-has-lang' },
  { name: 'Image has no description', rule: 'image-alt', id: 'no-alt' },
  { name: 'Input has no label', rule: 'label', id: 'no-label' },
  { name: 'Text is too light', rule: 'color-contrast', id: 'faint' },
  { name: 'Button has no name', rule: 'button-name', id: 'no-name' },
  { name: 'Link has no name', rule: 'link-name', id: 'empty-link' },
  { name: 'Image description is useless', id: 'useless-alt' },
  { name: 'Control works only with a mouse', id: 'click-only' },
  { name: 'Keyboard focus is invisible', rule: 'focus-not-visible', id: 'no-focus' },
];

const url = pathToFileURL(path.resolve('test/planted.html')).href;
const [page] = await auditUrls([url], { runId: 'latest', dataDir: 'data/eval', maxShots: 0 });
if (page.error) {
  console.error(page.error);
  process.exit(2);
}

const matches = (p, v) =>
  (!p.rule || v.rule === p.rule) && (!p.id || v.html.includes(`id="${p.id}"`));

let detected = 0;
for (const p of planted) {
  const found = page.violations.some((v) => matches(p, v));
  if (found) detected++;
  console.log(`${found ? 'FOUND ' : 'MISSED'}  ${p.name}`);
}

const extra = page.violations.filter((v) => !planted.some((p) => matches(p, v)));
console.log(`\nDetected ${detected}/${planted.length}, missed ${planted.length - detected}, extra reports ${extra.length}`);
for (const v of extra) console.log(`  extra: ${v.rule} at ${v.selector}`);