import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '../..');
export const LOGO_SVG_PATH = path.join(ROOT_DIR, 'docs/brand/ugram-logo.svg');
export const OUTPUT_DIR = path.join(ROOT_DIR, 'docs/assets/demos');

export const WIDTH = 960;
export const HEIGHT = 560;
export const DEFAULT_FPS = 14;

export const PLATFORM_PATHS = {
  telegram: 'M20.665 3.717l-17.73 6.837c-1.21.486-1.203 1.161-.222 1.462l4.552 1.42 10.532-6.645c.498-.303.953-.14.579.192l-8.533 7.701h-.002l.002.001-.314 4.692c.46 0 .663-.211.921-.46l2.211-2.15 4.599 3.397c.848.467 1.457.227 1.668-.785l3.019-14.228c.309-1.239-.473-1.8-1.282-1.434z',
  x: 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z',
  whatsapp: 'M12.031 2C6.508 2 2.016 6.492 2.016 12.015c0 1.765.462 3.489 1.339 5.008L2 22l5.106-1.339a9.975 9.975 0 0 0 4.925 1.298h.004c5.522 0 10.015-4.492 10.015-10.015A9.953 9.953 0 0 0 19.12 4.93 9.95 9.95 0 0 0 12.031 2zm5.812 14.139c-.245.69-1.428 1.318-1.976 1.402-.505.076-1.143.108-1.844-.115-.425-.135-.97-.316-1.668-.618-2.936-1.268-4.853-4.225-5-4.42-.147-.195-1.193-1.588-1.193-3.03 0-1.442.755-2.15 1.023-2.443.268-.293.585-.366.78-.366.195 0 .39.002.561.01.18.009.422-.068.66.504.244.586.83 2.028.903 2.174.073.147.122.318.024.513-.097.195-.146.318-.293.489-.146.17-.308.381-.439.512-.147.147-.3.306-.129.6.171.293.76 1.253 1.632 2.03 1.121.999 2.066 1.309 2.359 1.456.293.146.464.122.635-.073.17-.196.732-.855.928-1.148.195-.293.39-.244.659-.146.268.097 1.708.806 2 .952.293.147.488.22.561.342.074.122.074.708-.171 1.398z',
  reddit: 'M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm5.8 11.33c.04.22.06.45.06.67 0 2.58-2.63 4.67-5.86 4.67s-5.86-2.09-5.86-4.67c0-.22.02-.45.06-.67a1.48 1.48 0 0 1-.66-1.23 1.5 1.5 0 0 1 2.52-1.1 7.12 7.12 0 0 1 3.63-1.15l.69-3.24a.36.36 0 0 1 .43-.28l2.29.49a1.08 1.08 0 1 1-.14.68l-2.02-.43-.59 2.78a7.08 7.08 0 0 1 3.59 1.15 1.5 1.5 0 1 1 1.86 2.33zM9.67 12.67a1.08 1.08 0 1 0 0 2.16 1.08 1.08 0 0 0 0-2.16zm4.66 0a1.08 1.08 0 1 0 0 2.16 1.08 1.08 0 0 0 0-2.16zm-4.53 3.43a.36.36 0 0 0 .02.51c.64.59 1.54.84 2.18.84s1.54-.25 2.18-.84a.36.36 0 1 0-.49-.53c-.48.44-1.17.65-1.69.65s-1.21-.21-1.69-.65a.36.36 0 0 0-.51.02z'
};

export function inlineSvgLogo(size = 20) {
  const raw = fs.readFileSync(LOGO_SVG_PATH, 'utf8');
  return raw
    .replace(/width="512"/, `width="${size}"`)
    .replace(/height="512"/, `height="${size}"`);
}

export function iconSvg(pathData, size = 14, color = 'currentColor') {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}" aria-hidden="true"><path d="${pathData}"/></svg>`;
}

export function sharedCss() {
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

export function cursorMarkup() {
  return `
    <div id="click-ripple" class="click-ripple"></div>
    <svg id="cursor" class="cursor" viewBox="0 0 24 24" fill="none">
      <path d="M4.5 2.5L19.5 12.2L12.6 13.7L9.3 20.2L4.5 2.5Z" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.6" stroke-linejoin="round"/>
    </svg>
  `;
}

export function sharedRuntimeHelpersJs() {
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

export function shellBarMarkup({activeTab, address, accountLabel, autoActive, badges}) {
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
