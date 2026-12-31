const RAILS_ROUTE_SUFFIX_REGEX = /\/(?:chats|profiles|settings|archived|contacts|calls|search|folders|auth)(?:\/.*)?$/i;

const SIDEBAR_TAB_ROUTES = Object.freeze({
  AppSettingsTab: {resource: 'settings'},
  AppGeneralSettingsTab: {resource: 'settings', section: 'general'},
  AppPrivacyAndSecurityTab: {resource: 'settings', section: 'privacy'},
  AppNotificationsTab: {resource: 'settings', section: 'notifications'},
  AppChatFoldersTab: {resource: 'settings', section: 'folders'},
  AppEditFolderTab: {resource: 'settings', section: 'folders'},
  AppActiveSessionsTab: {resource: 'settings', section: 'devices'},
  AppLanguageTab: {resource: 'settings', section: 'language'},
  AppDataSettingsTab: {resource: 'settings', section: 'data'},
  AppEditProfileTab: {resource: 'settings', section: 'profile'},
  AppPowerSavingTab: {resource: 'settings', section: 'power'},
  AppMyStoriesTab: {resource: 'settings', section: 'stories'},
  AppArchivedTab: {resource: 'archived'},
  AppContactsTab: {resource: 'contacts'},
  AppCallsTab: {resource: 'calls'},
  AppCallHistoryTab: {resource: 'calls'}
});

export function normalizeBasePath(input) {
  let base = typeof input === 'string' ? input.trim() : '/';
  if(!base) {
    return '/';
  }
  if(/\/index\.html$/i.test(base)) {
    base = base.slice(0, -'index.html'.length) || '/';
  }
  if(!base.startsWith('/')) {
    base = '/' + base;
  }
  base = base.replace(/\/{2,}/g, '/');
  if(!base.endsWith('/')) {
    base += '/';
  }
  return base;
}

export function detectAppBasePath(pathname = typeof location !== 'undefined' ? location.pathname : '/') {
  if(typeof window !== 'undefined' && typeof window.__ugramBasePath === 'string' && window.__ugramBasePath) {
    return normalizeBasePath(window.__ugramBasePath);
  }
  let p = String(pathname || '/');
  if(/\/index\.html$/i.test(p)) {
    p = p.slice(0, -'index.html'.length) || '/';
  }
  const match = p.match(RAILS_ROUTE_SUFFIX_REGEX);
  const rawBase = match ? (p.slice(0, match.index) || '/') : p;
  return normalizeBasePath(rawBase);
}

let cachedBasePath;

export function ensureDocumentBaseElement(basePath = cachedBasePath || detectAppBasePath()) {
  if(typeof document === 'undefined' || !document.head) {
    return;
  }
  const normalized = normalizeBasePath(basePath);
  const existing = document.querySelector('base');
  if(existing) {
    if(existing.getAttribute('href') !== normalized) {
      existing.setAttribute('href', normalized);
    }
    return;
  }
  const baseEl = document.createElement('base');
  baseEl.href = normalized;
  document.head.insertBefore(baseEl, document.head.firstChild);
}

export function getAppBasePath() {
  if(!cachedBasePath) {
    cachedBasePath = detectAppBasePath();
    ensureDocumentBaseElement(cachedBasePath);
  }
  return cachedBasePath;
}

export function resetAppBasePathCache(nextBasePath) {
  cachedBasePath = nextBasePath ? normalizeBasePath(nextBasePath) : undefined;
}

function encodeSegment(value) {
  const str = String(value ?? '').trim();
  if(!str) {
    return '';
  }
  // Keep readable `@username` prefix unencoded while encoding unsafe characters.
  if(str.startsWith('@')) {
    return '@' + encodeURIComponent(str.slice(1));
  }
  return encodeURIComponent(str);
}

function decodeSegment(value) {
  try {
    return decodeURIComponent(String(value ?? ''));
  } catch(_err) {
    return String(value ?? '');
  }
}

export function buildAppRoutePath(route) {
  if(!route || route.resource === 'home') {
    return '';
  }
  switch(route.resource) {
    case 'chats': {
      const id = encodeSegment(route.id);
      if(!id) {
        return '';
      }
      let out = `chats/${id}`;
      if(route.threadId) {
        out += `/topics/${encodeSegment(route.threadId)}`;
      }
      if(route.messageId) {
        out += `/messages/${encodeSegment(route.messageId)}`;
      }
      return out;
    }
    case 'profiles': {
      const id = encodeSegment(route.id);
      if(!id) {
        return '';
      }
      return route.action === 'edit' ? `profiles/${id}/edit` : `profiles/${id}`;
    }
    case 'settings': {
      const section = encodeSegment(route.section);
      return section ? `settings/${section}` : 'settings';
    }
    case 'auth': {
      const step = encodeSegment(route.step);
      return step ? `auth/${step}` : 'auth';
    }
    case 'archived':
    case 'contacts':
    case 'calls':
    case 'search':
    case 'folders':
      return route.resource;
    default:
      return '';
  }
}

