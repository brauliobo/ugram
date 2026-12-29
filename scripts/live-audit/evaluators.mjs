import {MULTIMODAL_MODES} from '../lib/electronControlClient.mjs';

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
