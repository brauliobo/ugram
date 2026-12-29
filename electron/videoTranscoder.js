const childProcess = require('node:child_process');
const crypto = require('node:crypto');
const http = require('node:http');
const {isWebContentsUsable} = require('./multimodalConstants');

const LOOPBACK_HOST = '127.0.0.1';
const DEFAULT_CHUNK_SIZE = 1024 * 1024;
const RANGE_REQUEST_TIMEOUT_MS = 30000;
const FFMPEG_PROBE_TIMEOUT_MS = 5000;

const MEDIA_TRANSCODE_CHANNELS = Object.freeze({
  isAvailable:   'ugram-media-transcode-available',
  createSession: 'ugram-media-transcode-create',
  closeSession:  'ugram-media-transcode-close',
  rangeRequest:  'ugram-media-transcode-range-request'
});

const CORS_HEADERS = Object.freeze({
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Range, X-Total-Size, X-Content-Range, X-Status',
  'Access-Control-Max-Age':       '600'
});

function tokensEqual(expected, actual) {
  if(typeof expected !== 'string' || typeof actual !== 'string' || !expected || !actual) {
    return false;
  }
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(actual, 'utf8');
  if(a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function parseRangeHeader(rangeHeader, fileSize) {
  const knownSize = Number.isFinite(fileSize) && fileSize > 0 ? Math.floor(fileSize) : 0;
  let start = 0;
  let rawEnd = null;

  if(typeof rangeHeader === 'string') {
    const match = /^bytes=(\d+)-(\d*)$/i.exec(rangeHeader.trim());
    if(match) {
      start = Number(match[1]);
      if(match[2] !== '') {
        rawEnd = Number(match[2]);
      }
    }
  }

  if(!Number.isFinite(start) || start < 0) {
    start = 0;
  }

  if(knownSize > 0) {
    if(start >= knownSize) {
      return {unsatisfiable: true, start, end: knownSize - 1};
    }
    const maxEnd = Math.min(start + DEFAULT_CHUNK_SIZE - 1, knownSize - 1);
    const end = rawEnd !== null && Number.isFinite(rawEnd)
      ? Math.min(Math.max(start, Math.floor(rawEnd)), maxEnd)
      : maxEnd;
    return {unsatisfiable: false, start, end};
  }

  const maxEnd = start + DEFAULT_CHUNK_SIZE - 1;
  const end = rawEnd !== null && Number.isFinite(rawEnd)
    ? Math.min(Math.max(start, Math.floor(rawEnd)), maxEnd)
    : maxEnd;
  return {unsatisfiable: false, start, end};
}

function parseTotalFromContentRange(header) {
  if(typeof header !== 'string') {
    return 0;
  }
  const match = /bytes\s+\d+-\d+\/(\d+)/i.exec(header.trim());
  if(!match) {
    return 0;
  }
  const total = Number(match[1]);
  return Number.isFinite(total) && total > 0 ? Math.floor(total) : 0;
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    req.on('end', () => {
      resolve(Buffer.concat(chunks));
    });
    req.on('error', reject);
  });
}

function killProcessSafe(proc) {
  if(!proc) {
    return;
  }
  try {
    if(!proc.killed) {
      proc.kill('SIGKILL');
    }
  } catch(_error) {}
}

