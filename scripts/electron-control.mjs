#!/usr/bin/env node
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import WebSocket from 'ws';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const metadataPath = process.env.UGRAM_ELECTRON_DEV_CONTROL_METADATA ||
  path.join(ROOT, 'tmp', 'electron-dev-control.json');
const method = process.argv[2];
const WINDOW_METHODS = [
  'window.getState',
  'window.minimize',
  'window.maximize',
  'window.unmaximize',
  'window.restore',
  'window.focus',
  'window.toggleMaximize',
  'window.close'
];
const INPUT_EVENT_TYPES = ['mouseMoved', 'mousePressed', 'mouseReleased', 'mouseWheel', 'char', 'keyDown', 'keyUp', 'rawKeyDown'];

function usage() {
  return `Usage:
  pnpm electron:control:send <${WINDOW_METHODS.join('|')}>
  pnpm electron:control:send renderer.evaluate <expression>
  pnpm electron:control:send renderer.input <${INPUT_EVENT_TYPES.join('|')}> [JSON parameters]

renderer.input dispatches one validated mouse or keyboard event through the
development-only CDP bridge. Coordinates are viewport pixels (0..32768).
Example:
  pnpm electron:control:send renderer.input mousePressed '{"x":120,"y":240,"button":"left"}'
  pnpm electron:control:send renderer.input mouseReleased '{"x":120,"y":240,"button":"left"}'
  pnpm electron:control:send renderer.input char '{"text":"hello"}'`;
}

function createRequest(method, argumentsList) {
  if(method === 'renderer.evaluate') {
    return {
      method,
      params: {expression: argumentsList.join(' ')}
    };
  }

  if(method === 'renderer.input') {
    const [type, serializedParams = '{}', ...extraArguments] = argumentsList;

    if(!type || extraArguments.length || !INPUT_EVENT_TYPES.includes(type)) {
      throw new Error(`renderer.input requires one event type from: ${INPUT_EVENT_TYPES.join(', ')}`);
    }

    let params;

    try {
      params = JSON.parse(serializedParams);
    } catch(error) {
      throw new Error('renderer.input parameters must be valid JSON');
    }

    if(!params || typeof params !== 'object' || Array.isArray(params)) {
      throw new Error('renderer.input parameters must be a JSON object');
    }

    if(Object.hasOwn(params, 'type')) {
      throw new Error('renderer.input event type belongs in the command argument, not the JSON parameters');
    }

    return {
      method,
      params: {type, ...params}
    };
  }

  return {method};
}

if(!method || method === '--help' || method === '-h') {
  console.error(usage());
  process.exit(method ? 0 : 2);
}

let request;

try {
  request = createRequest(method, process.argv.slice(3));
} catch(error) {
  console.error(`${error.message}\n\n${usage()}`);
  process.exit(2);
}

const metadata = JSON.parse(await readFile(metadataPath, 'utf8'));
const socket = new WebSocket(`ws://${metadata.host}:${metadata.port}${metadata.path}`, {
  headers: {Authorization: `Bearer ${metadata.token}`}
});

socket.once('open', () => {
  socket.send(JSON.stringify({id: 1, ...request}));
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
