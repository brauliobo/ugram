import rootScope from '@lib/rootScope';
import {appSettingsSource} from '@stores/appSettings';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import {patchThemeHint} from '@helpers/themeHint';
import {buildColdShellCriticalCss, readResolvedColdTheme} from '@/ugram/coldStartStyles';

export const COLD_SNAPSHOT_STORAGE_PREFIX = 'ugram_cold_snapshot_v2_acc';
export const COLD_SNAPSHOT_STORAGE_KEY = `${COLD_SNAPSHOT_STORAGE_PREFIX}1`;
const LEGACY_STORAGE_KEY = 'ugram_cold_snapshot_v1';
const SNAPSHOT_VERSION = 2;
const MAX_SNAPSHOT_ROWS = 20;
const SAVE_DEBOUNCE_MS = 1200;
const AVATAR_SETTLE_RESAVE_MS = 2800;

const BURGER_SVG = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>';
const SEARCH_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.65" y2="16.65"/></svg>';
const PIN_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M16 3l5 5-2 2-2-1-4 4 1 4-2 2-4-4-5 5-1-1 5-5-4-4 2-2 4 1 4-4-1-2 2-2z"/></svg>';
const BOOKMARK_SVG = '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18l-6-4-6 4V4z"/></svg>';
const COMPOSE_SVG = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
const LOGO_SVG = '<svg width="26" height="26" viewBox="0 0 512 512"><rect x="24" y="24" width="464" height="464" rx="112" fill="#090D16"/><rect x="116" y="116" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="116" y="174" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="116" y="232" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="116" y="290" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="174" y="348" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="232" y="348" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="290" y="348" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="348" y="174" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="348" y="232" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="348" y="290" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="348" y="116" width="48" height="48" rx="12" fill="#10B981"/></svg>';

let saveTimer = 0;
let avatarResaveTimer = 0;
let listenersInstalled = false;
let onBeforeDismissCallback = null;

export function setColdStartDismissHook(fn) {
  onBeforeDismissCallback = typeof fn === 'function' ? fn : null;
}

export function getColdSnapshotStorageKey(accountNumber = getCurrentAccount()) {
  const n = Number(accountNumber);
  const safe = Number.isFinite(n) && n >= 1 && n <= 4 ? Math.trunc(n) : 1;
  return `${COLD_SNAPSHOT_STORAGE_PREFIX}${safe}`;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll('\'', '&#39;');
}

