import {EventEmitter} from 'node:events';
import http from 'node:http';
import {PassThrough} from 'node:stream';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const {MEDIA_TRANSCODE_CHANNELS, createVideoTranscoder} = require('./videoTranscoder');

function createMockIpcMain() {
  const handlers = new Map();
  return {
    handlers,
    handle: vi.fn((channel, fn) => {
      handlers.set(channel, fn);
    }),
    removeHandler: vi.fn((channel) => {
      handlers.delete(channel);
    }),
    invoke(channel, event, ...args) {
      const fn = handlers.get(channel);
      if(!fn) {
        throw new Error(`No IPC handler for ${channel}`);
      }
      return fn(event, ...args);
    }
  };
}

function createMockSender() {
  const emitter = new EventEmitter();
  let destroyed = false;
  return {
    emitter,
    sent: [],
    isDestroyed: () => destroyed,
    send: vi.fn((channel, payload) => {
      emitter.emit('sent', {channel, payload});
    }),
    once: (event, listener) => emitter.once(event, listener),
    removeListener: (event, listener) => emitter.removeListener(event, listener),
    destroy() {
      destroyed = true;
      emitter.emit('destroyed');
    }
  };
}

function createFakeProcess() {
  const proc = new EventEmitter();
  proc.stdout = new PassThrough();
  proc.stderr = new PassThrough();
  proc.killed = false;
  proc.kill = vi.fn((signal) => {
    proc.killed = true;
    proc.killSignal = signal;
    proc.stdout.end();
    proc.stderr.end();
    proc.emit('close', null, signal);
    return true;
  });
  return proc;
}

function httpRequest(urlString, {method = 'GET', headers = {}, body = null} = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(urlString, {method, headers}, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks)
        });
      });
    });
    req.on('error', reject);
    if(body !== null) {
      req.write(body);
    }
    req.end();
  });
}

