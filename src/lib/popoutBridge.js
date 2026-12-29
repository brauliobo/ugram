import {getPlatformHost, getPlatformPopout} from '@/ugram/platform';

const POPOUT_QUERY_PARAM = 'ugramPopout';
const POPOUT_CHAT_CLASS = 'is-ugram-popout-chat';
const POPOUT_MEDIA_CLASS = 'is-ugram-popout-media';
const POPOUT_STYLE_ID = 'ugram-popout-layout-style';

const POPOUT_CHAT_FEATURES = 'width=720,height=820,resizable=yes,scrollbars=yes';
const POPOUT_MEDIA_FEATURES = 'width=960,height=720,resizable=yes,scrollbars=yes';

const POPOUT_CHAT_LAYOUT_CSS = [
  'html.is-ugram-popout-chat {',
  '  --left-column-width: 0px;',
  '  --left-column-visual-width: 0px;',
  '  --folders-sidebar-offset: 0px;',
  '}',
  'html.is-ugram-popout-chat #column-left,',
  'html.is-ugram-popout-chat .folders-sidebar {',
  '  display: none !important;',
  '}',
  'html.is-ugram-popout-chat #column-center {',
  '  transform: none !important;',
  '  inset: 0 !important;',
  '}'
].join('\n');

function normalizePeerId(peerId) {
  if(typeof peerId === 'number') {
    if(!Number.isFinite(peerId) || peerId === 0) {
      return '';
    }
    return String(Math.trunc(peerId));
  }
  if(typeof peerId === 'string') {
    const trimmed = peerId.trim();
    if(!trimmed || trimmed === '0') {
      return '';
    }
    return trimmed;
  }
  return '';
}

function normalizePositiveInt(value) {
  if(value === undefined || value === null || value === '') {
    return undefined;
  }
  const numeric = Number(value);
  if(!Number.isFinite(numeric) || numeric <= 0) {
    return undefined;
  }
  return Math.trunc(numeric);
}

function getNativePopoutApi() {
  const popout = getPlatformPopout();
  if(!popout || typeof popout !== 'object') {
    return undefined;
  }
  if(
    typeof popout.openChat === 'function' ||
    typeof popout.openMedia === 'function' ||
    typeof popout.openChatPopout === 'function' ||
    typeof popout.openMediaPopout === 'function'
  ) {
    return popout;
  }
  return undefined;
}

function buildFallbackPopoutUrl(kind, {peerId, threadId, mid}, baseHref) {
  const href = baseHref || (typeof window !== 'undefined' && window.location ? window.location.href : 'http://localhost/');
  const url = new URL(href);
  url.searchParams.delete(POPOUT_QUERY_PARAM);
  url.searchParams.delete('peerId');
  url.searchParams.delete('threadId');
  url.searchParams.delete('mid');

  url.searchParams.set(POPOUT_QUERY_PARAM, kind);
  url.searchParams.set('peerId', peerId);
  if(kind === 'chat' && threadId) {
    url.searchParams.set('threadId', String(threadId));
  } else if(kind === 'media' && mid) {
    url.searchParams.set('mid', String(mid));
  }
  url.hash = `#${encodeURIComponent(peerId)}`;
  return url.toString();
}

export function getPopoutParams(search) {
  const rawSearch = typeof search === 'string'
    ? search
    : (typeof window !== 'undefined' && window.location ? window.location.search : '');

  if(!rawSearch) {
    return null;
  }

  const params = new URLSearchParams(rawSearch);
  const rawKind = (params.get(POPOUT_QUERY_PARAM) || '').trim().toLowerCase();
  if(rawKind !== 'chat' && rawKind !== 'media') {
    return null;
  }

  const peerId = normalizePeerId(params.get('peerId'));
  const threadId = rawKind === 'chat' ? normalizePositiveInt(params.get('threadId')) : undefined;
  const mid = rawKind === 'media' ? normalizePositiveInt(params.get('mid')) : undefined;

  return {
    mode: rawKind,
    kind: rawKind,
    peerId,
    threadId,
    mid
  };
}

export function isPopoutWindow(search) {
  return Boolean(getPopoutParams(search));
}

export function canOpenPopout({allowWebFallback = false} = {}) {
  const api = getNativePopoutApi();
  if(api && (typeof api.openChat === 'function' || typeof api.openChatPopout === 'function')) {
    return true;
  }
  if(allowWebFallback) {
    return typeof window !== 'undefined' && typeof window.open === 'function';
  }
  return false;
}

