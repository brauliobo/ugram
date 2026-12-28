#!/usr/bin/env node
/**
 * Comprehensive strictly read-only live audit for Ugram Desktop (dev or packaged `--dev-control`).
 * Exercises every major UI surface without sending messages or mutating account/server state,
 * and treats ANY JS warning, console error, CSP error, preload warning, or empty surface as a failure.
 *
 * Usage:
 *   node scripts/ugram-readonly-audit.mjs [--metadata /path/to/ugram-dev-control.json]
 */

import {
  DEFAULT_METADATA_PATH,
  isMainModule,
  readFlagValue,
  sendControlRequest
} from './lib/electronControlClient.mjs';

const ISSUE_PATTERN = /development build of Vue|Security Warning|Content Security Policy|ReferenceError|TypeError|SyntaxError|DataCloneError|Uncaught|preload|Error/i;

function filterIssues(entries) {
  return (entries || []).filter((entry) =>
    entry.level === 'warning' ||
    entry.level === 'error' ||
    ISSUE_PATTERN.test(entry.message || '')
  );
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function runReadOnlyAudit({metadataPath = DEFAULT_METADATA_PATH} = {}) {
  const rpc = (method, params) => sendControlRequest(method, params, {metadataPath});
  const evalTg = async(expression) => {
    const res = await rpc('renderer.evaluate', {target: 'telegram', expression});
    return res?.value;
  };
  const clickPt = async(pt) => {
    if(!pt) return false;
    await rpc('renderer.input', {target: 'telegram', type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1});
    await rpc('renderer.input', {target: 'telegram', type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1});
    return true;
  };
  const clickSelector = async(selector) => {
    const pt = await evalTg(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if(!el) return null;
      const r = el.getBoundingClientRect();
      if(r.width === 0 || r.height === 0) return null;
      return {x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2)};
    })()`);
    return clickPt(pt);
  };
  const pressEscape = async() => {
    await rpc('renderer.input', {target: 'telegram', type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27});
    await rpc('renderer.input', {target: 'telegram', type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27});
  };
  const closePopupsAndOverlays = async() => {
    await evalTg(`(async () => {
      for(let i = 0; i < 4; ++i) {
        const close = document.querySelector('.popup.active .popup-close');
        if(close) { close.click(); await new Promise((r) => setTimeout(r, 150)); }
      }
      for(let i = 0; i < 4; ++i) {
        const back = Array.from(document.querySelectorAll('#column-left .tabs-tab.active .sidebar-close-button, #column-left .tabs-tab.active .sidebar-back-button')).pop();
        if(!back) break;
        back.click();
        await new Promise((r) => setTimeout(r, 200));
      }
    })()`);
  };

  const results = {
    passed: true,
    checks: {},
    failures: []
  };

  const record = (name, ok, details) => {
    results.checks[name] = {ok: Boolean(ok), ...details};
    if(!ok) {
      results.passed = false;
      results.failures.push({name, details});
    }
  };

  // 0. Boot console check
  const bootShell = await rpc('view.console', {target: 'shell', limit: 100});
  const bootTg = await rpc('view.console', {target: 'telegram', limit: 100});
  const bootShellIssues = filterIssues(bootShell?.entries);
  const bootTgIssues = filterIssues(bootTg?.entries);
  record('bootConsole', bootShellIssues.length === 0 && bootTgIssues.length === 0, {
    shellIssues: bootShellIssues.length,
    telegramIssues: bootTgIssues.length,
    samples: [...bootShellIssues, ...bootTgIssues].slice(0, 5)
  });

  await rpc('view.console', {target: 'telegram', clear: true});
  await rpc('view.console', {target: 'shell', clear: true});
  await closePopupsAndOverlays();

  // 1. Custom folder isolation check (tests first non-All folder if present)
  const folderMeta = await evalTg(`(() => {
    const items = Array.from(document.querySelectorAll('#folders-sidebar .folders-sidebar__folder-item[data-filter-id]'));
    return items.map((el) => Number(el.dataset.filterId)).filter((id) => Number.isFinite(id));
  })()`);
  const customFolderId = Array.isArray(folderMeta) ? folderMeta.find((id) => id > 1) : undefined;
  if(customFolderId !== undefined) {
    await clickSelector(`#folders-sidebar .folders-sidebar__folder-item[data-filter-id="${customFolderId}"]`);
    await wait(600);
    const folderCheck = await evalTg(`(async () => {
      const dm = window.appDialogsManager;
      const active = document.querySelector('#folders-container > .active');
      const domPeers = Array.from(active?.querySelectorAll('a[data-peer-id]') || []).slice(0, 6).map((a) => Number(a.dataset.peerId));
      const expected = (await dm.managers.dialogsStorage.getDialogs({filterId: ${customFolderId}, limit: 6})).dialogs.map((d) => d.peerId);
      return {
        filterId: ${customFolderId},
        activeFid: active?.dataset?.filterId ?? null,
        domCount: domPeers.length,
        matchesExpected: expected.length === 0 || (domPeers.length > 0 && domPeers.every((p) => expected.includes(p)))
      };
    })()`);
    record('folderIsolation', Boolean(folderCheck?.matchesExpected), folderCheck || {});
    await clickSelector('#folders-sidebar .folders-sidebar__folder-item[data-filter-id="0"]');
    await wait(350);
  }

  // 2. Chat click & message rendering
  const visibleChatPt = await evalTg(`(() => {
    const rows = Array.from(document.querySelectorAll('#folders-container > .active a[data-peer-id]'));
    const vis = rows.find((el) => {
      const r = el.getBoundingClientRect();
      if(r.top < 120 || r.height < 20) return false;
      const hit = document.elementFromPoint(Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2));
      return hit && el.contains(hit);
    });
    if(!vis) return null;
    const r = vis.getBoundingClientRect();
    return {peerId: vis.dataset.peerId, x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2)};
  })()`);
  await clickPt(visibleChatPt);
  await wait(1200);
  const chatCheck = await evalTg(`(() => {
    const im = window.appImManager;
    const chatEl = document.querySelector('#column-center .chat.active');
    return {
      peerId: im?.chat?.peerId ?? null,
      bubbles: chatEl?.querySelectorAll('.bubble')?.length ?? 0,
      hasTopbar: !!chatEl?.querySelector('.chat-info, .topbar'),
      hasInput: !!chatEl?.querySelector('.input-message-input')
    };
  })()`);
  record('chatClick', Boolean(chatCheck?.peerId && chatCheck?.bubbles > 0 && chatCheck?.hasTopbar), chatCheck || {});

  // 3. Share / Forward modal (read-only: open -> verify recipients + search + footer -> close without sending)
  const shareCheck = await evalTg(`(async () => {
    const fwdBtn = document.querySelector('#column-center .chat.active .bubble .bubble-beside-button.forward, #column-center .chat.active .bubble .forward');
    if(!fwdBtn) return {skipped: true, reason: 'no forward button on visible bubbles'};
    fwdBtn.click();
    await new Promise((r) => setTimeout(r, 1000));
    const popup = document.querySelector('[data-testid="forward-share-popup"]');
    const recipients = popup ? popup.querySelectorAll('[data-testid="forward-share-recipient-list"] .popup-forward-recipient').length : 0;
    const hasSearch = !!popup?.querySelector('[data-testid="forward-share-search"]');
    const hasFooter = !!popup?.querySelector('.popup-forward-footer-content');
    popup?.querySelector('.popup-close')?.click();
    await new Promise((r) => setTimeout(r, 300));
    return {open: !!popup, recipients, hasSearch, hasFooter};
  })()`);
  record('shareForwardModal', Boolean(shareCheck?.skipped || (shareCheck?.open && shareCheck?.recipients > 0 && shareCheck?.hasSearch && shareCheck?.hasFooter)), shareCheck || {});

  // 4. Right sidebar Peer Info / Profile panel
  const profileCheck = await evalTg(`(async () => {
    const info = document.querySelector('#column-center .chat.active .chat-info');
    if(!info) return {skipped: true};
    info.click();
    await new Promise((r) => setTimeout(r, 700));
    const rightCol = document.querySelector('#column-right');
    const isOpen = document.body.classList.contains('is-right-column-shown') || rightCol?.classList.contains('active');
    const textLen = (rightCol?.textContent || '').trim().length;
    rightCol?.querySelector('.sidebar-close-button')?.click();
    await new Promise((r) => setTimeout(r, 300));
    return {isOpen: Boolean(isOpen), textLen};
  })()`);
  record('rightSidebarProfile', Boolean(profileCheck?.skipped || (profileCheck?.isOpen && profileCheck?.textLen > 10)), profileCheck || {});

  // 5. Emoji Status Picker
  const emojiStatusCheck = await evalTg(`(async () => {
    const btn = document.querySelector('.sidebar-emoji-status');
    if(!btn) return {skipped: true};
    btn.click();
    await new Promise((r) => setTimeout(r, 1200));
    const dd = document.querySelector('.emoji-dropdown');
    const cats = dd?.querySelectorAll('.emoji-category')?.length ?? 0;
    const items = dd?.querySelectorAll('.super-emoji, .super-sticker, .emoji-sticker, .media-sticker-wrapper, .emoji-category-items > *, canvas')?.length ?? 0;
    btn.click();
    await new Promise((r) => setTimeout(r, 250));
    return {cats, items};
  })()`);
  record('emojiStatusPicker', Boolean(emojiStatusCheck?.skipped || (emojiStatusCheck?.cats > 0 && emojiStatusCheck?.items > 0)), emojiStatusCheck || {});

  // 6. Composer Emoji Dropdown (if chat has input)
  const composerEmojiCheck = await evalTg(`(async () => {
    const btn = document.querySelector('#column-center .chat.active .toggle-emoticons');
    if(!btn) return {skipped: true};
    btn.click();
    await new Promise((r) => setTimeout(r, 1000));
    const dd = document.querySelector('.emoji-dropdown.active');
    const cats = dd?.querySelectorAll('.emoji-category')?.length ?? 0;
    const items = dd?.querySelectorAll('.emoji-category-items > *, .super-emoji, .media-sticker-wrapper, img.emoji')?.length ?? 0;
    btn.click();
    await new Promise((r) => setTimeout(r, 250));
    return {open: !!dd, cats, items};
  })()`);
  record('composerEmojiDropdown', Boolean(composerEmojiCheck?.skipped || (composerEmojiCheck?.open && composerEmojiCheck?.items > 0)), composerEmojiCheck || {});

  // 7. Quick Switcher (Ctrl+K)
  await rpc('renderer.input', {target: 'telegram', type: 'keyDown', key: 'k', code: 'KeyK', modifiers: 2, windowsVirtualKeyCode: 75});
  await rpc('renderer.input', {target: 'telegram', type: 'keyUp', key: 'k', code: 'KeyK', modifiers: 2, windowsVirtualKeyCode: 75});
  await wait(450);
  const quickSwitcherCheck = await evalTg(`(() => {
    const modal = document.querySelector('[data-testid="quick-switcher-popup"], .popup-quick-switcher');
    const items = modal ? modal.querySelectorAll('[role="option"], .quick-switcher-item, li, button').length : 0;
    return {open: !!modal, items};
  })()`);
  if(quickSwitcherCheck?.open) {
    await pressEscape();
    await wait(250);
  }
  record('quickSwitcher', Boolean(quickSwitcherCheck?.open && quickSwitcherCheck?.items > 0), quickSwitcherCheck || {});

  // 8. Settings Overview + General Settings + safe read-only tabs
  const settingsCheck = await evalTg(`(async () => {
    document.querySelector('#column-left .sidebar-header .btn-menu-toggle')?.click();
    await new Promise((r) => setTimeout(r, 300));
    const settingsItem = Array.from(document.querySelectorAll('.btn-menu.active .btn-menu-item')).find((el) => /Settings|Configura/i.test(el.textContent || ''));
    if(!settingsItem) return {opened: false};
    settingsItem.click();
    await new Promise((r) => setTimeout(r, 550));
    const card = document.querySelector('[data-testid="settings-profile"]');
    const copy = card?.querySelector('.settings-profile-copy');
    const status = card?.querySelector('[data-testid="settings-profile-status"]');
    const overview = {
      hasCard: !!card,
      cardW: Math.round(card?.getBoundingClientRect()?.width || 0),
      copyW: Math.round(copy?.getBoundingClientRect()?.width || 0),
      statusH: Math.round(status?.getBoundingClientRect()?.height || 0)
    };
    document.querySelector('[data-testid="settings-row-general"]')?.click();
    await new Promise((r) => setTimeout(r, 1200));
    const sec = document.querySelector('[data-testid="general-settings-theme"] .sidebar-left-section');
    const firstSwatch = document.querySelector('.themes-container .theme-container');
    const themes = {
      swatches: document.querySelectorAll('.themes-container .theme-container').length,
      leftClearancePx: sec && firstSwatch ? Math.round(firstSwatch.getBoundingClientRect().left - sec.getBoundingClientRect().left) : null
    };
    const visited = [];
    let foldersLayout = null;
    const safeTabs = [
      'settings-row-notifications',
      'settings-row-privacy',
      'settings-row-folders',
      'settings-row-data',
      'settings-row-power-saving',
      'settings-row-ugram',
      'settings-row-stickers',
      'settings-row-downloads'
    ];
    for(const id of safeTabs) {
      Array.from(document.querySelectorAll('#column-left .tabs-tab.active .sidebar-back-button')).pop()?.click();
      await new Promise((r) => setTimeout(r, 200));
      const row = document.querySelector('[data-testid="' + id + '"]');
      if(row) {
        row.click();
        await new Promise((r) => setTimeout(r, id === 'settings-row-folders' ? 700 : 350));
        visited.push(id);
        if(id === 'settings-row-folders') {
          const fRows = Array.from(document.querySelectorAll('[data-testid="chat-folders-list"] .folder-category-row'));
          const blankTitles = fRows.filter((el) => !(el.querySelector('.folder-category-title')?.textContent || '').trim()).length;
          const stackedRows = fRows.filter((el) => {
            const titleEl = el.querySelector('.folder-category-title');
            const sumEl = el.querySelector('.folder-category-summary');
            if(!titleEl || !sumEl) return true;
            return sumEl.getBoundingClientRect().top >= titleEl.getBoundingClientRect().bottom - 2;
          }).length;
          foldersLayout = {
            rowCount: fRows.length,
            blankTitles,
            allStackedVertically: fRows.length > 0 && stackedRows === fRows.length
          };
        }
      }
    }
    return {opened: true, overview, themes, foldersLayout, visitedCount: visited.length};
  })()`);
  await closePopupsAndOverlays();
  record(
    'settingsSweep',
    Boolean(
      settingsCheck?.opened &&
      settingsCheck?.overview?.hasCard &&
      settingsCheck?.overview?.statusH <= 26 &&
      settingsCheck?.themes?.swatches >= 5 &&
      settingsCheck?.themes?.leftClearancePx >= 12 &&
      settingsCheck?.foldersLayout?.rowCount > 0 &&
      settingsCheck?.foldersLayout?.blankTitles === 0 &&
      settingsCheck?.foldersLayout?.allStackedVertically &&
      settingsCheck?.visitedCount >= 5
    ),
    settingsCheck || {}
  );

  // 9. Strict zero-warning / zero-error console verification
  const afterTg = await rpc('view.console', {target: 'telegram', limit: 200});
  const afterShell = await rpc('view.console', {target: 'shell', limit: 200});
  const tgIssues = filterIssues(afterTg?.entries);
  const shellIssues = filterIssues(afterShell?.entries);
  record('runtimeConsoleZeroWarnings', tgIssues.length === 0 && shellIssues.length === 0, {
    telegramIssues: tgIssues.length,
    shellIssues: shellIssues.length,
    samples: [...tgIssues, ...shellIssues].slice(0, 10)
  });

  return results;
}

if(isMainModule(import.meta.url)) {
  let metadataPath = DEFAULT_METADATA_PATH;
  for(let i = 2; i < process.argv.length; ++i) {
    const flag = readFlagValue(process.argv, i, '--metadata');
    if(flag.matched) {
      metadataPath = flag.value;
      i = flag.nextIndex;
    }
  }
  const results = await runReadOnlyAudit({metadataPath});
  console.log(JSON.stringify(results, null, 2));
  process.exit(results.passed ? 0 : 1);
}
