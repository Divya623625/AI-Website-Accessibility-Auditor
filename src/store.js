import fs from 'node:fs/promises';
import path from 'node:path';

const DIR = 'data';
const runsDir = path.join(DIR, 'runs');

export async function saveRun(run) {
  await fs.mkdir(runsDir, { recursive: true });
  await fs.writeFile(path.join(runsDir, `${run.id}.json`), JSON.stringify(run, null, 2));
}

export async function listRuns() {
  try {
    const files = (await fs.readdir(runsDir)).filter((f) => f.endsWith('.json')).sort();
    return Promise.all(files.map(async (f) => JSON.parse(await fs.readFile(path.join(runsDir, f), 'utf8'))));
  } catch { return []; }
}

export async function latestRun() {
  const runs = await listRuns();
  return runs.at(-1) || null;
}

export async function setBaseline(runId) {
  await fs.mkdir(DIR, { recursive: true });
  await fs.writeFile(path.join(DIR, 'baseline.json'), JSON.stringify({ runId }));
}

export async function getBaseline() {
  try {
    const { runId } = JSON.parse(await fs.readFile(path.join(DIR, 'baseline.json'), 'utf8'));
    return JSON.parse(await fs.readFile(path.join(runsDir, `${runId}.json`), 'utf8'));
  } catch { return null; }
}
