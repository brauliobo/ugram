/**
 * Automated live UI size proportions audit for Ugram Desktop (`--dev-control`).
 * Supports both local dev-control (`--metadata <path>`) and remote live hosts (`--ssh <host>`).
 * Strictly read-only: inspects rendered geometry and opens/closes Settings overview cleanly
 * without sending/editing/deleting messages or mutating user state.
 */

import {execFileSync} from 'node:child_process';
import {
  DEFAULT_METADATA_PATH,
  isMainModule,
  readFlagValue,
  sendControlRequest
} from './lib/electronControlClient.mjs';

export const PROPORTION_BOUNDS = Object.freeze({
  bubbles: {
    reactionPillHeight: [24, 28],
    reactionPillToLineHeightRatio: [0.9, 1.6],
    reactionEmojiSize: [16, 20],
    reactionCounterToMessageFontRatio: [0.7, 1.0],
    reactionAvatarSize: [16, 22],
    messageAvatar: [30, 36],
    timestampToMessageFontRatio: [0.7, 0.95],
    senderNameToMessageFontRatio: [0.85, 1.15],
    commentsFooterHeight: [36, 42],
    commentsFooterIconSize: [16, 24],
    replyLineHeightRatio: [1.1, 1.65],
    replySingleHeight: [30, 54],
    serviceMsgHeight: [20, 30],
    serviceMsgLineHeightRatio: [1.1, 1.65],
    sendingStatusToMessageFontRatio: [0.95, 1.45],
    documentIconSize: [44, 56],
    audioToggleSize: [36, 54],
    videoPlaySize: [36, 56],
    besideButtonSize: [30, 42]
  },
  chatlist: {
    rowHeight: [60, 64],
    avatarSize: [44, 48],
    titleFontSize: [12.5, 15.5],
    subtitleFontSize: [11.5, 14.5],
    badgeSize: [15, 24],
    badgeToRowHeightRatio: [0.22, 0.38]
  },
  topbar: {
    height: [48, 56],
    avatarSize: [36, 44],
    buttonSize: [32, 40],
    pinnedHeight: [40, 52],
    pinnedLineHeightRatio: [1.1, 1.65]
  },
  input: {
    containerHeight: [44, 56],
    fontSize: [12.5, 15.5],
    buttonSize: [32, 42]
  },
  sidebars: {
    folderRailWidth: [64, 80],
    folderItemHeight: [48, 64],
    folderIconSize: [22, 34],
    folderLabelFontSize: [9.5, 13],
    folderBadgeSize: [14, 22],
    leftHeaderHeight: [48, 56],
    searchHeight: [32, 42],
    settingsRowHeight: [38, 52],
    settingsRowIconSize: [18, 26],
    settingsRowFontSize: [12.5, 15.5],
    settingsBottomBarHeight: [44, 56]
  },
  shell: {
    barHeight: [36, 40],
    tabPillHeight: [22, 30],
    tabPillFontSize: [10.5, 13.5],
    badgeHeight: [14, 20],
    accountBtnHeight: [22, 30],
    windowControlHeight: [32, 42]
  }
});

