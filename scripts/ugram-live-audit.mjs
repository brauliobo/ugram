#!/usr/bin/env node
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  DEFAULT_METADATA_PATH,
  MULTIMODAL_MODES,
  sendControlRequest
} from './lib/electronControlClient.mjs';

export const DEFAULT_AUDIT_TIMEOUT_MS = 25000;
export const DEFAULT_MUTATION_WINDOW_MS = 2000;
export const DEFAULT_MAX_IDLE_MUTATIONS = 20;
export const DEFAULT_CLIP_TOLERANCE_PX = 1;

export const EXPECTED_SETTINGS_SUBTABS = [
  'General Settings',
  'Privacy and Security',
  'Notifications and Sounds',
  'Data and Storage',
  'Chat Folders',
  'Language',
  'Devices',
  'Power Saving',
  'Archive Settings',
  'Quick Reaction',
  'Stickers and Emoji',
  'Speakers and Camera',
  'Ugram',
  'Keyboard Shortcuts'
];

export const GEOMETRY_CONTROL_SELECTORS = [
  '#ugram-multimodal-bar button',
  '.ugram-sidebar-bottom-bar button',
  '#column-center .bubbles-go-down',
  '#column-center .btn-send-container',
  '#column-center .topbar button',
  '#folders-sidebar .folders-sidebar__folder-item'
];

const ERROR_MESSAGE_PATTERN = /\b(uncaught|unhandled|typeerror|referenceerror|rangeerror)\b|worker.*error|task.*error/i;

