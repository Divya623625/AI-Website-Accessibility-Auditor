export const fingerprints = (run) =>
  new Map(run.pages.flatMap((p) => p.violations.map((v) => [v.fingerprint, v])));

export function diffRuns(baseline, current) {
  const b = fingerprints(baseline);
  const c = fingerprints(current);
  const added = [...c].filter(([k]) => !b.has(k)).map(([, v]) => v);
  const fixed = [...b].filter(([k]) => !c.has(k)).map(([, v]) => v);
  return { added, fixed, unchanged: c.size - added.length };
}

export function summarize(run) {
  const counts = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  for (const p of run.pages) for (const v of p.violations) counts[v.impact] = (counts[v.impact] || 0) + 1;
  return counts;
}
