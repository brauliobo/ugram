#!/usr/bin/env node
import {createServer} from 'node:net';
import {spawn} from 'node:child_process';
import {mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {getElectronLaunchArgs} from '../electron/displayBackend.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STATE_PATH = path.join(ROOT, 'tmp', 'electron-dev.json');
const PREFERRED_PORT = Number(process.env.ELECTRON_DEV_PORT || 18180);
const CONTROL_ENABLED = process.argv.includes('--control');

function canListen(port) {
  return new Promise((resolve) => {
    const server = createServer();
    server.unref();
    server.once('error', () => resolve(false));
    server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)));
  });
}

async function findPort(start) {
  for(let port = start; port < start + 20; ++port) {
    if(await canListen(port)) return port;
  }

  throw new Error(`No free port from ${start}`);
}

async function readState() {
  try {
    return JSON.parse(await readFile(STATE_PATH, 'utf8'));
  } catch(error) {
    return undefined;
  }
}

function isAlive(pid) {
  if(!pid) return false;

  try {
    process.kill(pid, 0);
    return true;
  } catch(error) {
    return false;
  }
}

function stopPid(pid) {
  if(!isAlive(pid)) return;

  try {
    process.kill(pid, 'SIGTERM');
  } catch(error) {}
}

async function stopPrevious() {
  const state = await readState();
  if(!state) return;

  stopPid(state.electronPid);
  stopPid(state.vitePid);
  await delay(200);
  stopPid(state.electronPid);
  stopPid(state.vitePid);
  await rm(STATE_PATH, {force: true});
}

async function waitForServer(url) {
  for(let attempt = 0; attempt < 150; ++attempt) {
    try {
      await fetch(url);
      return;
    } catch(error) {
      await delay(200);
    }
  }

  throw new Error(`Vite did not become ready at ${url}`);
}

function spawnChild(command, args, extraEnv) {
  const environment = {...process.env, ...extraEnv};

  delete environment.ELECTRON_RUN_AS_NODE;

  return spawn(command, args, {
    cwd:   ROOT,
    env:   environment,
    stdio: 'inherit'
  });
}

async function writeState(state) {
  await mkdir(path.dirname(STATE_PATH), {recursive: true});
  await writeFile(STATE_PATH, JSON.stringify(state));
}

async function main() {
  await stopPrevious();

  const port = await findPort(PREFERRED_PORT);
  const url = `http://localhost:${port}/`;
  const children = [];

  const shutdown = () => {
    for(const child of children) stopPid(child.pid);
  };

  process.on('SIGINT', () => {
    shutdown();
    process.exit(130);
  });
  process.on('SIGTERM', () => {
    shutdown();
    process.exit(143);
  });

  console.log(`[electron-dev] vite ${url}`);
  const vite = spawnChild('pnpm', ['exec', 'vite', '--port', String(port), '--strictPort', '--clearScreen', 'false']);
  children.push(vite);
  vite.on('exit', (code) => {
    if(code && code !== 0) {
      shutdown();
      process.exit(code);
    }
  });

  await writeState({port, vitePid: vite.pid});
  await waitForServer(url);

  const electron = spawnChild('pnpm', ['exec', 'electron', ...getElectronLaunchArgs(['.'])], {
    ELECTRON_DEV_SERVER_URL: url,
    UGRAM_ELECTRON_DEV_CONTROL: CONTROL_ENABLED ? '1' : '0'
  });
  children.push(electron);
  await writeState({port, vitePid: vite.pid, electronPid: electron.pid});

  electron.on('exit', (code) => {
    shutdown();
    rm(STATE_PATH, {force: true}).finally(() => process.exit(code ?? 0));
  });
}

main().catch((error) => {
  console.error(`[electron-dev] ${error.message}`);
  process.exit(1);
});
