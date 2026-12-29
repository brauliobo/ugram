/**
 * Live DOM geometry overlap, horizontal clipping, and typography audit for Ugram Desktop (`--dev-control`).
 * Supports both local dev-control (`--metadata <path>`) and remote live hosts (`--ssh <host>`).
 * Read-only: opens and closes views/popups cleanly without sending messages or mutating chats.
 */

import {execFileSync} from 'node:child_process';
import {
  DEFAULT_METADATA_PATH,
  isMainModule,
  readFlagValue,
  sendControlRequest
} from './lib/electronControlClient.mjs';

const SHARED_SCANNER_HELPERS = `
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  function getVisibleRect(el) {
    if(!el || !el.isConnected) return null;
    let cur = el;
    while(cur && cur.nodeType === 1) {
      const cs = getComputedStyle(cur);
      if(cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) {
        return null;
      }
      cur = cur.parentElement;
    }
    const r = el.getBoundingClientRect();
    if(r.width <= 2 || r.height <= 2) return null;

    let left = Math.max(r.left, 0);
    let right = Math.min(r.right, window.innerWidth);
    let top = Math.max(r.top, 0);
    let bottom = Math.min(r.bottom, window.innerHeight);
    if(right - left <= 2 || bottom - top <= 2) return null;

    let anc = el.parentElement;
    while(anc && anc.nodeType === 1 && anc !== document.documentElement) {
      const cs = getComputedStyle(anc);
      if(/(hidden|clip|auto|scroll)/.test(cs.overflowX + ' ' + cs.overflowY)) {
        const ar = anc.getBoundingClientRect();
        left = Math.max(left, ar.left);
        right = Math.min(right, ar.right);
        top = Math.max(top, ar.top);
        bottom = Math.min(bottom, ar.bottom);
        if(right - left <= 2 || bottom - top <= 2) return null;
      }
      anc = anc.parentElement;
    }
    return {left, right, top, bottom};
  }

  function rectOverlap(a, b) {
    const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return ox > 3 && oy > 3 ? {ox: Math.round(ox), oy: Math.round(oy)} : null;
  }

  function desc(el) {
    const cls = typeof el.className === 'string' ?
      el.className.trim().split(/\\s+/).slice(0, 3).join('.') : '';
    const txt = (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 28);
    return el.tagName.toLowerCase() + (cls ? '.' + cls : '') + (txt ? ' [' + txt + ']' : '');
  }

  function isIgnoredOverlap(a, b) {
    if(a.contains(b) || b.contains(a)) return true;
    const floatingSel = '.btn-new-menu, .bubbles-go-down, .chat-floating-btn, .folders-sidebar__folder-item-badge, .popup-forward-selection';
    if(a.closest(floatingSel) || b.closest(floatingSel)) return true;
    if(a.closest('.media-container, .attachment, .sticker-container') &&
      b.closest('.media-container, .attachment, .sticker-container')) {
      return true;
    }
    if((a.classList.contains('emoticons-search-input') && b.closest('.emoticons-search-input-categories')) ||
      (b.classList.contains('emoticons-search-input') && a.closest('.emoticons-search-input-categories'))) {
      return true;
    }
    if((a.classList.contains('sidebar-back-button') && b.classList.contains('sidebar-close-button')) ||
      (b.classList.contains('sidebar-back-button') && a.classList.contains('sidebar-close-button'))) {
      return true;
    }
    const floatingChromeSel = '.topbar, .topbar-floating-plates, .chat-input, .chat-input-main';
    if((a.closest('.bubbles') && b.closest(floatingChromeSel)) ||
      (b.closest('.bubbles') && a.closest(floatingChromeSel))) {
      return true;
    }
    return false;
  }

  function scanSurface(rootOrSel, label, partSelector, sampleFonts = false) {
    const root = typeof rootOrSel === 'string' ? document.querySelector(rootOrSel) : rootOrSel;
    if(!root || !getVisibleRect(root)) return {label, skipped: true};

    const allEls = Array.from(root.querySelectorAll('*'));
    const overflows = [];
    for(const el of [root, ...allEls]) {
      const vr = getVisibleRect(el);
      if(!vr) continue;
      const cs = getComputedStyle(el);
      if(cs.overflowX !== 'hidden' && cs.overflowX !== 'clip') continue;
      const diff = Math.round(el.scrollWidth - el.clientWidth);
      if(diff <= 4) continue;
      if(/ellipsis/.test(cs.textOverflow) || cs.whiteSpace === 'nowrap') continue;
      if(el.classList.contains('tabs-container') || el.classList.contains('scrollable-x')) continue;
      const er = el.getBoundingClientRect();
      const clippedChild = Array.from(el.children).find((ch) => {
        if(ch.classList.contains('scrollable-x') || ch.classList.contains('menu-horizontal-inner-scroll')) {
          return false;
        }
        if(!getVisibleRect(ch)) return false;
        const rawR = ch.getBoundingClientRect();
        return rawR.right - er.right > 4 || er.left - rawR.left > 4;
      });
      if(clippedChild) {
        overflows.push({
          el: desc(el),
          child: desc(clippedChild),
          diff,
          clientWidth: Math.round(el.clientWidth),
          scrollWidth: Math.round(el.scrollWidth)
        });
      }
    }

    const candidates = allEls
      .filter((el) => el.matches(partSelector))
      .map((el) => ({el, vr: getVisibleRect(el)}))
      .filter((item) => !!item.vr);

    const overlaps = [];
    for(let i = 0; i < candidates.length; ++i) {
      for(let j = i + 1; j < candidates.length; ++j) {
        const A = candidates[i];
        const B = candidates[j];
        if(isIgnoredOverlap(A.el, B.el)) continue;
        const ov = rectOverlap(A.vr, B.vr);
        if(ov) {
          overlaps.push({a: desc(A.el), b: desc(B.el), ...ov});
        }
      }
    }

    const seenO = new Set();
    const uniqueOverlaps = overlaps.filter((o) => {
      const key = o.a.split(' [')[0] + '|' + o.b.split(' [')[0];
      if(seenO.has(key)) return false;
      seenO.add(key);
      return true;
    });

    const seenX = new Set();
    const uniqueOverflows = overflows.filter((o) => {
      const key = o.el.split(' [')[0] + '|' + o.child.split(' [')[0];
      if(seenX.has(key)) return false;
      seenX.add(key);
      return true;
    });

    const result = {
      label,
      overlapCount: uniqueOverlaps.length,
      overlaps: uniqueOverlaps.slice(0, 15),
      overflowCount: uniqueOverflows.length,
      overflows: uniqueOverflows.slice(0, 15)
    };

    if(sampleFonts) {
      const fontSample = {};
      for(const [name, sel] of [
        ['rowTitle', '.row-title'],
        ['rowSubtitle', '.row-subtitle'],
        ['dialogTitle', '.dialog-title'],
        ['dialogSubtitle', '.dialog-subtitle'],
        ['topbarTitle', '.topbar .user-title'],
        ['bubbleText', '.bubble .message'],
        ['sectionName', '.sidebar-left-section-name, .settings-overview-section-title'],
        ['profileName', '.settings-profile-name']
      ]) {
        const el = root.querySelector(sel);
        if(el && getVisibleRect(el)) {
          fontSample[name] = getComputedStyle(el).fontSize;
        }
      }
      result.fontSample = fontSample;
    }

    return result;
  }
`;

