/**
 * Live DOM geometry overlap + typography proportion audit for Ugram Desktop (`--dev-control`).
 * Detects sibling visual overlaps (icons vs titles, thumbnails vs text, back arrows vs headers)
 * and oversized/un-tokenized font sizes across all primary views.
 */

import {
  DEFAULT_METADATA_PATH,
  isMainModule,
  readFlagValue,
  sendControlRequest
} from './lib/electronControlClient.mjs';

const AUDIT_EXPRESSION = `(async () => {
  function isVis(el) {
    if(!el || !el.isConnected) return false;
    const cs = getComputedStyle(el);
    if(cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
    const r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2;
  }

  function rectOverlap(a, b) {
    const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return ox > 3 && oy > 3 ? {ox: Math.round(ox), oy: Math.round(oy)} : null;
  }

  function scanSurface(rootSel, label) {
    const root = document.querySelector(rootSel);
    if(!root) return {label, skipped: true};
    const overlaps = [];
    const containers = root.querySelectorAll([
      '.topbar',
      '.pinned-container',
      '.row',
      '.chatlist-chat',
      '.folder-category-row',
      '.settings-profile-card',
      '.input-search',
      '.popup-header',
      '.popup-forward-search',
      '.chat-input-container',
      '.folders-sidebar__folder-item',
      '.sidebar-header'
    ].join(','));

    const partSelector = [
      '.sidebar-close-button',
      '.sidebar-back-button',
      '.row-icon',
      '.row-title',
      '.row-subtitle',
      '.chat-info .content',
      '.chat-info .user-title',
      '.pinned-message-media',
      '.pinned-container-title',
      '.pinned-container-subtitle',
      '.pinned-message-title',
      '.pinned-message-subtitle',
      '.folder-category-icon',
      '.folder-category-title',
      '.folder-category-summary',
      '.dialog-title',
      '.dialog-subtitle',
      '.dialog-subtitle-badge',
      '.avatar',
      '.input-search-input',
      '.emoticons-search-input-arrow',
      '.settings-profile-copy',
      '.settings-profile-actions',
      '.sidebar-header__title'
    ].join(',');

    for(const c of containers) {
      if(!isVis(c)) continue;
      const parts = Array.from(c.querySelectorAll(partSelector)).filter(isVis);
      for(let i = 0; i < parts.length; ++i) {
        for(let j = i + 1; j < parts.length; ++j) {
          const a = parts[i];
          const b = parts[j];
          if(a.contains(b) || b.contains(a)) continue;
          if(a.closest('.folders-sidebar__folder-item-badge') || b.closest('.folders-sidebar__folder-item-badge')) continue;
          if(a.closest('.popup-forward-selection') || b.closest('.popup-forward-selection')) continue;
          if(a.classList.contains('sidebar-back-button') && b.classList.contains('sidebar-close-button')) continue;
          if(b.classList.contains('sidebar-back-button') && a.classList.contains('sidebar-close-button')) continue;
          const ov = rectOverlap(a.getBoundingClientRect(), b.getBoundingClientRect());
          if(ov) {
            overlaps.push({
              container: c.className.slice(0, 60),
              a: a.className.slice(0, 48) + ' (' + (a.textContent || '').trim().slice(0, 18) + ')',
              b: b.className.slice(0, 48) + ' (' + (b.textContent || '').trim().slice(0, 18) + ')',
              ...ov
            });
          }
        }
      }
    }

    const seen = new Set();
    const unique = [];
    for(const o of overlaps) {
      const key = o.container + '|' + o.a.split(' (')[0] + '|' + o.b.split(' (')[0];
      if(seen.has(key)) continue;
      seen.add(key);
      unique.push(o);
    }

    // Also sample font sizes on key elements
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
      if(el && isVis(el)) {
        fontSample[name] = getComputedStyle(el).fontSize;
      }
    }

    return {label, overlapCount: unique.length, overlaps: unique.slice(0, 12), fontSample};
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const report = [];

  // 1. Main view (chatlist + open chat)
  const firstChat = document.querySelector('#folders-container > .active a[data-peer-id]');
  if(firstChat) {
    firstChat.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, button: 0}));
    await wait(900);
  }
  report.push(scanSurface('#main-columns', 'main-chat-and-list'));

  // 2. Open comments thread if present
  const commentBtn = document.querySelector('#column-center .chat.active .replies-footer');
  if(commentBtn) {
    commentBtn.click();
    await wait(800);
    report.push(scanSurface('#column-center', 'comments-thread'));
    document.querySelector('#column-center .chat.active .sidebar-close-button')?.click();
    await wait(300);
  }

  // 3. Settings overview + key tabs
  document.querySelector('#column-left .sidebar-header .btn-menu-toggle')?.click();
  await wait(250);
  Array.from(document.querySelectorAll('.btn-menu.active .btn-menu-item')).find((el) => /Settings|Configura/i.test(el.textContent || ''))?.click();
  await wait(550);
  report.push(scanSurface('#column-left', 'settings-overview'));

  for(const id of ['settings-row-general', 'settings-row-folders', 'settings-row-notifications', 'settings-row-privacy', 'settings-row-data', 'settings-row-power-saving']) {
    const row = document.querySelector('[data-testid="' + id + '"]');
    if(row) {
      row.click();
      await wait(550);
      report.push(scanSurface('#column-left', id));
      Array.from(document.querySelectorAll('#column-left .tabs-tab.active .sidebar-back-button')).pop()?.click();
      await wait(200);
    }
  }
  Array.from(document.querySelectorAll('#column-left .tabs-tab.active .sidebar-back-button')).pop()?.click();
  await wait(200);

  // 4. Share / Forward popup
  const fwd = document.querySelector('#column-center .chat.active .bubble .forward');
  if(fwd) {
    fwd.click();
    await wait(700);
    report.push(scanSurface('.popup.active', 'forward-popup'));
    document.querySelector('.popup.active .popup-close')?.click();
  }

  return report;
})()`;

if(isMainModule(import.meta.url)) {
  let metadataPath = DEFAULT_METADATA_PATH;
  for(let i = 2; i < process.argv.length; ++i) {
    const flag = readFlagValue(process.argv, i, '--metadata');
    if(flag.matched) {
      metadataPath = flag.value;
      i = flag.nextIndex;
    }
  }
  const res = await sendControlRequest('renderer.evaluate', {target: 'telegram', expression: AUDIT_EXPRESSION}, {metadataPath});
  const report = res?.value || [];
  console.log(JSON.stringify(report, null, 2));
  const totalOverlaps = report.reduce((acc, item) => acc + (item.overlapCount || 0), 0);
  process.exit(totalOverlaps === 0 ? 0 : 1);
}