const TELEGRAM_PROBE_EXPRESSION = `(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const round = (v) => Math.round((parseFloat(v) || 0) * 100) / 100;

  function isLayoutVisible(el, allowWarmParked = false) {
    if(!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if(r.width <= 1 || r.height <= 1) return false;
    const inWarmParked = allowWarmParked && !!el.closest('.is-warm-parked');
    let cur = el;
    while(cur && cur.nodeType === 1) {
      const cs = getComputedStyle(cur);
      if(cs.display === 'none') return false;
      if(!inWarmParked && cs.visibility === 'hidden') return false;
      if(!(inWarmParked && cur.classList.contains('is-warm-parked')) && Number(cs.opacity) < 0.05) {
        return false;
      }
      cur = cur.parentElement;
    }
    return true;
  }

  function queryVisible(sel, root = document, allowWarmParked = false) {
    return Array.from(root.querySelectorAll(sel)).filter((el) => isLayoutVisible(el, allowWarmParked));
  }

  function measureList(els) {
    if(!els.length) return null;
    const rows = els.map((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        w: round(r.width),
        h: round(r.height),
        fs: round(cs.fontSize),
        lh: round(cs.lineHeight)
      };
    });
    const avg = (k) => round(rows.reduce((sum, item) => sum + item[k], 0) / rows.length);
    const min = (k) => round(Math.min(...rows.map((item) => item[k])));
    const max = (k) => round(Math.max(...rows.map((item) => item[k])));
    return {
      count: rows.length,
      w: {min: min('w'), avg: avg('w'), max: max('w')},
      h: {min: min('h'), avg: avg('h'), max: max('h')},
      fs: {min: min('fs'), avg: avg('fs'), max: max('fs')},
      lh: {min: min('lh'), avg: avg('lh'), max: max('lh')}
    };
  }

  function measureSingle(el, allowWarmParked = false) {
    if(!el || !isLayoutVisible(el, allowWarmParked)) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      w: round(r.width),
      h: round(r.height),
      fs: round(cs.fontSize),
      lh: round(cs.lineHeight)
    };
  }

  const rootFontSize = round(getComputedStyle(document.documentElement).fontSize);
  const scale = rootFontSize > 0 ? round(rootFontSize / 16) : 1;
  const activeChat = document.querySelector('#column-center .chat.active') ||
    document.querySelector('#column-center .chat');

  // Measure bubbles across active + warm-parked chats (strictly read-only, no chat switching)
  const bubblesRoot = document.querySelector('#column-center') || document;
  const bubbles = {
    message: measureList(queryVisible('.chat .bubble .message', bubblesRoot, true)),
    time: measureList(queryVisible('.chat .bubble .time-inner', bubblesRoot, true)),
    sendingStatus: measureList(queryVisible('.chat .bubble .time-sending-status', bubblesRoot, true)),
    senderName: measureList(queryVisible('.chat .bubble .name', bubblesRoot, true)),
    reactionBlock: measureList(queryVisible('.chat .bubble .reaction-block', bubblesRoot, true)),
    reactionTag: measureList(queryVisible('.chat .bubble .reaction-tag', bubblesRoot, true)),
    reactionSticker: measureList(queryVisible('.chat .bubble .reaction-block .reaction-sticker', bubblesRoot, true)),
    reactionCounter: measureList(queryVisible('.chat .bubble .reaction-block .reaction-counter', bubblesRoot, true)),
    reactionAvatar: measureList(queryVisible('.chat .bubble .reaction-block .stacked-avatars avatar-element', bubblesRoot, true)),
    messageAvatar: measureList(queryVisible('.chat .bubbles-group-avatar', bubblesRoot, true)),
    repliesFooter: measureList(queryVisible('.chat .bubble .replies-footer', bubblesRoot, true)),
    repliesFooterIcon: measureList(queryVisible('.chat .bubble .replies-footer-icon', bubblesRoot, true)),
    repliesFooterText: measureList(queryVisible('.chat .bubble .replies-footer-text', bubblesRoot, true)),
    reply: measureList(queryVisible('.chat .bubble .reply', bubblesRoot, true)),
    replyTitle: measureList(queryVisible('.chat .bubble .reply .reply-title', bubblesRoot, true)),
    replySubtitle: measureList(queryVisible('.chat .bubble .reply .reply-subtitle', bubblesRoot, true)),
    serviceMsg: measureList(queryVisible('.chat .bubble.service .service-msg', bubblesRoot, true)),
    document: measureList(queryVisible('.chat .bubble .document', bubblesRoot, true)),
    documentIco: measureList(queryVisible('.chat .bubble .document-ico', bubblesRoot, true)),
    audioToggle: measureList(queryVisible('.chat .bubble .audio-toggle', bubblesRoot, true)),
    videoPlay: measureList(queryVisible('.chat .bubble .btn-circle.video-play', bubblesRoot, true)),
    besideButton: measureList(queryVisible('.chat .bubble .bubble-beside-button', bubblesRoot, true))
  };

  const chatlistRoot = document.querySelector('#folders-container > .active .chatlist') || document;
  const chatlist = {
    row: measureList(queryVisible(':scope > .row, .chatlist > .row', chatlistRoot)),
    avatar: measureList(queryVisible('.dialog-avatar', chatlistRoot)),
    title: measureList(queryVisible('.row .user-title', chatlistRoot)),
    subtitle: measureList(queryVisible('.row .dialog-subtitle-span', chatlistRoot)),
    unreadBadge: measureList(queryVisible('.row .dialog-subtitle-badge-unread', chatlistRoot)),
    mentionBadge: measureList(queryVisible('.row .dialog-subtitle-badge-mention', chatlistRoot)),
    reactionBadge: measureList(queryVisible('.row .dialog-subtitle-badge-reaction', chatlistRoot)),
    pinnedBadge: measureList(queryVisible('.row .dialog-subtitle-badge-pinned', chatlistRoot))
  };

  const topbarEl = activeChat?.querySelector('.topbar') || document.querySelector('#column-center .chat .topbar');
  const pinnedEl = activeChat?.querySelector('.pinned-message') ||
    document.querySelector('#column-center .chat .pinned-message');
  const topbar = {
    bar: measureSingle(topbarEl, true),
    avatar: measureSingle(topbarEl?.querySelector('.avatar'), true),
    title: measureSingle(topbarEl?.querySelector('.user-title'), true),
    subtitle: measureSingle(topbarEl?.querySelector('.info'), true),
    buttons: measureList(topbarEl ? queryVisible('.btn-icon', topbarEl, true) : []),
    pinnedBar: measureSingle(pinnedEl, true),
    pinnedTitle: measureSingle(pinnedEl?.querySelector('.pinned-message-title'), true),
    pinnedSubtitle: measureSingle(pinnedEl?.querySelector('.pinned-message-subtitle'), true)
  };

  const inputEl = activeChat?.querySelector('.chat-input-main') ||
    document.querySelector('#column-center .chat .chat-input-main');
  const input = {
    container: measureSingle(inputEl, true),
    field: measureSingle(inputEl?.querySelector('.input-message-input'), true),
    buttons: measureList(inputEl ? queryVisible('.btn-icon', inputEl, true) : []),
    sendBtn: measureSingle(inputEl?.querySelector('.btn-send'), true)
  };

  const folders = {
    rail: measureSingle(document.querySelector('.folders-sidebar')),
    items: measureList(queryVisible('.folders-sidebar__folder-item')),
    icons: measureList(queryVisible('.folders-sidebar__folder-item-icon')),
    labels: measureList(queryVisible('.folders-sidebar__folder-item-name')),
    badges: measureList(queryVisible('.folders-sidebar__folder-item-badge'))
  };

  const leftHeader = {
    header: measureSingle(document.querySelector('#column-left .sidebar-header')),
    search: measureSingle(document.querySelector('#column-left .input-search')),
    buttons: measureList(queryVisible('#column-left .sidebar-header > .btn-icon'))
  };

  // Read-only settings overview inspection (open & immediately return to Chats)
  let settings = null;
  const bottomSettingsBtn = Array.from(document.querySelectorAll('.ugram-sidebar-bottom-bar__button'))
    .find((el) => /Settings|Configura/i.test(el.getAttribute('aria-label') || ''));
  const bottomChatsBtn = Array.from(document.querySelectorAll('.ugram-sidebar-bottom-bar__button'))
    .find((el) => /Chats|Conversas/i.test(el.getAttribute('aria-label') || ''));
  if(bottomSettingsBtn && isLayoutVisible(bottomSettingsBtn)) {
    bottomSettingsBtn.click();
    await wait(450);
    settings = {
      rows: measureList(queryVisible('#column-left [data-testid^="settings-row-"], #column-left .settings-overview-row')),
      rowIcons: measureList(queryVisible('#column-left [data-testid^="settings-row-"] .tgico, #column-left [data-testid^="settings-row-"] .row-icon')),
      rowTitles: measureList(queryVisible('#column-left [data-testid^="settings-row-"] .row-title, #column-left .settings-overview-row__title')),
      profileName: measureSingle(document.querySelector('#column-left .settings-profile-name')),
      sectionNames: measureList(queryVisible('#column-left .sidebar-left-section-name, #column-left .settings-overview-section-title')),
      bottomBar: measureSingle(document.querySelector('.ugram-sidebar-bottom-bar')),
      bottomBarBtns: measureList(queryVisible('.ugram-sidebar-bottom-bar__button'))
    };
    if(bottomChatsBtn) {
      bottomChatsBtn.click();
      await wait(250);
    }
  }

  return {
    rootFontSize,
    scale,
    viewport: {width: window.innerWidth, height: window.innerHeight},
    bubbles,
    chatlist,
    topbar,
    input,
    folders,
    leftHeader,
    settings
  };
})()`;

