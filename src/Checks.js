// Our own checks, for problems axe-core does not report.
export async function extraChecks(page, url) {
  const found = await page.evaluate(() => {
    const selectorFor = (el) => {
      if (el.id) return `#${CSS.escape(el.id)}`;
      const parts = [];
      for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
        const same = [...(n.parentElement?.children ?? [])].filter((c) => c.tagName === n.tagName);
        parts.unshift(n.tagName.toLowerCase() + (same.length > 1 ? `:nth-of-type(${same.indexOf(n) + 1})` : ''));
      }
      return parts.join(' > ');
    };
    const results = [];
    const add = (el, rule) => results.push({ rule, selector: selectorFor(el), html: el.outerHTML.slice(0, 300) });

    for (const img of document.querySelectorAll('img[alt]')) {
      if (/^(image|img|photo|picture|graphic)$|\.(png|jpe?g|gif|svg|webp)$/i.test(img.alt.trim())) add(img, 'useless-alt');
    }
    for (const el of document.querySelectorAll('[onclick]')) {
      if (!el.matches('a[href], button, input, select, textarea, summary, [tabindex]')) add(el, 'mouse-only');
    }
    return results;
  });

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
  };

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