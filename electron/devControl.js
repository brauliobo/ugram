const {randomBytes, timingSafeEqual} = require('node:crypto');
const http                             = require('node:http');
const {chmod, mkdir, rename, rm, stat, writeFile} = require('node:fs/promises');
const {createReadStream, createWriteStream, rmSync} = require('node:fs');
const path                             = require('node:path');

const CONTROL_HOST             = '127.0.0.1';
const CONTROL_PATH             = '/control';
const CONTROL_FILE_PREFIX      = '/control/file/';
const CONTROL_UPLOAD_PREFIX    = '/control/upload/';
const MAX_CONTROL_PAYLOAD      = 8 * 1024 * 1024;
const DEFAULT_STAGED_TTL_MS    = 120 * 1000;
const MAX_STAGED_TTL_MS        = 10 * 60 * 1000;
const WEB_SOCKET_OPEN          = 1;
const PACKAGED_METADATA_FILENAME = 'ugram-dev-control.json';
const DEV_CONTROL_FLAGS = new Set(['--dev-control', '--ugram-dev-control']);

const STAGED_MIME_TYPES = {
  '.apk':  'application/vnd.android.package-archive',
  '.avif': 'image/avif',
  '.csv':  'text/csv; charset=utf-8',
  '.gif':  'image/gif',
  '.gz':   'application/gzip',
  '.html': 'text/html; charset=utf-8',
  '.jpeg': 'image/jpeg',
  '.jpg':  'image/jpeg',
  '.json': 'application/json; charset=utf-8',
  '.m4a':  'audio/mp4',
  '.md':   'text/markdown; charset=utf-8',
  '.mkv':  'video/x-matroska',
  '.mov':  'video/quicktime',
  '.mp3':  'audio/mpeg',
  '.mp4':  'video/mp4',
  '.ogg':  'audio/ogg',
  '.opus': 'audio/opus',
  '.pdf':  'application/pdf',
  '.png':  'image/png',
  '.svg':  'image/svg+xml',
  '.tar':  'application/x-tar',
  '.txt':  'text/plain; charset=utf-8',
  '.wav':  'audio/wav',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
  '.zip':  'application/zip'
};

function guessStagedMimeType(filePath) {
  return STAGED_MIME_TYPES[path.extname(String(filePath || '')).toLowerCase()] || 'application/octet-stream';
}