const TELEGRAM_PART_SELECTOR = [
  'button',
  'a[href]',
  'input',
  'select',
  'textarea',
  '[role="button"]',
  '.row-title',
  '.row-subtitle',
  '.dialog-title',
  '.dialog-subtitle',
  '.sidebar-header__title',
  '.popup-title',
  '.folder-category-title',
  '.folder-category-summary',
  '.pinned-container-title',
  '.pinned-container-subtitle',
  '.chat-info .user-title',
  '.chat-info .info',
  '.btn-icon',
  '.folder-reorder-handle',
  '.settings-profile-copy',
  '.settings-profile-actions',
  '.birthday-suggestion-close'
].join(',');

const SHELL_PART_SELECTOR = 'button, a[href], input, select, textarea, [role="button"], h1, h2, h3, label';

const TELEGRAM_AUDIT_EXPRESSION = `(async () => {
${SHARED_SCANNER_HELPERS}
  const partSelector = ${JSON.stringify(TELEGRAM_PART_SELECTOR)};
  const report = [];

  // 1. Main view (left sidebar, suggestions, chatlist, active chat topbar, pinned bar, chat input)
  if(!document.querySelector('#column-center .chat.active')) {
    const firstChat = document.querySelector('#folders-container > .active a[data-peer-id]');
    if(firstChat) {
      firstChat.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, button: 0}));
      await wait(800);
    }
  }
  report.push(scanSurface('#main-columns', 'main-view', partSelector, true));

  // 2. Birthday suggestion -> Send a Gift popup if banner is present
  const bdayBanner = document.querySelector('.birthday-suggestion');
  if(bdayBanner && getVisibleRect(bdayBanner)) {
    report.push(scanSurface('.birthday-suggestion', 'birthday-suggestion', partSelector));
  }

  // 3. Comments thread if present
  const commentBtn = document.querySelector('#column-center .chat.active .replies-footer');
  if(commentBtn && getVisibleRect(commentBtn)) {
    commentBtn.click();
    await wait(700);
    report.push(scanSurface('#column-center', 'comments-thread', partSelector));
    document.querySelector('#column-center .chat.active .sidebar-close-button')?.click();
    await wait(300);
  }

  // 4. Profile right sidebar
  const chatInfoBtn = document.querySelector('#column-center .chat.active .chat-info-button');
  if(chatInfoBtn && getVisibleRect(chatInfoBtn)) {
    chatInfoBtn.click();
    await wait(750);
    report.push(scanSurface('#column-right', 'profile-sidebar', partSelector));
    document.querySelector('#column-right .sidebar-close-button')?.click();
    await wait(350);
  }

  // 5. Emoji / Stickers / GIFs dropdown
  const emojiBtn = document.querySelector('#column-center .chat.active .toggle-emoticons');
  if(emojiBtn && getVisibleRect(emojiBtn)) {
    emojiBtn.click();
    await wait(550);
    report.push(scanSurface('.emoji-dropdown', 'emoji-dropdown-emoji', partSelector));
    const tabs = Array.from(document.querySelectorAll('.emoji-dropdown .menu-horizontal-div-item'));
    for(let idx = 1; idx < Math.min(tabs.length, 3); ++idx) {
      tabs[idx].click();
      await wait(400);
      report.push(scanSurface('.emoji-dropdown', 'emoji-dropdown-tab-' + idx, partSelector));
    }
    tabs[0]?.click();
    await wait(150);
    emojiBtn.click();
    await wait(250);
  }

  // 6. Forward / Share popup
  const fwdBtn = document.querySelector('#column-center .chat.active .bubble .forward');
  if(fwdBtn && getVisibleRect(fwdBtn)) {
    fwdBtn.click();
    await wait(700);
    report.push(scanSurface('.popup.active', 'forward-popup', partSelector));
    document.querySelector('.popup.active .popup-close')?.click();
    await wait(300);
  }

  // 7. Settings overview + every Settings sub-tab
  const bottomSettingsBtn = Array.from(document.querySelectorAll('.ugram-sidebar-bottom-bar__button'))
    .find((el) => /Settings|Configura/i.test(el.getAttribute('aria-label') || ''));
  let openedSettings = false;
  if(bottomSettingsBtn && getVisibleRect(bottomSettingsBtn)) {
    bottomSettingsBtn.click();
    openedSettings = true;
    await wait(550);
  } else {
    document.querySelector('#column-left .sidebar-header .btn-menu-toggle')?.click();
    await wait(250);
    const settingsItem = Array.from(document.querySelectorAll('.btn-menu.active .btn-menu-item'))
      .find((el) => /Settings|Configura/i.test(el.textContent || ''));
    if(settingsItem) {
      settingsItem.click();
      openedSettings = true;
      await wait(550);
    }
  }
  if(openedSettings) {
    report.push(scanSurface('#column-left', 'settings-overview', partSelector));

    const settingsRowIds = Array.from(document.querySelectorAll('#column-left [data-testid^="settings-row-"]'))
      .map((el) => el.getAttribute('data-testid'))
      .filter((id) => id && !/premium|send-gift/i.test(id));

    for(const id of settingsRowIds) {
      const row = document.querySelector('[data-testid="' + id + '"]');
      if(!row || !getVisibleRect(row)) continue;
      row.click();
      await wait(500);
      report.push(scanSurface('#column-left', id, partSelector));
      if(!document.documentElement.classList.contains('is-ugram-settings-open')) {
        Array.from(document.querySelectorAll('#column-left .tabs-tab.active .sidebar-back-button')).pop()?.click();
        await wait(220);
      }
    }

    // Close settings back to chatlist
    const bottomChatsBtn = Array.from(document.querySelectorAll('.ugram-sidebar-bottom-bar__button'))
      .find((el) => /Chats|Conversas/i.test(el.getAttribute('aria-label') || ''));
    if(bottomChatsBtn && getVisibleRect(bottomChatsBtn)) {
      bottomChatsBtn.click();
    } else {
      Array.from(document.querySelectorAll('#column-left .tabs-tab.active .sidebar-back-button')).pop()?.click();
    }
    await wait(250);
  }

  return report;
})()`;

