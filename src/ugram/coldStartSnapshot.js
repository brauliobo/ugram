import rootScope from '@lib/rootScope';
import {appSettingsSource} from '@stores/appSettings';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import {patchThemeHint} from '@helpers/themeHint';

export const COLD_SNAPSHOT_STORAGE_KEY = 'ugram_cold_snapshot_v1';
const SNAPSHOT_VERSION = 1;
const MAX_SNAPSHOT_ROWS = 18;
const SAVE_DEBOUNCE_MS = 1200;

let saveTimer = 0;
let listenersInstalled = false;

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll('\'', '&#39;');
}

function getSafeAvatarColorClass(avatarEl) {
  if(!avatarEl) {
    return '';
  }
  const colorAttr = avatarEl.getAttribute('data-color');
  if(colorAttr && /^[a-z0-9_-]+$/i.test(colorAttr)) {
    return ` data-color="${escapeHtml(colorAttr)}"`;
  }
  return '';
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
    const dataUrl = canvas.toDataURL('image/jpeg', 0.58);
    return dataUrl && dataUrl.startsWith('data:image/') && dataUrl.length < 4096 ? dataUrl : '';
  } catch(_err) {
    return '';
  }
}

function getSafeAvatarInitials(avatarEl, title) {
  const abbr = (avatarEl?.textContent || '').trim().slice(0, 2);
  if(abbr) {
    return abbr;
  }
  const cleanTitle = (title || '').trim();
  return cleanTitle ? Array.from(cleanTitle)[0].toUpperCase() : '';
}

function isPasscodeEnabled() {
  try {
    return Boolean(appSettingsSource.get()?.passcode?.enabled);
  } catch(_err) {
    return false;
  }
}

export function clearColdStartSnapshot(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    storage?.removeItem(COLD_SNAPSHOT_STORAGE_KEY);
  } catch(_err) {}
}

export function syncPasscodeThemeHint(enabled) {
  try {
    patchThemeHint({passcodeEnabled: Boolean(enabled)});
    if(enabled) {
      clearColdStartSnapshot();
    }
  } catch(_err) {}
}

export function buildChatlistSnapshotHtml(root = typeof document !== 'undefined' ? document : null, maxRows = MAX_SNAPSHOT_ROWS) {
  if(!root) {
    return '';
  }
  const chatlistContainer = root.getElementById?.('chatlist-container');
  if(!chatlistContainer) {
    return '';
  }
  const activeTab = chatlistContainer.querySelector('.folders-scrollable.active') || chatlistContainer;
  const rows = Array.from(activeTab.querySelectorAll('.chatlist-chat'));
  if(!rows.length) {
    return '';
  }
  const sortedRows = rows
    .map((el) => ({el, top: Number.parseFloat(el.style?.top) || 0}))
    .sort((a, b) => a.top - b.top)
    .slice(0, maxRows);

  const folderEls = Array.from(chatlistContainer.querySelectorAll('#folders-tabs .menu-horizontal-div-item'));
  let foldersHtml = '';
  if(folderEls.length > 1) {
    const folderItems = folderEls.slice(0, 12).map((el) => {
      const label = (el.querySelector('.menu-horizontal-div-item-span')?.textContent || el.textContent || '').trim();
      if(!label) {
        return '';
      }
      const isActive = el.classList.contains('active');
      return `<div class="ugram-cold-folder${isActive ? ' is-active' : ''}">${escapeHtml(label)}</div>`;
    }).filter(Boolean).join('');
    if(folderItems) {
      foldersHtml = `<div class="ugram-cold-folders">${folderItems}</div>`;
    }
  }

  const rowHtmlParts = [];
  for(const {el} of sortedRows) {
    const peerId = el.dataset?.peerId || '';
    const isArchive = !peerId && el.classList.contains('chatlist-chat');
    const titleEl = el.querySelector('.dialog-title .peer-title') || el.querySelector('.row-title');
    const title = (titleEl?.textContent || '').trim();
    if(!title) {
      continue;
    }
    const subtitleEl = el.querySelector('.dialog-subtitle .row-subtitle') || el.querySelector('.row-subtitle');
    const subtitle = (subtitleEl?.textContent || '').trim();
    const time = (el.querySelector('.message-time')?.textContent || '').trim();
    const unreadEl = el.querySelector('.dialog-subtitle-badge-unread');
    const unread = unreadEl && !unreadEl.classList.contains('is-badge-empty') ?
      (unreadEl.textContent || '').trim() :
      '';
    const isMuted = el.classList.contains('is-muted');
    const isPinned = Boolean(el.querySelector('.dialog-subtitle-badge-pinned:not(.is-badge-empty)'));
    const avatarEl = el.querySelector('.dialog-avatar, avatar-element');
    const colorAttr = getSafeAvatarColorClass(avatarEl);
    const avatarDataUrl = captureSafeAvatarThumbDataUrl(avatarEl);
    const initials = getSafeAvatarInitials(avatarEl, title);
    const avatarInnerHtml = avatarDataUrl ?
      `<img class="ugram-cold-avatar-img" src="${escapeHtml(avatarDataUrl)}" alt="" />` :
      escapeHtml(initials);
    const peerAttr = peerId ? ` data-cold-peer-id="${escapeHtml(peerId)}"` : '';
    const badgeHtml = unread ?
      `<span class="ugram-cold-badge${isMuted ? ' is-muted' : ''}">${escapeHtml(unread)}</span>` :
      (isPinned ? '<span class="ugram-cold-pin" aria-hidden="true"></span>' : '');
    rowHtmlParts.push(
      `<div class="ugram-cold-row${isArchive ? ' is-archive' : ''}"${peerAttr}>` +
        `<div class="ugram-cold-avatar avatar avatar-gradient"${colorAttr}>${avatarInnerHtml}</div>` +
        '<div class="ugram-cold-body">' +
          '<div class="ugram-cold-top">' +
            `<span class="ugram-cold-title">${escapeHtml(title)}</span>` +
            (time ? `<span class="ugram-cold-time">${escapeHtml(time)}</span>` : '') +
          '</div>' +
          '<div class="ugram-cold-bottom">' +
            `<span class="ugram-cold-subtitle">${escapeHtml(subtitle)}</span>` +
            badgeHtml +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }
  if(!rowHtmlParts.length) {
    return '';
  }
  return `${foldersHtml}<div class="ugram-cold-list">${rowHtmlParts.join('')}</div>`;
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
    clearColdStartSnapshot(storage);
    return null;
  }
  const html = buildChatlistSnapshotHtml(root, maxRows);
  if(!html) {
    return null;
  }
  const payload = {
    v: SNAPSHOT_VERSION,
    account: accountNumber,
    ts: Date.now(),
    html
  };
  try {
    storage.setItem(COLD_SNAPSHOT_STORAGE_KEY, JSON.stringify(payload));
  } catch(_err) {
    return null;
  }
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
    captureChatlistSnapshot();
  }, SAVE_DEBOUNCE_MS);
}

export function dismissColdStartSnapshot({restoreAuthState = false} = {}) {
  if(typeof document === 'undefined') {
    return false;
  }
  const overlay = document.getElementById('ugram-cold-snapshot');
  const hadSnapshot = Boolean(overlay || document.body?.dataset?.ugramColdSnapshot === '1');
  if(overlay) {
    overlay.remove();
  }
  if(document.body?.dataset?.ugramColdSnapshot) {
    delete document.body.dataset.ugramColdSnapshot;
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