export function buildAppUrl(route, {
  basePath = getAppBasePath(),
  search = typeof location !== 'undefined' ? location.search : '',
  hash = ''
} = {}) {
  const base = normalizeBasePath(basePath);
  const rel = buildAppRoutePath(route);
  const cleanSearch = search && search !== '?' ? (search.startsWith('?') ? search : '?' + search) : '';
  const cleanHash = hash && hash !== '#' ? (hash.startsWith('#') ? hash : '#' + hash) : '';
  return `${base}${rel}${cleanSearch}${cleanHash}`;
}

export function parseLegacyHashToRoute(hash) {
  const raw = String(hash || '').trim();
  if(!raw || raw === '#') {
    return null;
  }
  const [pathPart, queryPart] = raw.split('?');
  const params = new URLSearchParams(queryPart || '');
  if(params.has('tgaddr') || params.has('tgWebAuthToken')) {
    return null;
  }
  const target = pathPart === '#/im' ? (params.get('p') || '') : pathPart.slice(1);
  if(!target) {
    return null;
  }
  const post = params.get('post');
  const message = params.get('message');
  const thread = params.get('thread');
  const messageId = post ? Number(post) : (message ? Number(message) : undefined);
  const threadId = thread ? Number(thread) : undefined;
  return {
    resource: 'chats',
    action: messageId ? 'message' : (threadId ? 'topic' : 'show'),
    id: decodeSegment(target),
    ...(Number.isFinite(threadId) ? {threadId} : {}),
    ...(Number.isFinite(messageId) ? {messageId} : {}),
    legacyPost: Boolean(post)
  };
}

export function parseAppRoute(
  pathname = typeof location !== 'undefined' ? location.pathname : '/',
  {basePath = getAppBasePath(), hash = typeof location !== 'undefined' ? location.hash : ''} = {}
) {
  const base = normalizeBasePath(basePath);
  let p = String(pathname || '/');
  if(/\/index\.html$/i.test(p)) {
    p = p.slice(0, -'index.html'.length) || '/';
  }
  let relative = p;
  if(base !== '/' && p.startsWith(base)) {
    relative = p.slice(base.length);
  } else if(base !== '/' && p === base.slice(0, -1)) {
    relative = '';
  } else {
    relative = p.replace(/^\/+/, '');
  }
  const segments = relative.split('/').filter(Boolean).map(decodeSegment);

  if(!segments.length) {
    return parseLegacyHashToRoute(hash) || {resource: 'home', action: 'index'};
  }

  const [resource, second, third, fourth, fifth, sixth] = segments;
  switch(resource.toLowerCase()) {
    case 'chats': {
      if(!second) {
        return {resource: 'home', action: 'index'};
      }
      const out = {resource: 'chats', action: 'show', id: second};
      if(third === 'topics' && fourth) {
        const tid = Number(fourth);
        if(Number.isFinite(tid)) {
          out.threadId = tid;
          out.action = 'topic';
        }
        if(fifth === 'messages' && sixth) {
          const mid = Number(sixth);
          if(Number.isFinite(mid)) {
            out.messageId = mid;
            out.action = 'message';
          }
        }
      } else if(third === 'messages' && fourth) {
        const mid = Number(fourth);
        if(Number.isFinite(mid)) {
          out.messageId = mid;
          out.action = 'message';
        }
      }
      return out;
    }
    case 'profiles': {
      if(!second) {
        return {resource: 'home', action: 'index'};
      }
      return {
        resource: 'profiles',
        action: third === 'edit' ? 'edit' : 'show',
        id: second
      };
    }
    case 'settings':
      return second ?
        {resource: 'settings', action: 'show', section: second.toLowerCase()} :
        {resource: 'settings', action: 'index'};
    case 'auth':
      return second ?
        {resource: 'auth', action: 'show', step: second.toLowerCase()} :
        {resource: 'auth', action: 'index'};
    case 'archived':
    case 'contacts':
    case 'calls':
    case 'search':
    case 'folders':
      return {resource: resource.toLowerCase(), action: 'index'};
    default:
      return parseLegacyHashToRoute(hash) || {resource: 'home', action: 'index'};
  }
}

export function routeFromSidebarTab(tab) {
  const ctorName = tab?.constructor?.name;
  if(ctorName && SIDEBAR_TAB_ROUTES[ctorName]) {
    return SIDEBAR_TAB_ROUTES[ctorName];
  }
  return null;
}

export function buildChatRouteFromPeer({peerId, username, threadId, messageId} = {}) {
  if(!peerId && !username) {
    return {resource: 'home'};
  }
  const id = username ? (String(username).startsWith('@') ? username : '@' + username) : String(peerId);
  return {
    resource: 'chats',
    id,
    ...(threadId ? {threadId} : {}),
    ...(messageId ? {messageId} : {})
  };
}
