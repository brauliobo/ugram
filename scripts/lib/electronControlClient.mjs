import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import WebSocket from 'ws';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const DEFAULT_METADATA_PATH = process.env.UGRAM_ELECTRON_DEV_CONTROL_METADATA ||
  path.join(ROOT, 'tmp', 'electron-dev-control.json');
export const DEFAULT_TIMEOUT_MS = 15000;

export const MULTIMODAL_MODES = ['telegram', 'x', 'whatsapp', 'reddit'];
export const VIEW_TARGETS = [...MULTIMODAL_MODES, 'shell'];
export const CONTROL_TARGETS = [...VIEW_TARGETS, 'main'];
export const BRIDGE_TARGETS = [...MULTIMODAL_MODES, 'bridge'];
export const INPUT_EVENT_TYPES = [
  'mouseMoved',
  'mousePressed',
  'mouseReleased',
  'mouseWheel',
  'char',
  'keyDown',
  'keyUp',
  'rawKeyDown'
];

export async function readControlMetadata(metadataPath = DEFAULT_METADATA_PATH) {
  let metadata;
  try {
    const raw = await readFile(metadataPath, 'utf8');
    metadata = JSON.parse(raw);
  } catch(error) {
    throw new Error(`Electron dev control is not running (could not read ${metadataPath}). Start Ugram with \`pnpm electron:control\`.`);
  }

  if(!metadata?.host || !metadata?.port || !metadata?.path || !metadata?.token) {
    throw new Error(`Electron dev control metadata at ${metadataPath} is incomplete.`);
  }

  return metadata;
}

export async function sendRawControlRequest(request, options = {}) {
  const metadataPath = options.metadataPath || DEFAULT_METADATA_PATH;
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
  const WebSocketImpl = options.WebSocket || WebSocket;
  const metadata = await readControlMetadata(metadataPath);
  const method = request?.method || 'unknown';

  return new Promise((resolve, reject) => {
    const socket = new WebSocketImpl(`ws://${metadata.host}:${metadata.port}${metadata.path}`, {
      headers: {Authorization: `Bearer ${metadata.token}`}
    });

    let settled = false;
    const finish = (err, value) => {
      if(settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      try {
        socket.close();
      } catch(error) {}
      if(err) {
        reject(err);
      } else {
        resolve(value);
      }
    };

    const timer = setTimeout(() => {
      finish(new Error(`Electron dev control request "${method}" timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    socket.once('open', () => {
      socket.send(JSON.stringify({id: 1, ...request}));
    });

    socket.once('message', (data) => {
      try {
        const response = JSON.parse(data.toString());
        finish(null, response);
      } catch(error) {
        finish(new Error(`Invalid JSON response from Electron dev control: ${error.message}`));
      }
    });

    socket.once('error', (error) => {
      finish(new Error(`Failed to connect to Electron dev control (${error.message}). Is \`pnpm electron:control\` running?`));
    });

    socket.once('close', (code) => {
      if(!settled) {
        finish(new Error(`Electron dev control socket closed unexpectedly (code ${code})`));
      }
    });
  });
}

export async function sendControlRequest(method, params, options = {}) {
  const request = {
    method,
    ...(params !== undefined ? {params} : {})
  };
  const response = await sendRawControlRequest(request, options);

  if(response.error) {
    throw new Error(response.error.message || response.error.code || 'Control request failed');
  }

  return response.result;
}
