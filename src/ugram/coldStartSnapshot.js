import deferredPromise from '@helpers/cancellablePromise';
import {moveRow} from '@components/chatlistMotion';
import {appSettingsSource} from '@stores/appSettings';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import {simulateClickEvent} from '@helpers/dom/clickEvent';
import {patchThemeHint} from '@helpers/themeHint';
import {COLD_SVG} from '@/ugram/coldStartIcons';
import {
  buildColdShellCriticalCss,
  buildRealDomColdShellCss,
  readResolvedColdTheme
} from '@/ugram/coldStartStyles';
import {getSortedVisibleChatlistRows} from '@lib/appDialogsManager/shared';
import backend, {BACKEND_EVENTS} from '@backend';

const COLD_SNAPSHOT_STORAGE_PREFIX = 'ugram_cold_snapshot_v3_acc';
const LEGACY_STORAGE_KEY_V1 = 'ugram_cold_snapshot_v1';
const LEGACY_STORAGE_PREFIX_V2 = 'ugram_cold_snapshot_v2_acc';
const SNAPSHOT_VERSION = 3;
const MAX_SNAPSHOT_ROWS = 20;
const MAX_THEME_STYLE_BYTES = 16384;
const SAVE_DEBOUNCE_MS = 1200;
const AVATAR_SETTLE_RESAVE_MS = 2800;
const EXTRA_SHELL_CSS_RE = /(?:Avatar|CommunityAvatar|Icon|Button|FolderAnimatedIcon|SearchInput)[^/]*\.css$/i;
const TRANSIENT_HTML_CLASSES = new Set(['is-window-idle', 'is-ugram-settings-open']);
const TRANSIENT_BODY_CLASSES = new Set(['has-auth-pages', 'is-right-column-shown', 'has-open-tabs', 'is-left-column-shown']);

let saveTimer = 0;
let avatarResaveTimer = 0;
let listenersInstalled = false;
let onBeforeDismissCallback = null;
export const chatListReady = deferredPromise();

export function setColdStartDismissHook(fn) {
  onBeforeDismissCallback = typeof fn === 'function' ? fn : null;
}

