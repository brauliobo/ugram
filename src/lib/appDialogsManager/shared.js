import findUpTag from '@helpers/dom/findUpTag';
import deferredPromise from '@helpers/cancellablePromise';
import middlewarePromise from '@helpers/middlewarePromise';
import {DIALOG_LIST_AVATAR_SIZE} from '@components/autonomousDialogList/constants';
import {NotifyScopeKind} from '@backend/model';

export const DIALOG_LIST_ELEMENT_TAG = 'A';
export const MAX_CACHED_FOLDER_VIEWS = 6;
export const BADGE_SIZE = 22;

export const avatarSizeMap = {
  bigger: DIALOG_LIST_AVATAR_SIZE,
  abitbigger: 42,
  small: 32
};

export const TEST_TOP_NOTIFICATION = undefined;

let appDialogsManagerInstance;

export function setAppDialogsManagerInstance(instance) {
  appDialogsManagerInstance = instance;
}

export function getAppDialogsManager() {
  return appDialogsManagerInstance;
}

export function findDialogListElement(target) {
  if(target && typeof target.closest === 'function') {
    const direct = target.closest('a[data-peer-id], [data-peer-id].chatlist-chat');
    if(direct) {
      return direct;
    }
  }
  return findUpTag(target, DIALOG_LIST_ELEMENT_TAG);
}

export function setPromiseMiddleware(obj, key) {
  const oldPromise = obj[key];
  oldPromise?.reject();
  const deferred = obj[key] = deferredPromise();
  deferred.catch(() => {}).finally(() => {
    if(obj[key] === deferred) {
      delete obj[key];
    }
  });
  const middleware = middlewarePromise(() => obj[key] === deferred);
  return {deferred, middleware};
}

export function disposeTextHighlight(dom) {
  dom.textHighlight?.dispose();
  dom.textHighlight = undefined;
}

/**
 * Whether the subtitle in the DOM is still exactly what `setLastMessage` put
 * there — anyone else writing into `lastMessageSpan` (a community dialog
 * falling back to its chat count, a search result, a sidebar picker) has to
 * invalidate the skip.
 */
export function isRenderedSubtitleIntact(dom) {
  const parts = dom.lastMessageRenderParts;
  const {childNodes} = dom.lastMessageSpan;
  return !!parts &&
    parts.length === childNodes.length &&
    parts.every((part, idx) => part === childNodes[idx]);
}

export function normalizeNotifyPeerTypeSettings(settings, base) {
  if(Array.isArray(settings)) {
    const [broadcasts, users, chats] = settings;
    return {
      ...(base || {}),
      ...(broadcasts ? {[NotifyScopeKind.BROADCASTS]: broadcasts} : {}),
      ...(users ? {[NotifyScopeKind.USERS]: users} : {}),
      ...(chats ? {[NotifyScopeKind.CHATS]: chats} : {})
    };
  }
  if(settings) {
    return {
      ...(base || {}),
      ...settings
    };
  }
  return base;
}

export function getFolderTitleTextColor(active) {
  return active ? 'primary-color' : 'secondary-text-color';
}

/**
 * Returns rendered chatlist row elements in visual top-to-bottom order from the
 * active folder container (used by both cold-start snapshot capture and idle history prefetch).
 */
export function getSortedVisibleChatlistRows(container, {selector = '.chatlist-chat', limit} = {}) {
  if(!container) {
    return [];
  }
  const activeTab = container.querySelector('.folders-scrollable.active') || container;
  const rows = Array.from(activeTab.querySelectorAll(selector))
    .map((el) => ({el, top: Number.parseFloat(el.style?.top) || 0}))
    .sort((a, b) => a.top - b.top)
    .map((item) => item.el);
  return typeof limit === 'number' ? rows.slice(0, limit) : rows;
}
