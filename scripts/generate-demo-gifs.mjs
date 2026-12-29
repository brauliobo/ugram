#!/usr/bin/env node
/**
 * Deterministic, 100% anonymized README demo GIF generator for Ugram.
 *
 * Uses headless Chromium via Chrome DevTools Protocol (CDP) to render
 * frame-accurate HTML/CSS/SVG scenes and encodes them with two-pass ffmpeg
 * (palettegen + paletteuse) into crisp, lightweight GIF89a animations.
 *
 * Usage:
 *   node scripts/generate-demo-gifs.mjs
 *   node scripts/generate-demo-gifs.mjs --only=01-workspaces,04-cli
 *   node scripts/generate-demo-gifs.mjs --fps=14
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {DEFAULT_FPS, LOGO_SVG_PATH, OUTPUT_DIR, ROOT_DIR} from './demo-gifs/shared.mjs';
import {buildWorkspacesSceneHtml} from './demo-gifs/scenesWorkspaces.mjs';
import {buildAutomationsSceneHtml} from './demo-gifs/scenesAutomations.mjs';
import {buildChatFeaturesSceneHtml} from './demo-gifs/scenesChat.mjs';
import {buildCliSceneHtml} from './demo-gifs/scenesCli.mjs';
import {
  findBinary,
  formatKb,
  launchChromiumCdp,
  renderScene,
  writeReviewHtml
} from './demo-gifs/cdpCapture.mjs';

const SCENES = [
  {
    id: '01-workspaces',
    title: 'Multi-Modal Workspaces & Instant Switching',
    caption: 'Switch between Telegram, X, WhatsApp, and Reddit with Ctrl+1–4 and automatic cross-link routing.',
    durationSec: 5.5,
    builder: buildWorkspacesSceneHtml
  },
  {
    id: '02-automations',
    title: 'Side-by-Side Cross-Platform Automations',
    caption: 'Live non-destructive Automations drawer reacting to an X Like, waiting for media reply, and forwarding to channels with per-target delivery badges.',
    durationSec: 5.5,
    builder: buildAutomationsSceneHtml
  },
  {
    id: '03-chat-features',
    title: 'Power Chat Features (Collapsed Bubbles, Forward Memory, Slow-Mode Queue)',
    caption: 'Space-saving collapsed deleted/scheduled bars, remembered per-target Hide sender forward options, and automatic slow-mode countdown queueing.',
    durationSec: 5.6,
    builder: buildChatFeaturesSceneHtml
  },
  {
    id: '04-cli',
    title: 'Automated ugram CLI',
    caption: 'Scriptable terminal commands reusing the live Ugram session for status, chats, file uploads, and X likes.',
    durationSec: 5.6,
    builder: buildCliSceneHtml
  }
];

function parseCliArgs(argv) {
  let only = null;
  let fps = DEFAULT_FPS;
  for(const arg of argv) {
    if(arg.startsWith('--only=')) {
      only = new Set(arg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean));
    } else if(arg.startsWith('--fps=')) {
      const parsed = Number(arg.slice('--fps='.length));
      if(Number.isFinite(parsed) && parsed >= 6 && parsed <= 30) {
        fps = Math.round(parsed);
      }
    }
  }
  return {only, fps};
}

async function main() {
  const {only, fps} = parseCliArgs(process.argv.slice(2));
  const selectedScenes = only ? SCENES.filter((s) => only.has(s.id)) : SCENES;
  if(selectedScenes.length === 0) {
    throw new Error('No matching scenes selected');
  }

  if(!fs.existsSync(LOGO_SVG_PATH)) {
    throw new Error(`Brand logo not found: ${LOGO_SVG_PATH}`);
  }

  const chromiumBin = findBinary([process.env.CHROME_BIN, '/usr/bin/chromium', 'chromium', 'google-chrome'], '--version');
  const ffmpegBin = findBinary(['/usr/bin/ffmpeg', 'ffmpeg'], '-version');
  const ffprobeBin = findBinary(['/usr/bin/ffprobe', 'ffprobe'], '-version');

  fs.mkdirSync(OUTPUT_DIR, {recursive: true});
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ugram-demo-gifs-'));
  const userDataDir = path.join(tempRoot, 'chrome-profile');
  fs.mkdirSync(userDataDir, {recursive: true});

  let proc = null;
  let client = null;
  const results = [];

  try {
    ({proc, client} = await launchChromiumCdp(chromiumBin, userDataDir));
    for(const scene of selectedScenes) {
      const res = await renderScene(client, ffmpegBin, ffprobeBin, scene, fps, tempRoot);
      results.push(res);
      console.log(
        `[ok] ${path.relative(ROOT_DIR, res.gifPath)} — ${res.width}x${res.height}, ${res.frames} frames @ ${res.fps}fps, ${formatKb(res.bytes)}`
      );
    }

    const reviewPath = writeReviewHtml(results);
    console.log(`[ok] Review page: ${path.relative(ROOT_DIR, reviewPath)}`);
  } finally {
    client?.close();
    if(proc && !proc.killed) {
      proc.kill('SIGTERM');
    }
    fs.rmSync(tempRoot, {recursive: true, force: true});
  }
}

main().catch((error) => {
  console.error(error?.stack || String(error));
  process.exit(1);
});
