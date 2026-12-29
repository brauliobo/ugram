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
import {execFileSync, spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const LOGO_SVG_PATH = path.join(ROOT_DIR, 'docs/brand/ugram-logo.svg');
const OUTPUT_DIR = path.join(ROOT_DIR, 'docs/assets/demos');

const WIDTH = 960;
const HEIGHT = 560;
const DEFAULT_FPS = 14;

const PLATFORM_PATHS = {
  telegram: 'M20.665 3.717l-17.73 6.837c-1.21.486-1.203 1.161-.222 1.462l4.552 1.42 10.532-6.645c.498-.303.953-.14.579.192l-8.533 7.701h-.002l.002.001-.314 4.692c.46 0 .663-.211.921-.46l2.211-2.15 4.599 3.397c.848.467 1.457.227 1.668-.785l3.019-14.228c.309-1.239-.473-1.8-1.282-1.434z',
  x: 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z',
  whatsapp: 'M12.031 2C6.508 2 2.016 6.492 2.016 12.015c0 1.765.462 3.489 1.339 5.008L2 22l5.106-1.339a9.975 9.975 0 0 0 4.925 1.298h.004c5.522 0 10.015-4.492 10.015-10.015A9.953 9.953 0 0 0 19.12 4.93 9.95 9.95 0 0 0 12.031 2zm5.812 14.139c-.245.69-1.428 1.318-1.976 1.402-.505.076-1.143.108-1.844-.115-.425-.135-.97-.316-1.668-.618-2.936-1.268-4.853-4.225-5-4.42-.147-.195-1.193-1.588-1.193-3.03 0-1.442.755-2.15 1.023-2.443.268-.293.585-.366.78-.366.195 0 .39.002.561.01.18.009.422-.068.66.504.244.586.83 2.028.903 2.174.073.147.122.318.024.513-.097.195-.146.318-.293.489-.146.17-.308.381-.439.512-.147.147-.3.306-.129.6.171.293.76 1.253 1.632 2.03 1.121.999 2.066 1.309 2.359 1.456.293.146.464.122.635-.073.17-.196.732-.855.928-1.148.195-.293.39-.244.659-.146.268.097 1.708.806 2 .952.293.147.488.22.561.342.074.122.074.708-.171 1.398z',
  reddit: 'M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm5.8 11.33c.04.22.06.45.06.67 0 2.58-2.63 4.67-5.86 4.67s-5.86-2.09-5.86-4.67c0-.22.02-.45.06-.67a1.48 1.48 0 0 1-.66-1.23 1.5 1.5 0 0 1 2.52-1.1 7.12 7.12 0 0 1 3.63-1.15l.69-3.24a.36.36 0 0 1 .43-.28l2.29.49a1.08 1.08 0 1 1-.14.68l-2.02-.43-.59 2.78a7.08 7.08 0 0 1 3.59 1.15 1.5 1.5 0 1 1 1.86 2.33zM9.67 12.67a1.08 1.08 0 1 0 0 2.16 1.08 1.08 0 0 0 0-2.16zm4.66 0a1.08 1.08 0 1 0 0 2.16 1.08 1.08 0 0 0 0-2.16zm-4.53 3.43a.36.36 0 0 0 .02.51c.64.59 1.54.84 2.18.84s1.54-.25 2.18-.84a.36.36 0 1 0-.49-.53c-.48.44-1.17.65-1.69.65s-1.21-.21-1.69-.65a.36.36 0 0 0-.51.02z'
};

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

function findBinary(candidates, versionArg = '--version') {
  for(const candidate of candidates) {
    if(!candidate) continue;
    try {
      execFileSync(candidate, [versionArg], {stdio: 'ignore'});
      return candidate;
    } catch(error) {
      // Try next candidate
    }
  }
  throw new Error(`Could not find any required binary from: ${candidates.join(', ')}`);
}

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

function inlineSvgLogo(size = 20) {
  const raw = fs.readFileSync(LOGO_SVG_PATH, 'utf8');
  return raw
    .replace(/width="512"/, `width="${size}"`)
    .replace(/height="512"/, `height="${size}"`);
}

function iconSvg(pathData, size = 14, color = 'currentColor') {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}" aria-hidden="true"><path d="${pathData}"/></svg>`;
}

function sharedCss() {
  return `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: ${WIDTH}px;
      height: ${HEIGHT}px;
      overflow: hidden;
      background: #12141a;
      color: #f3f4f6;
      font-family: Inter, 'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
      font-size: 13px;
      line-height: 1.4;
      -webkit-font-smoothing: antialiased;
      text-rendering: geometricPrecision;
      user-select: none;
    }
    .app-window {
      width: ${WIDTH}px;
      height: ${HEIGHT}px;
      display: flex;
      flex-direction: column;
      background: #181818;
      position: relative;
      overflow: hidden;
    }
    .shell-bar {
      height: 40px;
      background: #13161e;
      border-bottom: 1px solid #262a36;
      display: flex;
      align-items: center;
      padding: 0 10px;
      gap: 8px;
      flex-shrink: 0;
    }
    .shell-brand {
      display: flex;
      align-items: center;
      gap: 6px;
      padding-right: 6px;
      font-weight: 700;
      font-size: 13px;
      letter-spacing: -0.01em;
      color: #f8fafc;
    }
    .shell-tabs {
      display: flex;
      align-items: center;
      gap: 3px;
    }
    .shell-tab {
      height: 28px;
      padding: 0 10px;
      border-radius: 7px;
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      font-weight: 500;
      color: #9ca3af;
      background: transparent;
      position: relative;
    }
    .shell-tab.active {
      background: #232735;
      color: #f9fafb;
      box-shadow: inset 0 -2px 0 var(--tab-accent, #8774e1);
    }
    .shell-badge {
      min-width: 16px;
      height: 16px;
      padding: 0 5px;
      border-radius: 999px;
      background: #8774e1;
      color: #ffffff;
      font-size: 10px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .shell-badge.wa { background: #25d366; color: #0b1610; }
    .shell-address {
      flex: 1;
      height: 26px;
      background: #1b1f2b;
      border: 1px solid #2a3040;
      border-radius: 6px;
      padding: 0 10px;
      display: flex;
      align-items: center;
      gap: 6px;
      color: #94a3b8;
      font-size: 11.5px;
      overflow: hidden;
      white-space: nowrap;
    }
    .shell-nav-arrows {
      display: flex;
      gap: 3px;
      color: #64748b;
      font-size: 12px;
      margin-right: 2px;
    }
    .shell-pill {
      height: 26px;
      padding: 0 9px;
      border-radius: 7px;
      background: #1e2230;
      border: 1px solid #2d3345;
      color: #e2e8f0;
      font-size: 11.5px;
      font-weight: 500;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
    }
    .shell-pill.active-auto {
      background: rgba(16, 185, 129, 0.14);
      border-color: rgba(16, 185, 129, 0.45);
      color: #a7f3d0;
    }
    .live-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #10b981;
      box-shadow: 0 0 8px rgba(16, 185, 129, 0.8);
    }
    .win-controls {
      display: flex;
      gap: 6px;
      margin-left: 2px;
      color: #6b7280;
      font-size: 11px;
    }
    .win-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #2e3444;
    }
    .workspace-body {
      flex: 1;
      display: flex;
      min-height: 0;
      position: relative;
      overflow: hidden;
    }
    .avatar {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 700;
      font-size: 13px;
      color: #ffffff;
      flex-shrink: 0;
    }
    .avatar.sm { width: 30px; height: 30px; font-size: 11.5px; }
    .avatar.lg { width: 40px; height: 40px; font-size: 14px; }
    .kbd-hud {
      position: absolute;
      right: 18px;
      bottom: 16px;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 7px 12px;
      border-radius: 10px;
      background: rgba(15, 18, 28, 0.94);
      border: 1px solid rgba(135, 116, 225, 0.55);
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55);
      z-index: 40;
      opacity: 0;
      transform: translateY(8px) scale(0.95);
    }
    .kbd-key {
      padding: 2px 7px;
      border-radius: 5px;
      background: #232838;
      border: 1px solid #3f4760;
      color: #f8fafc;
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-size: 12px;
      font-weight: 600;
    }
    .kbd-label {
      color: #cbd5e1;
      font-size: 12px;
      margin-left: 4px;
    }
    .toast {
      position: absolute;
      left: 50%;
      bottom: 18px;
      transform: translateX(-50%) translateY(10px);
      padding: 7px 14px;
      border-radius: 9px;
      background: rgba(17, 24, 39, 0.96);
      border: 1px solid rgba(16, 185, 129, 0.55);
      color: #ecfdf5;
      font-size: 12px;
      font-weight: 500;
      display: flex;
      align-items: center;
      gap: 7px;
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.55);
      opacity: 0;
      z-index: 45;
      white-space: nowrap;
    }
    .cursor {
      position: absolute;
      width: 22px;
      height: 22px;
      pointer-events: none;
      z-index: 60;
      transform: translate(-2px, -2px);
      filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.65));
      opacity: 0;
    }
    .click-ripple {
      position: absolute;
      width: 28px;
      height: 28px;
      border-radius: 50%;
      border: 2px solid #8774e1;
      background: rgba(135, 116, 225, 0.2);
      pointer-events: none;
      z-index: 55;
      transform: translate(-50%, -50%) scale(0.3);
      opacity: 0;
    }
  `;
}

function cursorMarkup() {
  return `
    <div id="click-ripple" class="click-ripple"></div>
    <svg id="cursor" class="cursor" viewBox="0 0 24 24" fill="none">
      <path d="M4.5 2.5L19.5 12.2L12.6 13.7L9.3 20.2L4.5 2.5Z" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.6" stroke-linejoin="round"/>
    </svg>
  `;
}