describe('Electron loopback video transcoder', () => {
  const activeTranscoders = [];

  afterEach(() => {
    while(activeTranscoders.length) {
      activeTranscoders.pop().destroy();
    }
  });

  it('reports unavailable and returns FFMPEG_UNAVAILABLE without starting a server when ffmpeg is missing', async() => {
    const ipcMain = createMockIpcMain();
    const spawnSyncImpl = vi.fn(() => ({status: null, error: new Error('ENOENT')}));
    const transcoder = createVideoTranscoder({ipcMain, spawnSyncImpl});
    activeTranscoders.push(transcoder);

    expect(await ipcMain.invoke(MEDIA_TRANSCODE_CHANNELS.isAvailable, {})).toBe(false);
    expect(spawnSyncImpl).toHaveBeenCalledTimes(1);
    // Cached on second check
    expect(await ipcMain.invoke(MEDIA_TRANSCODE_CHANNELS.isAvailable, {})).toBe(false);
    expect(spawnSyncImpl).toHaveBeenCalledTimes(1);

    const sessionResult = await ipcMain.invoke(
      MEDIA_TRANSCODE_CHANNELS.createSession,
      {sender: createMockSender()},
      {fileSize: 1024, duration: 10}
    );
    expect(sessionResult).toEqual({ok: false, error: 'FFMPEG_UNAVAILABLE'});
    expect(transcoder.getPort()).toBe(0);
  });

  it('serves HEAD and ranged GET /input/:id via IPC rangeRequest + binary POST /chunk/:requestId and rejects bad tokens', async() => {
    const ipcMain = createMockIpcMain();
    const sender = createMockSender();
    const transcoder = createVideoTranscoder({
      ipcMain,
      spawnSyncImpl: vi.fn(() => ({status: 0}))
    });
    activeTranscoders.push(transcoder);

    expect(transcoder.getPort()).toBe(0);
    const created = await ipcMain.invoke(
      MEDIA_TRANSCODE_CHANNELS.createSession,
      {sender},
      {mimeType: 'video/mp4', fileSize: 1024, duration: 42}
    );

    expect(created.ok).toBe(true);
    expect(created.sessionId).toMatch(/^[a-f0-9]{32}$/);
    expect(transcoder.getPort()).toBeGreaterThan(0);

    const parsedStream = new URL(created.streamUrl);
    const token = parsedStream.searchParams.get('token');
    const baseUrl = `http://127.0.0.1:${transcoder.getPort()}`;

    // Invalid token rejected with 403
    const badInputRes = await httpRequest(`${baseUrl}/input/${created.sessionId}?token=wrong`);
    expect(badInputRes.status).toBe(403);
    const badTranscodeRes = await httpRequest(`${baseUrl}/transcode/${created.sessionId}.mp4?token=wrong`);
    expect(badTranscodeRes.status).toBe(403);

    // HEAD /input/:id resolves instantly without renderer round-trip
    const headRes = await httpRequest(`${baseUrl}/input/${created.sessionId}?token=${token}`, {method: 'HEAD'});
    expect(headRes.status).toBe(200);
    expect(headRes.headers['content-length']).toBe('1024');
    expect(headRes.headers['accept-ranges']).toBe('bytes');
    expect(sender.send).not.toHaveBeenCalled();

    // GET /input/:id with Range header triggers rangeRequest -> POST /chunk/:requestId -> 206 Partial Content
    const rangePayload = Buffer.from('HEVC01');
    sender.emitter.once('sent', async({channel, payload}) => {
      expect(channel).toBe(MEDIA_TRANSCODE_CHANNELS.rangeRequest);
      expect(payload.sessionId).toBe(created.sessionId);
      expect(payload.start).toBe(0);
      expect(payload.end).toBe(5);

      // OPTIONS preflight succeeds with CORS headers
      const optRes = await httpRequest(payload.uploadUrl, {method: 'OPTIONS'});
      expect(optRes.status).toBe(204);
      expect(optRes.headers['access-control-allow-origin']).toBe('*');

      // Wrong token on chunk upload rejected
      const badChunkUrl = payload.uploadUrl.replace(token, 'badtoken');
      const badChunkRes = await httpRequest(badChunkUrl, {method: 'POST', body: rangePayload});
      expect(badChunkRes.status).toBe(403);

      // Valid binary upload completes the pending GET /input/:id
      const uploadRes = await httpRequest(payload.uploadUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-Status': '206',
          'X-Total-Size': '1024',
          'X-Content-Range': 'bytes 0-5/1024'
        },
        body: rangePayload
      });
      expect(uploadRes.status).toBe(200);
    });

    const getRes = await httpRequest(`${baseUrl}/input/${created.sessionId}?token=${token}`, {
      method: 'GET',
      headers: {Range: 'bytes=0-5'}
    });

    expect(getRes.status).toBe(206);
    expect(getRes.headers['content-range']).toBe('bytes 0-5/1024');
    expect(getRes.headers['content-length']).toBe('6');
    expect(getRes.headers['accept-ranges']).toBe('bytes');
    expect(getRes.body.toString('utf8')).toBe('HEVC01');

    const closeRes = await ipcMain.invoke(MEDIA_TRANSCODE_CHANNELS.closeSession, {}, created.sessionId);
    expect(closeRes).toEqual({ok: true});
    const afterCloseRes = await httpRequest(`${baseUrl}/input/${created.sessionId}?token=${token}`, {method: 'HEAD'});
    expect(afterCloseRes.status).toBe(404);
  });

  it('spawns ffmpeg with -ss and fragmented MP4 flags, kills previous process on seek, and cleans up on close/destroy', async() => {
    const ipcMain = createMockIpcMain();
    const sender = createMockSender();
    const spawnedCalls = [];

    const spawnImpl = vi.fn((bin, args) => {
      const proc = createFakeProcess();
      spawnedCalls.push({bin, args, proc});
      return proc;
    });

    const transcoder = createVideoTranscoder({
      ipcMain,
      spawnImpl,
      spawnSyncImpl: vi.fn(() => ({status: 0})),
      ffmpegPath: '/usr/bin/ffmpeg'
    });
    activeTranscoders.push(transcoder);

    const created = await ipcMain.invoke(
      MEDIA_TRANSCODE_CHANNELS.createSession,
      {sender},
      {fileSize: 2048, duration: 2704}
    );
    expect(created.ok).toBe(true);

    // Request transcoded stream with ?t=125
    const seekUrl = `${created.streamUrl}&t=125`;
    const firstStreamPromise = httpRequest(seekUrl);

    await vi.waitFor(() => {
      expect(spawnedCalls).toHaveLength(1);
    });

    const firstCall = spawnedCalls[0];
    expect(firstCall.bin).toBe('/usr/bin/ffmpeg');
    expect(firstCall.args).toContain('-ss');
    expect(firstCall.args[firstCall.args.indexOf('-ss') + 1]).toBe('125');
    expect(firstCall.args).toContain('-movflags');
    expect(firstCall.args[firstCall.args.indexOf('-movflags') + 1]).toBe('frag_keyframe+empty_moov+default_base_moof');
    expect(firstCall.args).toContain('-c:v');
    expect(firstCall.args[firstCall.args.indexOf('-c:v') + 1]).toBe('libx264');
    expect(firstCall.args).toContain('pipe:1');

    firstCall.proc.stdout.write(Buffer.from('FTYP_MOOV_CHUNK'));
    firstCall.proc.stdout.end();
    firstCall.proc.emit('close', 0, null);

    const firstRes = await firstStreamPromise;
    expect(firstRes.status).toBe(200);
    expect(firstRes.headers['content-type']).toBe('video/mp4');
    expect(firstRes.body.toString('utf8')).toBe('FTYP_MOOV_CHUNK');

    // Keep second process open, then seek again to verify previous process is killed immediately
    const secondReq = http.get(`${created.streamUrl}&t=300`);
    secondReq.on('error', () => {});
    await vi.waitFor(() => {
      expect(spawnedCalls).toHaveLength(2);
    });
    const secondProc = spawnedCalls[1].proc;
    expect(secondProc.killed).toBe(false);

    const thirdReq = http.get(`${created.streamUrl}&t=930`);
    thirdReq.on('error', () => {});
    await vi.waitFor(() => {
      expect(spawnedCalls).toHaveLength(3);
    });
    expect(secondProc.kill).toHaveBeenCalled();

    const thirdProc = spawnedCalls[2].proc;
    expect(thirdProc.killed).toBe(false);

    // Closing session via sender destroyed kills active ffmpeg process immediately
    sender.destroy();
    expect(thirdProc.kill).toHaveBeenCalled();

    secondReq.destroy();
    thirdReq.destroy();
  });
});
