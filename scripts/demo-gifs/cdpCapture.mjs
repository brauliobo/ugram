import {execFileSync, spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {HEIGHT, OUTPUT_DIR, WIDTH} from './shared.mjs';

export function findBinary(candidates, versionArg = '--version') {
  for(const candidate of candidates) {
    if(!candidate) continue;
    try {
      execFileSync(candidate, [versionArg], {stdio: 'ignore'});
      return candidate;
    } catch(_error) {}
  }
  throw new Error(`Could not find any required binary from: ${candidates.join(', ')}`);
}

export class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    await new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      ws.addEventListener('open', () => resolve());
      ws.addEventListener('error', (err) => reject(err));
      ws.addEventListener('message', (event) => {
        const msg = JSON.parse(String(event.data));
        if(msg.id && this.pending.has(msg.id)) {
          const {resolve: res, reject: rej} = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if(msg.error) {
            rej(new Error(`CDP error ${msg.error.code}: ${msg.error.message}`));
          } else {
            res(msg.result);
          }
        } else if(msg.method && this.listeners.has(msg.method)) {
          for(const fn of this.listeners.get(msg.method)) {
            fn(msg.params);
          }
        }
      });
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, {resolve, reject});
      this.ws.send(JSON.stringify({id, method, params}));
    });
  }

  waitForEvent(method, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        off();
        reject(new Error(`Timed out waiting for CDP event: ${method}`));
      }, timeoutMs);
      const handler = (params) => {
        clearTimeout(timer);
        off();
        resolve(params);
      };
      const off = () => {
        const list = this.listeners.get(method);
        if(!list) return;
        const idx = list.indexOf(handler);
        if(idx !== -1) list.splice(idx, 1);
      };
      if(!this.listeners.has(method)) {
        this.listeners.set(method, []);
      }
      this.listeners.get(method).push(handler);
    });
  }

  close() {
    try {
      this.ws?.close();
    } catch(_error) {}
  }
}

export async function launchChromiumCdp(chromiumBin, userDataDir) {
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--hide-scrollbars',
    '--mute-audio',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    `--window-size=${WIDTH},${HEIGHT}`,
    'about:blank'
  ];

  const proc = spawn(chromiumBin, args, {stdio: ['ignore', 'ignore', 'pipe']});

  const browserWsUrl = await new Promise((resolve, reject) => {
    let stderrBuf = '';
    const timer = setTimeout(() => {
      reject(new Error(`Timed out starting Chromium.\nStderr:\n${stderrBuf}`));
    }, 15000);

    proc.stderr.on('data', (chunk) => {
      stderrBuf += chunk.toString('utf8');
      const match = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if(match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });

    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chromium exited early (${code}).\nStderr:\n${stderrBuf}`));
    });
  });

  const parsedUrl = new URL(browserWsUrl);
  const listRes = await fetch(`http://127.0.0.1:${parsedUrl.port}/json/list`);
  const targets = await listRes.json();
  const pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
  if(!pageTarget) {
    throw new Error('Could not find an active CDP page target');
  }

  const client = new CdpClient(pageTarget.webSocketDebuggerUrl);
  await client.connect();
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Emulation.setDeviceMetricsOverride', {
    width: WIDTH,
    height: HEIGHT,
    deviceScaleFactor: 1,
    mobile: false
  });

  return {proc, client};
}

export function encodeGifWithFfmpeg(ffmpegBin, framesDir, outputPath, fps) {
  const palettePath = path.join(framesDir, 'palette.png');
  const framePattern = path.join(framesDir, 'frame_%04d.png');

  execFileSync(ffmpegBin, [
    '-y',
    '-loglevel', 'error',
    '-framerate', String(fps),
    '-i', framePattern,
    '-vf', 'palettegen=max_colors=192:stats_mode=diff',
    palettePath
  ]);

  execFileSync(ffmpegBin, [
    '-y',
    '-loglevel', 'error',
    '-framerate', String(fps),
    '-i', framePattern,
    '-i', palettePath,
    '-lavfi', 'paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle',
    '-loop', '0',
    outputPath
  ]);
}

export function inspectGif(ffprobeBin, gifPath) {
  const raw = execFileSync(ffprobeBin, [
    '-v', 'error',
    '-count_frames',
    '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height,nb_read_frames',
    '-of', 'json',
    gifPath
  ], {encoding: 'utf8'});

  const parsed = JSON.parse(raw);
  const stream = parsed.streams?.[0] || {};
  const stats = fs.statSync(gifPath);
  return {
    width: Number(stream.width) || 0,
    height: Number(stream.height) || 0,
    frames: Number(stream.nb_read_frames) || 0,
    bytes: stats.size
  };
}

