const {randomBytes, timingSafeEqual} = require('node:crypto');
const http                             = require('node:http');
const {chmod, mkdir, rename, rm, writeFile} = require('node:fs/promises');
const {rmSync}                          = require('node:fs');
const path                             = require('node:path');
const {WebSocketServer}                = require('ws');

const CONTROL_HOST        = '127.0.0.1';
const CONTROL_PATH        = '/control';
const MAX_CONTROL_PAYLOAD = 64 * 1024;
const MAX_INPUT_COORDINATE = 32768;
const MAX_INPUT_DELTA      = 10000;
const MAX_INPUT_TEXT       = 4096;
const MAX_INPUT_STRING     = 128;
const MAX_INPUT_KEY_CODE   = 65535;
const WEB_SOCKET_OPEN     = 1;

const MOUSE_INPUT_TYPES = new Set(['mouseMoved', 'mousePressed', 'mouseReleased', 'mouseWheel']);
const KEYBOARD_INPUT_TYPES = new Set(['char', 'keyDown', 'keyUp', 'rawKeyDown']);
const MOUSE_BUTTONS = new Set(['none', 'left', 'middle', 'right', 'back', 'forward']);
const COMMON_INPUT_FIELDS = new Set(['type', 'modifiers']);
const MOUSE_FIELDS = new Set([
  ...COMMON_INPUT_FIELDS,
  'button',
  'clickCount',
  'deltaX',
  'deltaY',
  'x',
  'y'
]);
const KEYBOARD_FIELDS = new Set([
  ...COMMON_INPUT_FIELDS,
  'autoRepeat',
  'code',
  'isKeypad',
  'isSystemKey',
  'key',
  'location',
  'nativeVirtualKeyCode',
  'text',
  'unmodifiedText',
  'windowsVirtualKeyCode'
]);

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

function assertPlainObject(value, message) {
  if(!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(message);
  }
}

function assertAllowedFields(params, allowedFields) {
  for(const field of Object.keys(params)) {
    if(!allowedFields.has(field)) {
      throw new Error(`Unsupported renderer input parameter: ${field}`);
    }
  }
}