function createVideoTranscoder({
  ipcMain,
  spawnImpl = childProcess.spawn,
  spawnSyncImpl = childProcess.spawnSync,
  ffmpegPath = 'ffmpeg'
} = {}) {
  const sessions = new Map();
  const pendingRangeRequests = new Map();
  let ffmpegProbe = null;
  let server = null;
  let serverPort = 0;
  let serverPromise = null;
  let destroyed = false;

  function probeFfmpeg() {
    if(ffmpegProbe) {
      return ffmpegProbe;
    }
    const resolvedPath = typeof ffmpegPath === 'string' && ffmpegPath.trim()
      ? ffmpegPath.trim()
      : 'ffmpeg';
    let available = false;
    try {
      const result = spawnSyncImpl(resolvedPath, ['-version'], {
        stdio:   'ignore',
        timeout: FFMPEG_PROBE_TIMEOUT_MS
      });
      available = Boolean(result && !result.error && result.status === 0);
    } catch(_error) {
      available = false;
    }
    ffmpegProbe = {available, ffmpegPath: resolvedPath};
    return ffmpegProbe;
  }

  function isAvailable() {
    return probeFfmpeg().available;
  }

  function settlePendingRequest(requestId, payload) {
    const pending = pendingRangeRequests.get(requestId);
    if(!pending) {
      return false;
    }
    pendingRangeRequests.delete(requestId);
    clearTimeout(pending.timer);
    pending.resolve(payload);
    return true;
  }

  function killSessionProcess(session) {
    if(!session) {
      return;
    }
    const proc = session.activeProcess;
    const res = session.activeResponse;
    session.activeProcess = null;
    session.activeResponse = null;

    if(proc) {
      try {
        if(res && proc.stdout && typeof proc.stdout.unpipe === 'function') {
          proc.stdout.unpipe(res);
        }
      } catch(_error) {}
      killProcessSafe(proc);
    }
    if(res && !res.writableEnded && !res.destroyed) {
      try {
        res.end();
      } catch(_error) {}
    }
  }

  function closeSession(sessionId) {
    const session = sessions.get(sessionId);
    if(!session) {
      return false;
    }
    session.closed = true;
    sessions.delete(sessionId);

    if(session.detachSenderListener) {
      session.detachSenderListener();
      session.detachSenderListener = null;
    }

    killSessionProcess(session);

    for(const [requestId, pending] of pendingRangeRequests.entries()) {
      if(pending.sessionId === sessionId) {
        settlePendingRequest(requestId, {status: 499, body: null, totalSize: 0});
      }
    }

    return true;
  }

  function handleInputRequest(req, res, sessionId, parsedUrl) {
    const session = sessions.get(sessionId);
    if(!session || session.closed) {
      res.writeHead(404).end('Session not found');
      return;
    }

    const token = parsedUrl.searchParams.get('token');
    if(!tokensEqual(session.authToken, token)) {
      res.writeHead(403).end('Forbidden');
      return;
    }

    if(req.method === 'HEAD') {
      const headers = {
        'Accept-Ranges': 'bytes',
        'Content-Type':  'application/octet-stream',
        'Cache-Control': 'no-store'
      };
      if(session.fileSize > 0) {
        headers['Content-Length'] = String(session.fileSize);
      }
      res.writeHead(200, headers).end();
      return;
    }

    if(req.method !== 'GET') {
      res.writeHead(405).end('Method not allowed');
      return;
    }

    const range = parseRangeHeader(req.headers.range, session.fileSize);
    if(range.unsatisfiable) {
      res.writeHead(416, {
        'Content-Range': `bytes */${session.fileSize}`
      }).end();
      return;
    }

    if(!isWebContentsUsable(session.sender)) {
      res.writeHead(503).end('Session owner unavailable');
      return;
    }

    const requestId = crypto.randomBytes(16).toString('hex');
    const chunkPromise = new Promise((resolve) => {
      const timer = setTimeout(() => {
        settlePendingRequest(requestId, {status: 504, body: null, totalSize: 0});
      }, RANGE_REQUEST_TIMEOUT_MS);
      if(typeof timer.unref === 'function') {
        timer.unref();
      }
      pendingRangeRequests.set(requestId, {
        sessionId: session.id,
        authToken: session.authToken,
        resolve,
        timer
      });
    });

    const onAbort = () => {
      settlePendingRequest(requestId, {status: 499, body: null, totalSize: 0});
    };
    req.once('close', onAbort);
    res.once('close', onAbort);

    const uploadUrl = `http://${LOOPBACK_HOST}:${serverPort}/chunk/${requestId}?token=${session.authToken}`;
    try {
      session.sender.send(MEDIA_TRANSCODE_CHANNELS.rangeRequest, {
        requestId,
        sessionId: session.id,
        start:     range.start,
        end:       range.end,
        uploadUrl
      });
    } catch(_error) {
      settlePendingRequest(requestId, {status: 503, body: null, totalSize: 0});
    }

    void chunkPromise.then((result) => {
      req.removeListener('close', onAbort);
      res.removeListener('close', onAbort);

      if(res.writableEnded || res.destroyed) {
        return;
      }

      const status = Number(result?.status) || 502;
      const body = result?.body;
      if(status >= 400 || !Buffer.isBuffer(body)) {
        const safeStatus = status >= 400 && status < 600 ? status : 502;
        res.writeHead(safeStatus).end();
        return;
      }

      const reportedTotal = Number(result?.totalSize) || 0;
      if(reportedTotal > 0 && !session.fileSize) {
        session.fileSize = Math.floor(reportedTotal);
      }

      const totalSize = reportedTotal > 0
        ? Math.floor(reportedTotal)
        : (session.fileSize > 0 ? session.fileSize : (range.start + body.length));

      if(body.length === 0) {
        if(totalSize > 0 && range.start >= totalSize) {
          res.writeHead(416, {'Content-Range': `bytes */${totalSize}`}).end();
        } else {
          res.writeHead(200, {
            'Content-Length': '0',
            'Accept-Ranges':  'bytes',
            'Content-Type':   'application/octet-stream'
          }).end();
        }
        return;
      }

      const actualEnd = range.start + body.length - 1;
      res.writeHead(206, {
        'Content-Range':  `bytes ${range.start}-${actualEnd}/${totalSize}`,
        'Content-Length': String(body.length),
        'Accept-Ranges':  'bytes',
        'Content-Type':   'application/octet-stream',
        'Cache-Control':  'no-store'
      });
      res.end(body);
    });
  }

  async function handleChunkUpload(req, res, requestId, parsedUrl) {
    if(req.method === 'OPTIONS') {
      res.writeHead(204, CORS_HEADERS).end();
      return;
    }

    if(req.method !== 'POST') {
      res.writeHead(405, CORS_HEADERS).end('Method not allowed');
      return;
    }

    const pending = pendingRangeRequests.get(requestId);
    if(!pending) {
      res.writeHead(404, CORS_HEADERS).end('Request not found');
      return;
    }

    const token = parsedUrl.searchParams.get('token');
    if(!tokensEqual(pending.authToken, token)) {
      res.writeHead(403, CORS_HEADERS).end('Forbidden');
      return;
    }

    try {
      const body = await readRequestBody(req);
      const rawStatus = Number(req.headers['x-status']);
      const status = Number.isFinite(rawStatus) && rawStatus >= 100 ? Math.floor(rawStatus) : 200;
      const rawTotal = Number(req.headers['x-total-size']);
      const totalFromHeader = Number.isFinite(rawTotal) && rawTotal > 0 ? Math.floor(rawTotal) : 0;
      const totalFromRange = parseTotalFromContentRange(req.headers['x-content-range']);
      const totalSize = totalFromHeader || totalFromRange;

      settlePendingRequest(requestId, {
        status,
        body,
        totalSize
      });
      res.writeHead(200, CORS_HEADERS).end('OK');
    } catch(_error) {
      settlePendingRequest(requestId, {status: 500, body: null, totalSize: 0});
      if(!res.writableEnded && !res.destroyed) {
        res.writeHead(500, CORS_HEADERS).end('Upload failed');
      }
    }
  }

  function handleTranscodeRequest(req, res, sessionId, parsedUrl) {
    if(req.method === 'OPTIONS') {
      res.writeHead(204, CORS_HEADERS).end();
      return;
    }

    const session = sessions.get(sessionId);
    if(!session || session.closed) {
      res.writeHead(404, CORS_HEADERS).end('Session not found');
      return;
    }

    const token = parsedUrl.searchParams.get('token');
    if(!tokensEqual(session.authToken, token)) {
      res.writeHead(403, CORS_HEADERS).end('Forbidden');
      return;
    }

    if(req.method === 'HEAD') {
      res.writeHead(200, {
        ...CORS_HEADERS,
        'Content-Type':  'video/mp4',
        'Cache-Control': 'no-store'
      }).end();
      return;
    }

    if(req.method !== 'GET') {
      res.writeHead(405, CORS_HEADERS).end('Method not allowed');
      return;
    }

    const probe = probeFfmpeg();
    if(!probe.available) {
      res.writeHead(503, CORS_HEADERS).end('ffmpeg unavailable');
      return;
    }

    const rawStart = Number(parsedUrl.searchParams.get('t') || 0);
    const startSeconds = Number.isFinite(rawStart) && rawStart > 0
      ? Math.floor(rawStart * 1000) / 1000
      : 0;

    killSessionProcess(session);

    const inputUrl = `http://${LOOPBACK_HOST}:${serverPort}/input/${session.id}?token=${session.authToken}`;
    const ffmpegArgs = [
      '-hide_banner',
      '-loglevel', 'error'
    ];
    if(startSeconds > 0) {
      ffmpegArgs.push('-ss', String(startSeconds));
    }
    ffmpegArgs.push(
      '-reconnect', '0',
      '-i', inputUrl,
      '-map', '0:v:0',
      '-map', '0:a:0?',
      '-c:v', 'libx264',
      '-preset', 'ultrafast',
      '-tune', 'zerolatency',
      '-pix_fmt', 'yuv420p',
      '-crf', '23',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-movflags', 'frag_keyframe+empty_moov+default_base_moof',
      '-f', 'mp4',
      'pipe:1'
    );

    let proc;
    try {
      proc = spawnImpl(probe.ffmpegPath, ffmpegArgs, {
        stdio: ['ignore', 'pipe', 'pipe']
      });
    } catch(_error) {
      res.writeHead(500, CORS_HEADERS).end('Failed to spawn ffmpeg');
      return;
    }

    session.activeProcess = proc;
    session.activeResponse = res;

    res.writeHead(200, {
      ...CORS_HEADERS,
      'Content-Type':  'video/mp4',
      'Cache-Control': 'no-store'
    });

    let cleanedUp = false;
    const cleanupStream = () => {
      if(cleanedUp) {
        return;
      }
      cleanedUp = true;
      if(session.activeProcess === proc) {
        session.activeProcess = null;
      }
      if(session.activeResponse === res) {
        session.activeResponse = null;
      }
      try {
        if(proc.stdout && typeof proc.stdout.unpipe === 'function') {
          proc.stdout.unpipe(res);
        }
      } catch(_error) {}
      killProcessSafe(proc);
      if(!res.writableEnded && !res.destroyed) {
        try {
          res.end();
        } catch(_error) {}
      }
    };

    req.once('close', cleanupStream);
    res.once('close', cleanupStream);
    res.on('error', cleanupStream);

    if(proc.stderr && typeof proc.stderr.on === 'function') {
      proc.stderr.on('data', () => {});
    }
    if(proc.stdout && typeof proc.stdout.pipe === 'function') {
      proc.stdout.on('error', cleanupStream);
      proc.stdout.pipe(res);
    }

    proc.once('error', cleanupStream);
    proc.once('close', () => {
      if(session.activeProcess === proc) {
        session.activeProcess = null;
      }
      if(session.activeResponse === res) {
        session.activeResponse = null;
      }
      if(!res.writableEnded && !res.destroyed) {
        try {
          res.end();
        } catch(_error) {}
      }
    });
  }

  function handleHttpRequest(req, res) {
    let parsedUrl;
    try {
      parsedUrl = new URL(req.url || '/', `http://${LOOPBACK_HOST}`);
    } catch(_error) {
      res.writeHead(400).end('Bad request');
      return;
    }

    const inputMatch = /^\/input\/([a-f0-9]+)$/i.exec(parsedUrl.pathname);
    if(inputMatch) {
      handleInputRequest(req, res, inputMatch[1], parsedUrl);
      return;
    }

    const chunkMatch = /^\/chunk\/([a-f0-9]+)$/i.exec(parsedUrl.pathname);
    if(chunkMatch) {
      void handleChunkUpload(req, res, chunkMatch[1], parsedUrl);
      return;
    }

    const transcodeMatch = /^\/transcode\/([a-f0-9]+)\.mp4$/i.exec(parsedUrl.pathname);
    if(transcodeMatch) {
      handleTranscodeRequest(req, res, transcodeMatch[1], parsedUrl);
      return;
    }

    res.writeHead(404).end('Not found');
  }

  function ensureServer() {
    if(destroyed) {
      return Promise.reject(new Error('Transcoder destroyed'));
    }
    if(server && serverPort > 0) {
      return Promise.resolve(serverPort);
    }
    if(serverPromise) {
      return serverPromise;
    }

    serverPromise = new Promise((resolve, reject) => {
      const nextServer = http.createServer(handleHttpRequest);
      const onError = (error) => {
        serverPromise = null;
        reject(error);
      };
      nextServer.once('error', onError);
      nextServer.listen(0, LOOPBACK_HOST, () => {
        nextServer.removeListener('error', onError);
        const address = nextServer.address();
        server = nextServer;
        serverPort = typeof address === 'object' && address ? address.port : 0;
        resolve(serverPort);
      });
    });

    return serverPromise;
  }

  async function createSession(event, options = {}) {
    if(destroyed) {
      return {ok: false, error: 'TRANSCODER_DESTROYED'};
    }
    if(!isAvailable()) {
      return {ok: false, error: 'FFMPEG_UNAVAILABLE'};
    }

    const port = await ensureServer();
    if(destroyed) {
      return {ok: false, error: 'TRANSCODER_DESTROYED'};
    }

    const sessionId = crypto.randomBytes(16).toString('hex');
    const authToken = crypto.randomBytes(16).toString('hex');
    const rawFileSize = Number(options?.fileSize);
    const rawDuration = Number(options?.duration);
    const sender = event?.sender || null;

    const session = {
      id:                   sessionId,
      authToken,
      fileSize:             Number.isFinite(rawFileSize) && rawFileSize > 0 ? Math.floor(rawFileSize) : 0,
      duration:             Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 0,
      mimeType:             typeof options?.mimeType === 'string' ? options.mimeType : '',
      sender,
      activeProcess:        null,
      activeResponse:       null,
      closed:               false,
      detachSenderListener: null
    };

    if(sender && typeof sender.once === 'function') {
      const onDestroyed = () => {
        closeSession(sessionId);
      };
      sender.once('destroyed', onDestroyed);
      session.detachSenderListener = () => {
        if(typeof sender.removeListener === 'function') {
          sender.removeListener('destroyed', onDestroyed);
        }
      };
    }

    sessions.set(sessionId, session);

    return {
      ok:        true,
      sessionId,
      streamUrl: `http://${LOOPBACK_HOST}:${port}/transcode/${sessionId}.mp4?token=${authToken}`
    };
  }

  if(ipcMain && typeof ipcMain.handle === 'function') {
    ipcMain.handle(MEDIA_TRANSCODE_CHANNELS.isAvailable, () => isAvailable());
    ipcMain.handle(MEDIA_TRANSCODE_CHANNELS.createSession, (event, options) => createSession(event, options));
    ipcMain.handle(MEDIA_TRANSCODE_CHANNELS.closeSession, (_event, sessionId) => ({
      ok: closeSession(sessionId)
    }));
  }

  function destroy() {
    if(destroyed) {
      return;
    }
    destroyed = true;

    if(ipcMain && typeof ipcMain.removeHandler === 'function') {
      ipcMain.removeHandler(MEDIA_TRANSCODE_CHANNELS.isAvailable);
      ipcMain.removeHandler(MEDIA_TRANSCODE_CHANNELS.createSession);
      ipcMain.removeHandler(MEDIA_TRANSCODE_CHANNELS.closeSession);
    }

    for(const sessionId of Array.from(sessions.keys())) {
      closeSession(sessionId);
    }

    for(const requestId of Array.from(pendingRangeRequests.keys())) {
      settlePendingRequest(requestId, {status: 499, body: null, totalSize: 0});
    }

    if(server) {
      const activeServer = server;
      server = null;
      serverPort = 0;
      serverPromise = null;
      try {
        activeServer.closeAllConnections?.();
      } catch(_error) {}
      try {
        activeServer.close();
      } catch(_error) {}
    } else {
      serverPort = 0;
      serverPromise = null;
    }
  }

  return {
    isAvailable,
    createSession,
    closeSession,
    getPort: () => serverPort,
    destroy
  };
}

module.exports = {
  MEDIA_TRANSCODE_CHANNELS,
  createVideoTranscoder,
  parseRangeHeader
};
