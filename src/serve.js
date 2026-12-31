// Serves test/page.html at the same address on your computer and on GitHub.
import http from 'node:http';
import fs from 'node:fs/promises';

http.createServer(async (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(await fs.readFile('test/page.html'));
}).listen(8123, '127.0.0.1', () => console.log('Test page at http://127.0.0.1:8123/'));