// Our own checks, for problems axe-core does not report.
const info = {
  'useless-alt': {
    help: 'Image description does not say what the image shows',
    helpUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html',
    wcag: ['wcag111'],
    summary: 'Replace the alt text with a short description of what the image shows or does.',
  },
  'mouse-only': {
    help: 'Clickable element may not work with a keyboard',
    helpUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html',
    wcag: ['wcag211'],
    summary: 'Use a real <button> so it can be reached and pressed with a keyboard.',
  },
  'focus-not-visible': {
    help: 'No visible sign when selected with the keyboard',
    helpUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html',
    wcag: ['wcag247'],
    summary: 'Check by hand, then add a clear :focus-visible style such as an outline.',
  },
};

export async function extraChecks(page, url) {
  // Helpers that live inside the web page.
  await page.evaluate(() => {
    const selectorFor = (el) => {
      if (el.id) return `#${CSS.escape(el.id)}`;
      const parts = [];
      for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
        const same = [...(n.parentElement?.children ?? [])].filter((c) => c.tagName === n.tagName);
        parts.unshift(n.tagName.toLowerCase() + (same.length > 1 ? `:nth-of-type(${same.indexOf(n) + 1})` : ''));
      }
      return parts.join(' > ');
    };
    const look = (el) => {
      const s = getComputedStyle(el);
      const outline = s.outlineStyle === 'none' || s.outlineWidth === '0px' ? '' : `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`;
      return [outline, s.boxShadow, s.borderColor, s.borderWidth, s.backgroundColor, s.color, s.textDecorationLine].join('|');
    };
    const describe = (el, rule) => ({ rule, selector: selectorFor(el), html: el.outerHTML.slice(0, 300) });
    document.activeElement?.blur();
    const before = new Map([...document.querySelectorAll('*')].map((el) => [el, look(el)]));
    window.__a11y = { describe, look, before, seen: new Set() };
  });

  const found = await page.evaluate(() => {
    const { describe } = window.__a11y;
    const results = [];
    for (const img of document.querySelectorAll('img[alt]')) {
      if (/^(image|img|photo|picture|graphic)$|\.(png|jpe?g|gif|svg|webp)$/i.test(img.alt.trim())) results.push(describe(img, 'useless-alt'));
    }
    for (const el of document.querySelectorAll('[onclick]')) {
      if (!el.matches('a[href], button, input, select, textarea, summary, [tabindex]')) results.push(describe(el, 'mouse-only'));
    }
    return results;
  });

  // Press Tab through the page (at most 100 times).
  for (let i = 0; i < 100; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(50);
    const step = await page.evaluate(() => {
      const { describe, look, before, seen } = window.__a11y;
      const el = document.activeElement;
      if (!el || el === document.body || seen.has(el)) return { done: true };
      seen.add(el);
      const unchanged = el.tagName !== 'IFRAME' && before.get(el) === look(el);
      return { problem: unchanged ? describe(el, 'focus-not-visible') : null };
    });
    if (step.done) break;
    if (step.problem) found.push(step.problem);
  }
  await page.evaluate(() => document.activeElement?.blur());

  return found.map((f) => ({
    ...f,
    ...info[f.rule],
    impact: 'serious',
    fingerprint: `${url}|${f.rule}|${f.selector}`,
    shot: null,
    ai: null,
    _target: [f.selector],
  }));
}