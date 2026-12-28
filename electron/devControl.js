const {randomBytes, timingSafeEqual} = require('node:crypto');
const http                             = require('node:http');
const {chmod, mkdir, rename, rm, writeFile} = require('node:fs/promises');
const {rmSync}                          = require('node:fs');
const path                             = require('node:path');

const CONTROL_HOST        = '127.0.0.1';
const CONTROL_PATH        = '/control';
const MAX_CONTROL_PAYLOAD = 8 * 1024 * 1024;
const WEB_SOCKET_OPEN     = 1;
const PACKAGED_METADATA_FILENAME = 'ugram-dev-control.json';
const DEV_CONTROL_FLAGS = new Set(['--dev-control', '--ugram-dev-control']);

const HOT_RELOADABLE_MODULES = [
  './multimodalConstants',
  './devControlHandlers'
];

let handlersModule = require('./devControlHandlers');

function loadOptionalWebSocketServer() {
  try {
    return require('ws').WebSocketServer;
  } catch(error) {
    return null;
  }
}

function hasDevControlFlag(argv = process.argv) {
  return Array.isArray(argv) && argv.some((arg) => DEV_CONTROL_FLAGS.has(arg));
}

function resolveDevControlOptions({
  argv = process.argv,
  env = process.env,
  isPackaged = false,
  loadFromDist = false,
  userDataDir = null,
  rootDir = path.resolve(__dirname, '..')
} = {}) {
  const flagEnabled = hasDevControlFlag(argv);
  const packagedEnvEnabled = env.UGRAM_DEV_CONTROL === '1';
  const devEnvEnabled = env.UGRAM_ELECTRON_DEV_CONTROL === '1';
  const allowPackaged = flagEnabled || packagedEnvEnabled;
  const explicitEnabled = allowPackaged || devEnvEnabled;
  const isProdLike = Boolean(isPackaged || loadFromDist);
  const metadataPath = env.UGRAM_DEV_CONTROL_METADATA ||
    env.UGRAM_ELECTRON_DEV_CONTROL_METADATA ||
    (isProdLike && userDataDir
      ? path.join(userDataDir, PACKAGED_METADATA_FILENAME)
      : path.join(rootDir, 'tmp', 'electron-dev-control.json'));

  return {
    allowPackaged,
    enabled: isDevControlEnabled({isPackaged, loadFromDist, explicitEnabled, allowPackaged}),
    explicitEnabled,
    metadataPath
  };
}

function reloadHandlers() {
  const reloaded = [];

  for(const moduleSpecifier of HOT_RELOADABLE_MODULES) {
    const resolvedPath = require.resolve(moduleSpecifier);
    delete require.cache[resolvedPath];
    reloaded.push(path.basename(resolvedPath));
  }

  handlersModule = require('./devControlHandlers');

  return {
    reloaded,
    reloadedAt: Date.now()
  };
}

function isDevControlEnabled({isPackaged, loadFromDist, explicitEnabled, allowPackaged = false}) {
  if(explicitEnabled !== true) {
    return false;
  }

  if(allowPackaged === true) {
    return true;
  }

  return !isPackaged && !loadFromDist;
}