function stripIconFontGlyphs(text) {
  // Strip private-use tgico glyphs so static HTML never renders broken tofu boxes
  // before the icon webfont loads.
  return String(text ?? '')
    .replace(/[\uE000-\uF8FF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getSafeAvatarColor(avatarEl) {
  if(!avatarEl) {
    return '';
  }
  const colorAttr = avatarEl.getAttribute('data-color');
  return colorAttr && /^[a-z0-9_-]+$/i.test(colorAttr) ? colorAttr : '';
}

function captureSafeAvatarThumbDataUrl(avatarEl) {
  if(!avatarEl || typeof document === 'undefined') {
    return '';
  }
  const img = avatarEl.querySelector('img.avatar-photo');
  if(!img || !img.complete || !img.naturalWidth || !img.naturalHeight) {
    return '';
  }
  try {
    const canvas = document.createElement('canvas');
    const size = 48;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if(!ctx) {
      return '';
    }
    ctx.drawImage(img, 0, 0, size, size);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.62);
    return dataUrl && dataUrl.startsWith('data:image/') && dataUrl.length < 8192 ? dataUrl : '';
  } catch(_err) {
    return '';
  }
}

function getSafeAvatarInitials(avatarEl, title) {
  const abbr = stripIconFontGlyphs(avatarEl?.textContent || '').slice(0, 2);
  if(abbr) {
    return abbr;
  }
  const cleanTitle = stripIconFontGlyphs(title);
  return cleanTitle ? Array.from(cleanTitle)[0].toUpperCase() : '';
}

function extractFolderLabelWithoutBadge(folderEl) {
  const span = folderEl.querySelector('.menu-horizontal-div-item-span');
  if(!span) {
    return stripIconFontGlyphs(folderEl.textContent || '');
  }
  let text = '';
  for(const node of Array.from(span.childNodes)) {
    if(node.nodeType === 3) {
      text += node.nodeValue || '';
    } else if(node.nodeType === 1 && !node.classList?.contains('badge')) {
      text += node.textContent || '';
    }
  }
  return stripIconFontGlyphs(text);
}

function isPasscodeEnabled() {
  try {
    return Boolean(appSettingsSource.get()?.passcode?.enabled);
  } catch(_err) {
    return false;
  }
}

function syncNativeColdStartCache(accountNumber, css, shellHtml) {
  try {
    const bridge = typeof window !== 'undefined' ? window.__ugramAndroidBridge : null;
    if(!bridge) {
      return;
    }
    if(css && shellHtml && typeof bridge.saveColdStartHtml === 'function') {
      bridge.saveColdStartHtml(accountNumber, css, shellHtml);
    } else if(!shellHtml && typeof bridge.clearColdStartHtml === 'function') {
      bridge.clearColdStartHtml(accountNumber);
    }
  } catch(_err) {}
}

export function clearColdStartSnapshot(
  storage = typeof localStorage !== 'undefined' ? localStorage : null,
  accountNumber = getCurrentAccount()
) {
  try {
    storage?.removeItem(getColdSnapshotStorageKey(accountNumber));
    storage?.removeItem(LEGACY_STORAGE_KEY);
  } catch(_err) {}
  syncNativeColdStartCache(accountNumber, '', '');
}

export function syncPasscodeThemeHint(enabled) {
  try {
    patchThemeHint({passcodeEnabled: Boolean(enabled)});
    if(enabled) {
      for(let acc = 1; acc <= 4; acc++) {
        clearColdStartSnapshot(undefined, acc);
      }
    }
  } catch(_err) {}
}

export function extractChatlistSnapshotData(root = typeof document !== 'undefined' ? document : null, maxRows = MAX_SNAPSHOT_ROWS) {
  if(!root) {
    return null;
  }
  const chatlistContainer = root.getElementById?.('chatlist-container');
  if(!chatlistContainer) {
    return null;
  }
  const activeTab = chatlistContainer.querySelector('.folders-scrollable.active') || chatlistContainer;
  const rowEls = Array.from(activeTab.querySelectorAll('.chatlist-chat'));
  if(!rowEls.length) {
    return null;
  }

  const sortedRows = rowEls
    .map((el) => ({el, top: Number.parseFloat(el.style?.top) || 0}))
    .sort((a, b) => a.top - b.top)
    .slice(0, maxRows);

  const folderEls = Array.from(chatlistContainer.querySelectorAll('#folders-tabs .menu-horizontal-div-item'));
  const folders = [];
  if(folderEls.length > 1) {
    for(const el of folderEls.slice(0, 12)) {
      const label = extractFolderLabelWithoutBadge(el);
      if(!label) {
        continue;
      }
      const badgeEl = el.querySelector('.badge');
      const rawBadge = badgeEl ? stripIconFontGlyphs(badgeEl.textContent || '') : '';
      const unread = rawBadge && rawBadge !== '0' ? rawBadge : '';
      const isMuted = Boolean(badgeEl?.classList?.contains('badge-gray'));
      const filterIdAttr = el.dataset?.filterId;
      folders.push({
        id: filterIdAttr !== undefined ? Number(filterIdAttr) : folders.length,
        label,
        unread,
        isMuted,
        isActive: el.classList.contains('active')
      });
    }
  }

  const rows = [];
  for(const {el} of sortedRows) {
    const peerId = el.dataset?.peerId || '';
    const isArchive = !peerId && el.classList.contains('chatlist-chat');
    const titleEl = el.querySelector('.dialog-title .peer-title') || el.querySelector('.row-title');
    const title = stripIconFontGlyphs(titleEl?.textContent || '');
    if(!title) {
      continue;
    }
    const subtitleEl = el.querySelector('.dialog-subtitle .row-subtitle') || el.querySelector('.row-subtitle');
    const subtitle = stripIconFontGlyphs(subtitleEl?.textContent || '');
    const time = stripIconFontGlyphs(el.querySelector('.message-time')?.textContent || '');
    const unreadEl = el.querySelector('.dialog-subtitle-badge-unread');
    const rawUnread = unreadEl && !unreadEl.classList.contains('is-badge-empty') ?
      stripIconFontGlyphs(unreadEl.textContent || '') :
      '';
    const unread = rawUnread && rawUnread !== '0' ? rawUnread : '';
    const isMuted = el.classList.contains('is-muted');
    const isPinned = Boolean(el.querySelector('.dialog-subtitle-badge-pinned:not(.is-badge-empty)'));
    const avatarEl = el.querySelector('.dialog-avatar, avatar-element');
    const avatarColor = getSafeAvatarColor(avatarEl);
    const isForum = Boolean(avatarEl?.classList?.contains('is-forum'));
    const isSaved = Boolean(avatarEl?.querySelector?.('.avatar-icon-saved'));
    const avatarDataUrl = captureSafeAvatarThumbDataUrl(avatarEl);
    const initials = isSaved ? '' : getSafeAvatarInitials(avatarEl, title);
    rows.push({
      peerId,
      isArchive,
      title,
      subtitle,
      time,
      unread,
      isMuted,
      isPinned,
      avatarColor,
      isForum,
      isSaved,
      avatarDataUrl,
      initials
    });
  }

  if(!rows.length) {
    return null;
  }

  const searchInput = root.querySelector?.('#column-left .input-search-input');
  const searchPlaceholder = stripIconFontGlyphs(searchInput?.getAttribute?.('placeholder') || '') || 'Search';

  return {
    searchPlaceholder,
    folders,
    rows,
    theme: readResolvedColdTheme(root)
  };
}

export function renderColdShellInnerHtml(data) {
  if(!data || !Array.isArray(data.rows) || !data.rows.length) {
    return '';
  }

  const foldersHtml = data.folders?.length > 1 ?
    `<div class="ugram-cold-folders">${data.folders.map((folder) => {
      const badge = folder.unread ?
        `<span class="ugram-cold-folder-badge${folder.isMuted ? ' is-muted' : ''}">${escapeHtml(folder.unread)}</span>` :
        '';
      return `<button type="button" class="ugram-cold-folder${folder.isActive ? ' is-active' : ''}" data-cold-folder-id="${escapeHtml(folder.id)}"><span>${escapeHtml(folder.label)}</span>${badge}</button>`;
    }).join('')}</div>` :
    '';

  const rowsHtml = data.rows.map((row) => {
    const colorAttr = row.avatarColor ? ` data-color="${escapeHtml(row.avatarColor)}"` : '';
    const avatarClass = `ugram-cold-avatar${row.isForum ? ' is-forum' : ''}`;
    let avatarInner;
    if(row.avatarDataUrl) {
      avatarInner = `<img class="ugram-cold-avatar-img" src="${escapeHtml(row.avatarDataUrl)}" alt="" />`;
    } else if(row.isSaved) {
      avatarInner = BOOKMARK_SVG;
    } else {
      avatarInner = escapeHtml(row.initials);
    }
    const peerAttr = row.peerId ? ` data-cold-peer-id="${escapeHtml(row.peerId)}"` : '';
    const badgeHtml = row.unread ?
      `<span class="ugram-cold-badge${row.isMuted ? ' is-muted' : ''}">${escapeHtml(row.unread)}</span>` :
      (row.isPinned ? `<span class="ugram-cold-pin" aria-hidden="true">${PIN_SVG}</span>` : '');
    return `<div class="ugram-cold-row${row.isArchive ? ' is-archive' : ''}"${peerAttr}>` +
      `<div class="${avatarClass}"${colorAttr}>${avatarInner}</div>` +
      '<div class="ugram-cold-body">' +
        '<div class="ugram-cold-top">' +
          `<span class="ugram-cold-title">${escapeHtml(row.title)}</span>` +
          (row.time ? `<span class="ugram-cold-time">${escapeHtml(row.time)}</span>` : '') +
        '</div>' +
        '<div class="ugram-cold-bottom">' +
          `<span class="ugram-cold-subtitle">${escapeHtml(row.subtitle)}</span>` +
          badgeHtml +
        '</div>' +
      '</div>' +
    '</div>';
  }).join('');

  return '<div class="ugram-cold-sidebar">' +
      '<div class="ugram-cold-header">' +
        `<button type="button" class="ugram-cold-burger" aria-label="Menu">${BURGER_SVG}</button>` +
        `<div class="ugram-cold-search" data-cold-search="1">${SEARCH_SVG}<span>${escapeHtml(data.searchPlaceholder || 'Search')}</span></div>` +
        `<div class="ugram-cold-logo" aria-hidden="true">${LOGO_SVG}</div>` +
      '</div>' +
      foldersHtml +
      `<div class="ugram-cold-list">${rowsHtml}</div>` +
      `<div class="ugram-cold-fab" aria-hidden="true">${COMPOSE_SVG}</div>` +
    '</div>' +
    '<div class="ugram-cold-detail" aria-hidden="true"></div>';
}

export function buildChatlistSnapshotHtml(root = typeof document !== 'undefined' ? document : null, maxRows = MAX_SNAPSHOT_ROWS) {
  const data = extractChatlistSnapshotData(root, maxRows);
  return data ? renderColdShellInnerHtml(data) : '';
}

export function readColdStartSnapshot({
  accountNumber = getCurrentAccount(),
  storage = typeof localStorage !== 'undefined' ? localStorage : null
} = {}) {
  if(!storage) {
    return null;
  }
  try {
    const raw = storage.getItem(getColdSnapshotStorageKey(accountNumber));
    if(!raw) {
      return null;
    }
    const parsed = JSON.parse(raw);
    if(!parsed || parsed.v !== SNAPSHOT_VERSION || parsed.account !== accountNumber || !parsed.html) {
      return null;
    }
    if(typeof parsed.ts === 'number' && (Date.now() - parsed.ts) > 7 * 24 * 60 * 60 * 1000) {
      return null;
    }
    return parsed;
  } catch(_err) {
    return null;
  }
}

export function captureChatlistSnapshot({
  accountNumber = getCurrentAccount(),
  root = typeof document !== 'undefined' ? document : null,
  storage = typeof localStorage !== 'undefined' ? localStorage : null,
  maxRows = MAX_SNAPSHOT_ROWS
} = {}) {
  if(!storage) {
    return null;
  }
  if(isPasscodeEnabled()) {
    clearColdStartSnapshot(storage, accountNumber);
    return null;
  }
  const data = extractChatlistSnapshotData(root, maxRows);
  if(!data) {
    return null;
  }
  const css = buildColdShellCriticalCss(data.theme);
  const html = renderColdShellInnerHtml(data);
  if(!html) {
    return null;
  }
  const payload = {
    v: SNAPSHOT_VERSION,
    account: accountNumber,
    ts: Date.now(),
    css,
    html,
    data: {
      searchPlaceholder: data.searchPlaceholder,
      folders: data.folders,
      rows: data.rows
    }
  };
  try {
    storage.removeItem(LEGACY_STORAGE_KEY);
    storage.setItem(getColdSnapshotStorageKey(accountNumber), JSON.stringify(payload));
  } catch(_err) {
    // Retry without inline avatar thumbnails if localStorage quota is tight
    try {
      const compactData = {
        ...data,
        rows: data.rows.map((row) => ({...row, avatarDataUrl: ''}))
      };
      const compactHtml = renderColdShellInnerHtml(compactData);
      payload.html = compactHtml;
      payload.data.rows = compactData.rows;
      storage.setItem(getColdSnapshotStorageKey(accountNumber), JSON.stringify(payload));
    } catch(_err2) {
      return null;
    }
  }
  syncNativeColdStartCache(accountNumber, payload.css, payload.html);
  return payload;
}

export function scheduleColdStartSnapshotSave() {
  if(typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  if(saveTimer) {
    clearTimeout(saveTimer);
  }
  saveTimer = window.setTimeout(() => {
    saveTimer = 0;
    const saved = captureChatlistSnapshot();
    // Follow up once more after decoded avatar images have settled so cached thumbnails stay populated.
    if(saved && !avatarResaveTimer) {
      const hasAnyAvatarThumb = saved.data?.rows?.some((r) => Boolean(r.avatarDataUrl));
      if(!hasAnyAvatarThumb) {
        avatarResaveTimer = window.setTimeout(() => {
          avatarResaveTimer = 0;
          captureChatlistSnapshot();
        }, AVATAR_SETTLE_RESAVE_MS);
      }
    }
  }, SAVE_DEBOUNCE_MS);
}

export function notifyColdSplashReady() {
  if(typeof document !== 'undefined') {
    document.getElementById('ugram-cold-splash')?.remove();
  }
  try {
    window.__ugramAndroidBridge?.onColdStaticPainted?.();
  } catch(_err) {}
}

function finalizeDismissColdStartDom({restoreAuthState = false} = {}) {
  const shell = document.getElementById('ugram-cold-shell');
  const splash = document.getElementById('ugram-cold-splash');
  const legacyOverlay = document.getElementById('ugram-cold-snapshot');
  const styleEl = document.getElementById('ugram-cold-style');
  const hadSnapshot = Boolean(shell || splash || legacyOverlay || document.body?.dataset?.ugramColdSnapshot === '1');
  try {
    onBeforeDismissCallback?.();
  } catch(_err) {}
  if(splash) {
    splash.remove();
  }
  if(shell) {
    shell.remove();
  }
  if(legacyOverlay) {
    legacyOverlay.remove();
  }
  if(styleEl) {
    styleEl.remove();
  }
  if(document.body?.dataset?.ugramColdSnapshot) {
    delete document.body.dataset.ugramColdSnapshot;
  }
  try {
    window.__ugramAndroidBridge?.onColdStaticPainted?.();
  } catch(_err) {}
  if(typeof window !== 'undefined' && hadSnapshot) {
    const metrics = window.__ugramColdBootMetrics || (window.__ugramColdBootMetrics = {});
    if(!metrics.liveHandoffMs) {
      metrics.liveHandoffMs = Math.round(performance.now());
    }
  }
  if(restoreAuthState && hadSnapshot) {
    const pageChats = document.getElementById('page-chats');
    if(pageChats) {
      pageChats.style.display = 'none';
    }
    document.body?.classList.add('has-auth-pages');
  }
  return hadSnapshot;
}

export function dismissColdStartSnapshot({restoreAuthState = false} = {}) {
  if(typeof document === 'undefined') {
    return false;
  }
  const hasDeferredStyles = typeof window !== 'undefined' &&
    typeof window.__ugramWaitForMainStyles === 'function' &&
    window.__ugramMainStylesLoaded === false;
  if(hasDeferredStyles && !restoreAuthState) {
    // Wait until deferred main stylesheets finish applying so `#page-chats` never flashes unstyled.
    const hadSnapshot = Boolean(
      document.getElementById('ugram-cold-shell') ||
      document.body?.dataset?.ugramColdSnapshot === '1'
    );
    void window.__ugramWaitForMainStyles().finally(() => {
      finalizeDismissColdStartDom({restoreAuthState: false});
    });
    return hadSnapshot;
  }
  return finalizeDismissColdStartDom({restoreAuthState});
}

export function consumePendingColdStartPeerId() {
  if(typeof window === 'undefined') {
    return undefined;
  }
  const peerId = window.__ugramPendingColdPeerId;
  if(peerId !== undefined) {
    delete window.__ugramPendingColdPeerId;
  }
  return peerId;
}

export function installColdStartSnapshotPersistence() {
  if(listenersInstalled || typeof window === 'undefined') {
    return;
  }
  listenersInstalled = true;
  const saveNow = () => {
    if(saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = 0;
    }
    if(avatarResaveTimer) {
      clearTimeout(avatarResaveTimer);
      avatarResaveTimer = 0;
    }
    captureChatlistSnapshot();
  };
  window.addEventListener('pagehide', saveNow);
  window.addEventListener('beforeunload', saveNow);
  document.addEventListener('visibilitychange', () => {
    if(document.visibilityState === 'hidden') {
      saveNow();
    }
  });
  rootScope.addEventListener('logging_out', () => {
    clearColdStartSnapshot();
  });
  rootScope.addEventListener('state_cleared', () => {
    clearColdStartSnapshot();
  });
  rootScope.addEventListener('toggle_using_passcode', (enabled) => {
    syncPasscodeThemeHint(enabled);
  });
  appSettingsSource.subscribe(({settings}) => {
    syncPasscodeThemeHint(Boolean(settings?.passcode?.enabled));
  });
}