function sharedRuntimeHelpersJs() {
  return `
    function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
    function easeOutCubic(t) { const x = 1 - clamp01(t); return 1 - x * x * x; }
    function easeInOutCubic(t) {
      const x = clamp01(t);
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    }
    function seg(t, a, b) { return clamp01((t - a) / (b - a)); }
    function lerp(a, b, p) { return a + (b - a) * p; }
    const _posCache = {};
    function centerOf(id, fallbackX, fallbackY) {
      const host = document.querySelector('.workspace-body');
      const el = document.getElementById(id);
      if(host && el) {
        const r = el.getBoundingClientRect();
        if(r.width > 0 && r.height > 0) {
          const hr = host.getBoundingClientRect();
          const pt = {
            x: r.left - hr.left + r.width / 2,
            y: r.top - hr.top + r.height / 2
          };
          _posCache[id] = pt;
          return pt;
        }
      }
      return _posCache[id] || {x: fallbackX, y: fallbackY};
    }
    function setCursor(x, y, opacity) {
      const el = document.getElementById('cursor');
      if(!el) return;
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.style.opacity = String(opacity);
    }
    function setRipple(x, y, progress, color) {
      const el = document.getElementById('click-ripple');
      if(!el) return;
      if(progress <= 0 || progress >= 1) {
        el.style.opacity = '0';
        return;
      }
      const p = easeOutCubic(progress);
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.style.borderColor = color || '#8774e1';
      el.style.transform = 'translate(-50%, -50%) scale(' + (0.35 + p * 1.15).toFixed(3) + ')';
      el.style.opacity = String((1 - p).toFixed(3));
    }
    function showHud(el, opacity, yOffset) {
      if(!el) return;
      el.style.opacity = String(opacity.toFixed(3));
      el.style.transform = 'translateY(' + (yOffset || 0).toFixed(2) + 'px) scale(' + (0.96 + 0.04 * opacity).toFixed(3) + ')';
    }
    function showToast(el, opacity) {
      if(!el) return;
      el.style.opacity = String(opacity.toFixed(3));
      el.style.transform = 'translateX(-50%) translateY(' + ((1 - opacity) * 10).toFixed(2) + 'px)';
    }
  `;
}

function shellBarMarkup({activeTab, address, accountLabel, autoActive, badges}) {
  const logo = inlineSvgLogo(20);
  const tabs = [
    {id: 'telegram', label: 'Telegram', accent: '#8774e1', icon: PLATFORM_PATHS.telegram, badge: badges.telegram || 0, badgeCls: ''},
    {id: 'x', label: 'X', accent: '#e2e8f0', icon: PLATFORM_PATHS.x, badge: badges.x || 0, badgeCls: ''},
    {id: 'whatsapp', label: 'WhatsApp', accent: '#25d366', icon: PLATFORM_PATHS.whatsapp, badge: badges.whatsapp || 0, badgeCls: 'wa'},
    {id: 'reddit', label: 'Reddit', accent: '#ff4500', icon: PLATFORM_PATHS.reddit, badge: badges.reddit || 0, badgeCls: ''}
  ];

  const tabsHtml = tabs.map((tab) => {
    const isActive = tab.id === activeTab;
    const badgeHtml = tab.badge > 0
      ? `<span class="shell-badge ${tab.badgeCls}" id="badge-${tab.id}">${tab.badge}</span>`
      : `<span class="shell-badge ${tab.badgeCls}" id="badge-${tab.id}" style="display:none">0</span>`;
    return `<div class="shell-tab ${isActive ? 'active' : ''}" id="tab-${tab.id}" style="--tab-accent:${tab.accent}">${iconSvg(tab.icon, 13, isActive ? '#f9fafb' : '#9ca3af')}<span>${tab.label}</span>${badgeHtml}</div>`;
  }).join('');

  return `
    <div class="shell-bar">
      <div class="shell-brand">${logo}<span>Ugram</span></div>
      <div class="shell-tabs">${tabsHtml}</div>
      <div class="shell-address" id="shell-address">
        <span class="shell-nav-arrows">← → ↻</span>
        <span id="shell-url">${address}</span>
      </div>
      <div class="shell-pill" id="shell-account">● ${accountLabel}</div>
      <div class="shell-pill ${autoActive ? 'active-auto' : ''}" id="shell-auto">
        <span class="live-dot"></span>
        <span>Automations</span>
      </div>
      <div class="win-controls">
        <span class="win-dot"></span>
        <span class="win-dot"></span>
        <span class="win-dot"></span>
      </div>
    </div>
  `;
}

