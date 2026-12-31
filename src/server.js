// AccessLens web page: run "node src/server.js" from the a11y-auditor folder.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { auditUrls } from './audit.js';

const PORT = 3000;
let busy = false;

const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': `${type}; charset=utf-8` });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
};

const toDataUrl = async (file) =>
  file ? `data:image/png;base64,${(await fs.readFile(file)).toString('base64')}` : null;

async function runAudit(address) {
  // Kept apart from data/runs so web checks never disturb your regression baseline.
  const runId = new Date().toISOString().replace(/[:.]/g, '-');
  const [page] = await auditUrls([address], { runId, dataDir: 'data/web', maxShots: 10 });
  if (page.error) throw new Error(page.error.split('\n')[0]);
  for (const v of page.violations) v.shot = await toDataUrl(v.shot);
  page.pageShot = null;
  return page;
}

http.createServer(async (req, res) => {
  // Only answer requests addressed to this computer.
  if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(req.headers.host)) {
    return send(res, 403, { error: 'Not allowed.' });
  }
  if (req.method === 'GET' && req.url === '/') {
    return send(res, 200, await fs.readFile(path.join('web', 'index.html'), 'utf8'), 'text/html');
  }
  if (req.method !== 'POST' || req.url !== '/audit') return send(res, 404, { error: 'Not found.' });
  if (req.headers['content-type'] !== 'application/json') return send(res, 415, { error: 'Send JSON.' });
  if (busy) return send(res, 429, { error: 'A check is already running. Wait for it to finish.' });

  let address;
  try {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 5000) throw new Error('too long');
    }
    address = new URL(JSON.parse(body).url);
    if (!['http:', 'https:'].includes(address.protocol)) throw new Error('bad protocol');
  } catch {
    return send(res, 400, { error: 'Enter a web address that starts with http:// or https://' });
  }

  busy = true;
  try {
    send(res, 200, await runAudit(address.href));
  } catch (e) {
    send(res, 500, { error: `Could not check that page. ${e.message}` });
  } finally {
    busy = false;
  }
}).listen(PORT, '127.0.0.1', () => console.log(`AccessLens is running at http://localhost:${PORT}`));