#!/usr/bin/env node
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import WebSocket from 'ws';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const metadataPath = process.env.UGRAM_ELECTRON_DEV_CONTROL_METADATA ||
  path.join(ROOT, 'tmp', 'electron-dev-control.json');
const method = process.argv[2];

if(!method) {
  console.error('Usage: pnpm electron:control:send <window.getState|window.minimize|window.maximize|window.unmaximize|window.restore|window.focus|window.toggleMaximize|window.close|renderer.evaluate> [renderer expression]');
  process.exit(2);
}

const metadata = JSON.parse(await readFile(metadataPath, 'utf8'));
const socket = new WebSocket(`ws://${metadata.host}:${metadata.port}${metadata.path}`, {
  headers: {Authorization: `Bearer ${metadata.token}`}
});

socket.once('open', () => {
  socket.send(JSON.stringify({
    id:     1,
    method,
    params: method === 'renderer.evaluate' ? {expression: process.argv.slice(3).join(' ')} : undefined
  }));
});

socket.once('message', (data) => {
  const response = JSON.parse(data.toString());
  const output = response.error || response.result;

  console.log(JSON.stringify(output, null, 2));
  socket.close();
  if(response.error) process.exitCode = 1;
});

socket.once('error', (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
