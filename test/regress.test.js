import test from 'node:test';
import assert from 'node:assert/strict';
import { diffRuns, summarize } from '../src/regress.js';

const problem = (name, impact = 'critical') => ({ fingerprint: name, rule: name, impact });
const run = (...violations) => ({ pages: [{ violations }] });

test('reports a new problem', () => {
  const { added, fixed } = diffRuns(run(), run(problem('image-alt')));
  assert.equal(added.length, 1);
  assert.equal(fixed.length, 0);
});

test('reports nothing when nothing changed', () => {
  const { added, fixed } = diffRuns(run(problem('label')), run(problem('label')));
  assert.equal(added.length, 0);
  assert.equal(fixed.length, 0);
});

test('reports a fixed problem', () => {
  const { added, fixed } = diffRuns(run(problem('label')), run());
  assert.equal(added.length, 0);
  assert.equal(fixed.length, 1);
});

test('counts problems by severity', () => {
  const counts = summarize(run(problem('a'), problem('b'), problem('c', 'serious')));
  assert.equal(counts.critical, 2);
  assert.equal(counts.serious, 1);
});