async function openPopoutWindow({kind, key, nativeMethod, nativeVia, payload, fallbackUrl, targetName, features}) {
  if(typeof nativeMethod === 'function') {
    const via = nativeVia || 'electron';
    try {
      const result = await nativeMethod(payload);
      if(result && typeof result === 'object') {
        return {
          ok: result.ok !== false,
          via,
          key,
          ...result
        };
      }
      return {ok: true, via, key};
    } catch(error) {
      return {
        ok: false,
        via,
        key,
        error: error?.message || 'IPC_FAILED'
      };
    }
  }

  if(typeof window === 'undefined' || typeof window.open !== 'function') {
    return {ok: false, via: 'none', key, error: 'UNAVAILABLE'};
  }

  const opened = window.open(fallbackUrl, targetName, features);
  if(opened) {
    opened.focus?.();
    return {ok: true, via: 'window.open', kind, key, url: fallbackUrl, window: opened};
  }
  return {ok: false, via: 'window.open', kind, key, url: fallbackUrl, error: 'POPUP_BLOCKED'};
}

export async function openChatInNewWindow({peerId, threadId, title} = {}) {
  const normalizedPeer = normalizePeerId(peerId);
  const normalizedThread = normalizePositiveInt(threadId);
  const cleanTitle = typeof title === 'string' && title.trim() ? title.trim() : undefined;

  if(!normalizedPeer) {
    return {ok: false, error: 'INVALID_PEER_ID'};
  }

  const key = `chat:${normalizedPeer}:${normalizedThread || 0}`;
  const host = getPlatformHost();
  const popoutApi = getNativePopoutApi();
  return openPopoutWindow({
    kind: 'chat',
    key,
    nativeMethod: popoutApi?.openChat || popoutApi?.openChatPopout,
    nativeVia: host.id,
    payload: {
      peerId: normalizedPeer,
      ...(normalizedThread ? {threadId: normalizedThread} : {}),
      ...(cleanTitle ? {title: cleanTitle} : {})
    },
    fallbackUrl: buildFallbackPopoutUrl('chat', {peerId: normalizedPeer, threadId: normalizedThread}),
    targetName: `ugram-popout-chat-${normalizedPeer}-${normalizedThread || 0}`,
    features: POPOUT_CHAT_FEATURES
  });
}

export async function openMediaInNewWindow({peerId, mid, title} = {}) {
  const normalizedPeer = normalizePeerId(peerId);
  const normalizedMid = normalizePositiveInt(mid);
  const cleanTitle = typeof title === 'string' && title.trim() ? title.trim() : undefined;

  if(!normalizedPeer || !normalizedMid) {
    return {ok: false, error: 'INVALID_PARAMS'};
  }

  const key = `media:${normalizedPeer}:${normalizedMid}`;
  const host = getPlatformHost();
  const popoutApi = getNativePopoutApi();
  return openPopoutWindow({
    kind: 'media',
    key,
    nativeMethod: popoutApi?.openMedia || popoutApi?.openMediaPopout,
    nativeVia: host.id,
    payload: {
      peerId: normalizedPeer,
      mid: normalizedMid,
      ...(cleanTitle ? {title: cleanTitle} : {})
    },
    fallbackUrl: buildFallbackPopoutUrl('media', {peerId: normalizedPeer, mid: normalizedMid}),
    targetName: `ugram-popout-media-${normalizedPeer}-${normalizedMid}`,
    features: POPOUT_MEDIA_FEATURES
  });
}

export function applyPopoutLayoutClass(doc = typeof document !== 'undefined' ? document : undefined, search) {
  if(!doc || !doc.documentElement) {
    return false;
  }

  const params = getPopoutParams(search);
  const isChatPopout = params?.kind === 'chat';
  const isMediaPopout = params?.kind === 'media';

  doc.documentElement.classList.toggle(POPOUT_CHAT_CLASS, isChatPopout);
  doc.documentElement.classList.toggle(POPOUT_MEDIA_CLASS, isMediaPopout);

  const existingStyle = doc.getElementById?.(POPOUT_STYLE_ID);
  if(isChatPopout) {
    if(!existingStyle && doc.head) {
      const style = doc.createElement('style');
      style.id = POPOUT_STYLE_ID;
      style.textContent = POPOUT_CHAT_LAYOUT_CSS;
      doc.head.append(style);
    }
  } else if(existingStyle) {
    existingStyle.remove();
  }

  return isChatPopout || isMediaPopout;
}

export {
  POPOUT_CHAT_CLASS,
  POPOUT_CHAT_FEATURES,
  POPOUT_MEDIA_CLASS,
  POPOUT_MEDIA_FEATURES,
  POPOUT_QUERY_PARAM,
  POPOUT_STYLE_ID
};