function isAuthorized(authorization, token) {
  if(typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) {
    return false;
  }

  const supplied = Buffer.from(authorization.slice('Bearer '.length));
  const expected = Buffer.from(token);

  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function rejectUpgrade(socket, status, reason) {
  socket.end(`HTTP/1.1 ${status} ${reason}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
}

function normalizeControlContext(getWindowOrContext, attachedDebuggers) {
  if(typeof getWindowOrContext === 'function') {
    return {
      getWindow:         getWindowOrContext,
      getMultimodal:     () => null,
      getBridge:         () => null,
      getTray:           () => null,
      getApp:            () => null,
      attachedDebuggers: attachedDebuggers || new Set(),
      rootDir:           path.resolve(__dirname, '..'),
      reloadHandlers
    };
  }

  return getWindowOrContext;
}

async function dispatchControlMessage(message, getWindowOrContext, attachedDebuggers) {
  const context = normalizeControlContext(getWindowOrContext, attachedDebuggers);
  return await handlersModule.dispatchControlMessage(message, context);
}

function normalizeRendererInput(params) {
  return handlersModule.normalizeRendererInput(params);
}

function serializeControlResponse(response) {
  let serialized = JSON.stringify(response);

  if(Buffer.byteLength(serialized) > MAX_CONTROL_PAYLOAD) {
    serialized = JSON.stringify({
      id:    response.id,
      error: {
        code:    'CONTROL_RESPONSE_TOO_LARGE',
        message: 'Control response exceeds the payload limit'
      }
    });
  }

  return serialized;
}

function sendControlResponse(socket, response) {
  socket.send(serializeControlResponse(response));
}

function readHttpBody(request, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    const fail = (error) => {
      if(settled) {
        return;
      }
      settled = true;
      reject(error);
    };

    request.on('data', (chunk) => {
      totalBytes += chunk.length;
      if(totalBytes > maxBytes) {
        const error = new Error('Control request exceeds the payload limit');
        error.statusCode = 413;
        fail(error);
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });

    request.on('end', () => {
      if(settled) {
        return;
      }
      settled = true;
      resolve(Buffer.concat(chunks).toString('utf8'));
    });

    request.on('error', fail);
  });
}

async function writePrivateMetadata(metadataPath, metadata) {
  const temporaryPath = `${metadataPath}.${process.pid}.tmp`;

  await mkdir(path.dirname(metadataPath), {recursive: true});
  await writeFile(temporaryPath, `${JSON.stringify(metadata)}\n`, {mode: 0o600});
  await chmod(temporaryPath, 0o600);
  await rename(temporaryPath, metadataPath);
  await chmod(metadataPath, 0o600);
}

async function startDevControl(options) {
  if(!isDevControlEnabled(options)) {
    return;
  }

  const token             = randomBytes(32).toString('base64url');
  const attachedDebuggers = new Set();
  const sockets           = new Set();
  const WebSocketServerConstructor = options.WebSocketServer !== undefined
    ? options.WebSocketServer
    : loadOptionalWebSocketServer();
  const webSocketServer = WebSocketServerConstructor
    ? new WebSocketServerConstructor({noServer: true, maxPayload: MAX_CONTROL_PAYLOAD})
    : null;

  const controlContext = {
    getWindow:         options.getWindow,
    getMultimodal:     options.getMultimodal || (() => options.multimodal || null),
    getBridge:         options.getBridge || (() => options.bridge || null),
    getTray:           options.getTray || (() => options.tray || null),
    getApp:            options.getApp || (() => options.app || null),
    attachedDebuggers,
    rootDir:           options.rootDir || path.resolve(__dirname, '..'),
    screenshotsDir:    options.screenshotsDir || null,
    reloadHandlers
  };

  const server = http.createServer(async(request, response) => {
    let url;

    try {
      url = new URL(request.url, `http://${CONTROL_HOST}`);
    } catch(error) {
      response.writeHead(400).end();
      return;
    }

    if(url.pathname !== CONTROL_PATH) {
      response.writeHead(404).end();
      return;
    }

    if(request.method !== 'POST') {
      response.writeHead(405, {Allow: 'POST'}).end();
      return;
    }

    if(request.headers.origin) {
      response.writeHead(403).end();
      return;
    }

    if(url.search || !isAuthorized(request.headers.authorization, token)) {
      response.writeHead(401).end();
      return;
    }

    let parsedRequest;
    try {
      const rawBody = await readHttpBody(request, MAX_CONTROL_PAYLOAD);
      parsedRequest = JSON.parse(rawBody);
      const result = await dispatchControlMessage(parsedRequest, controlContext);
      const body = serializeControlResponse({id: parsedRequest?.id, result: result ?? null});
      response.writeHead(200, {'Content-Type': 'application/json; charset=utf-8'}).end(body);
    } catch(error) {
      if(error?.statusCode === 413) {
        response.writeHead(413).end();
        return;
      }

      const body = serializeControlResponse({
        id:    parsedRequest?.id,
        error: {
          code:    'CONTROL_REQUEST_REJECTED',
          message: error.message
        }
      });
      response.writeHead(200, {'Content-Type': 'application/json; charset=utf-8'}).end(body);
    }
  });

  server.on('upgrade', (request, socket, head) => {
    if(!webSocketServer) {
      rejectUpgrade(socket, 501, 'Not Implemented');
      return;
    }

    let url;

    try {
      url = new URL(request.url, `http://${CONTROL_HOST}`);
    } catch(error) {
      rejectUpgrade(socket, 400, 'Bad Request');
      return;
    }

    if(request.headers.origin) {
      rejectUpgrade(socket, 403, 'Forbidden');
      return;
    }

    if(url.pathname !== CONTROL_PATH || url.search || !isAuthorized(request.headers.authorization, token)) {
      rejectUpgrade(socket, 401, 'Unauthorized');
      return;
    }

    webSocketServer.handleUpgrade(request, socket, head, (webSocket) => {
      webSocketServer.emit('connection', webSocket);
    });
  });

  if(webSocketServer) {
    webSocketServer.on('connection', (socket) => {
      sockets.add(socket);
      socket.once('close', () => sockets.delete(socket));
      socket.on('error', () => {});
      socket.on('message', async(data, isBinary) => {
        let request;

        try {
          if(isBinary) {
            throw new Error('Binary control messages are not supported');
          }

          request = JSON.parse(data.toString());
          const result = await dispatchControlMessage(request, controlContext);

          if(socket.readyState === WEB_SOCKET_OPEN) {
            sendControlResponse(socket, {id: request.id, result: result ?? null});
          }
        } catch(error) {
          if(socket.readyState === WEB_SOCKET_OPEN) {
            sendControlResponse(socket, {
              id:    request?.id,
              error: {
                code:    'CONTROL_REQUEST_REJECTED',
                message: error.message
              }
            });
          }
        }
      });
    });
  }

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, CONTROL_HOST, resolve);
  });

  const port = server.address().port;
  const metadata = {
    host:      CONTROL_HOST,
    path:      CONTROL_PATH,
    port,
    token,
    pid:       process.pid,
    transport: webSocketServer ? 'ws+http' : 'http'
  };

  try {
    await writePrivateMetadata(options.metadataPath, metadata);
  } catch(error) {
    if(webSocketServer) {
      await new Promise((resolve) => webSocketServer.close(resolve));
    }
    await new Promise((resolve) => server.close(resolve));
    throw error;
  }

  const removeMetadataOnExit = () => rmSync(options.metadataPath, {force: true});
  process.once('exit', removeMetadataOnExit);

  let closed = false;

  return {
    ...metadata,
    metadataPath: options.metadataPath,
    reloadHandlers,
    async close() {
      if(closed) {
        return;
      }

      closed = true;
      process.removeListener('exit', removeMetadataOnExit);
      for(const socket of sockets) socket.close(1001, 'Development control stopped');
      for(const debuggerApi of attachedDebuggers) {
        if(debuggerApi.isAttached()) debuggerApi.detach();
      }

      if(webSocketServer) {
        await new Promise((resolve) => webSocketServer.close(resolve));
      }
      await new Promise((resolve) => server.close(resolve));
      await rm(options.metadataPath, {force: true});
    }
  };
}

module.exports = {
  CONTROL_HOST,
  CONTROL_PATH,
  dispatchControlMessage,
  hasDevControlFlag,
  isDevControlEnabled,
  MAX_CONTROL_PAYLOAD,
  normalizeRendererInput,
  PACKAGED_METADATA_FILENAME,
  reloadHandlers,
  resolveDevControlOptions,
  startDevControl
};
