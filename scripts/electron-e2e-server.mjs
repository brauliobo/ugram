#!/usr/bin/env node
import {createReadStream} from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixturePath = path.join(ROOT, 'e2e-electron', 'windowControls.html');
const port = Number(process.env.ELECTRON_E2E_PORT || 8101);

const server = http.createServer((request, response) => {
  if(request.url !== '/') {
    response.writeHead(404).end();
    return;
  }

  response.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'});
  createReadStream(fixturePath).pipe(response);
});

server.listen(port, '127.0.0.1');

function shutdown() {
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