const SHELL_PROBE_EXPRESSION = `(() => {
  const round = (v) => Math.round((parseFloat(v) || 0) * 100) / 100;
  function visible(sel) {
    return Array.from(document.querySelectorAll(sel)).filter((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 1 && r.height > 1 && cs.display !== 'none' && cs.visibility !== 'hidden';
    });
  }
  function measureSingle(el) {
    if(!el) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {w: round(r.width), h: round(r.height), fs: round(cs.fontSize), lh: round(cs.lineHeight)};
  }
  function measureList(els) {
    if(!els.length) return null;
    const rows = els.map(measureSingle);
    const avg = (k) => round(rows.reduce((sum, item) => sum + item[k], 0) / rows.length);
    const min = (k) => round(Math.min(...rows.map((item) => item[k])));
    const max = (k) => round(Math.max(...rows.map((item) => item[k])));
    return {
      count: rows.length,
      w: {min: min('w'), avg: avg('w'), max: max('w')},
      h: {min: min('h'), avg: avg('h'), max: max('h')},
      fs: {min: min('fs'), avg: avg('fs'), max: max('fs')},
      lh: {min: min('lh'), avg: avg('lh'), max: max('lh')}
    };
  }
  const bar = document.querySelector('.ugram-shell-bar, .ugram-multimodal-bar, header') || document.body.firstElementChild;
  return {
    bar: measureSingle(bar),
    tabs: measureList(visible('.ugram-multimodal-tab')),
    badges: measureList(visible('[class*="badge"]')),
    accountBtn: measureSingle(document.querySelector('.ugram-multimodal-account-btn')),
    bridgeBtn: measureSingle(document.querySelector('.ugram-multimodal-bridge-btn')),
    windowControls: measureList(visible('.ugram-window-controls__control'))
  };
})()`;