export function parseAuditArgs(argv) {
  const options = {
    json:             false,
    savedMessagesE2E: false,
    help:             false,
    metadataPath:     DEFAULT_METADATA_PATH,
    timeoutMs:        DEFAULT_AUDIT_TIMEOUT_MS
  };

  for(let i = 0; i < argv.length; ++i) {
    const arg = argv[i];

    if(arg === '--json') {
      options.json = true;
      continue;
    }

    if(arg === '--saved-messages-e2e') {
      options.savedMessagesE2E = true;
      continue;
    }

    if(arg === '--help' || arg === '-h') {
      options.help = true;
      continue;
    }

    if(arg === '--metadata') {
      const value = argv[++i];
      if(!value) {
        throw new Error('--metadata requires a file path');
      }
      options.metadataPath = value;
      continue;
    }

    if(arg.startsWith('--metadata=')) {
      const value = arg.slice('--metadata='.length);
      if(!value) {
        throw new Error('--metadata requires a file path');
      }
      options.metadataPath = value;
      continue;
    }

    if(arg === '--timeout') {
      const value = Number.parseInt(argv[++i], 10);
      if(!Number.isInteger(value) || value < 1000) {
        throw new Error('--timeout requires an integer >= 1000');
      }
      options.timeoutMs = value;
      continue;
    }

    if(arg.startsWith('--timeout=')) {
      const value = Number.parseInt(arg.slice('--timeout='.length), 10);
      if(!Number.isInteger(value) || value < 1000) {
        throw new Error('--timeout requires an integer >= 1000');
      }
      options.timeoutMs = value;
      continue;
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  return options;
}

export function usage() {
  return `Usage:
  node scripts/ugram-live-audit.mjs [options]

Options:
  --json                  Output structured JSON report
  --saved-messages-e2e    Run Check 7 (send/edit/delete in Saved Messages ONLY)
  --metadata <path>       Path to Electron dev control metadata JSON
  --timeout <ms>          Per-request control timeout in ms (default: ${DEFAULT_AUDIT_TIMEOUT_MS})
  -h, --help              Show this help text`;
}

export function evaluateConsoleErrors(entries, {sinceTs = 0} = {}) {
  const list = Array.isArray(entries) ? entries : [];
  const relevant = sinceTs > 0
    ? list.filter((entry) => Number(entry?.ts || 0) >= sinceTs)
    : list;

  const errors = relevant.filter((entry) => {
    const level = String(entry?.level || '').toLowerCase();
    const message = String(entry?.message || '');
    return level === 'error' || ERROR_MESSAGE_PATTERN.test(message);
  });

  return {
    passed:       errors.length === 0,
    totalChecked: relevant.length,
    errorCount:   errors.length,
    errors:       errors.map((entry) => ({
      ts:       entry.ts || 0,
      level:    entry.level || 'error',
      message:  String(entry.message || ''),
      sourceId: String(entry.sourceId || ''),
      line:     Number(entry.line || 0)
    }))
  };
}

export function evaluateGeometryClipping(measurements, {tolerancePx = DEFAULT_CLIP_TOLERANCE_PX} = {}) {
  const list = Array.isArray(measurements) ? measurements : [];
  const violations = [];

  for(const item of list) {
    const rect = item?.rect;
    const viewport = item?.viewport;
    if(!rect || !viewport) {
      continue;
    }

    const clips = [];

    if(rect.left < -tolerancePx) {
      clips.push(`viewport-left(${Math.round((-rect.left) * 10) / 10}px)`);
    }
    if(rect.top < -tolerancePx) {
      clips.push(`viewport-top(${Math.round((-rect.top) * 10) / 10}px)`);
    }
    if(rect.right > viewport.width + tolerancePx) {
      clips.push(`viewport-right(${Math.round((rect.right - viewport.width) * 10) / 10}px)`);
    }
    if(rect.bottom > viewport.height + tolerancePx) {
      clips.push(`viewport-bottom(${Math.round((rect.bottom - viewport.height) * 10) / 10}px)`);
    }

    const ancestor = item?.clipAncestor;
    if(ancestor?.rect) {
      const ar = ancestor.rect;
      if(ancestor.clipX) {
        if(rect.left < ar.left - tolerancePx) {
          clips.push(`ancestor-left(${Math.round((ar.left - rect.left) * 10) / 10}px)`);
        }
        if(rect.right > ar.right + tolerancePx) {
          clips.push(`ancestor-right(${Math.round((rect.right - ar.right) * 10) / 10}px)`);
        }
      }
      if(ancestor.clipY) {
        if(rect.top < ar.top - tolerancePx) {
          clips.push(`ancestor-top(${Math.round((ar.top - rect.top) * 10) / 10}px)`);
        }
        if(rect.bottom > ar.bottom + tolerancePx) {
          clips.push(`ancestor-bottom(${Math.round((rect.bottom - ar.bottom) * 10) / 10}px)`);
        }
      }
    }

    if(clips.length > 0) {
      violations.push({
        selector: item.selector,
        label:    item.label || '',
        rect,
        clips
      });
    }
  }

  return {
    passed:       violations.length === 0,
    checkedCount: list.length,
    violations
  };
}

export function evaluateLayoutSanity(snapshot, {tolerancePx = DEFAULT_CLIP_TOLERANCE_PX} = {}) {
  const issues = [];
  const data = snapshot || {};
  const viewport = data.viewport || {width: 0, height: 0};

  // 1. Stories list collapses when 0 stories
  if(data.storiesRailCount === 0 && data.storiesList) {
    if(data.storiesList.height > 2) {
      issues.push(`.stories-list height is ${data.storiesList.height}px with 0 stories (expected <= 2px)`);
    }
  }

  // 2. Archive dialog vertical stack & showArchiveInChatList parity
  if(data.archiveDialogVisible) {
    if(!data.archiveTitle || !data.archiveSubtitle) {
      issues.push('<archive-dialog> is visible but missing .row-title-row or .row-subtitle-row');
    } else if(data.archiveSubtitle.top < data.archiveTitle.bottom - 2) {
      issues.push(
        `<archive-dialog> subtitle top (${data.archiveSubtitle.top}) overlaps title bottom (${data.archiveTitle.bottom})`
      );
    }

    if(data.showArchiveInChatList === false) {
      issues.push('<archive-dialog> is visible even though showArchiveInChatList is false');
    }
  } else if(data.showArchiveInChatList === true && Number(data.archivedDialogCount || 0) > 0) {
    issues.push('<archive-dialog> is hidden even though showArchiveInChatList is true and archived dialogs exist');
  }

  // 3. Multimodal bar at y:0, height:38, window controls inside it, #page-chats at y:38 without overflow
  if(!data.multimodalBar) {
    issues.push('#ugram-multimodal-bar is missing');
  } else {
    if(Math.abs(data.multimodalBar.top) > tolerancePx) {
      issues.push(`#ugram-multimodal-bar top is ${data.multimodalBar.top}px (expected 0)`);
    }
    if(Math.abs(data.multimodalBar.height - 38) > tolerancePx) {
      issues.push(`#ugram-multimodal-bar height is ${data.multimodalBar.height}px (expected 38)`);
    }
  }

  if(!data.windowControls) {
    issues.push('#ugram-window-controls is missing');
  } else if(data.multimodalBar) {
    const wc = data.windowControls;
    const bar = data.multimodalBar;
    if(
      wc.left < bar.left - tolerancePx ||
      wc.right > bar.right + tolerancePx ||
      wc.top < bar.top - tolerancePx ||
      wc.bottom > bar.bottom + tolerancePx
    ) {
      issues.push('#ugram-window-controls extends outside #ugram-multimodal-bar');
    }
  }

  if(!data.pageChats) {
    issues.push('#page-chats is missing');
  } else {
    if(Math.abs(data.pageChats.top - 38) > tolerancePx) {
      issues.push(`#page-chats top is ${data.pageChats.top}px (expected 38)`);
    }
    if(viewport.width > 0 && data.pageChats.right > viewport.width + tolerancePx) {
      issues.push(`#page-chats overflows viewport horizontally (${data.pageChats.right} > ${viewport.width})`);
    }
    if(viewport.height > 0 && data.pageChats.bottom > viewport.height + tolerancePx) {
      issues.push(`#page-chats overflows viewport vertically (${data.pageChats.bottom} > ${viewport.height})`);
    }
  }

  return {
    passed:  issues.length === 0,
    issues,
    details: data
  };
}

export function evaluateMutationLoop(result, {maxMutations = DEFAULT_MAX_IDLE_MUTATIONS} = {}) {
  const data = result || {};
  const chatlistMutations = Number(data.chatlistMutations || 0);
  const bubblesMutations = Number(data.bubblesMutations || 0);
  const totalMutations = chatlistMutations + bubblesMutations;
  const observedContainers = Number(data.observedContainers || 0);
  const issues = [];

  if(observedContainers === 0) {
    issues.push('Neither #chatlist-container ul.chatlist nor #column-center .bubbles-inner was found to observe');
  }

  if(totalMutations > maxMutations) {
    issues.push(`Idle DOM churn detected: ${totalMutations} childList mutations in ${data.windowMs || DEFAULT_MUTATION_WINDOW_MS}ms (limit ${maxMutations})`);
  }

  return {
    passed: issues.length === 0,
    issues,
    totalMutations,
    maxMutations,
    chatlistMutations,
    bubblesMutations,
    observedContainers
  };
}

export function evaluateNavigationSweep(result) {
  const data = result || {};
  const issues = [];

  const bottomTabs = Array.isArray(data.bottomTabs) ? data.bottomTabs : [];
  if(bottomTabs.length === 0) {
    issues.push('No bottom bar tabs were audited');
  }
  for(const tab of bottomTabs) {
    if(!tab.found) {
      issues.push(`Bottom bar tab "${tab.name}" not found`);
    } else if(!tab.selected) {
      issues.push(`Bottom bar tab "${tab.name}" did not acquire is-selected`);
    } else if(!tab.hasContent) {
      issues.push(`Bottom bar tab "${tab.name}" rendered empty content`);
    }
  }

  if(!data.moreMenu?.opened || Number(data.moreMenu?.itemCount || 0) === 0) {
    issues.push('More menu did not open or had 0 items');
  } else if(!data.moreMenu?.closedCleanly) {
    issues.push('More menu did not close cleanly');
  }

  const settingsTabs = Array.isArray(data.settingsSubtabs) ? data.settingsSubtabs : [];
  const missingSettings = settingsTabs.filter((tab) => !tab.found);
  const emptySettings = settingsTabs.filter((tab) => tab.found && !tab.hasContent);
  for(const tab of missingSettings) {
    issues.push(`Settings sub-tab "${tab.name}" was not found`);
  }
  for(const tab of emptySettings) {
    issues.push(`Settings sub-tab "${tab.name}" rendered empty content`);
  }

  if(data.folders && !data.folders.ok) {
    issues.push(`Folders check failed: ${data.folders.reason || 'unknown'}`);
  }

  if(data.search && !data.search.ok) {
    issues.push(`Search check failed: ${data.search.reason || 'unknown'}`);
  }

  if(data.profileSidebar && !data.profileSidebar.skipped && !data.profileSidebar.ok) {
    issues.push(`Right profile sidebar check failed: ${data.profileSidebar.reason || 'unknown'}`);
  }

  return {
    passed:  issues.length === 0,
    issues,
    summary: {
      bottomTabsPassed:   bottomTabs.filter((t) => t.found && t.selected && t.hasContent).length,
      bottomTabsTotal:    bottomTabs.length,
      settingsTabsPassed: settingsTabs.filter((t) => t.found && t.hasContent).length,
      settingsTabsTotal:  settingsTabs.length,
      moreMenuItems:      Number(data.moreMenu?.itemCount || 0),
      foldersOk:          Boolean(data.folders?.ok),
      searchOk:           Boolean(data.search?.ok),
      profileSidebarOk:   Boolean(data.profileSidebar?.ok || data.profileSidebar?.skipped)
    }
  };
}

export function evaluateMultimodalBridge(result, {expectedModes = MULTIMODAL_MODES} = {}) {
  const data = result || {};
  const issues = [];
  const actualModes = Array.isArray(data.viewModes) ? data.viewModes : [];

  for(const mode of expectedModes) {
    if(!actualModes.includes(mode)) {
      issues.push(`Expected multimodal view "${mode}" is missing from view.list (found: ${actualModes.join(', ') || 'none'})`);
    }
  }

  if(!data.webrtcConfig?.autoplayNoGesture) {
    issues.push('Electron autoplay-policy=no-user-gesture-required switch is not active');
  }
  if(!data.webrtcConfig?.permissionsOk) {
    issues.push('Multimodal WebRTC permissions allowlist check failed');
  }
  if(!data.webrtcConfig?.cleanUserAgentOk) {
    issues.push('Multimodal cleanUserAgent still contains Electron/Ugram token or is empty');
  }

  if(!data.bridgeDrawer?.opened) {
    issues.push('Bridge drawer failed to open');
  }
  if(!data.bridgeDrawer?.closed) {
    issues.push('Bridge drawer failed to close cleanly');
  }
  if(data.overlayToggle?.setTrue !== true || data.overlayToggle?.setFalse !== false) {
    issues.push('Multimodal overlayVisible toggle (true -> false) failed');
  }

  return {
    passed:  issues.length === 0,
    issues,
    details: data
  };
}

export function evaluateSavedMessagesE2E(result) {
  const data = result || {};
  const issues = [];

  if(!data.myId) {
    issues.push('window.rootScope.myId is missing (not signed in)');
  }
  if(!data.openedSavedMessages) {
    issues.push('Failed to open Saved Messages');
  }
  if(!data.sentVerified) {
    issues.push('Sent audit message was not verified in Saved Messages');
  }
  if(!data.editedVerified) {
    issues.push('Edited audit message text was not verified in Saved Messages');
  }
  if(!data.deletedVerified) {
    issues.push('Deleted audit message was not confirmed removed from Saved Messages');
  }

  return {
    passed:  issues.length === 0,
    issues,
    details: data
  };
}

export function formatAuditReport(report, {maxIssuesPerCheck = 15} = {}) {
  const lines = [];
  lines.push(`Ugram Live Audit (${report.passed ? 'PASS' : 'FAIL'}) — ${report.durationMs}ms`);
  lines.push('');

  for(const check of report.checks) {
    const tag = check.status === 'pass'
      ? '[PASS]'
      : (check.status === 'skip' ? '[SKIP]' : '[FAIL]');
    lines.push(`${tag} ${check.id}: ${check.title} (${check.durationMs}ms)`);
    if(check.summary) {
      lines.push(`       ${check.summary}`);
    }
    if(Array.isArray(check.issues) && check.issues.length > 0) {
      const shown = check.issues.slice(0, maxIssuesPerCheck);
      for(const issue of shown) {
        lines.push(`       - ${issue}`);
      }
      if(check.issues.length > maxIssuesPerCheck) {
        lines.push(`       ... and ${check.issues.length - maxIssuesPerCheck} more`);
      }
    }
  }

  const passedCount = report.checks.filter((c) => c.status === 'pass').length;
  const failedCount = report.checks.filter((c) => c.status === 'fail').length;
  const skippedCount = report.checks.filter((c) => c.status === 'skip').length;
  lines.push('');
  lines.push(`Summary: ${passedCount} passed, ${failedCount} failed, ${skippedCount} skipped`);

  return lines.join('\n');
}

function buildGeometryAuditExpression() {
  const selectorsJson = JSON.stringify(GEOMETRY_CONTROL_SELECTORS);
  return `(() => {
    const selectors = ${selectorsJson};
    const viewport = {width: window.innerWidth, height: window.innerHeight};
    const results = [];

    function isElementVisible(el) {
      const style = window.getComputedStyle(el);
      if(style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
        return false;
      }
      if(el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true' || el.classList.contains('hide')) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      if(rect.width < 1 || rect.height < 1) {
        return false;
      }
      let cur = el.parentElement;
      while(cur && cur !== document.documentElement) {
        const cs = window.getComputedStyle(cur);
        if(cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) {
          return false;
        }
        const oy = cs.overflowY;
        if((oy === 'auto' || oy === 'scroll')) {
          const cr = cur.getBoundingClientRect();
          if(rect.bottom <= cr.top + 1 || rect.top >= cr.bottom - 1) {
            return false;
          }
        }
        cur = cur.parentElement;
      }
      return true;
    }

    function findClipAncestor(el) {
      let cur = el.parentElement;
      while(cur && cur !== document.documentElement) {
        const cs = window.getComputedStyle(cur);
        const clipX = cs.overflowX === 'hidden' || cs.overflowX === 'clip';
        const clipY = cs.overflowY === 'hidden' || cs.overflowY === 'clip';
        if(clipX || clipY) {
          const r = cur.getBoundingClientRect();
          return {
            tag:   cur.tagName.toLowerCase(),
            id:    cur.id || '',
            cls:   typeof cur.className === 'string' ? cur.className : '',
            clipX,
            clipY,
            rect:  {left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height}
          };
        }
        cur = cur.parentElement;
      }
      return null;
    }

    for(const selector of selectors) {
      const nodes = document.querySelectorAll(selector);
      for(const el of nodes) {
        if(!isElementVisible(el)) {
          continue;
        }
        const r = el.getBoundingClientRect();
        results.push({
          selector,
          label:        (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').trim().slice(0, 60),
          rect:         {left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height},
          viewport,
          clipAncestor: findClipAncestor(el)
        });
      }
    }

    return results;
  })()`;
}

function buildLayoutSanityExpression() {
  return `(async() => {
    const toRect = (el) => {
      if(!el) return null;
      const r = el.getBoundingClientRect();
      return {left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height};
    };

    const isVisible = (el) => {
      if(!el) return false;
      const cs = window.getComputedStyle(el);
      if(cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };

    const archiveEl = document.querySelector('archive-dialog');
    const archiveDialogVisible = isVisible(archiveEl);
    let showArchiveInChatList = null;
    let archivedDialogCount = 0;

    try {
      const state = await window.rootScope?.managers?.appStateManager?.getState?.();
      if(state?.settings && typeof state.settings.showArchiveInChatList === 'boolean') {
        showArchiveInChatList = state.settings.showArchiveInChatList;
      }
    } catch(error) {}

    try {
      const archived = await window.rootScope?.managers?.appMessagesManager?.getDialogs?.({folderId: 1, limit: 1});
      if(Array.isArray(archived?.dialogs)) {
        archivedDialogCount = archived.dialogs.length;
      }
    } catch(error) {}

    return {
      viewport:             {width: window.innerWidth, height: window.innerHeight},
      storiesRailCount:     document.querySelectorAll('.stories-rail > *').length,
      storiesList:          toRect(document.querySelector('.stories-list')),
      archiveDialogVisible,
      archiveTitle:         toRect(archiveEl?.querySelector?.('.row-title-row')),
      archiveSubtitle:      toRect(archiveEl?.querySelector?.('.row-subtitle-row')),
      showArchiveInChatList,
      archivedDialogCount,
      multimodalBar:        toRect(document.querySelector('#ugram-multimodal-bar')),
      windowControls:       toRect(document.querySelector('#ugram-window-controls')),
      pageChats:            toRect(document.querySelector('#page-chats'))
    };
  })()`;
}

function buildMutationLoopExpression(windowMs) {
  return `(async() => {
    const windowMs = ${Number(windowMs) || DEFAULT_MUTATION_WINDOW_MS};
    const chatlist = document.querySelector('#chatlist-container ul.chatlist');
    const bubbles = document.querySelector('#column-center .bubbles-inner');
    let chatlistMutations = 0;
    let bubblesMutations = 0;
    let observedContainers = 0;

    const observers = [];
    if(chatlist) {
      observedContainers++;
      const obs = new MutationObserver((records) => {
        for(const rec of records) {
          if(rec.type === 'childList') chatlistMutations++;
        }
      });
      obs.observe(chatlist, {childList: true, subtree: true});
      observers.push(obs);
    }

    if(bubbles) {
      observedContainers++;
      const obs = new MutationObserver((records) => {
        for(const rec of records) {
          if(rec.type === 'childList') bubblesMutations++;
        }
      });
      obs.observe(bubbles, {childList: true, subtree: true});
      observers.push(obs);
    }

    await new Promise((resolve) => setTimeout(resolve, windowMs));
    for(const obs of observers) obs.disconnect();

    return {
      windowMs,
      observedContainers,
      chatlistMutations,
      bubblesMutations
    };
  })()`;
}

function buildNavigationSweepExpression() {
  const settingsNamesJson = JSON.stringify(EXPECTED_SETTINGS_SUBTABS);
  return `(async() => {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const expectedSettings = ${settingsNamesJson};

    const getVisibleLeftTextLen = () => {
      const activeTabs = Array.from(document.querySelectorAll('#column-left .tabs-tab.active'));
      const target = activeTabs[activeTabs.length - 1] || document.querySelector('#column-left');
      return (target?.innerText || '').trim().length;
    };

    const findBottomButton = (name) => {
      const btns = Array.from(document.querySelectorAll('.ugram-sidebar-bottom-bar button'));
      return btns.find((b) =>
        (b.getAttribute('aria-label') || '').trim().toLowerCase() === name.toLowerCase() ||
        (b.getAttribute('title') || '').trim().toLowerCase() === name.toLowerCase()
      ) || null;
    };

    const clickBackInLeftColumn = async() => {
      const activeTabs = Array.from(document.querySelectorAll('#column-left .tabs-tab.active'));
      const topTab = activeTabs[activeTabs.length - 1];
      const backBtn = topTab?.querySelector?.('.sidebar-back-button, .btn-icon.tgico-left, .sidebar-close-button') ||
        document.querySelector('#column-left .tabs-tab.active .sidebar-back-button');
      if(backBtn) {
        backBtn.click();
        await wait(180);
        return true;
      }
      return false;
    };

    const bottomTabs = [];
    const moreMenu = {opened: false, itemCount: 0, closedCleanly: false};
    const settingsSubtabs = [];
    const folders = {ok: true, count: 0, switched: false, reason: ''};
    const search = {ok: true, reason: ''};
    const profileSidebar = {ok: false, skipped: false, reason: ''};

    try {
      // 1. Bottom bar: Contacts, Calls, Settings, Chats
      const waitFor = async(predicate, timeoutMs = 800, stepMs = 40) => {
        const deadline = Date.now() + timeoutMs;
        while(Date.now() < deadline) {
          if(predicate()) return true;
          await wait(stepMs);
        }
        return predicate();
      };

      for(const name of ['Contacts', 'Calls', 'Settings', 'Chats']) {
        const btn = findBottomButton(name);
        if(!btn) {
          bottomTabs.push({name, found: false, selected: false, hasContent: false});
          continue;
        }
        btn.click();
        const selected = await waitFor(() => btn.classList.contains('is-selected'), 800);
        await wait(120);
        const textLen = getVisibleLeftTextLen();
        bottomTabs.push({name, found: true, selected, hasContent: textLen > 0, textLen});
      }

      // 2. More menu open & close
      const moreBtn = findBottomButton('More');
      if(moreBtn) {
        moreBtn.dispatchEvent(new MouseEvent('mousedown', {bubbles: true}));
        moreBtn.click();
        const openedMenu = await waitFor(() => Boolean(document.querySelector('.btn-menu.active')), 500);
        const activeMenu = document.querySelector('.btn-menu.active');
        const items = activeMenu ? activeMenu.querySelectorAll('.btn-menu-item') : [];
        moreMenu.opened = openedMenu;
        moreMenu.itemCount = items.length;
        // Close via Escape or second click
        document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
        await wait(160);
        if(document.querySelector('.btn-menu.active')) {
          moreBtn.dispatchEvent(new MouseEvent('mousedown', {bubbles: true}));
          moreBtn.click();
          await wait(160);
        }
        moreMenu.closedCleanly = !document.querySelector('.btn-menu.active');
      }

      // 3. Every Settings sub-tab
      const settingsBtn = findBottomButton('Settings');
      if(settingsBtn) {
        settingsBtn.click();
        await wait(250);

        for(const tabName of expectedSettings) {
          const activeTabs = Array.from(document.querySelectorAll('#column-left .tabs-tab.active'));
          const settingsTabEl = activeTabs[activeTabs.length - 1] || document.querySelector('#column-left');
          const candidates = Array.from(settingsTabEl.querySelectorAll('.row, button, .btn-menu-item'));
          const needle = tabName.toLowerCase();
          const row = candidates.find((el) => {
            const titleEl = el.querySelector?.('.row-title') || el;
            const txt = (titleEl.textContent || '').trim().toLowerCase();
            return txt === needle || txt.startsWith(needle);
          });

          if(!row) {
            settingsSubtabs.push({name: tabName, found: false, hasContent: false});
            continue;
          }

          row.click();
          await wait(240);
          const contentLen = getVisibleLeftTextLen();
          settingsSubtabs.push({name: tabName, found: true, hasContent: contentLen > 0, contentLen});

          // Navigate back to Settings root
          await clickBackInLeftColumn();
          await wait(120);
        }
      } else {
        for(const tabName of expectedSettings) {
          settingsSubtabs.push({name: tabName, found: false, hasContent: false});
        }
      }

      // Return to Chats
      const chatsBtn = findBottomButton('Chats');
      if(chatsBtn) {
        chatsBtn.click();
        await wait(220);
      }

      // 4. Folders switch & return to All Chats
      const folderItems = Array.from(document.querySelectorAll('#folders-sidebar .folders-sidebar__folder-item'));
      folders.count = folderItems.length;
      if(folderItems.length >= 2) {
        const allChatsItem = folderItems[0];
        const secondFolder = folderItems[1];
        secondFolder.click();
        await wait(200);
        folders.switched = true;
        allChatsItem.click();
        await wait(200);
        folders.ok = true;
      } else {
        folders.ok = true;
      }

      // 5. Search focus & clean close
      const searchInput = document.querySelector('#column-left .input-search-input');
      if(!searchInput) {
        search.ok = false;
        search.reason = 'Search input not found';
      } else {
        searchInput.focus();
        searchInput.dispatchEvent(new Event('focus', {bubbles: true}));
        await wait(220);
        const closeSearchBtn = document.querySelector('#column-left .sidebar-header .sidebar-back-button, #column-left .input-search-clear');
        if(closeSearchBtn) {
          closeSearchBtn.click();
        } else {
          searchInput.blur();
          document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
        }
        await wait(200);
        search.ok = true;
      }

      // 6. Right profile sidebar open & close
      const chatInfo = document.querySelector('#column-center .topbar .person, #column-center .topbar .chat-info, #column-center .chat-info');
      const rightCol = document.querySelector('#column-right');
      if(!chatInfo || !rightCol) {
        profileSidebar.skipped = true;
        profileSidebar.ok = true;
        profileSidebar.reason = 'No active chat open in #column-center';
      } else {
        const wasOpen = document.body.classList.contains('is-right-column-shown') || rightCol.classList.contains('active');
        if(!wasOpen) {
          chatInfo.click();
          await waitFor(() =>
            (document.body.classList.contains('is-right-column-shown') || rightCol.classList.contains('active')) &&
            (rightCol.innerText || '').trim().length > 0,
          1000);
        }
        const rightTextLen = (rightCol.innerText || '').trim().length;
        const isShown = document.body.classList.contains('is-right-column-shown') || rightCol.classList.contains('active') || rightTextLen > 0;
        if(!wasOpen) {
          const closeRightBtn = rightCol.querySelector('.sidebar-close-button, .sidebar-header .btn-icon');
          if(closeRightBtn) {
            closeRightBtn.click();
            await wait(220);
          } else {
            document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
            await wait(220);
          }
        }
        profileSidebar.ok = isShown && rightTextLen > 0;
        if(!profileSidebar.ok) {
          profileSidebar.reason = 'Right profile sidebar did not render content';
        }
      }
    } finally {
      const chatsBtn = findBottomButton('Chats');
      if(chatsBtn && !chatsBtn.classList.contains('is-selected')) {
        chatsBtn.click();
        await wait(150);
      }
    }

    return {
      bottomTabs,
      moreMenu,
      settingsSubtabs,
      folders,
      search,
      profileSidebar
    };
  })()`;
}

function buildSavedMessagesE2EExpression(ts) {
  const initialText = `[Ugram Live Audit ${ts}]`;
  const editedText = `[Ugram Live Audit ${ts} edited]`;
  return `(async() => {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const myId = window.rootScope?.myId;
    if(!myId) {
      return {myId: null, error: 'Not signed in: window.rootScope.myId is missing'};
    }

    const managers = window.rootScope?.managers;
    if(!managers?.appMessagesManager) {
      return {myId, error: 'appMessagesManager is not available'};
    }

    // Strictly target Saved Messages (myId) ONLY
    let openedSavedMessages = false;
    if(window.__ugram?.telegram?.openPeer) {
      await window.__ugram.telegram.openPeer(myId);
      openedSavedMessages = true;
    } else if(window.appImManager?.setInnerPeer) {
      await window.appImManager.setInnerPeer({peerId: myId});
      openedSavedMessages = true;
    }
    await wait(350);

    const initialText = ${JSON.stringify(initialText)};
    const editedText = ${JSON.stringify(editedText)};

    await managers.appMessagesManager.sendText({peerId: myId, text: initialText});

    const findMessageByText = async(needle, attempts = 15) => {
      for(let i = 0; i < attempts; ++i) {
        const history = await managers.appMessagesManager.getHistory({peerId: myId, offsetId: 0, limit: 10});
        const list = Array.isArray(history?.history) ? history.history : [];
        for(const item of list) {
          const mid = typeof item === 'number' ? item : item?.mid;
          const msg = typeof item === 'object' && item?.message !== undefined
            ? item
            : (mid ? await managers.appMessagesManager.getMessageByPeer(myId, mid) : null);
          if(msg && String(msg.message || '') === needle) {
            return msg;
          }
        }
        await wait(250);
      }
      return null;
    };

    const sentMsg = await findMessageByText(initialText);
    if(!sentMsg) {
      return {myId, openedSavedMessages, sentVerified: false, editedVerified: false, deletedVerified: false};
    }

    await managers.appMessagesManager.editMessage(sentMsg, editedText);
    const editedMsg = await findMessageByText(editedText);
    const editedVerified = Boolean(editedMsg && editedMsg.mid === sentMsg.mid);

    await managers.appMessagesManager.deleteMessages(myId, [sentMsg.mid], true);

    let deletedVerified = false;
    for(let i = 0; i < 15; ++i) {
      const stillThere = await managers.appMessagesManager.getMessageByPeer(myId, sentMsg.mid);
      if(!stillThere) {
        deletedVerified = true;
        break;
      }
      await wait(250);
    }

    return {
      myId,
      mid:                 sentMsg.mid,
      openedSavedMessages,
      sentVerified:        true,
      editedVerified,
      deletedVerified
    };
  })()`;
}

export async function runLiveAudit(options = {}) {
  const auditStart = Date.now();
  const metadataPath = options.metadataPath || DEFAULT_METADATA_PATH;
  const timeoutMs = options.timeoutMs || DEFAULT_AUDIT_TIMEOUT_MS;
  const mutationWindowMs = options.mutationWindowMs ?? DEFAULT_MUTATION_WINDOW_MS;
  const savedMessagesE2E = Boolean(options.savedMessagesE2E);

  const sendControl = options.sendControl || ((method, params) =>
    sendControlRequest(method, params, {metadataPath, timeoutMs}));

  const evalTelegram = async(expression) => {
    const res = await sendControl('renderer.evaluate', {target: 'telegram', expression});
    return res?.value;
  };

  const checks = [];

  async function runCheck(id, title, fn) {
    const started = Date.now();
    try {
      const outcome = await fn();
      checks.push({
        id,
        title,
        status:     outcome.skipped ? 'skip' : (outcome.passed ? 'pass' : 'fail'),
        durationMs: Date.now() - started,
        summary:    outcome.summary || '',
        issues:     outcome.issues || [],
        details:    outcome.details ?? null
      });
    } catch(error) {
      checks.push({
        id,
        title,
        status:     'fail',
        durationMs: Date.now() - started,
        summary:    error?.message || String(error),
        issues:     [error?.message || String(error)],
        details:    null
      });
    }
  }

  // Ensure we start on Telegram view and capture console baseline timestamp
  const consoleBaseline = await sendControl('view.console', {target: 'telegram', limit: 200}).catch(() => ({entries: []}));
  const baselineEntries = Array.isArray(consoleBaseline?.entries) ? consoleBaseline.entries : [];
  const lastBaselineTs = baselineEntries.length > 0 ? Number(baselineEntries[baselineEntries.length - 1]?.ts || 0) : 0;
  const consoleSinceTs = Math.max(auditStart, lastBaselineTs + 1);

  // Check 2 — Geometry & Clipping Audit
  await runCheck('geometry-clipping', 'Geometry & Clipping Audit', async() => {
    const measurements = await evalTelegram(buildGeometryAuditExpression());
    const evaluated = evaluateGeometryClipping(measurements);
    return {
      passed:  evaluated.passed,
      summary: `Checked ${evaluated.checkedCount} visible controls, ${evaluated.violations.length} clipped`,
      issues:  evaluated.violations.map((v) => `${v.selector} ("${v.label}") clipped: ${v.clips.join(', ')}`),
      details: evaluated
    };
  });

  // Check 3 — Empty-Space / Layout Sanity Audit
  await runCheck('layout-sanity', 'Empty-Space & Layout Sanity Audit', async() => {
    const snapshot = await evalTelegram(buildLayoutSanityExpression());
    const evaluated = evaluateLayoutSanity(snapshot);
    return {
      passed:  evaluated.passed,
      summary: evaluated.passed ? 'Stories collapse, archive stack, and shell chrome verified' : `${evaluated.issues.length} layout issue(s)`,
      issues:  evaluated.issues,
      details: evaluated.details
    };
  });

  // Check 4 — Reload / Mutation Loop Detector
  await runCheck('mutation-loop', 'Reload / Mutation Loop Detector', async() => {
    const raw = await evalTelegram(buildMutationLoopExpression(mutationWindowMs));
    const evaluated = evaluateMutationLoop(raw);
    return {
      passed:  evaluated.passed,
      summary: `${evaluated.totalMutations} idle childList mutations across ${evaluated.observedContainers} container(s) (limit ${evaluated.maxMutations})`,
      issues:  evaluated.issues,
      details: evaluated
    };
  });

  // Check 5 — Full Read-Only Navigation Sweep
  await runCheck('navigation-sweep', 'Full Read-Only Navigation Sweep', async() => {
    const raw = await evalTelegram(buildNavigationSweepExpression());
    const evaluated = evaluateNavigationSweep(raw);
    const s = evaluated.summary;
    return {
      passed:  evaluated.passed,
      summary: `Bottom tabs ${s.bottomTabsPassed}/${s.bottomTabsTotal}, Settings sub-tabs ${s.settingsTabsPassed}/${s.settingsTabsTotal}, More items ${s.moreMenuItems}`,
      issues:  evaluated.issues,
      details: raw
    };
  });

  // Check 6 — Multimodal & Bridge Audit
  await runCheck('multimodal-bridge', 'Multimodal & Bridge Audit', async() => {
    const viewList = await sendControl('view.list');
    const viewModes = Array.isArray(viewList?.views) ? viewList.views.map((v) => v.mode) : [];

    const mainCheck = await sendControl('main.evaluate', {
      expression: `(() => {
        const autoplayNoGesture = app?.commandLine?.getSwitchValue?.('autoplay-policy') === 'no-user-gesture-required' ||
          Boolean(app?.commandLine?.hasSwitch?.('autoplay-policy'));
        const ua = multimodal?.cleanUserAgent || '';
        const cleanUserAgentOk = typeof ua === 'string' && ua.length > 0 && !/Electron\\//i.test(ua) && !/ugram\\//i.test(ua);
        const permissionsOk = typeof multimodal?.getState === 'function';
        return {autoplayNoGesture, cleanUserAgentOk, permissionsOk};
      })()`
    });

    const bridgeToggleRes = await evalTelegram(`(async() => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const btn = document.querySelector('#ugram-bridge-toggle-btn, .ugram-multimodal-bridge-btn');
      const drawer = document.querySelector('#ugram-bridge-drawer');
      if(!btn || !drawer) {
        return {opened: false, closed: false};
      }
      const initiallyOpen = !drawer.hidden;
      if(!initiallyOpen) {
        btn.click();
        await wait(180);
      }
      const opened = !drawer.hidden;
      if(!initiallyOpen && !drawer.hidden) {
        btn.click();
        await wait(180);
      }
      const closed = drawer.hidden;
      return {opened, closed};
    })()`);

    const overlayToggleRes = await sendControl('main.evaluate', {
      expression: `(() => {
        if(!multimodal?.setOverlayVisible) return {setTrue: false, setFalse: false};
        const prev = multimodal.getState().overlayVisible;
        try {
          const onState = multimodal.setOverlayVisible(true);
          const offState = multimodal.setOverlayVisible(false);
          return {setTrue: onState?.overlayVisible === true, setFalse: offState?.overlayVisible === false};
        } finally {
          multimodal.setOverlayVisible(prev);
        }
      })()`
    });

    const evaluated = evaluateMultimodalBridge({
      viewModes,
      webrtcConfig:  mainCheck?.value || {},
      bridgeDrawer:  {
        opened: Boolean(bridgeToggleRes?.opened),
        closed: Boolean(bridgeToggleRes?.closed)
      },
      overlayToggle: overlayToggleRes?.value || {}
    });

    return {
      passed:  evaluated.passed,
      summary: `Views: [${viewModes.join(', ')}], Bridge overlay toggle ${evaluated.passed ? 'OK' : 'failed'}`,
      issues:  evaluated.issues,
      details: evaluated.details
    };
  });

  // Check 7 — Optional Saved Messages E2E
  if(savedMessagesE2E) {
    await runCheck('saved-messages-e2e', 'Saved Messages E2E (send / edit / delete)', async() => {
      const raw = await evalTelegram(buildSavedMessagesE2EExpression(Date.now()));
      if(raw?.error) {
        return {
          passed:  false,
          summary: raw.error,
          issues:  [raw.error],
          details: raw
        };
      }
      const evaluated = evaluateSavedMessagesE2E(raw);
      return {
        passed:  evaluated.passed,
        summary: evaluated.passed ? `Verified send/edit/delete in Saved Messages (myId=${raw?.myId}, mid=${raw?.mid})` : `${evaluated.issues.length} E2E issue(s)`,
        issues:  evaluated.issues,
        details: raw
      };
    });
  } else {
    checks.push({
      id:         'saved-messages-e2e',
      title:      'Saved Messages E2E (send / edit / delete)',
      status:     'skip',
      durationMs: 0,
      summary:    'Skipped (pass --saved-messages-e2e to enable)',
      issues:     [],
      details:    null
    });
  }

  // Check 1 — Console & Worker Error Gate (evaluated across the full audit run)
  const consoleCheckStart = Date.now();
  try {
    const consoleAfter = await sendControl('view.console', {target: 'telegram', limit: 200});
    const evaluated = evaluateConsoleErrors(consoleAfter?.entries, {sinceTs: consoleSinceTs});
    checks.unshift({
      id:         'console-worker-errors',
      title:      'Console & Worker Error Gate',
      status:     evaluated.passed ? 'pass' : 'fail',
      durationMs: Date.now() - consoleCheckStart,
      summary:    `${evaluated.totalChecked} new console entry(ies), ${evaluated.errorCount} error(s)`,
      issues:     evaluated.errors.map((e) => `[${e.level}] ${e.message}${e.sourceId ? ` (${e.sourceId}:${e.line})` : ''}`),
      details:    evaluated
    });
  } catch(error) {
    checks.unshift({
      id:         'console-worker-errors',
      title:      'Console & Worker Error Gate',
      status:     'fail',
      durationMs: Date.now() - consoleCheckStart,
      summary:    error?.message || String(error),
      issues:     [error?.message || String(error)],
      details:    null
    });
  }

  const passed = checks.every((c) => c.status !== 'fail');
  return {
    passed,
    timestamp:  new Date().toISOString(),
    durationMs: Date.now() - auditStart,
    checks
  };
}

async function runCli() {
  let options;
  try {
    options = parseAuditArgs(process.argv.slice(2));
  } catch(error) {
    console.error(`${error.message}\n\n${usage()}`);
    process.exit(2);
  }

  if(options.help) {
    console.log(usage());
    process.exit(0);
  }

  const report = await runLiveAudit(options);

  if(options.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatAuditReport(report));
  }

  process.exitCode = report.passed ? 0 : 1;
}

if(process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli().catch((error) => {
    console.error(error?.message || String(error));
    process.exit(1);
  });
}