const SHELL_AUDIT_EXPRESSION = `(async () => {
${SHARED_SCANNER_HELPERS}
  const partSelector = ${JSON.stringify(SHELL_PART_SELECTOR)};
  const report = [];

  report.push(scanSurface(document.body, 'shell-bar', partSelector));

  const bridgeBtn = document.querySelector('[data-testid="shell-automations-btn"], [title*="Automation"], [aria-label*="Automation"], button[data-action="bridge"]');
  if(bridgeBtn && getVisibleRect(bridgeBtn)) {
    bridgeBtn.click();
    await wait(450);
    report.push(scanSurface(document.querySelector('#ugram-bridge-drawer') || document.body, 'shell-bridge-drawer', partSelector));
    bridgeBtn.click();
    await wait(200);
  }

  return report;
})()`;

function shellQuote(value) {
  return '\'' + String(value).replace(/'/g, '\'\\\'\'') + '\'';
}

async function evaluateTarget(target, expression, options) {
  if(options.sshHost) {
    const cmd = `ugram eval ${target} ${shellQuote(expression)}`;
    const stdout = execFileSync('ssh', [options.sshHost, cmd], {
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024
    });
    return JSON.parse(stdout.trim());
  }
  const res = await sendControlRequest(
    'renderer.evaluate',
    {target, expression},
    {metadataPath: options.metadataPath}
  );
  return res?.value || [];
}