function round2(value) {
  return Math.round(value * 100) / 100;
}

function checkRange(findings, section, metric, actual, [min, max], unit = 'px', note = '') {
  if(actual === null || actual === undefined || Number.isNaN(actual)) {
    return;
  }
  if(actual < min || actual > max) {
    const direction = actual > max ? 'too-large' : 'too-small';
    findings.push({
      section,
      metric,
      direction,
      actual: round2(actual),
      expected: [min, max],
      unit,
      ...(note ? {note} : {})
    });
  }
}

export function evaluateProportions(telegram, shell) {
  const findings = [];
  const scale = telegram?.scale && telegram.scale > 0 ? telegram.scale : 1;
  const norm = (v) => (v === null || v === undefined ? null : round2(v / scale));
  const B = PROPORTION_BOUNDS;

  // 1. Message bubbles
  const b = telegram?.bubbles || {};
  const msgFs = b.message?.fs?.avg ?? null;
  const msgLh = b.message?.lh?.avg ?? null;

  if(b.reactionBlock) {
    checkRange(findings, 'bubbles', 'reactionPillHeight (raw)', b.reactionBlock.h.avg, B.bubbles.reactionPillHeight);
    checkRange(findings, 'bubbles', 'reactionPillHeight (100% norm)', norm(b.reactionBlock.h.avg), B.bubbles.reactionPillHeight);
    if(msgLh) {
      checkRange(
        findings,
        'bubbles',
        'reactionPillToLineHeightRatio',
        b.reactionBlock.h.avg / msgLh,
        B.bubbles.reactionPillToLineHeightRatio,
        'x'
      );
    }
  }
  if(b.reactionTag) {
    checkRange(findings, 'bubbles', 'reactionTagHeight (100% norm)', norm(b.reactionTag.h.avg), B.bubbles.reactionPillHeight);
  }
  if(b.reactionSticker) {
    checkRange(findings, 'bubbles', 'reactionEmojiSize (100% norm)', norm(b.reactionSticker.h.avg), B.bubbles.reactionEmojiSize);
  }
  if(b.reactionCounter && msgFs) {
    checkRange(
      findings,
      'bubbles',
      'reactionCounterToMessageFontRatio',
      b.reactionCounter.fs.avg / msgFs,
      B.bubbles.reactionCounterToMessageFontRatio,
      'x',
      `counter=${b.reactionCounter.fs.avg}px vs msg=${msgFs}px`
    );
  }
  if(b.reactionAvatar) {
    checkRange(findings, 'bubbles', 'reactionAvatarSize (100% norm)', norm(b.reactionAvatar.h.avg), B.bubbles.reactionAvatarSize);
  }
  if(b.messageAvatar) {
    checkRange(findings, 'bubbles', 'messageAvatar (100% norm)', norm(b.messageAvatar.h.avg), B.bubbles.messageAvatar);
  }
  if(b.time && msgFs) {
    checkRange(findings, 'bubbles', 'timestampToMessageFontRatio', b.time.fs.avg / msgFs, B.bubbles.timestampToMessageFontRatio, 'x');
  }
  if(b.senderName && msgFs) {
    checkRange(findings, 'bubbles', 'senderNameToMessageFontRatio', b.senderName.fs.avg / msgFs, B.bubbles.senderNameToMessageFontRatio, 'x');
  }
  if(b.sendingStatus && msgFs) {
    checkRange(
      findings,
      'bubbles',
      'sendingStatusToMessageFontRatio',
      b.sendingStatus.fs.avg / msgFs,
      B.bubbles.sendingStatusToMessageFontRatio,
      'x',
      `status=${b.sendingStatus.fs.avg}px vs msg=${msgFs}px`
    );
  }
  if(b.repliesFooter) {
    checkRange(findings, 'bubbles', 'commentsFooterHeight (100% norm)', norm(b.repliesFooter.h.avg), B.bubbles.commentsFooterHeight);
  }
  if(b.repliesFooterIcon) {
    checkRange(findings, 'bubbles', 'commentsFooterIconSize (100% norm)', norm(b.repliesFooterIcon.h.avg), B.bubbles.commentsFooterIconSize);
  }
  if(b.reply) {
    checkRange(findings, 'bubbles', 'replySingleHeight (100% norm)', norm(b.reply.h.min), B.bubbles.replySingleHeight);
  }
  if(b.replyTitle && b.replyTitle.fs.avg > 0) {
    checkRange(
      findings,
      'bubbles',
      'replyLineHeightRatio',
      b.replyTitle.lh.avg / b.replyTitle.fs.avg,
      B.bubbles.replyLineHeightRatio,
      'x',
      `lh=${b.replyTitle.lh.avg}px vs fs=${b.replyTitle.fs.avg}px`
    );
  }
  if(b.serviceMsg) {
    checkRange(findings, 'bubbles', 'serviceMsgHeight (100% norm)', norm(b.serviceMsg.h.avg), B.bubbles.serviceMsgHeight);
    if(b.serviceMsg.fs.avg > 0) {
      checkRange(
        findings,
        'bubbles',
        'serviceMsgLineHeightRatio',
        b.serviceMsg.lh.avg / b.serviceMsg.fs.avg,
        B.bubbles.serviceMsgLineHeightRatio,
        'x',
        `lh=${b.serviceMsg.lh.avg}px vs fs=${b.serviceMsg.fs.avg}px`
      );
    }
  }
  if(b.documentIco) {
    checkRange(findings, 'bubbles', 'documentIconSize (100% norm)', norm(b.documentIco.h.avg), B.bubbles.documentIconSize);
  }
  if(b.audioToggle) {
    checkRange(findings, 'bubbles', 'audioToggleSize (100% norm)', norm(b.audioToggle.h.avg), B.bubbles.audioToggleSize);
  }
  if(b.videoPlay) {
    checkRange(findings, 'bubbles', 'videoPlaySize (100% norm)', norm(b.videoPlay.h.avg), B.bubbles.videoPlaySize);
  }
  if(b.besideButton) {
    checkRange(findings, 'bubbles', 'besideButtonSize (100% norm)', norm(b.besideButton.h.avg), B.bubbles.besideButtonSize);
  }

  // 2. Chat list rows
  const c = telegram?.chatlist || {};
  if(c.row) {
    checkRange(findings, 'chatlist', 'rowHeight', c.row.h.avg, B.chatlist.rowHeight);
  }
  if(c.avatar) {
    checkRange(findings, 'chatlist', 'avatarSize', c.avatar.h.avg, B.chatlist.avatarSize);
  }
  if(c.title) {
    checkRange(findings, 'chatlist', 'titleFontSize (100% norm)', norm(c.title.fs.avg), B.chatlist.titleFontSize);
  }
  if(c.subtitle) {
    checkRange(findings, 'chatlist', 'subtitleFontSize (100% norm)', norm(c.subtitle.fs.avg), B.chatlist.subtitleFontSize);
  }
  for(const badgeKey of ['unreadBadge', 'mentionBadge', 'reactionBadge', 'pinnedBadge']) {
    const badge = c[badgeKey];
    if(!badge) continue;
    checkRange(findings, 'chatlist', `${badgeKey}Height (100% norm)`, norm(badge.h.avg), B.chatlist.badgeSize);
    if(c.row?.h?.avg) {
      checkRange(
        findings,
        'chatlist',
        `${badgeKey}ToRowHeightRatio`,
        badge.h.avg / c.row.h.avg,
        B.chatlist.badgeToRowHeightRatio,
        'x'
      );
    }
  }

  // 3. Topbar & Chat input
  const t = telegram?.topbar || {};
  if(t.bar) {
    checkRange(findings, 'topbar', 'height', t.bar.h, B.topbar.height);
  }
  if(t.avatar) {
    checkRange(findings, 'topbar', 'avatarSize', t.avatar.h, B.topbar.avatarSize);
  }
  if(t.buttons) {
    checkRange(findings, 'topbar', 'buttonSize (100% norm)', norm(t.buttons.h.avg), B.topbar.buttonSize);
  }
  if(t.pinnedBar) {
    checkRange(findings, 'topbar', 'pinnedHeight (100% norm)', norm(t.pinnedBar.h), B.topbar.pinnedHeight);
  }
  if(t.pinnedTitle && t.pinnedTitle.fs > 0) {
    checkRange(
      findings,
      'topbar',
      'pinnedTitleLineHeightRatio',
      t.pinnedTitle.lh / t.pinnedTitle.fs,
      B.topbar.pinnedLineHeightRatio,
      'x',
      `lh=${t.pinnedTitle.lh}px vs fs=${t.pinnedTitle.fs}px`
    );
  }

  const inp = telegram?.input || {};
  if(inp.container) {
    checkRange(findings, 'input', 'containerHeight', inp.container.h, B.input.containerHeight);
  }
  if(inp.field) {
    checkRange(findings, 'input', 'fontSize (100% norm)', norm(inp.field.fs), B.input.fontSize);
  }
  if(inp.buttons) {
    checkRange(findings, 'input', 'buttonSize (100% norm)', norm(inp.buttons.h.avg), B.input.buttonSize);
  }

  // 4. Sidebars & Folders
  const f = telegram?.folders || {};
  if(f.rail) {
    checkRange(findings, 'sidebars', 'folderRailWidth', f.rail.w, B.sidebars.folderRailWidth);
  }
  if(f.items) {
    checkRange(findings, 'sidebars', 'folderItemHeight (100% norm)', norm(f.items.h.avg), B.sidebars.folderItemHeight);
  }
  if(f.icons) {
    checkRange(findings, 'sidebars', 'folderIconSize (100% norm)', norm(f.icons.h.avg), B.sidebars.folderIconSize);
  }
  if(f.labels) {
    checkRange(findings, 'sidebars', 'folderLabelFontSize (100% norm)', norm(f.labels.fs.avg), B.sidebars.folderLabelFontSize);
  }
  if(f.badges) {
    checkRange(findings, 'sidebars', 'folderBadgeSize (100% norm)', norm(f.badges.h.avg), B.sidebars.folderBadgeSize);
  }
  const lh = telegram?.leftHeader || {};
  if(lh.header) {
    checkRange(findings, 'sidebars', 'leftHeaderHeight', lh.header.h, B.sidebars.leftHeaderHeight);
  }
  if(lh.search) {
    checkRange(findings, 'sidebars', 'searchHeight', lh.search.h, B.sidebars.searchHeight);
  }
  const s = telegram?.settings || {};
  if(s.rows) {
    checkRange(findings, 'sidebars', 'settingsRowHeight (100% norm)', norm(s.rows.h.avg), B.sidebars.settingsRowHeight);
  }
  if(s.rowIcons) {
    checkRange(findings, 'sidebars', 'settingsRowIconSize (100% norm)', norm(s.rowIcons.h.avg), B.sidebars.settingsRowIconSize);
  }
  if(s.rowTitles) {
    checkRange(findings, 'sidebars', 'settingsRowFontSize (100% norm)', norm(s.rowTitles.fs.avg), B.sidebars.settingsRowFontSize);
  }
  if(s.bottomBar) {
    checkRange(findings, 'sidebars', 'settingsBottomBarHeight', s.bottomBar.h, B.sidebars.settingsBottomBarHeight);
  }

  // 5. ShellBar
  if(shell && !shell.skipped) {
    if(shell.bar) {
      checkRange(findings, 'shell', 'barHeight', shell.bar.h, B.shell.barHeight);
    }
    if(shell.tabs) {
      checkRange(findings, 'shell', 'tabPillHeight', shell.tabs.h.avg, B.shell.tabPillHeight);
      checkRange(findings, 'shell', 'tabPillFontSize', shell.tabs.fs.avg, B.shell.tabPillFontSize);
    }
    if(shell.badges) {
      checkRange(findings, 'shell', 'badgeHeight', shell.badges.h.avg, B.shell.badgeHeight);
    }
    if(shell.accountBtn) {
      checkRange(findings, 'shell', 'accountBtnHeight', shell.accountBtn.h, B.shell.accountBtnHeight);
    }
    if(shell.windowControls) {
      checkRange(findings, 'shell', 'windowControlHeight', shell.windowControls.h.avg, B.shell.windowControlHeight);
    }
  }

  return findings;
}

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
  return res?.value || null;
}

