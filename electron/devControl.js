const {randomBytes, timingSafeEqual} = require('node:crypto');
const http                             = require('node:http');
const {chmod, mkdir, rename, rm, writeFile} = require('node:fs/promises');
const {rmSync}                          = require('node:fs');
const path                             = require('node:path');
const {WebSocketServer}                = require('ws');

const CONTROL_HOST        = '127.0.0.1';
const CONTROL_PATH        = '/control';
const MAX_CONTROL_PAYLOAD = 8 * 1024 * 1024;
const WEB_SOCKET_OPEN     = 1;

const HOT_RELOADABLE_MODULES = [
  './multimodalConstants',
  './devControlHandlers'
];

let handlersModule = require('./devControlHandlers');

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

function isDevControlEnabled({isPackaged, loadFromDist, explicitEnabled}) {
  return !isPackaged && !loadFromDist && explicitEnabled === true;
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

function sendControlResponse(socket, response) {
  let serialized = JSON.stringify(response);

  if(Buffer.byteLength(serialized) > MAX_CONTROL_PAYLOAD) {
    serialized = JSON.stringify({
      id: response.id,
      error: {
        code:    'CONTROL_RESPONSE_TOO_LARGE',
        message: 'Control response exceeds the payload limit'
      }
    });
  }

  socket.send(serialized);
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
  const server            = http.createServer((_request, response) => {
    response.writeHead(404).end();
  });
  const WebSocketServerConstructor = options.WebSocketServer || WebSocketServer;
  const webSocketServer = new WebSocketServerConstructor({noServer: true, maxPayload: MAX_CONTROL_PAYLOAD});

  const controlContext = {
    getWindow:         options.getWindow,
    getMultimodal:     options.getMultimodal || (() => options.multimodal || null),
    getBridge:         options.getBridge || (() => options.bridge || null),
    getTray:           options.getTray || (() => options.tray || null),
    getApp:            options.getApp || (() => options.app || null),
    attachedDebuggers,
    rootDir:           options.rootDir || path.resolve(__dirname, '..'),
    reloadHandlers
  };

  server.on('upgrade', (request, socket, head) => {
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
            id: request?.id,
            error: {
              code:    'CONTROL_REQUEST_REJECTED',
              message: error.message
            }
          });
        }
      }
    });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, CONTROL_HOST, resolve);
  });

  const port = server.address().port;
  const metadata = {
    host: CONTROL_HOST,
    path: CONTROL_PATH,
    port,
    token,
    pid:  process.pid
  };

  try {
    await writePrivateMetadata(options.metadataPath, metadata);
  } catch(error) {
    await new Promise((resolve) => webSocketServer.close(resolve));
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

      await new Promise((resolve) => webSocketServer.close(resolve));
      await new Promise((resolve) => server.close(resolve));
      await rm(options.metadataPath, {force: true});
    }
  };
}

module.exports = {
  CONTROL_HOST,
  CONTROL_PATH,
  dispatchControlMessage,
  isDevControlEnabled,
  MAX_CONTROL_PAYLOAD,
  normalizeRendererInput,
  reloadHandlers,
  startDevControl
};
