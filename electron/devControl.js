const {randomBytes, timingSafeEqual} = require('node:crypto');
const http                             = require('node:http');
const {chmod, mkdir, rename, rm, writeFile} = require('node:fs/promises');
const {rmSync}                          = require('node:fs');
const path                             = require('node:path');
const {WebSocketServer}                = require('ws');

const CONTROL_HOST        = '127.0.0.1';
const CONTROL_PATH        = '/control';
const MAX_CONTROL_PAYLOAD = 64 * 1024;
const WEB_SOCKET_OPEN     = 1;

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

function getUsableWindow(getWindow) {
  const window = getWindow();

  if(!window || window.isDestroyed()) {
    throw new Error('No application window is available');
  }

  return window;
}

function getWindowState(window) {
  return {
    bounds:      window.getBounds(),
    focused:     window.isFocused(),
    maximized:   window.isMaximized(),
    minimized:   window.isMinimized(),
    visible:     window.isVisible()
  };
}

function runWindowCommand(window, method) {
  const commands = {
    'window.close':          () => window.close(),
    'window.focus':          () => window.focus(),
    'window.getState':       () => getWindowState(window),
    'window.maximize':       () => window.maximize(),
    'window.minimize':       () => window.minimize(),
    'window.restore':        () => window.restore(),
    'window.toggleMaximize': () => window.isMaximized() ? window.unmaximize() : window.maximize(),
    'window.unmaximize':     () => window.unmaximize()
  };
  const command = commands[method];

  if(!command) {
    throw new Error('Unsupported control method');
  }

  return command();
}

async function evaluateRenderer(window, params, attachedDebuggers) {
  const expression = params?.expression;

  if(typeof expression !== 'string' || !expression.trim() || expression.length > 16 * 1024) {
    throw new Error('Renderer expression must be a non-empty string up to 16384 characters');
  }

  const debuggerApi = window.webContents.debugger;

  if(!debuggerApi.isAttached()) {
    debuggerApi.attach('1.3');
    attachedDebuggers.add(debuggerApi);
  }

  const response = await debuggerApi.sendCommand('Runtime.evaluate', {
    expression,
    awaitPromise:   true,
    returnByValue:  true,
    userGesture:    false
  });

  if(response.exceptionDetails) {
    throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text || 'Renderer evaluation failed');
  }

  return {
    type:        response.result.type,
    value:       response.result.value,
    description: response.result.description
  };
}

async function dispatchControlMessage(message, getWindow, attachedDebuggers) {
  if(!message || typeof message !== 'object' || Array.isArray(message)) {
    throw new Error('Control message must be an object');
  }

  const window = getUsableWindow(getWindow);

  if(message.method === 'renderer.evaluate') {
    return await evaluateRenderer(window, message.params, attachedDebuggers);
  }

  return runWindowCommand(window, message.method);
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
        const result = await dispatchControlMessage(request, options.getWindow, attachedDebuggers);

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
  startDevControl
};