export async function runProportionsAudit(options = {}) {
  const telegram = await evaluateTarget('telegram', TELEGRAM_PROBE_EXPRESSION, options);
  let shell = {skipped: true};
  try {
    shell = await evaluateTarget('shell', SHELL_PROBE_EXPRESSION, options);
  } catch(_error) {
    shell = {skipped: true};
  }
  const findings = evaluateProportions(telegram, shell);
  return {
    rootFontSize: telegram?.rootFontSize ?? null,
    scale: telegram?.scale ?? 1,
    viewport: telegram?.viewport ?? null,
    findingCount: findings.length,
    findings,
    measurements: {
      telegram,
      shell
    }
  };
}

if(isMainModule(import.meta.url)) {
  let metadataPath = DEFAULT_METADATA_PATH;
  let sshHost = '';
  let summaryOnly = false;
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
      continue;
    }
    if(process.argv[i] === '--summary') {
      summaryOnly = true;
    }
  }
  const report = await runProportionsAudit({metadataPath, sshHost});
  const output = summaryOnly ? {
    rootFontSize: report.rootFontSize,
    scale: report.scale,
    viewport: report.viewport,
    findingCount: report.findingCount,
    findings: report.findings
  } : report;
  console.log(JSON.stringify(output, null, 2));
  process.exit(report.findingCount === 0 ? 0 : 1);
}