export async function runOverlapAudit(options = {}) {
  const telegramReport = await evaluateTarget('telegram', TELEGRAM_AUDIT_EXPRESSION, options);
  let shellReport = [];
  try {
    shellReport = await evaluateTarget('shell', SHELL_AUDIT_EXPRESSION, options);
  } catch(_error) {
    shellReport = [{label: 'shell', skipped: true}];
  }
  return [...(Array.isArray(telegramReport) ? telegramReport : []), ...(Array.isArray(shellReport) ? shellReport : [])];
}

if(isMainModule(import.meta.url)) {
  let metadataPath = DEFAULT_METADATA_PATH;
  let sshHost = '';
  for(let i = 2; i < process.argv.length; ++i) {
    const metaFlag = readFlagValue(process.argv, i, '--metadata');
    if(metaFlag.matched) {
      metadataPath = metaFlag.value;
      i = metaFlag.nextIndex;
      continue;
    }
    const sshFlag = readFlagValue(process.argv, i, '--ssh');
    if(sshFlag.matched) {
      sshHost = sshFlag.value;
      i = sshFlag.nextIndex;
    }
  }
  const report = await runOverlapAudit({metadataPath, sshHost});
  console.log(JSON.stringify(report, null, 2));
  const totalIssues = report.reduce(
    (acc, item) => acc + (item.overlapCount || 0) + (item.overflowCount || 0),
    0
  );
  process.exit(totalIssues === 0 ? 0 : 1);
}