function assertFiniteNumber(value, name, min, max) {
  if(typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${name} must be a finite number between ${min} and ${max}`);
  }
}

function assertInteger(value, name, min, max) {
  if(!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
}

function assertOptionalInteger(params, name, min, max) {
  if(params[name] !== undefined) {
    assertInteger(params[name], name, min, max);
  }
}

function assertOptionalString(params, name, maxLength) {
  if(params[name] !== undefined && (typeof params[name] !== 'string' || !params[name].length || params[name].length > maxLength)) {
    throw new Error(`${name} must be a non-empty string up to ${maxLength} characters`);
  }
}

function assertOptionalBoolean(params, name) {
  if(params[name] !== undefined && typeof params[name] !== 'boolean') {
    throw new Error(`${name} must be a boolean`);
  }
}

function normalizeMouseInput(params) {
  assertAllowedFields(params, MOUSE_FIELDS);
  if(!MOUSE_INPUT_TYPES.has(params.type)) {
    throw new Error('Renderer mouse input type is unsupported');
  }

  assertFiniteNumber(params.x, 'x', 0, MAX_INPUT_COORDINATE);
  assertFiniteNumber(params.y, 'y', 0, MAX_INPUT_COORDINATE);
  assertOptionalInteger(params, 'modifiers', 0, 15);

  const normalized = {
    type: params.type,
    x:    params.x,
    y:    params.y
  };

  if(params.modifiers !== undefined) normalized.modifiers = params.modifiers;

  if(params.type === 'mouseWheel') {
    assertFiniteNumber(params.deltaX, 'deltaX', -MAX_INPUT_DELTA, MAX_INPUT_DELTA);
    assertFiniteNumber(params.deltaY, 'deltaY', -MAX_INPUT_DELTA, MAX_INPUT_DELTA);
    if(params.deltaX === 0 && params.deltaY === 0) {
      throw new Error('mouseWheel requires a non-zero deltaX or deltaY');
    }
    normalized.deltaX = params.deltaX;
    normalized.deltaY = params.deltaY;
  } else {
    if(params.deltaX !== undefined || params.deltaY !== undefined) {
      throw new Error('Mouse wheel deltas are only valid for mouseWheel');
    }

    if(params.type === 'mousePressed' || params.type === 'mouseReleased') {
      if(typeof params.button !== 'string' || !MOUSE_BUTTONS.has(params.button) || params.button === 'none') {
        throw new Error('button must be one of left, middle, right, back, or forward');
      }
      assertOptionalInteger(params, 'clickCount', 1, 3);
      normalized.button = params.button;
      normalized.clickCount = params.clickCount === undefined ? 1 : params.clickCount;
    } else if(params.button !== undefined || params.clickCount !== undefined) {
      throw new Error('button and clickCount are only valid for mousePressed or mouseReleased');
    }
  }

  return normalized;
}

function normalizeKeyboardInput(params) {
  assertAllowedFields(params, KEYBOARD_FIELDS);
  if(!KEYBOARD_INPUT_TYPES.has(params.type)) {
    throw new Error('Renderer keyboard input type is unsupported');
  }

  assertOptionalInteger(params, 'modifiers', 0, 15);
  assertOptionalString(params, 'code', MAX_INPUT_STRING);
  assertOptionalString(params, 'key', MAX_INPUT_STRING);
  assertOptionalString(params, 'text', MAX_INPUT_TEXT);
  assertOptionalString(params, 'unmodifiedText', MAX_INPUT_TEXT);
  assertOptionalInteger(params, 'location', 0, 3);
  assertOptionalInteger(params, 'nativeVirtualKeyCode', 0, MAX_INPUT_KEY_CODE);
  assertOptionalInteger(params, 'windowsVirtualKeyCode', 0, MAX_INPUT_KEY_CODE);
  assertOptionalBoolean(params, 'autoRepeat');
  assertOptionalBoolean(params, 'isKeypad');
  assertOptionalBoolean(params, 'isSystemKey');

  if(params.type === 'char') {
    if(typeof params.text !== 'string' || !params.text.length) {
      throw new Error('char input requires a non-empty text value');
    }
  } else if(typeof params.key !== 'string' || !params.key.length) {
    throw new Error(`${params.type} input requires a non-empty key value`);
  }

  const normalized = {type: params.type};
  for(const field of KEYBOARD_FIELDS) {
    if(field !== 'type' && params[field] !== undefined) normalized[field] = params[field];
  }

  return normalized;
}

function normalizeRendererInput(params) {
  assertPlainObject(params, 'Renderer input parameters must be an object');
  if(typeof params.type !== 'string') {
    throw new Error('Renderer input requires an event type');
  }

  if(MOUSE_INPUT_TYPES.has(params.type)) {
    return {command: 'Input.dispatchMouseEvent', params: normalizeMouseInput(params)};
  }

  if(KEYBOARD_INPUT_TYPES.has(params.type)) {
    return {command: 'Input.dispatchKeyEvent', params: normalizeKeyboardInput(params)};
  }

  throw new Error('Renderer input event type is unsupported');
}

function getDebugger(window, attachedDebuggers) {
  const debuggerApi = window.webContents.debugger;

  if(!debuggerApi.isAttached()) {
    debuggerApi.attach('1.3');
    attachedDebuggers.add(debuggerApi);
  }

  return debuggerApi;
}

async function evaluateRenderer(window, params, attachedDebuggers) {
  const expression = params?.expression;

  if(typeof expression !== 'string' || !expression.trim() || expression.length > 16 * 1024) {
    throw new Error('Renderer expression must be a non-empty string up to 16384 characters');
  }

  const debuggerApi = getDebugger(window, attachedDebuggers);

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

async function dispatchRendererInput(window, params, attachedDebuggers) {
  const {command, params: normalizedParams} = normalizeRendererInput(params);
  const debuggerApi = getDebugger(window, attachedDebuggers);
  await debuggerApi.sendCommand(command, normalizedParams);

  return {command, type: normalizedParams.type};
}

async function dispatchControlMessage(message, getWindow, attachedDebuggers) {
  if(!message || typeof message !== 'object' || Array.isArray(message)) {
    throw new Error('Control message must be an object');
  }

  const window = getUsableWindow(getWindow);

  if(message.method === 'renderer.evaluate') {
    return await evaluateRenderer(window, message.params, attachedDebuggers);
  }

  if(message.method === 'renderer.input') {
    return await dispatchRendererInput(window, message.params, attachedDebuggers);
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
  normalizeRendererInput,
  startDevControl
};