export function formatKb(bytes) {
  if(bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.round(bytes / 1024)} KB`;
}

export function writeReviewHtml(results) {
  const cardsHtml = results.map((item) => {
    const mdSnippet = `![${item.title}](docs/assets/demos/${item.id}.gif)`;
    return `
      <article class="card">
        <header class="card-head">
          <div>
            <h2>${item.id}.gif — ${item.title}</h2>
            <p>${item.caption}</p>
          </div>
          <div class="meta">
            <span>${item.width}×${item.height}</span>
            <span>${item.frames} frames @ ${item.fps} fps</span>
            <span>${item.durationSec.toFixed(1)}s</span>
            <span class="size">${formatKb(item.bytes)}</span>
          </div>
        </header>
        <div class="preview">
          <img src="./${item.id}.gif" width="${item.width}" height="${item.height}" alt="${item.title}" />
        </div>
        <footer class="snippet">
          <code>${mdSnippet}</code>
        </footer>
      </article>
    `;
  }).join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Ugram Demo GIF Review</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    background: #0d1117;
    color: #e6edf3;
    font-family: Inter, system-ui, -apple-system, sans-serif;
    padding: 28px 32px;
  }
  .top {
    max-width: 1960px;
    margin: 0 auto 24px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    border-bottom: 1px solid #262c36;
    padding-bottom: 16px;
  }
  .top h1 { font-size: 22px; font-weight: 700; }
  .top p { color: #8b949e; font-size: 13.5px; margin-top: 4px; }
  .grid {
    max-width: 1960px;
    margin: 0 auto;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(640px, 1fr));
    gap: 22px;
  }
  .card {
    background: #161b22;
    border: 1px solid #2d333b;
    border-radius: 14px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  .card-head {
    padding: 14px 18px;
    border-bottom: 1px solid #262c36;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .card-head h2 { font-size: 15px; font-weight: 700; color: #f8fafc; }
  .card-head p { font-size: 12.5px; color: #94a3b8; }
  .meta { display: flex; flex-wrap: wrap; gap: 8px; font-size: 11.5px; }
  .meta span {
    padding: 2px 8px;
    border-radius: 999px;
    background: #21262d;
    border: 1px solid #30363d;
    color: #c9d1d9;
  }
  .meta span.size {
    background: rgba(16, 185, 129, 0.14);
    border-color: rgba(16, 185, 129, 0.45);
    color: #6ee7b7;
    font-weight: 600;
  }
  .preview {
    padding: 14px;
    background: #090d14;
    display: flex;
    justify-content: center;
  }
  .preview img {
    width: 100%;
    height: auto;
    max-width: 960px;
    border-radius: 8px;
    border: 1px solid #262c36;
  }
  .snippet {
    padding: 10px 16px;
    background: #0d1117;
    border-top: 1px solid #262c36;
    font-family: 'JetBrains Mono', ui-monospace, monospace;
    font-size: 12px;
    color: #a78bfa;
    overflow-x: auto;
  }
</style>
</head>
<body>
  <div class="top">
    <div>
      <h1>Ugram — Anonymized README Demo GIF Review</h1>
      <p>100% synthetic data · Generated deterministically via <code>node scripts/generate-demo-gifs.mjs</code> · Review locally before publishing.</p>
    </div>
  </div>
  <main class="grid">
    ${cardsHtml}
  </main>
</body>
</html>
`;

  const reviewPath = path.join(OUTPUT_DIR, 'review.html');
  fs.writeFileSync(reviewPath, html, 'utf8');
  return reviewPath;
}

export async function renderScene(client, ffmpegBin, ffprobeBin, scene, fps, tempRoot) {
  const sceneDir = path.join(tempRoot, scene.id);
  fs.mkdirSync(sceneDir, {recursive: true});

  const htmlPath = path.join(sceneDir, 'scene.html');
  fs.writeFileSync(htmlPath, scene.builder(), 'utf8');

  const loadPromise = client.waitForEvent('Page.loadEventFired');
  await client.send('Page.navigate', {url: pathToFileURL(htmlPath).href});
  await loadPromise;
  await client.send('Runtime.evaluate', {
    expression: 'document.fonts ? document.fonts.ready.then(() => true) : true',
    awaitPromise: true
  });

  const totalFrames = Math.round(scene.durationSec * fps);
  for(let frame = 0; frame < totalFrames; frame++) {
    await client.send('Runtime.evaluate', {
      expression: `window.renderFrame(${frame}, ${totalFrames}, ${fps}); true;`
    });
    const {data} = await client.send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false
    });
    const frameFile = path.join(sceneDir, `frame_${String(frame + 1).padStart(4, '0')}.png`);
    fs.writeFileSync(frameFile, Buffer.from(data, 'base64'));
  }

  const gifPath = path.join(OUTPUT_DIR, `${scene.id}.gif`);
  encodeGifWithFfmpeg(ffmpegBin, sceneDir, gifPath, fps);
  const meta = inspectGif(ffprobeBin, gifPath);

  return {
    ...scene,
    fps,
    gifPath,
    ...meta
  };
}
