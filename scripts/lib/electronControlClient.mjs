import {readFile} from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

let cachedWebSocket;
async function loadOptionalWebSocket() {
  if(cachedWebSocket !== undefined) {
    return cachedWebSocket;
  }
  try {
    const mod = await import('ws');
    cachedWebSocket = mod.default || mod.WebSocket || null;
  } catch(_error) {
    cachedWebSocket = null;
  }
  return cachedWebSocket;
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const DEFAULT_METADATA_PATH = process.env.UGRAM_DEV_CONTROL_METADATA ||
  process.env.UGRAM_ELECTRON_DEV_CONTROL_METADATA ||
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

function sendHttpControlRequest(metadata, request, timeoutMs) {
  const method = request?.method || 'unknown';
  const payload = JSON.stringify({id: 1, ...request});

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (err, value) => {
      if(settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      if(err) {
        reject(err);
      } else {
        resolve(value);
      }
    };

    const req = http.request({
      host:    metadata.host,
      port:    metadata.port,
      path:    metadata.path,
      method:  'POST',
      headers: {
        'Authorization':  `Bearer ${metadata.token}`,
        'Content-Type':   'application/json',
        'Content-Length': Buffer.byteLength(payload)
      }
    }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        if(res.statusCode !== 200) {
          finish(new Error(`Electron dev control HTTP request failed (${res.statusCode})`));
          return;
        }
        try {
          finish(null, JSON.parse(raw));
        } catch(error) {
          finish(new Error(`Invalid JSON response from Electron dev control: ${error.message}`));
        }
      });
    });

    const timer = setTimeout(() => {
      req.destroy();
      finish(new Error(`Electron dev control request "${method}" timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    req.once('error', (error) => {
      finish(new Error(`Failed to connect to Electron dev control (${error.message}). Is Ugram running with dev control enabled?`));
    });

    req.end(payload);
  });
}

export async function sendRawControlRequest(request, options = {}) {
  const metadataPath = options.metadataPath || DEFAULT_METADATA_PATH;
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
  const metadata = await readControlMetadata(metadataPath);
  const method = request?.method || 'unknown';

  if(options.transport === 'http' || metadata.transport === 'http') {
    return sendHttpControlRequest(metadata, request, timeoutMs);
  }

  const WebSocketImpl = options.WebSocket || await loadOptionalWebSocket();
  if(!WebSocketImpl) {
    return sendHttpControlRequest(metadata, request, timeoutMs);
  }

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

export async function evalInRenderer(expression, {
  target = 'telegram',
  timeoutMs,
  metadataPath,
  sendControl
} = {}) {
  const params = {expression, target};
  const result = typeof sendControl === 'function'
    ? await sendControl('renderer.evaluate', params)
    : await sendControlRequest('renderer.evaluate', params, {timeoutMs, metadataPath});
  return result?.value;
}

export function isMainModule(importMetaUrl) {
  return Boolean(process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(importMetaUrl));
}

export function readFlagValue(argv, index, flagName) {
  const arg = argv[index];
  if(arg === flagName) {
    return {matched: true, value: argv[index + 1], nextIndex: index + 1};
  }
  const prefix = `${flagName}=`;
  if(arg.startsWith(prefix)) {
    return {matched: true, value: arg.slice(prefix.length), nextIndex: index};
  }
  return {matched: false, value: undefined, nextIndex: index};
}