function getColdSnapshotStorageKey(accountNumber = getCurrentAccount()) {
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
    const n = Number(accountNumber);
    const safe = Number.isFinite(n) && n >= 1 && n <= 4 ? Math.trunc(n) : 1;
    storage?.removeItem(getColdSnapshotStorageKey(safe));
    storage?.removeItem(`${LEGACY_STORAGE_PREFIX_V2}${safe}`);
    storage?.removeItem(LEGACY_STORAGE_KEY_V1);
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

function filterClassList(className, excludedSet) {
  return String(className || '')
    .split(/\s+/)
    .filter((token) => token && !excludedSet.has(token) && /^[a-z0-9_-]+$/i.test(token))
    .join(' ');
}

function captureHtmlInlineVarsCss(root) {
  const style = root?.documentElement?.style;
  if(!style || !style.length) {
    return '';
  }
  const decls = [];
  for(let i = 0; i < style.length; i++) {
    const prop = style[i];
    if(!prop || (!prop.startsWith('--') && prop !== 'font-size' && prop !== 'background-color')) {
      continue;
    }
    const val = style.getPropertyValue(prop).trim();
    if(!val || val.length > 160 || /[;{}<>\\]/.test(val)) {
      continue;
    }
    decls.push(`${prop}:${val}`);
  }
  return decls.length ? `:root{${decls.join(';')}}` : '';
}

function captureCustomThemeStyleCss(root) {
  const head = root?.head;
  if(!head) {
    return '';
  }
  for(const styleEl of Array.from(head.querySelectorAll('style'))) {
    if(styleEl.id) {
      continue;
    }
    const text = styleEl.textContent || '';
    if(text.includes('--primary-color') && text.length <= MAX_THEME_STYLE_BYTES && !text.includes('</style')) {
      return text;
    }
  }
  return '';
}

function captureShellExtraCssHrefs(root) {
  const head = root?.head;
  if(!head) {
    return [];
  }
  const seen = new Set();
  const hrefs = [];
  const origin = typeof location !== 'undefined' ? location.origin : '';
  for(const link of Array.from(head.querySelectorAll('link[rel="stylesheet"]'))) {
    const rawHref = link.getAttribute('href') || '';
    if(!rawHref) {
      continue;
    }
    let cleanHref = rawHref;
    if(origin && cleanHref.startsWith(origin + '/')) {
      cleanHref = './' + cleanHref.slice(origin.length + 1);
    }
    const pathOnly = cleanHref.split('?')[0].split('#')[0];
    if(!EXTRA_SHELL_CSS_RE.test(pathOnly)) {
      continue;
    }
    const normalized = pathOnly.startsWith('./') || pathOnly.startsWith('/') ? pathOnly : `./${pathOnly}`;
    if(!seen.has(normalized)) {
      seen.add(normalized);
      hrefs.push(normalized);
    }
  }
  return hrefs;
}

function captureAvatarDataUrlMap(root, liveRows) {
  const map = new Map();
  for(const row of liveRows) {
    const peerId = row.dataset?.peerId;
    if(!peerId) {
      continue;
    }
    const avatarEl = row.querySelector('.dialog-avatar, avatar-element');
    const dataUrl = captureSafeAvatarThumbDataUrl(avatarEl);
    if(dataUrl) {
      map.set(peerId, dataUrl);
    }
  }
  return map;
}

function sanitizeClonedNode(container, avatarUrlByPeerId, includeAvatarDataUrls = true) {
  for(const bad of Array.from(container.querySelectorAll('script, iframe, object, embed, video, canvas, custom-emoji-renderer-element'))) {
    bad.remove();
  }
  for(const input of Array.from(container.querySelectorAll('input, textarea, button'))) {
    input.setAttribute('tabindex', '-1');
  }
  for(const el of Array.from(container.querySelectorAll('*'))) {
    for(const attr of Array.from(el.attributes)) {
      if(attr.name.toLowerCase().startsWith('on')) {
        el.removeAttribute(attr.name);
      }
    }
  }
  for(const img of Array.from(container.querySelectorAll('img'))) {
    const src = img.getAttribute('src') || '';
    if(img.classList.contains('avatar-photo')) {
      const peerRow = img.closest('[data-peer-id]');
      const peerId = peerRow?.getAttribute('data-peer-id') || '';
      const inlined = includeAvatarDataUrls && peerId ? avatarUrlByPeerId.get(peerId) : '';
      if(inlined) {
        img.setAttribute('src', inlined);
        img.setAttribute('decoding', 'sync');
        img.classList.add('ugram-cold-avatar-img');
      } else {
        img.remove();
      }
      continue;
    }
    if(src.startsWith('blob:')) {
      img.remove();
    }
  }
}

function buildRealDomShellSnapshot(root = typeof document !== 'undefined' ? document : null, {
  maxRows = MAX_SNAPSHOT_ROWS,
  includeAvatarDataUrls = true
} = {}) {
  if(!root) {
    return null;
  }
  const pageChats = root.getElementById?.('page-chats');
  const mainColumns = pageChats?.querySelector?.('#main-columns');
  const columnLeft = mainColumns?.querySelector?.('#column-left');
  const chatlistContainer = columnLeft?.querySelector?.('#chatlist-container');
  if(!pageChats || !mainColumns || !columnLeft || !chatlistContainer) {
    return null;
  }

  const liveRows = getSortedVisibleChatlistRows(chatlistContainer, {limit: maxRows});
  if(!liveRows.length) {
    return null;
  }

  const keptLiveSet = new Set(liveRows);
  const avatarUrlByPeerId = includeAvatarDataUrls ? captureAvatarDataUrlMap(root, liveRows) : new Map();

  const pageClone = root.createElement('div');
  pageClone.className = pageChats.className || 'whole page-chats';
  pageClone.id = 'page-chats';
  pageClone.setAttribute('data-ugram-real-dom', '1');
  pageClone.style.display = 'flex';

  const columnsClone = root.createElement('div');
  columnsClone.id = 'main-columns';
  columnsClone.className = mainColumns.className || 'tabs-container ugram-shell-frame';

  const foldersSidebar = mainColumns.querySelector('#folders-sidebar, .folders-sidebar');
  if(foldersSidebar) {
    const foldersClone = foldersSidebar.cloneNode(true);
    sanitizeClonedNode(foldersClone, avatarUrlByPeerId, includeAvatarDataUrls);
    columnsClone.appendChild(foldersClone);
  }

  const leftClone = columnLeft.cloneNode(true);
  // Keep only the active main chatlist tab inside #column-left (drop hidden sub-tabs & search results)
  const sliderItems = Array.from(leftClone.querySelectorAll('.sidebar-slider > .sidebar-slider-item'));
  for(const item of sliderItems) {
    if(!item.classList.contains('item-main')) {
      item.remove();
    } else {
      item.classList.add('active');
    }
  }
  const searchContainer = leftClone.querySelector('#search-container');
  if(searchContainer) {
    searchContainer.innerHTML = '';
    searchContainer.classList.remove('active');
  }
  const clonedChatlistContainer = leftClone.querySelector('#chatlist-container');
  if(clonedChatlistContainer) {
    clonedChatlistContainer.classList.add('active');
    const liveChatlistRows = Array.from(chatlistContainer.querySelectorAll('.folders-scrollable.active .chatlist-chat, .chatlist .chatlist-chat'));
    const clonedChatlistRows = Array.from(clonedChatlistContainer.querySelectorAll('.folders-scrollable.active .chatlist-chat, .chatlist .chatlist-chat'));
    if(liveChatlistRows.length === clonedChatlistRows.length) {
      for(let i = 0; i < clonedChatlistRows.length; i++) {
        if(!keptLiveSet.has(liveChatlistRows[i])) {
          clonedChatlistRows[i].remove();
        }
      }
    } else {
      for(let i = maxRows; i < clonedChatlistRows.length; i++) {
        clonedChatlistRows[i].remove();
      }
    }
    // Remove non-active folder chatlist panes to keep snapshot compact
    for(const pane of Array.from(clonedChatlistContainer.querySelectorAll('#folders-container > .tabs-tab'))) {
      if(!pane.classList.contains('active')) {
        pane.remove();
      }
    }
  }
  sanitizeClonedNode(leftClone, avatarUrlByPeerId, includeAvatarDataUrls);
  columnsClone.appendChild(leftClone);

  const columnCenter = mainColumns.querySelector('#column-center');
  if(columnCenter) {
    const centerClone = root.createElement('div');
    centerClone.id = 'column-center';
    centerClone.className = columnCenter.className || 'tabs-tab main-column ugram-shell-pane ugram-shell-detail-pane';
    const chatBg = columnCenter.querySelector('.chat-background');
    if(chatBg) {
      const bgClone = chatBg.cloneNode(true);
      sanitizeClonedNode(bgClone, avatarUrlByPeerId, false);
      centerClone.appendChild(bgClone);
    }
    columnsClone.appendChild(centerClone);
  }

  pageClone.appendChild(columnsClone);

  const theme = readResolvedColdTheme(root);
  const htmlVarsCss = captureHtmlInlineVarsCss(root);
  const themeStyleCss = captureCustomThemeStyleCss(root);
  const css = buildRealDomColdShellCss({theme, htmlVarsCss, themeStyleCss});

  return {
    realDom: true,
    html: pageClone.outerHTML,
    css,
    htmlClass: filterClassList(root.documentElement?.className, TRANSIENT_HTML_CLASSES),
    bodyClass: filterClassList(root.body?.className, TRANSIENT_BODY_CLASSES),
    extraCssHrefs: captureShellExtraCssHrefs(root)
  };
}

function extractChatlistSnapshotData(root = typeof document !== 'undefined' ? document : null, maxRows = MAX_SNAPSHOT_ROWS) {
  if(!root) {
    return null;
  }
  const chatlistContainer = root.getElementById?.('chatlist-container');
  if(!chatlistContainer) {
    return null;
  }
  const sortedRows = getSortedVisibleChatlistRows(chatlistContainer, {limit: maxRows});
  if(!sortedRows.length) {
    return null;
  }

  const folderEls = Array.from(
    root.querySelectorAll?.('#folders-sidebar [data-filter-id], #folders-tabs .menu-horizontal-div-item') ||
    chatlistContainer.querySelectorAll('#folders-tabs .menu-horizontal-div-item')
  );
  const folders = [];
  if(folderEls.length > 1) {
    const seenIds = new Set();
    for(const el of folderEls.slice(0, 16)) {
      const filterIdAttr = el.dataset?.filterId;
      const folderId = filterIdAttr !== undefined ? Number(filterIdAttr) : folders.length;
      if(seenIds.has(folderId)) {
        continue;
      }
      const nameEl = el.querySelector('.folders-sidebar__folder-item-name');
      const label = nameEl ? stripIconFontGlyphs(nameEl.textContent || '') : extractFolderLabelWithoutBadge(el);
      if(!label) {
        continue;
      }
      seenIds.add(folderId);
      const badgeEl = el.querySelector('.folders-sidebar__folder-item-badge, .badge');
      const rawBadge = badgeEl ? stripIconFontGlyphs(badgeEl.textContent || '') : '';
      const unread = rawBadge && rawBadge !== '0' ? rawBadge : '';
      const isMuted = Boolean(badgeEl?.classList?.contains('badge-gray'));
      folders.push({
        id: folderId,
        label,
        unread,
        isMuted,
        isActive: el.classList.contains('active')
      });
    }
  }

  const rows = [];
  for(const el of sortedRows) {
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

function renderColdShellInnerHtml(data) {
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
      avatarInner = COLD_SVG.bookmark;
    } else {
      avatarInner = escapeHtml(row.initials);
    }
    const peerAttr = row.peerId ? ` data-cold-peer-id="${escapeHtml(row.peerId)}"` : '';
    const badgeHtml = row.unread ?
      `<span class="ugram-cold-badge${row.isMuted ? ' is-muted' : ''}">${escapeHtml(row.unread)}</span>` :
      (row.isPinned ? `<span class="ugram-cold-pin" aria-hidden="true">${COLD_SVG.pin}</span>` : '');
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
        `<button type="button" class="ugram-cold-burger" aria-label="Menu">${COLD_SVG.burger}</button>` +
        `<div class="ugram-cold-search" data-cold-search="1">${COLD_SVG.search}<span>${escapeHtml(data.searchPlaceholder || 'Search')}</span></div>` +
        `<div class="ugram-cold-logo" aria-hidden="true">${COLD_SVG.logo}</div>` +
      '</div>' +
      foldersHtml +
      `<div class="ugram-cold-list">${rowsHtml}</div>` +
      `<div class="ugram-cold-fab" aria-hidden="true">${COLD_SVG.compose}</div>` +
    '</div>' +
    '<div class="ugram-cold-detail" aria-hidden="true"></div>';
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

function captureChatlistSnapshot() {
  const accountNumber = getCurrentAccount();
  const storage = typeof localStorage !== 'undefined' ? localStorage : null;
  if(!storage) {
    return null;
  }
  if(isPasscodeEnabled()) {
    clearColdStartSnapshot(storage, accountNumber);
    return null;
  }
  const data = extractChatlistSnapshotData(document);
  if(!data) {
    return null;
  }

  const realDomShell = buildRealDomShellSnapshot(document, {includeAvatarDataUrls: true});
  const css = realDomShell ? realDomShell.css : buildColdShellCriticalCss(data.theme);
  const html = realDomShell ? realDomShell.html : renderColdShellInnerHtml(data);
  if(!html) {
    return null;
  }

  const payload = {
    v: SNAPSHOT_VERSION,
    account: accountNumber,
    ts: Date.now(),
    realDom: Boolean(realDomShell),
    css,
    html,
    htmlClass: realDomShell?.htmlClass || '',
    bodyClass: realDomShell?.bodyClass || '',
    extraCssHrefs: realDomShell?.extraCssHrefs || [],
    data: {
      searchPlaceholder: data.searchPlaceholder,
      folders: data.folders,
      rows: data.rows
    }
  };
  const safeAcc = Number.isFinite(Number(accountNumber)) && Number(accountNumber) >= 1 && Number(accountNumber) <= 4
    ? Math.trunc(Number(accountNumber))
    : 1;
  try {
    storage.removeItem(LEGACY_STORAGE_KEY_V1);
    storage.removeItem(`${LEGACY_STORAGE_PREFIX_V2}${safeAcc}`);
    storage.setItem(getColdSnapshotStorageKey(safeAcc), JSON.stringify(payload));
  } catch(_err) {
    // Retry without inline avatar thumbnails if localStorage quota is tight
    try {
      const compactRealDom = realDomShell ? buildRealDomShellSnapshot(document, {includeAvatarDataUrls: false}) : null;
      const compactData = {
        ...data,
        rows: data.rows.map((row) => ({...row, avatarDataUrl: ''}))
      };
      payload.html = compactRealDom ? compactRealDom.html : renderColdShellInnerHtml(compactData);
      payload.data.rows = compactData.rows;
      storage.setItem(getColdSnapshotStorageKey(safeAcc), JSON.stringify(payload));
    } catch(_err2) {
      return null;
    }
  }
  syncNativeColdStartCache(safeAcc, payload.css, payload.html);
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
  const positions = new Map();
  if(shell && !restoreAuthState) {
    for(const row of shell.querySelectorAll('.chatlist-chat[data-peer-id], .ugram-cold-row[data-cold-peer-id]')) {
      positions.set(row.dataset.peerId || row.dataset.coldPeerId, row.getBoundingClientRect().top);
    }
  }
  const rows = positions.size ? getSortedVisibleChatlistRows(document.getElementById('chatlist-container')) : [];
  const targets = rows.map((row) => row.getBoundingClientRect().top);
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
  rows.forEach((row, index) => {
    const from = positions.get(row.dataset.peerId);
    if(from !== undefined) moveRow(row, from, targets[index]);
  });
  if(!restoreAuthState) chatListReady.resolve();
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
  const openTools = window.__ugramPendingColdTools;
  delete window.__ugramPendingColdTools;
  if(openTools && !restoreAuthState) {
    simulateClickEvent(document.querySelector('#column-left .sidebar-tools-button'));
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
  let savedWhileHidden = false;
  const saveNow = () => {
    if(savedWhileHidden && !saveTimer) return;
    savedWhileHidden = true;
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
  document.addEventListener('visibilitychange', () => {
    if(document.hidden) saveNow();
    else savedWhileHidden = false;
  });
  backend.events.on(BACKEND_EVENTS.LOGGING_OUT, () => {
    clearColdStartSnapshot();
  });
  backend.events.on(BACKEND_EVENTS.STATE_CLEARED, () => {
    clearColdStartSnapshot();
  });
  backend.events.on(BACKEND_EVENTS.TOGGLE_USING_PASSCODE, (enabled) => {
    syncPasscodeThemeHint(enabled);
  });
  appSettingsSource.subscribe(({settings}) => {
    syncPasscodeThemeHint(Boolean(settings?.passcode?.enabled));
  });
}