// ============================================================================
// Scene 1: Multi-Modal Workspaces & Instant Switching
// ============================================================================
function buildWorkspacesSceneHtml() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  ${sharedCss()}
  .pane {
    position: absolute;
    inset: 0;
    display: flex;
    opacity: 0;
    pointer-events: none;
  }
  .pane.visible { opacity: 1; }

  /* Telegram pane */
  .tg-sidebar {
    width: 270px;
    background: #212121;
    border-right: 1px solid #2b2b2b;
    display: flex;
    flex-direction: column;
    padding: 10px 8px;
    gap: 4px;
  }
  .tg-search {
    height: 32px;
    border-radius: 16px;
    background: #181818;
    border: 1px solid #2f2f2f;
    padding: 0 12px;
    display: flex;
    align-items: center;
    color: #8c8c8c;
    font-size: 12px;
    margin-bottom: 6px;
  }
  .tg-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: 10px;
  }
  .tg-row.active { background: #8774e1; color: #fff; }
  .tg-row-meta { flex: 1; min-width: 0; }
  .tg-row-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
  .tg-row-name { font-weight: 600; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tg-row-time { font-size: 11px; color: #9ca3af; }
  .tg-row.active .tg-row-time, .tg-row.active .tg-row-sub { color: rgba(255,255,255,0.88); }
  .tg-row-sub { font-size: 12px; color: #9ca3af; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 2px; }
  .tg-pill {
    min-width: 18px; height: 18px; padding: 0 6px; border-radius: 9px;
    background: #8774e1; color: #fff; font-size: 11px; font-weight: 700;
    display: inline-flex; align-items: center; justify-content: center;
  }
  .tg-chat {
    flex: 1;
    display: flex;
    flex-direction: column;
    background: radial-gradient(circle at 20% 20%, rgba(135,116,225,0.06), transparent 55%), #141418;
  }
  .tg-topbar {
    height: 50px;
    background: #212121;
    border-bottom: 1px solid #2c2c2c;
    display: flex;
    align-items: center;
    padding: 0 16px;
    gap: 10px;
  }
  .tg-messages {
    flex: 1;
    padding: 18px 22px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    justify-content: flex-end;
  }
  .bubble {
    max-width: 440px;
    padding: 9px 13px;
    border-radius: 14px;
    font-size: 13px;
    line-height: 1.42;
    position: relative;
  }
  .bubble.in { background: #212121; align-self: flex-start; border-bottom-left-radius: 4px; }
  .bubble.out { background: #766ac8; align-self: flex-end; border-bottom-right-radius: 4px; color: #fff; }
  .bubble-sender { font-weight: 600; font-size: 12px; color: #a78bfa; margin-bottom: 2px; }
  .bubble-time { font-size: 10.5px; opacity: 0.7; float: right; margin-left: 10px; margin-top: 4px; }
  .link-card {
    margin-top: 6px;
    padding: 8px 10px;
    border-left: 3px solid #1d9bf0;
    background: rgba(29, 155, 240, 0.1);
    border-radius: 6px;
    font-size: 12px;
  }
  .tg-input {
    height: 48px;
    background: #212121;
    border-top: 1px solid #2b2b2b;
    display: flex;
    align-items: center;
    padding: 0 16px;
    color: #8c8c8c;
    font-size: 13px;
  }

  /* X pane */
  .x-pane { background: #000000; justify-content: center; }
  .x-nav {
    width: 190px;
    border-right: 1px solid #22262e;
    padding: 18px 16px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    color: #e7e9ea;
    font-size: 14px;
    font-weight: 600;
  }
  .x-nav-item { display: flex; align-items: center; gap: 10px; opacity: 0.75; }
  .x-nav-item.active { opacity: 1; color: #ffffff; }
  .x-feed { width: 520px; border-right: 1px solid #22262e; display: flex; flex-direction: column; }
  .x-header {
    height: 44px;
    border-bottom: 1px solid #22262e;
    display: flex;
    align-items: center;
    padding: 0 16px;
    font-weight: 700;
    font-size: 14px;
    gap: 24px;
  }
  .x-tab-active {
    height: 44px;
    display: flex;
    align-items: center;
    border-bottom: 3px solid #1d9bf0;
  }
  .x-post {
    padding: 14px 16px;
    border-bottom: 1px solid #22262e;
    display: flex;
    gap: 12px;
  }
  .x-post-body { flex: 1; }
  .x-author { display: flex; gap: 6px; align-items: center; margin-bottom: 4px; }
  .x-name { font-weight: 700; color: #e7e9ea; }
  .x-handle { color: #71767b; font-size: 12.5px; }
  .x-text { color: #e7e9ea; font-size: 13px; line-height: 1.45; }
  .x-media {
    margin-top: 10px;
    height: 112px;
    border-radius: 12px;
    background: linear-gradient(135deg, #111827 0%, #1e1b4b 48%, #064e3b 100%);
    border: 1px solid #273043;
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .x-actions { display: flex; gap: 36px; margin-top: 10px; color: #71767b; font-size: 12px; }
  .x-right { width: 250px; padding: 14px 16px; }
  .x-trend-box { background: #16181c; border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }

  /* WhatsApp pane */
  .wa-sidebar { width: 280px; background: #111b21; border-right: 1px solid #222e35; padding: 10px; display: flex; flex-direction: column; gap: 4px; }
  .wa-row { display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-radius: 8px; }
  .wa-row.active { background: #2a3942; }
  .wa-chat { flex: 1; background: #0b141a; display: flex; flex-direction: column; }
  .wa-top { height: 50px; background: #202c33; padding: 0 16px; display: flex; align-items: center; gap: 10px; border-bottom: 1px solid #2a3942; }
  .wa-msgs { flex: 1; padding: 18px 24px; display: flex; flex-direction: column; gap: 10px; justify-content: flex-end; }
  .wa-b { max-width: 410px; padding: 8px 12px; border-radius: 10px; font-size: 13px; }
  .wa-b.in { background: #202c33; align-self: flex-start; }
  .wa-b.out { background: #005c4b; align-self: flex-end; }

  /* Reddit pane */
  .rd-pane { background: #0e1113; }
  .rd-nav { width: 190px; border-right: 1px solid #22262a; padding: 14px 12px; display: flex; flex-direction: column; gap: 8px; color: #9ca3af; font-size: 12.5px; }
  .rd-nav-item { padding: 7px 10px; border-radius: 8px; }
  .rd-nav-item.active { background: #1f2429; color: #f8fafc; font-weight: 600; }
  .rd-feed { flex: 1; padding: 16px 26px; display: flex; flex-direction: column; gap: 12px; }
  .rd-card {
    background: #161a1d;
    border: 1px solid #262b30;
    border-radius: 12px;
    padding: 14px 16px;
  }
  .rd-sub { font-size: 11.5px; color: #94a3b8; display: flex; align-items: center; gap: 6px; margin-bottom: 5px; }
  .rd-title { font-size: 15px; font-weight: 700; color: #f8fafc; margin-bottom: 6px; }
  .rd-body { font-size: 12.5px; color: #cbd5e1; line-height: 1.45; }
  .rd-link {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-top: 8px;
    padding: 5px 10px;
    border-radius: 7px;
    background: rgba(135, 116, 225, 0.16);
    border: 1px solid rgba(135, 116, 225, 0.45);
    color: #c4b5fd;
    font-weight: 600;
    font-size: 12px;
  }
  .rd-link.hover { background: rgba(135, 116, 225, 0.3); border-color: #a78bfa; }
  .rd-meta { display: flex; gap: 16px; margin-top: 10px; color: #8b949e; font-size: 12px; }
</style>
</head>
<body>
<div class="app-window">
  ${shellBarMarkup({
    activeTab: 'telegram',
    address: 'ugram://telegram/design-team',
    accountLabel: 'Work',
    autoActive: false,
    badges: {telegram: 3, whatsapp: 2}
  })}
  <div class="workspace-body">
    <!-- Pane 1: Telegram -->
    <div class="pane visible" id="pane-telegram">
      <div class="tg-sidebar">
        <div class="tg-search">Search chats or press Space…</div>
        <div class="tg-row" id="tg-row-saved">
          <div class="avatar sm" style="background:#4f46e5">★</div>
          <div class="tg-row-meta">
            <div class="tg-row-top"><span class="tg-row-name">Saved Messages</span><span class="tg-row-time">14:20</span></div>
            <div class="tg-row-sub">Updated release checklist</div>
          </div>
        </div>
        <div class="tg-row active" id="tg-row-design">
          <div class="avatar sm" style="background:#7c3aed">DT</div>
          <div class="tg-row-meta">
            <div class="tg-row-top"><span class="tg-row-name">Design Team</span><span class="tg-row-time">14:18</span></div>
            <div class="tg-row-sub">Maya: New dark token spec ready</div>
          </div>
        </div>
        <div class="tg-row" id="tg-row-osw">
          <div class="avatar sm" style="background:#059669">OS</div>
          <div class="tg-row-meta">
            <div class="tg-row-top"><span class="tg-row-name">Open Source Weekly</span><span class="tg-row-time">14:05</span></div>
            <div class="tg-row-sub" style="display:flex;justify-content:space-between;align-items:center">
              <span>Weekly digest #148 is live</span>
              <span class="tg-pill" id="osw-pill">2</span>
            </div>
          </div>
        </div>
        <div class="tg-row">
          <div class="avatar sm" style="background:#0284c7">AR</div>
          <div class="tg-row-meta">
            <div class="tg-row-top"><span class="tg-row-name">Alex Rivera</span><span class="tg-row-time">13:42</span></div>
            <div class="tg-row-sub">Keyboard nav feels instant now</div>
          </div>
        </div>
        <div class="tg-row">
          <div class="avatar sm" style="background:#d97706">ML</div>
          <div class="tg-row-meta">
            <div class="tg-row-top"><span class="tg-row-name">Maya Lin</span><span class="tg-row-time">12:55</span></div>
            <div class="tg-row-sub" style="display:flex;justify-content:space-between;align-items:center">
              <span>Looks good to merge!</span>
              <span class="tg-pill">1</span>
            </div>
          </div>
        </div>
        <div class="tg-row">
          <div class="avatar sm" style="background:#334155">MH</div>
          <div class="tg-row-meta">
            <div class="tg-row-top"><span class="tg-row-name">Media Helper</span><span class="tg-row-time">11:30</span></div>
            <div class="tg-row-sub">Bot · Ready for clips</div>
          </div>
        </div>
      </div>

      <div class="tg-chat">
        <div class="tg-topbar">
          <div class="avatar sm" id="tg-chat-avatar" style="background:#7c3aed">DT</div>
          <div>
            <div style="font-weight:700;font-size:13.5px" id="tg-chat-title">Design Team</div>
            <div style="font-size:11.5px;color:#9ca3af" id="tg-chat-sub">8 members, 4 online</div>
          </div>
        </div>
        <div class="tg-messages" id="tg-msgs-design">
          <div class="bubble in">
            <div class="bubble-sender">Maya Lin</div>
            Uploaded the updated WCAG AA contrast tokens for dark and classic themes.<span class="bubble-time">14:15</span>
          </div>
          <div class="bubble in">
            <div class="bubble-sender">Alex Rivera</div>
            Nice! Saw this write-up on local-first workspace switching too:
            <div class="link-card">
              <div style="font-weight:600;color:#60a5fa">x.com/dev_digest</div>
              <div style="color:#cbd5e1">Zero-latency desktop workspaces with Ctrl+1–4</div>
            </div>
            <span class="bubble-time">14:17</span>
          </div>
          <div class="bubble out">
            Awesome — switching over to X and WhatsApp to check the threads.<span class="bubble-time">14:18 ✓✓</span>
          </div>
        </div>
        <div class="tg-messages" id="tg-msgs-osw" style="display:none">
          <div class="bubble in">
            <div class="bubble-sender" style="color:#34d399">Open Source Weekly</div>
            <strong>Issue #148 — Local-First Desktop Clients</strong><br/>
            Highlights: isolated workspace sessions, cross-link routing, and scriptable CLIs.<span class="bubble-time">14:04</span>
          </div>
          <div class="bubble in">
            <div class="bubble-sender" style="color:#34d399">Open Source Weekly</div>
            Cross-linked directly from <span style="color:#a78bfa">r/linux</span> — no browser tab juggling needed.<span class="bubble-time">14:05</span>
          </div>
        </div>
        <div class="tg-input">Write a message…</div>
      </div>
    </div>

    <!-- Pane 2: X -->
    <div class="pane x-pane" id="pane-x">
      <div class="x-nav">
        <div style="margin-bottom:4px">${iconSvg(PLATFORM_PATHS.x, 22, '#f8fafc')}</div>
        <div class="x-nav-item active">Home</div>
        <div class="x-nav-item">Explore</div>
        <div class="x-nav-item">Bookmarks</div>
        <div class="x-nav-item">Profile</div>
      </div>
      <div class="x-feed">
        <div class="x-header">
          <div class="x-tab-active">For you</div>
          <div style="color:#71767b;font-weight:500">Following</div>
        </div>
        <div class="x-post">
          <div class="avatar sm" style="background:#1d9bf0">DD</div>
          <div class="x-post-body">
            <div class="x-author"><span class="x-name">Dev Digest</span><span class="x-handle">@dev_digest · 12m</span></div>
            <div class="x-text">Shipping local-first multi-modal workspaces with instant <span style="color:#1d9bf0">Ctrl+1–4</span> switching and isolated session storage. #opensource</div>
            <div class="x-actions"><span>💬 24</span><span>↻ 89</span><span>♡ 412</span><span>🔖 67</span></div>
          </div>
        </div>
        <div class="x-post">
          <div class="avatar sm" style="background:#8b5cf6">DS</div>
          <div class="x-post-body">
            <div class="x-author"><span class="x-name">Design Daily</span><span class="x-handle">@design_daily · 38m</span></div>
            <div class="x-text">WCAG-validated dark palettes keep 8-hour desktop sessions effortless.</div>
            <div class="x-media">
              <div style="font-size:11px;color:#34d399;font-weight:700;letter-spacing:0.06em">DARK PALETTE STUDY</div>
              <div style="display:flex;gap:8px">
                <span style="padding:3px 8px;border-radius:6px;background:#181818;border:1px solid #334155;font-size:11px">#181818</span>
                <span style="padding:3px 8px;border-radius:6px;background:#8774e1;font-size:11px;font-weight:600">#8774E1</span>
                <span style="padding:3px 8px;border-radius:6px;background:#10b981;color:#052e16;font-size:11px;font-weight:700">#10B981</span>
              </div>
            </div>
            <div class="x-actions"><span>💬 18</span><span>↻ 54</span><span>♡ 308</span><span>🔖 91</span></div>
          </div>
        </div>
      </div>
      <div class="x-right">
        <div class="x-trend-box">
          <div style="font-weight:700;font-size:13.5px">Trending in Tech</div>
          <div><div style="font-size:11px;color:#71767b">Software</div><div style="font-weight:600">#LocalFirst</div></div>
          <div><div style="font-size:11px;color:#71767b">Design</div><div style="font-weight:600">WCAG 2.1 AA</div></div>
          <div><div style="font-size:11px;color:#71767b">Linux</div><div style="font-weight:600">Keyboard Workflows</div></div>
        </div>
      </div>
    </div>

    <!-- Pane 3: WhatsApp -->
    <div class="pane" id="pane-whatsapp">
      <div class="wa-sidebar">
        <div style="font-weight:700;font-size:15px;padding:6px 8px 10px;color:#e9edef">Chats</div>
        <div class="wa-row active">
          <div class="avatar sm" style="background:#00a884">PS</div>
          <div class="tg-row-meta">
            <div class="tg-row-top"><span class="tg-row-name">Product Sync</span><span class="tg-row-time">14:19</span></div>
            <div class="tg-row-sub">Alex: Demo build uploaded!</div>
          </div>
        </div>
        <div class="wa-row">
          <div class="avatar sm" style="background:#0284c7">AR</div>
          <div class="tg-row-meta">
            <div class="tg-row-top"><span class="tg-row-name">Alex Rivera</span><span class="tg-row-time">13:10</span></div>
            <div class="tg-row-sub">See you at standup</div>
          </div>
        </div>
        <div class="wa-row">
          <div class="avatar sm" style="background:#65a30d">WH</div>
          <div class="tg-row-meta">
            <div class="tg-row-top"><span class="tg-row-name">Weekend Hikers</span><span class="tg-row-time">Yesterday</span></div>
            <div class="tg-row-sub">Trail map pinned</div>
          </div>
        </div>
      </div>
      <div class="wa-chat">
        <div class="wa-top">
          <div class="avatar sm" style="background:#00a884">PS</div>
          <div>
            <div style="font-weight:700">Product Sync</div>
            <div style="font-size:11.5px;color:#8696a0">Alex, Maya, You</div>
          </div>
        </div>
        <div class="wa-msgs">
          <div class="wa-b in">
            <div style="font-size:11.5px;color:#53bdeb;font-weight:600;margin-bottom:2px">Alex Rivera</div>
            Demo build uploaded — notifications clicked straight into this thread.<span class="bubble-time">14:18</span>
          </div>
          <div class="wa-b out">
            Got it! Checking the Reddit thread next with Ctrl+4.<span class="bubble-time" style="color:#53bdeb">14:19 ✓✓</span>
          </div>
        </div>
        <div class="tg-input" style="background:#202c33;border-color:#2a3942">Type a message</div>
      </div>
    </div>

    <!-- Pane 4: Reddit -->
    <div class="pane rd-pane" id="pane-reddit">
      <div class="rd-nav">
        <div class="rd-nav-item active">Home</div>
        <div class="rd-nav-item">Popular</div>
        <div style="font-size:11px;color:#64748b;padding:8px 10px 2px">COMMUNITIES</div>
        <div class="rd-nav-item">r/linux</div>
        <div class="rd-nav-item">r/selfhosted</div>
        <div class="rd-nav-item">r/opensource</div>
      </div>
      <div class="rd-feed">
        <div class="rd-card">
          <div class="rd-sub"><span style="color:#ff4500;font-weight:700">r/linux</span> · Posted by u/synth_dev · 2h ago</div>
          <div class="rd-title">Single-window workspace switching for Telegram, X, WhatsApp, and Reddit</div>
          <div class="rd-body">Keeping all four messaging and feed apps in one keyboard-driven shell cuts context switching in half. Full release notes are mirrored in the community channel:</div>
          <div class="rd-link" id="rd-cross-link">${iconSvg(PLATFORM_PATHS.telegram, 13, '#c4b5fd')} t.me/open_source_weekly</div>
          <div class="rd-meta"><span>▲ 428</span><span>💬 64 comments</span><span>🔖 Save</span></div>
        </div>
        <div class="rd-card">
          <div class="rd-sub"><span style="color:#38bdf8;font-weight:700">r/selfhosted</span> · Posted by u/cli_builder · 5h ago</div>
          <div class="rd-title">Scriptable desktop CLIs that reuse your active logged-in session</div>
          <div class="rd-body">Being able to pipe status checks and file sends straight from bash without managing separate bot tokens is a huge win.</div>
          <div class="rd-meta"><span>▲ 219</span><span>💬 31 comments</span><span>🔖 Save</span></div>
        </div>
      </div>
    </div>

    <!-- Keycap HUD -->
    <div class="kbd-hud" id="kbd-hud">
      <span class="kbd-key">Ctrl</span>
      <span style="color:#64748b">+</span>
      <span class="kbd-key" id="kbd-num">2</span>
      <span class="kbd-label" id="kbd-desc">Switch to X</span>
    </div>

    <!-- Cross-link toast -->
    <div class="toast" id="route-toast">
      <span style="color:#10b981;font-weight:700">↗</span>
      <span>Cross-link routed → Telegram · Open Source Weekly</span>
    </div>

    ${cursorMarkup()}
  </div>
</div>

<script>
${sharedRuntimeHelpersJs()}
window.renderFrame = function(frame, totalFrames, fps) {
  const t = frame / fps;

  // Timeline:
  // 0.00 - 1.15 : Telegram (Design Team)
  // 1.15 - 2.30 : Ctrl+2 -> X
  // 2.30 - 3.35 : Ctrl+3 -> WhatsApp
  // 3.35 - 4.45 : Ctrl+4 -> Reddit + cursor glides to t.me/open_source_weekly and clicks at 4.30
  // 4.45 - 5.50 : Routed back to Telegram (Open Source Weekly)
  let active = 'telegram';
  let url = 'ugram://telegram/design-team';
  let account = 'Work';
  let waUnread = 2;
  let tgUnread = 3;
  let oswFocused = false;

  if(t >= 1.15 && t < 2.30) {
    active = 'x';
    url = 'https://x.com/home';
    account = 'Personal';
  } else if(t >= 2.30 && t < 3.35) {
    active = 'whatsapp';
    url = 'https://web.whatsapp.com/';
    account = 'Work';
    waUnread = 0;
  } else if(t >= 3.35 && t < 4.45) {
    active = 'reddit';
    url = 'https://www.reddit.com/';
    account = 'Personal';
    waUnread = 0;
  } else if(t >= 4.45) {
    active = 'telegram';
    url = 'ugram://telegram/open_source_weekly';
    account = 'Work';
    waUnread = 0;
    tgUnread = 1;
    oswFocused = true;
  }

  for(const id of ['telegram', 'x', 'whatsapp', 'reddit']) {
    const tab = document.getElementById('tab-' + id);
    const pane = document.getElementById('pane-' + id);
    const isAct = id === active;
    tab.classList.toggle('active', isAct);
    pane.classList.toggle('visible', isAct);
  }

  document.getElementById('shell-url').textContent = url;
  document.getElementById('shell-account').textContent = '● ' + account;

  const bTg = document.getElementById('badge-telegram');
  bTg.textContent = String(tgUnread);
  bTg.style.display = tgUnread > 0 ? 'inline-flex' : 'none';

  const bWa = document.getElementById('badge-whatsapp');
  bWa.textContent = String(waUnread);
  bWa.style.display = waUnread > 0 ? 'inline-flex' : 'none';

  // Telegram active chat toggle when routed from Reddit cross-link
  document.getElementById('tg-row-design').classList.toggle('active', !oswFocused);
  document.getElementById('tg-row-osw').classList.toggle('active', oswFocused);
  document.getElementById('osw-pill').style.display = oswFocused ? 'none' : 'inline-flex';
  document.getElementById('tg-msgs-design').style.display = oswFocused ? 'none' : 'flex';
  document.getElementById('tg-msgs-osw').style.display = oswFocused ? 'flex' : 'none';
  const av = document.getElementById('tg-chat-avatar');
  av.textContent = oswFocused ? 'OS' : 'DT';
  av.style.background = oswFocused ? '#059669' : '#7c3aed';
  document.getElementById('tg-chat-title').textContent = oswFocused ? 'Open Source Weekly' : 'Design Team';
  document.getElementById('tg-chat-sub').textContent = oswFocused ? '14.2K subscribers' : '8 members, 4 online';

  // Keyboard HUD animation
  const hud = document.getElementById('kbd-hud');
  const kNum = document.getElementById('kbd-num');
  const kDesc = document.getElementById('kbd-desc');
  let hudOp = 0;
  if(t >= 0.90 && t < 1.80) {
    kNum.textContent = '2';
    kDesc.textContent = 'Switch to X';
    hudOp = t < 1.08 ? easeOutCubic(seg(t, 0.90, 1.08)) : (t > 1.55 ? 1 - seg(t, 1.55, 1.80) : 1);
  } else if(t >= 2.08 && t < 2.95) {
    kNum.textContent = '3';
    kDesc.textContent = 'Switch to WhatsApp';
    hudOp = t < 2.24 ? easeOutCubic(seg(t, 2.08, 2.24)) : (t > 2.70 ? 1 - seg(t, 2.70, 2.95) : 1);
  } else if(t >= 3.12 && t < 3.92) {
    kNum.textContent = '4';
    kDesc.textContent = 'Switch to Reddit';
    hudOp = t < 3.28 ? easeOutCubic(seg(t, 3.12, 3.28)) : (t > 3.70 ? 1 - seg(t, 3.70, 3.92) : 1);
  }
  showHud(hud, hudOp, (1 - hudOp) * 8);

  // Cursor glide + click on Reddit cross-link (t: 3.65 -> 4.32)
  const rdLink = document.getElementById('rd-cross-link');
  const linkPt = centerOf('rd-cross-link', 315, 178);
  if(t >= 3.60 && t < 4.65) {
    const p = easeInOutCubic(seg(t, 3.65, 4.18));
    const cx = lerp(610, linkPt.x, p);
    const cy = lerp(310, linkPt.y, p);
    const curOp = t < 3.75 ? seg(t, 3.60, 3.75) : (t > 4.48 ? 1 - seg(t, 4.48, 4.65) : 1);
    setCursor(cx, cy, curOp);
    rdLink.classList.toggle('hover', t >= 4.05 && t < 4.45);
    setRipple(linkPt.x, linkPt.y, seg(t, 4.26, 4.58), '#a78bfa');
  } else {
    setCursor(610, 310, 0);
    setRipple(linkPt.x, linkPt.y, 0, '#a78bfa');
    rdLink.classList.remove('hover');
  }

  // Toast on cross-link route
  const toast = document.getElementById('route-toast');
  let toastOp = 0;
  if(t >= 4.45 && t < 5.45) {
    toastOp = t < 4.65 ? easeOutCubic(seg(t, 4.45, 4.65)) : (t > 5.20 ? 1 - seg(t, 5.20, 5.45) : 1);
  }
  showToast(toast, toastOp);
};
</script>
</body>
</html>`;
}

// ============================================================================
// Scene 2: Side-by-Side Cross-Platform Automations
// ============================================================================
function buildAutomationsSceneHtml() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  ${sharedCss()}
  .split-left {
    width: 586px;
    background: #000000;
    border-right: 1px solid #262a36;
    display: flex;
    flex-direction: column;
  }
  .x-top {
    height: 44px;
    border-bottom: 1px solid #22262e;
    display: flex;
    align-items: center;
    padding: 0 18px;
    gap: 12px;
    font-weight: 700;
    font-size: 14px;
  }
  .x-card {
    padding: 15px 18px;
    border-bottom: 1px solid #1e222a;
    display: flex;
    gap: 12px;
  }
  .x-card.featured { background: rgba(29, 155, 240, 0.03); }
  .x-video {
    margin-top: 10px;
    height: 154px;
    border-radius: 12px;
    background: linear-gradient(135deg, #090d16 0%, #172554 55%, #065f46 100%);
    border: 1px solid #273244;
    position: relative;
    overflow: hidden;
    padding: 14px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .play-ring {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: rgba(15, 23, 42, 0.72);
    border: 2px solid rgba(255, 255, 255, 0.85);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 16px;
    padding-left: 3px;
  }
  .x-bar { display: flex; gap: 34px; margin-top: 11px; color: #71767b; font-size: 12.5px; align-items: center; }
  .heart-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 9px;
    border-radius: 999px;
    color: #71767b;
    font-weight: 600;
  }
  .heart-btn.liked {
    color: #f91880;
    background: rgba(249, 24, 128, 0.14);
  }

  /* Automations drawer */
  .drawer {
    flex: 1;
    background: #171921;
    display: flex;
    flex-direction: column;
    padding: 12px 14px;
    gap: 10px;
    overflow: hidden;
  }
  .drawer-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 8px;
    border-bottom: 1px solid #262b38;
  }
  .drawer-title { font-weight: 700; font-size: 14px; display: flex; align-items: center; gap: 7px; }
  .switch-pill {
    width: 32px;
    height: 18px;
    border-radius: 999px;
    background: #10b981;
    position: relative;
  }
  .switch-knob {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: #fff;
    position: absolute;
    right: 2px;
    top: 2px;
  }
  .section-label {
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.06em;
    color: #94a3b8;
    text-transform: uppercase;
    display: flex;
    justify-content: space-between;
  }
  .rule-card {
    background: #1f2330;
    border: 1px solid #2e3447;
    border-radius: 10px;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .rule-title { font-weight: 600; font-size: 12.5px; color: #f8fafc; display: flex; justify-content: space-between; align-items: center; }
  .tag-row { display: flex; gap: 5px; flex-wrap: wrap; }
  .tag {
    font-size: 10.5px;
    padding: 2px 7px;
    border-radius: 5px;
    background: #282e3f;
    color: #cbd5e1;
  }
  .tag.violet { background: rgba(135, 116, 225, 0.2); color: #d8b4fe; }
  .run-card {
    background: #1f2330;
    border: 1px solid #30374b;
    border-radius: 11px;
    padding: 11px 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    opacity: 0;
    transform: translateY(-10px);
  }
  .run-card.done { border-color: rgba(16, 185, 129, 0.55); box-shadow: 0 0 0 1px rgba(16, 185, 129, 0.18); }
  .status-pill {
    font-size: 10.5px;
    font-weight: 700;
    padding: 2px 8px;
    border-radius: 999px;
  }
  .status-pill.warn { background: rgba(245, 158, 11, 0.18); color: #fbbf24; }
  .status-pill.ok { background: rgba(16, 185, 129, 0.18); color: #34d399; }
  .timeline { display: flex; flex-direction: column; gap: 5px; font-size: 11.5px; color: #cbd5e1; }
  .tl-row { display: flex; align-items: center; gap: 7px; }
  .tl-glyph { width: 14px; text-align: center; font-weight: 700; }
  .tl-glyph.done { color: #10b981; }
  .tl-glyph.live { color: #fbbf24; }
  .deliveries { display: flex; gap: 6px; flex-wrap: wrap; padding-top: 2px; }
  .deliv-chip {
    font-size: 11px;
    font-weight: 600;
    padding: 3px 8px;
    border-radius: 7px;
    background: #282e3f;
    color: #cbd5e1;
    border: 1px solid #394259;
  }
  .deliv-chip.sent {
    background: rgba(16, 185, 129, 0.16);
    border-color: rgba(16, 185, 129, 0.5);
    color: #6ee7b7;
  }
  .expanded-box {
    margin-top: 2px;
    padding: 8px 9px;
    border-radius: 8px;
    background: #151822;
    border: 1px solid #282f42;
    font-size: 11px;
    color: #94a3b8;
    display: none;
    flex-direction: column;
    gap: 4px;
  }
  .prev-run {
    background: #1b1e29;
    border: 1px solid #272c3a;
    border-radius: 9px;
    padding: 8px 10px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 11.5px;
    color: #9ca3af;
  }
</style>
</head>
<body>
<div class="app-window">
  ${shellBarMarkup({
    activeTab: 'x',
    address: 'https://x.com/home',
    accountLabel: 'Personal',
    autoActive: true,
    badges: {telegram: 1}
  })}
  <div class="workspace-body">
    <div class="split-left">
      <div class="x-top">
        ${iconSvg(PLATFORM_PATHS.x, 16, '#f8fafc')}
        <span>Home</span>
        <span style="margin-left:auto;font-size:11.5px;font-weight:500;color:#64748b">Live side-by-side view</span>
      </div>
      <div class="x-card featured">
        <div class="avatar sm" style="background:#8b5cf6">DD</div>
        <div style="flex:1">
          <div style="display:flex;gap:6px;align-items:center;margin-bottom:4px">
            <span style="font-weight:700;color:#f8fafc">Design Daily</span>
            <span style="color:#71767b;font-size:12px">@design_daily · 6m</span>
          </div>
          <div style="color:#e7e9ea;font-size:13px">Pixel-lattice motion study — smooth 60fps shader loop built with zero external dependencies.</div>
          <div class="x-video">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span style="font-size:10.5px;font-weight:700;color:#6ee7b7;background:rgba(16,185,129,0.16);padding:2px 7px;border-radius:5px">CLIP · 0:18</span>
              <span style="font-size:11px;color:#cbd5e1">1080p60</span>
            </div>
            <div class="play-ring">▶</div>
            <div style="display:flex;justify-content:space-between;font-size:11px;color:#cbd5e1">
              <span>lattice-study.mp4</span>
              <span>1.4 MB</span>
            </div>
          </div>
          <div class="x-bar">
            <span>💬 19</span>
            <span>↻ 64</span>
            <span class="heart-btn" id="heart-btn"><span id="heart-icon">♡</span> <span id="heart-count">412</span></span>
            <span>🔖 82</span>
          </div>
        </div>
      </div>
      <div class="x-card">
        <div class="avatar sm" style="background:#0ea5e9">DV</div>
        <div style="flex:1">
          <div style="display:flex;gap:6px;align-items:center;margin-bottom:4px">
            <span style="font-weight:700;color:#f8fafc">Dev Digest</span>
            <span style="color:#71767b;font-size:12px">@dev_digest · 24m</span>
          </div>
          <div style="color:#cbd5e1;font-size:12.5px">Tip: keep cross-platform automation rules non-destructive in a side drawer so you never lose your scroll position.</div>
          <div class="x-bar"><span>💬 11</span><span>↻ 32</span><span>♡ 194</span><span>🔖 45</span></div>
        </div>
      </div>
    </div>

    <!-- Right Automations Drawer -->
    <div class="drawer">
      <div class="drawer-head">
        <div class="drawer-title"><span class="live-dot"></span><span>Automations</span></div>
        <div style="display:flex;align-items:center;gap:8px;font-size:11.5px;color:#94a3b8">
          <span>Active</span>
          <div class="switch-pill"><div class="switch-knob"></div></div>
        </div>
      </div>

      <div class="section-label"><span>Active Rules (1)</span><span style="color:#6ee7b7">Auto-saved</span></div>
      <div class="rule-card">
        <div class="rule-title">
          <span>X Like → Send → Forward Reply</span>
          <span style="color:#10b981;font-size:11px">● ON</span>
        </div>
        <div style="font-size:11.5px;color:#94a3b8">Media Helper → Tech Digest, Design Clips</div>
        <div class="tag-row">
          <span class="tag violet">Media only</span>
          <span class="tag">Dedupe · 142 seen</span>
        </div>
      </div>

      <div class="section-label"><span>Live Runs & History</span><span id="run-counter">1 recent</span></div>

      <div class="run-card" id="live-run-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <span style="font-weight:700;font-size:12.5px;color:#f8fafc">@design_daily · Clip</span>
          <span class="status-pill warn" id="run-status-pill">Waiting reply</span>
        </div>
        <div class="timeline" id="run-timeline">
          <div class="tl-row"><span class="tl-glyph done">✓</span><span>Sent link to Media Helper</span></div>
          <div class="tl-row" id="tl-step-2"><span class="tl-glyph live" id="tl-g2">●</span><span id="tl-t2">Downloading media…</span></div>
          <div class="tl-row" id="tl-step-3" style="display:none"><span class="tl-glyph live" id="tl-g3">●</span><span id="tl-t3">Forwarding to 2 channels…</span></div>
        </div>
        <div class="deliveries">
          <span class="deliv-chip" id="deliv-1">◷ Tech Digest</span>
          <span class="deliv-chip" id="deliv-2">◷ Design Clips</span>
        </div>
        <div class="expanded-box" id="expanded-box">
          <div style="display:flex;justify-content:space-between;color:#e2e8f0;font-weight:600">
            <span>Per-destination delivery log</span><span style="color:#34d399">2 / 2 sent</span>
          </div>
          <div>✓ Tech Digest · msg #9104 · 0.4s</div>
          <div>✓ Design Clips · msg #3318 · 0.6s</div>
          <div>Deduplication key recorded (143 seen)</div>
        </div>
      </div>

      <div class="prev-run">
        <span>@dev_digest · Video thread</span>
        <span class="status-pill ok">Succeeded</span>
      </div>
    </div>

    ${cursorMarkup()}
  </div>
</div>

<script>
${sharedRuntimeHelpersJs()}
window.renderFrame = function(frame, totalFrames, fps) {
  const t = frame / fps;

  // Cursor glides to heart icon (x:236, y:305) and clicks at t=1.00
  const heartBtn = document.getElementById('heart-btn');
  const heartIcon = document.getElementById('heart-icon');
  const heartCount = document.getElementById('heart-count');
  const liked = t >= 1.00;
  heartBtn.classList.toggle('liked', liked);
  heartIcon.textContent = liked ? '♥' : '♡';
  heartCount.textContent = liked ? '413' : '412';

  // Live run card slides in at t=1.22
  const card = document.getElementById('live-run-card');
  const cardP = easeOutCubic(seg(t, 1.22, 1.62));
  card.style.opacity = String(cardP.toFixed(3));
  card.style.transform = 'translateY(' + ((1 - cardP) * -10).toFixed(2) + 'px)';
  document.getElementById('run-counter').textContent = t >= 1.22 ? '1 live · 1 recent' : '1 recent';

  // Stage progression
  const pill = document.getElementById('run-status-pill');
  const g2 = document.getElementById('tl-g2');
  const t2 = document.getElementById('tl-t2');
  const s3 = document.getElementById('tl-step-3');
  const g3 = document.getElementById('tl-g3');
  const t3 = document.getElementById('tl-t3');
  const d1 = document.getElementById('deliv-1');
  const d2 = document.getElementById('deliv-2');
  const expanded = document.getElementById('expanded-box');

  const stageReplyDone = t >= 2.35;
  const stageDeliv1 = t >= 2.95;
  const stageDeliv2 = t >= 3.45;
  const stageExpanded = t >= 4.28;

  if(!stageReplyDone) {
    pill.textContent = 'Waiting reply';
    pill.className = 'status-pill warn';
    g2.textContent = '●';
    g2.className = 'tl-glyph live';
    t2.textContent = t < 1.85 ? 'Waiting for reply…' : 'Downloading media…';
    s3.style.display = 'none';
  } else if(!stageDeliv2) {
    pill.textContent = 'Forwarding…';
    pill.className = 'status-pill warn';
    g2.textContent = '✓';
    g2.className = 'tl-glyph done';
    t2.textContent = 'Media reply received (1.4 MB)';
    s3.style.display = 'flex';
    g3.textContent = '●';
    g3.className = 'tl-glyph live';
    t3.textContent = 'Forwarding to 2 destinations…';
  } else {
    pill.textContent = 'Succeeded';
    pill.className = 'status-pill ok';
    g2.textContent = '✓';
    g2.className = 'tl-glyph done';
    t2.textContent = 'Media reply received (1.4 MB)';
    s3.style.display = 'flex';
    g3.textContent = '✓';
    g3.className = 'tl-glyph done';
    t3.textContent = 'Forwarded to 2 channels';
  }

  card.classList.toggle('done', stageDeliv2);
  d1.className = stageDeliv1 ? 'deliv-chip sent' : 'deliv-chip';
  d1.textContent = stageDeliv1 ? '✓ Tech Digest' : '◷ Tech Digest';
  d2.className = stageDeliv2 ? 'deliv-chip sent' : 'deliv-chip';
  d2.textContent = stageDeliv2 ? '✓ Design Clips' : '◷ Design Clips';
  expanded.style.display = stageExpanded ? 'flex' : 'none';

  // Cursor path using live DOM coordinates
  const heartPt = centerOf('heart-btn', 236, 305);
  const runCardPt = centerOf('live-run-card', 765, 295);
  if(t < 1.55) {
    const p = easeInOutCubic(seg(t, 0.15, 0.92));
    const cx = lerp(420, heartPt.x, p);
    const cy = lerp(190, heartPt.y, p);
    const op = t < 0.28 ? seg(t, 0.10, 0.28) : (t > 1.35 ? 1 - seg(t, 1.35, 1.55) : 1);
    setCursor(cx, cy, op);
    setRipple(heartPt.x, heartPt.y, seg(t, 0.98, 1.32), '#f91880');
  } else if(t >= 3.50 && t < 5.05) {
    const p = easeInOutCubic(seg(t, 3.55, 4.16));
    const cx = lerp(520, runCardPt.x, p);
    const cy = lerp(340, runCardPt.y, p);
    const op = t < 3.68 ? seg(t, 3.50, 3.68) : (t > 4.78 ? 1 - seg(t, 4.78, 5.05) : 1);
    setCursor(cx, cy, op);
    setRipple(runCardPt.x, runCardPt.y, seg(t, 4.22, 4.55), '#10b981');
  } else {
    setCursor(0, 0, 0);
    setRipple(0, 0, 0, '#10b981');
  }
};
</script>
</body>
</html>`;
}

// ============================================================================
// Scene 3: Power Chat Features (Collapsed Bubbles, Forward Memory, Slow-Mode Queue)
// ============================================================================
function buildChatFeaturesSceneHtml() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  ${sharedCss()}
  .sidebar {
    width: 248px;
    background: #212121;
    border-right: 1px solid #2c2c2c;
    padding: 10px 8px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .chat-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 9px;
    border-radius: 10px;
  }
  .chat-row.active { background: #8774e1; color: #fff; }
  .chat-pane {
    flex: 1;
    display: flex;
    flex-direction: column;
    background: radial-gradient(circle at 80% 20%, rgba(135,116,225,0.06), transparent 55%), #141418;
    position: relative;
  }
  .chat-top {
    height: 48px;
    background: #212121;
    border-bottom: 1px solid #2b2b2b;
    padding: 0 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .slow-pill {
    font-size: 11px;
    padding: 3px 9px;
    border-radius: 999px;
    background: rgba(245, 158, 11, 0.16);
    border: 1px solid rgba(245, 158, 11, 0.4);
    color: #fbbf24;
    font-weight: 600;
  }
  .chat-body {
    flex: 1;
    padding: 14px 22px;
    display: flex;
    flex-direction: column;
    gap: 9px;
    justify-content: flex-end;
  }
  .collapsed-bar {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 5px 11px;
    border-radius: 999px;
    background: rgba(39, 42, 54, 0.92);
    border: 1px solid #353b4d;
    color: #cbd5e1;
    font-size: 12px;
  }
  .collapsed-bar.hover { border-color: #8774e1; background: rgba(135, 116, 225, 0.18); }
  .collapsed-bar.sched { border-color: rgba(56, 189, 248, 0.35); color: #bae6fd; }
  .msg {
    max-width: 470px;
    padding: 9px 13px;
    border-radius: 14px;
    font-size: 13px;
    line-height: 1.4;
    position: relative;
  }
  .msg.in { background: #212121; align-self: flex-start; border-bottom-left-radius: 4px; }
  .msg.deleted-open {
    background: rgba(127, 29, 29, 0.22);
    border: 1px solid rgba(239, 68, 68, 0.45);
    display: none;
  }
  .msg.out { background: #766ac8; align-self: flex-end; border-bottom-right-radius: 4px; color: #fff; }
  .msg-meta {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 10.5px;
    opacity: 0.85;
    float: right;
    margin-left: 10px;
    margin-top: 3px;
  }
  .fwd-btn {
    position: absolute;
    right: -32px;
    top: 50%;
    transform: translateY(-50%);
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: #252836;
    border: 1px solid #3b4156;
    color: #e2e8f0;
    font-size: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .fwd-btn.hover { background: #8774e1; border-color: #a78bfa; }
  .queue-badge {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 1px 6px;
    border-radius: 999px;
    background: rgba(245, 158, 11, 0.26);
    color: #fde68a;
    font-weight: 700;
    font-size: 10.5px;
  }
  .queue-tooltip {
    position: absolute;
    right: 22px;
    bottom: 92px;
    padding: 7px 12px;
    border-radius: 8px;
    background: #0f172a;
    border: 1px solid rgba(245, 158, 11, 0.55);
    color: #fef3c7;
    font-size: 12px;
    font-weight: 600;
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.55);
    opacity: 0;
    transform: translateY(6px);
    z-index: 30;
  }
  .chat-input {
    height: 46px;
    background: #212121;
    border-top: 1px solid #2b2b2b;
    padding: 0 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    color: #8c8c8c;
    font-size: 12.5px;
  }

  /* Forward Modal */
  .modal-backdrop {
    position: absolute;
    inset: 0;
    background: rgba(8, 10, 16, 0.62);
    display: flex;
    align-items: center;
    justify-content: center;
    opacity: 0;
    pointer-events: none;
    z-index: 35;
  }
  .modal {
    width: 348px;
    background: #1e2029;
    border: 1px solid #353a4d;
    border-radius: 14px;
    padding: 14px 16px;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.65);
    display: flex;
    flex-direction: column;
    gap: 10px;
    transform: scale(0.94);
  }
  .modal-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 9px;
    border-radius: 9px;
  }
  .modal-row.selected { background: rgba(135, 116, 225, 0.2); border: 1px solid rgba(135, 116, 225, 0.5); }
  .opt-strip {
    display: flex;
    gap: 7px;
    padding-top: 4px;
    border-top: 1px solid #2d3242;
  }
  .opt-pill {
    padding: 4px 9px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 600;
    background: #282c3a;
    color: #94a3b8;
    border: 1px solid #373d52;
  }
  .opt-pill.remembered {
    background: rgba(16, 185, 129, 0.16);
    border-color: rgba(16, 185, 129, 0.55);
    color: #6ee7b7;
  }
  .primary-btn {
    padding: 7px 14px;
    border-radius: 8px;
    background: #8774e1;
    color: #ffffff;
    font-weight: 700;
    font-size: 12.5px;
    text-align: center;
  }
  .primary-btn.press { background: #9b8af0; }
</style>
</head>
<body>
<div class="app-window">
  ${shellBarMarkup({
    activeTab: 'telegram',
    address: 'ugram://telegram/design-team',
    accountLabel: 'Work',
    autoActive: false,
    badges: {telegram: 2}
  })}
  <div class="workspace-body">
    <div class="sidebar">
      <div class="chat-row">
        <div class="avatar sm" style="background:#4f46e5">★</div>
        <div><div style="font-weight:600">Saved Messages</div><div style="font-size:11.5px;color:#9ca3af">Checklist pinned</div></div>
      </div>
      <div class="chat-row active">
        <div class="avatar sm" style="background:#7c3aed">DT</div>
        <div><div style="font-weight:600">Design Team</div><div style="font-size:11.5px;opacity:0.86">Slow mode · 30s</div></div>
      </div>
      <div class="chat-row">
        <div class="avatar sm" style="background:#059669">TD</div>
        <div><div style="font-weight:600">Tech Digest</div><div style="font-size:11.5px;color:#9ca3af">Hide sender remembered</div></div>
      </div>
      <div class="chat-row">
        <div class="avatar sm" style="background:#0284c7">RN</div>
        <div><div style="font-weight:600">Release Notes</div><div style="font-size:11.5px;color:#9ca3af">v2.4 draft</div></div>
      </div>
    </div>

    <div class="chat-pane">
      <div class="chat-top">
        <div style="display:flex;align-items:center;gap:10px">
          <div class="avatar sm" style="background:#7c3aed">DT</div>
          <div>
            <div style="font-weight:700;font-size:13.5px">Design Team</div>
            <div style="font-size:11px;color:#9ca3af">8 members · Local vault enabled (30d)</div>
          </div>
        </div>
        <span class="slow-pill">⧗ Slow mode · 30s</span>
      </div>

      <div class="chat-body">
        <div class="msg in" id="maya-msg">
          <div style="font-weight:600;font-size:12px;color:#a78bfa;margin-bottom:2px">Maya Lin</div>
          Drafted the release checklist for v2.4 — contrast checks and shortcuts are green.<span class="msg-meta">14:15</span>
          <div class="fwd-btn" id="fwd-btn">↪</div>
        </div>

        <div class="collapsed-bar" id="deleted-collapsed">
          <span style="color:#f87171">🗑</span>
          <span>Deleted message</span>
          <span style="color:#a78bfa;font-weight:600">· Show ⌄</span>
        </div>

        <div class="msg in deleted-open" id="deleted-expanded">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;gap:12px">
            <span style="font-weight:600;font-size:12px;color:#fca5a5">Alex Rivera · Deleted locally kept</span>
            <span style="font-size:11px;color:#cbd5e1">Hide ⌃</span>
          </div>
          Wait — let’s double-check the contrast tokens before tagging the release!<span class="msg-meta">14:16</span>
        </div>

        <div class="collapsed-bar sched">
          <span>🕒</span>
          <span>Scheduled · 18:00</span>
          <span style="color:#7dd3fc;font-weight:600">· Show ⌄</span>
        </div>

        <div class="msg out" id="queued-msg">
          Pushing the final build summary once slow mode clears!
          <span class="msg-meta">
            <span>14:19</span>
            <span class="queue-badge" id="queue-badge">⧗ 12s</span>
          </span>
        </div>
      </div>

      <div class="queue-tooltip" id="queue-tooltip">⧗ Queued for slow mode — sending in <span id="queue-sec">12</span>s</div>

      <div class="chat-input">
        <span>Write a message…</span>
        <span style="font-size:11.5px;color:#fbbf24">1 message queued</span>
      </div>

      <!-- Forward Modal -->
      <div class="modal-backdrop" id="fwd-modal-bg">
        <div class="modal" id="fwd-modal">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span style="font-weight:700;font-size:14px">Forward message</span>
            <span style="font-size:11px;color:#6ee7b7">Memory active</span>
          </div>
          <div class="modal-row selected">
            <div class="avatar sm" style="background:#059669">TD</div>
            <div style="flex:1">
              <div style="font-weight:600">Tech Digest</div>
              <div style="font-size:11px;color:#6ee7b7">Remembered: Hide sender</div>
            </div>
            <span style="color:#a78bfa;font-weight:700">✓</span>
          </div>
          <div class="modal-row">
            <div class="avatar sm" style="background:#4f46e5">★</div>
            <div><div style="font-weight:600">Saved Messages</div><div style="font-size:11px;color:#94a3b8">Personal vault</div></div>
          </div>
          <div class="opt-strip">
            <span class="opt-pill remembered">✓ Hide sender</span>
            <span class="opt-pill">Hide caption</span>
          </div>
          <div class="primary-btn" id="modal-send-btn">Forward to Tech Digest</div>
        </div>
      </div>

      <div class="toast" id="fwd-toast">
        <span style="color:#10b981;font-weight:700">✓</span>
        <span>Forwarded to Tech Digest · Hide sender remembered</span>
      </div>
    </div>

    ${cursorMarkup()}
  </div>
</div>

<script>
${sharedRuntimeHelpersJs()}
window.renderFrame = function(frame, totalFrames, fps) {
  const t = frame / fps;

  // Timeline:
  // 0.00 - 1.05 : Cursor glides to "Deleted message · Show ⌄" (x:395, y:328), clicks at 0.98
  // 1.05 - 2.15 : Deleted bubble expanded! Cursor moves to Maya's Forward button (x:752, y:248), clicks at 2.10
  // 2.15 - 3.72 : Forward modal opens showing remembered "✓ Hide sender" pill, cursor clicks "Forward" (x:604, y:418) at 3.55
  // 3.72 - 5.60 : Toast confirms forward; cursor hovers over queued hourglass badge (x:895, y:452) showing tooltip counting down 12s -> 11s

  const deletedOpen = t >= 1.02;
  document.getElementById('deleted-collapsed').style.display = deletedOpen ? 'none' : 'inline-flex';
  document.getElementById('deleted-expanded').style.display = deletedOpen ? 'block' : 'none';
  document.getElementById('deleted-collapsed').classList.toggle('hover', t >= 0.78 && !deletedOpen);

  document.getElementById('fwd-btn').classList.toggle('hover', t >= 1.88 && t < 2.20);

  // Forward modal visibility
  const modalBg = document.getElementById('fwd-modal-bg');
  const modal = document.getElementById('fwd-modal');
  let modalOp = 0;
  if(t >= 2.15 && t < 3.72) {
    modalOp = t < 2.38 ? easeOutCubic(seg(t, 2.15, 2.38)) : (t > 3.56 ? 1 - seg(t, 3.56, 3.72) : 1);
  }
  modalBg.style.opacity = String(modalOp.toFixed(3));
  modal.style.transform = 'scale(' + (0.94 + 0.06 * modalOp).toFixed(3) + ')';
  document.getElementById('modal-send-btn').classList.toggle('press', t >= 3.35 && t < 3.65);

  // Forward toast
  const toast = document.getElementById('fwd-toast');
  let toastOp = 0;
  if(t >= 3.68 && t < 4.55) {
    toastOp = t < 3.86 ? easeOutCubic(seg(t, 3.68, 3.86)) : (t > 4.30 ? 1 - seg(t, 4.30, 4.55) : 1);
  }
  showToast(toast, toastOp);

  // Countdown tick on slow-mode queue
  const secLeft = t >= 4.75 ? 11 : 12;
  document.getElementById('queue-badge').textContent = '⧗ ' + secLeft + 's';
  document.getElementById('queue-sec').textContent = String(secLeft);

  // Queue tooltip
  const tip = document.getElementById('queue-tooltip');
  const tipOp = t >= 4.25 ? easeOutCubic(seg(t, 4.25, 4.50)) : 0;
  tip.style.opacity = String(tipOp.toFixed(3));
  tip.style.transform = 'translateY(' + ((1 - tipOp) * 6).toFixed(2) + 'px)';

  // Cursor choreography using live DOM coordinates
  const delPt = centerOf('deleted-collapsed', 395, 328);
  const fwdPt = centerOf('fwd-btn', 752, 224);
  const sendPt = centerOf('modal-send-btn', 604, 394);
  const queuePt = centerOf('queue-badge', 892, 446);

  if(t < 1.25) {
    const p = easeInOutCubic(seg(t, 0.15, 0.90));
    setCursor(lerp(560, delPt.x, p), lerp(250, delPt.y, p), t < 0.25 ? seg(t, 0.08, 0.25) : 1);
    setRipple(delPt.x, delPt.y, seg(t, 0.96, 1.24), '#8774e1');
  } else if(t < 2.40) {
    const p = easeInOutCubic(seg(t, 1.32, 2.02));
    setCursor(lerp(delPt.x, fwdPt.x, p), lerp(delPt.y, fwdPt.y, p), 1);
    setRipple(fwdPt.x, fwdPt.y, seg(t, 2.08, 2.38), '#8774e1');
  } else if(t < 3.85) {
    const p = easeInOutCubic(seg(t, 2.55, 3.38));
    setCursor(lerp(fwdPt.x, sendPt.x, p), lerp(fwdPt.y, sendPt.y, p), 1);
    setRipple(sendPt.x, sendPt.y, seg(t, 3.48, 3.78), '#10b981');
  } else {
    const p = easeInOutCubic(seg(t, 3.85, 4.42));
    setCursor(lerp(sendPt.x, queuePt.x, p), lerp(sendPt.y, queuePt.y, p), 1);
    setRipple(0, 0, 0, '#fbbf24');
  }
};
</script>
</body>
</html>`;
}

// ============================================================================
// Scene 4: Automated ugram CLI
// ============================================================================
function buildCliSceneHtml() {
  const logo = inlineSvgLogo(16);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  ${sharedCss()}
  body { background: #090d14; }
  .term-wrap {
    width: ${WIDTH}px;
    height: ${HEIGHT}px;
    padding: 18px;
    background: radial-gradient(circle at 18% 12%, rgba(16, 185, 129, 0.1), transparent 45%), radial-gradient(circle at 85% 88%, rgba(135, 116, 225, 0.12), transparent 50%), #090d14;
    display: flex;
  }
  .term {
    flex: 1;
    border-radius: 13px;
    background: #0d1117;
    border: 1px solid #2b3240;
    box-shadow: 0 22px 60px rgba(0, 0, 0, 0.65);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .term-bar {
    height: 38px;
    background: #161b22;
    border-bottom: 1px solid #262c36;
    display: flex;
    align-items: center;
    padding: 0 14px;
    gap: 8px;
  }
  .dot { width: 11px; height: 11px; border-radius: 50%; }
  .term-title {
    margin-left: 8px;
    display: flex;
    align-items: center;
    gap: 7px;
    color: #c9d1d9;
    font-size: 12.5px;
    font-weight: 600;
  }
  .term-pill {
    margin-left: auto;
    font-size: 11px;
    padding: 2px 9px;
    border-radius: 999px;
    background: rgba(16, 185, 129, 0.14);
    border: 1px solid rgba(16, 185, 129, 0.4);
    color: #6ee7b7;
    font-family: 'JetBrains Mono', ui-monospace, monospace;
  }
  .term-body {
    flex: 1;
    padding: 14px 18px;
    font-family: 'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, monospace;
    font-size: 12px;
    line-height: 1.44;
    color: #e6edf3;
    overflow: hidden;
  }
  .cli-out {
    margin: 3px 0 0 0;
    font-family: inherit;
    font-size: inherit;
    line-height: inherit;
    white-space: pre;
  }
  .block { margin-bottom: 11px; display: none; }
  .p-dir { color: #79c0ff; font-weight: 600; }
  .p-sym { color: #a78bfa; font-weight: 700; }
  .c-cmd { color: #f8fafc; font-weight: 600; }
  .c-ok { color: #34d399; font-weight: 700; }
  .c-dim { color: #8b949e; }
  .c-hl { color: #c4b5fd; }
  .c-cyan { color: #56d4dd; }
  .c-amber { color: #fbbf24; }
  .caret {
    display: inline-block;
    width: 8px;
    height: 14px;
    background: #10b981;
    vertical-align: -2px;
    margin-left: 2px;
  }
</style>
</head>
<body>
<div class="term-wrap">
  <div class="term">
    <div class="term-bar">
      <span class="dot" style="background:#ef4444"></span>
      <span class="dot" style="background:#f59e0b"></span>
      <span class="dot" style="background:#10b981"></span>
      <div class="term-title">${logo}<span>ugram — zsh</span></div>
      <div class="term-pill">--json supported everywhere</div>
    </div>
    <div class="term-body">
      <div class="block" id="b1">
        <div><span class="p-dir">~/projects/ugram</span> <span class="p-sym">$</span> <span class="c-cmd" id="cmd1"></span><span class="caret" id="cur1"></span></div>
        <pre class="cli-out" id="out1" style="display:none"><span class="c-ok">●</span> Ugram running <span class="c-dim">(desktop session reused · 14ms)</span>
  <span class="c-dim">Workspace :</span> <span class="c-hl">telegram</span>   <span class="c-dim">Account :</span> Work
  <span class="c-dim">Unread    :</span> telegram(<span class="c-amber">3</span>)  whatsapp(<span class="c-amber">2</span>)  x(0)  reddit(0)
  <span class="c-dim">Automation:</span> <span class="c-ok">2 active rules</span> · 0 pending</pre>
      </div>

      <div class="block" id="b2">
        <div><span class="p-dir">~/projects/ugram</span> <span class="p-sym">$</span> <span class="c-cmd" id="cmd2"></span><span class="caret" id="cur2"></span></div>
        <pre class="cli-out" id="out2" style="display:none"><span class="c-dim">PEER ID        TITLE                UNREAD  LAST MESSAGE</span>
<span class="c-cyan">me</span>             Saved Messages            0  Updated release checklist
<span class="c-cyan">-1002014401</span>    Design Team               0  Drafted the release checklist
<span class="c-cyan">-1002018822</span>    Open Source Weekly        <span class="c-amber">2</span>  Weekly digest #148 is live
<span class="c-cyan">10482910</span>       Maya Lin                  <span class="c-amber">1</span>  Looks good to merge!</pre>
      </div>

      <div class="block" id="b3">
        <div><span class="p-dir">~/projects/ugram</span> <span class="p-sym">$</span> <span class="c-cmd" id="cmd3"></span><span class="caret" id="cur3"></span></div>
        <pre class="cli-out" id="out3" style="display:none"><span class="c-ok">✓</span> Uploaded <span class="c-hl">release.apk</span> <span class="c-dim">(18.4 MB)</span> → Saved Messages <span class="c-dim">[msg #4821]</span></pre>
      </div>

      <div class="block" id="b4">
        <div><span class="p-dir">~/projects/ugram</span> <span class="p-sym">$</span> <span class="c-cmd" id="cmd4"></span><span class="caret" id="cur4"></span></div>
        <pre class="cli-out" id="out4" style="display:none"><span class="c-cyan">@dev_digest</span>    Shipping local-first workspaces with zero-latency switching
<span class="c-cyan">@design_daily</span>  Pixel-lattice motion study — 60fps shader loop
<span class="c-cyan">@cli_craft</span>     Composable JSON flags make every desktop app scriptable</pre>
      </div>

      <div class="block" id="b5">
        <div><span class="p-dir">~/projects/ugram</span> <span class="p-sym">$</span> <span class="caret" id="cur5"></span></div>
      </div>
    </div>
  </div>
</div>

<script>
${sharedRuntimeHelpersJs()}
const COMMANDS = [
  {id: 1, text: 'ugram status', start: 0.05, typeEnd: 0.55, outAt: 0.68},
  {id: 2, text: 'ugram chats --limit 4', start: 1.25, typeEnd: 1.95, outAt: 2.08},
  {id: 3, text: 'ugram send-file me ./release.apk --caption "Build ready"', start: 2.65, typeEnd: 3.65, outAt: 3.82},
  {id: 4, text: 'ugram x likes --limit 3', start: 4.18, typeEnd: 4.78, outAt: 4.92}
];

window.renderFrame = function(frame, totalFrames, fps) {
  const t = frame / fps;
  const blinkOn = Math.floor(t * 2.4) % 2 === 0;

  for(const item of COMMANDS) {
    const block = document.getElementById('b' + item.id);
    const cmdEl = document.getElementById('cmd' + item.id);
    const curEl = document.getElementById('cur' + item.id);
    const outEl = document.getElementById('out' + item.id);

    if(t < item.start) {
      block.style.display = 'none';
      continue;
    }
    block.style.display = 'block';
    const progress = seg(t, item.start, item.typeEnd);
    const count = Math.round(item.text.length * progress);
    cmdEl.textContent = item.text.slice(0, count);
    curEl.style.display = t < item.outAt ? 'inline-block' : 'none';
    outEl.style.display = t >= item.outAt ? 'block' : 'none';
  }

  const b5 = document.getElementById('b5');
  const cur5 = document.getElementById('cur5');
  b5.style.display = t >= 5.00 ? 'block' : 'none';
  cur5.style.opacity = blinkOn ? '1' : '0.15';
};
</script>
</body>
</html>`;
}

// ============================================================================
// Minimal CDP Client over Node's Built-In WebSocket
// ============================================================================
class CdpClient {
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
    } catch(error) {
      // Ignore close errors
    }
  }
}

async function launchChromiumCdp(chromiumBin, userDataDir) {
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

function encodeGifWithFfmpeg(ffmpegBin, framesDir, outputPath, fps) {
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

function inspectGif(ffprobeBin, gifPath) {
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

function formatKb(bytes) {
  if(bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.round(bytes / 1024)} KB`;
}

function writeReviewHtml(results) {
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

async function renderScene(client, ffmpegBin, ffprobeBin, scene, fps, tempRoot) {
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