function sanitizeHeaderFileName(fileName) {
  return String(fileName || 'file').replace(/["\\\r\n]/g, '_');
}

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
      getAutomation:     () => null,
      getTray:           () => null,
      getApp:            () => null,
      stageFile:         null,
      stageUpload:       null,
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
  const stagedFiles       = new Map();
  const stagedUploads     = new Map();
  let serverPort          = 0;

  function pruneExpiredStaged(map) {
    const now = Date.now();
    for(const [entryToken, entry] of map.entries()) {
      if(entry.expiresAt <= now) {
        map.delete(entryToken);
      }
    }
  }

  async function stageFile({filePath, name, mime, ttlMs = DEFAULT_STAGED_TTL_MS} = {}) {
    if(typeof filePath !== 'string' || !filePath.trim()) {
      throw new Error('file.stage requires a non-empty file path');
    }

    pruneExpiredStaged(stagedFiles);
    const resolvedPath = path.resolve(filePath.trim());
    const fileStats = await stat(resolvedPath);
    if(!fileStats.isFile()) {
      throw new Error(`Staged path is not a regular file: ${resolvedPath}`);
    }

    const fileName = typeof name === 'string' && name.trim()
      ? path.basename(name.trim())
      : path.basename(resolvedPath);
    const resolvedMime = typeof mime === 'string' && mime.trim()
      ? mime.trim()
      : guessStagedMimeType(fileName);
    const numericTtl = Number(ttlMs);
    const ttl = Number.isFinite(numericTtl) && numericTtl >= 1000
      ? Math.min(Math.round(numericTtl), MAX_STAGED_TTL_MS)
      : DEFAULT_STAGED_TTL_MS;
    const expiresAt = Date.now() + ttl;
    const fileToken = randomBytes(32).toString('base64url');

    stagedFiles.set(fileToken, {
      filePath: resolvedPath,
      fileName,
      mime:     resolvedMime,
      size:     fileStats.size,
      expiresAt
    });

    return {
      url:  `http://${CONTROL_HOST}:${serverPort}${CONTROL_FILE_PREFIX}${fileToken}`,
      name: fileName,
      mime: resolvedMime,
      size: fileStats.size,
      expiresAt
    };
  }

  async function stageUpload({filePath, ttlMs = DEFAULT_STAGED_TTL_MS} = {}) {
    if(typeof filePath !== 'string' || !filePath.trim()) {
      throw new Error('file.stageUpload requires a non-empty destination path');
    }

    pruneExpiredStaged(stagedUploads);
    const resolvedPath = path.resolve(filePath.trim());
    await mkdir(path.dirname(resolvedPath), {recursive: true});

    const numericTtl = Number(ttlMs);
    const ttl = Number.isFinite(numericTtl) && numericTtl >= 1000
      ? Math.min(Math.round(numericTtl), MAX_STAGED_TTL_MS)
      : DEFAULT_STAGED_TTL_MS;
    const expiresAt = Date.now() + ttl;
    const uploadToken = randomBytes(32).toString('base64url');

    stagedUploads.set(uploadToken, {
      filePath: resolvedPath,
      expiresAt
    });

    return {
      url:  `http://${CONTROL_HOST}:${serverPort}${CONTROL_UPLOAD_PREFIX}${uploadToken}`,
      path: resolvedPath,
      expiresAt
    };
  }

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
    getAutomation:     options.getAutomation || (() => options.automation || null),
    getTray:           options.getTray || (() => options.tray || null),
    getApp:            options.getApp || (() => options.app || null),
    stageFile,
    stageUpload,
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

    if(url.pathname.startsWith(CONTROL_FILE_PREFIX)) {
      const corsHeaders = {
        'Access-Control-Allow-Origin':  '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Cache-Control':                'no-store'
      };
      if(request.method === 'OPTIONS') {
        response.writeHead(204, corsHeaders).end();
        return;
      }
      if(request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, {...corsHeaders, Allow: 'GET, HEAD, OPTIONS'}).end();
        return;
      }
      pruneExpiredStaged(stagedFiles);
      const fileToken = url.pathname.slice(CONTROL_FILE_PREFIX.length);
      const entry = fileToken ? stagedFiles.get(fileToken) : null;
      if(!entry || entry.expiresAt <= Date.now()) {
        if(fileToken) stagedFiles.delete(fileToken);
        response.writeHead(404, corsHeaders).end();
        return;
      }

      response.writeHead(200, {
        ...corsHeaders,
        'Content-Type':        entry.mime,
        'Content-Length':      entry.size,
        'Content-Disposition': `attachment; filename="${sanitizeHeaderFileName(entry.fileName)}"`
      });

      if(request.method === 'HEAD') {
        response.end();
        return;
      }

      const stream = createReadStream(entry.filePath);
      stream.on('error', () => {
        if(!response.headersSent) {
          response.writeHead(500, corsHeaders).end();
        } else {
          response.destroy();
        }
      });
      stream.pipe(response);
      return;
    }

    if(url.pathname.startsWith(CONTROL_UPLOAD_PREFIX)) {
      const corsHeaders = {
        'Access-Control-Allow-Origin':  '*',
        'Access-Control-Allow-Methods': 'PUT, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Cache-Control':                'no-store'
      };
      if(request.method === 'OPTIONS') {
        response.writeHead(204, corsHeaders).end();
        return;
      }
      if(request.method !== 'PUT') {
        response.writeHead(405, {...corsHeaders, Allow: 'PUT, OPTIONS'}).end();
        return;
      }
      pruneExpiredStaged(stagedUploads);
      const uploadToken = url.pathname.slice(CONTROL_UPLOAD_PREFIX.length);
      const entry = uploadToken ? stagedUploads.get(uploadToken) : null;
      if(!entry || entry.expiresAt <= Date.now()) {
        if(uploadToken) stagedUploads.delete(uploadToken);
        response.writeHead(404, corsHeaders).end();
        return;
      }
      stagedUploads.delete(uploadToken);

      try {
        await mkdir(path.dirname(entry.filePath), {recursive: true});
        let bytesWritten = 0;
        await new Promise((resolve, reject) => {
          const out = createWriteStream(entry.filePath);
          request.on('data', (chunk) => {
            bytesWritten += chunk.length;
          });
          request.on('error', reject);
          out.on('error', reject);
          out.on('finish', resolve);
          request.pipe(out);
        });
        response.writeHead(200, {
          ...corsHeaders,
          'Content-Type': 'application/json; charset=utf-8'
        }).end(JSON.stringify({path: entry.filePath, size: bytesWritten}));
      } catch(error) {
        response.writeHead(500, {
          ...corsHeaders,
          'Content-Type': 'application/json; charset=utf-8'
        }).end(JSON.stringify({error: error.message}));
      }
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
  serverPort = port;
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
      stagedFiles.clear();
      stagedUploads.clear();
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
  CONTROL_FILE_PREFIX,
  CONTROL_HOST,
  CONTROL_PATH,
  CONTROL_UPLOAD_PREFIX,
  dispatchControlMessage,
  guessStagedMimeType,
  hasDevControlFlag,
  isDevControlEnabled,
  MAX_CONTROL_PAYLOAD,
  normalizeRendererInput,
  PACKAGED_METADATA_FILENAME,
  reloadHandlers,
  resolveDevControlOptions,
  startDevControl
};
