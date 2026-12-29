const fs = require('node:fs');
const path = require('node:path');
const {
  AUTOMATION_CHANNELS,
  isWebContentsUsable,
  isWindowUsable,
  SERVICE_INTERNAL_CHANNELS
} = require('./multimodalConstants');

const AUTOMATION_SCHEMA_VERSION = 1;
const MAX_SEEN_KEYS = 5000;
const MAX_RUN_LOGS = 100;
const MAX_TIMELINE_ENTRIES = 40;
const DEFAULT_WAIT_TIMEOUT_MS = 300000;
const DEFAULT_ALBUM_DEBOUNCE_MS = 1200;
const DEFAULT_CLIPBOARD_POLL_MS = 1500;
const DEFAULT_TELEGRAM_RPC_TIMEOUT_MS = 15000;

const TRIGGER_DISPLAY_LABELS = {
  'x.like':            'X Like',
  'x.bookmark':        'X Bookmark',
  'reddit.upvote':     'Reddit Upvote',
  'reddit.save':       'Reddit Save',
  'whatsapp.incoming': 'WhatsApp',
  'telegram.incoming': 'Telegram',
  'clipboard.url':     'Clipboard',
  'manual.bridge':     'Quick Share'
};

function formatTriggerDisplayLabel(type) {
  return TRIGGER_DISPLAY_LABELS[type] || type || 'Trigger';
}

function sanitizeStatusText(text) {
  if(typeof text !== 'string') {
    return '';
  }
  const collapsed = text.replace(/\s+/g, ' ').trim();
  if(!collapsed) {
    return '';
  }
  return collapsed.length > 180 ? `${collapsed.slice(0, 177)}...` : collapsed;
}

function cloneTimeline(entries) {
  if(!Array.isArray(entries)) {
    return [];
  }
  return entries
    .filter((entry) => entry && typeof entry === 'object' && typeof entry.text === 'string' && entry.text)
    .map((entry) => ({
      at:     typeof entry.at === 'number' && Number.isFinite(entry.at) ? entry.at : null,
      status: typeof entry.status === 'string' ? entry.status : 'info',
      text:   entry.text,
      ...(entry.msgId !== undefined && entry.msgId !== null ? {msgId: entry.msgId} : {})
    }));
}

function cloneDeliveries(entries) {
  if(!Array.isArray(entries)) {
    return [];
  }
  return entries
    .filter((entry) => entry && typeof entry === 'object' && entry.peerId !== undefined && entry.peerId !== null)
    .map((entry) => ({
      peerId: entry.peerId,
      title:  typeof entry.title === 'string' ? entry.title : '',
      status: typeof entry.status === 'string' ? entry.status : 'pending',
      error:  typeof entry.error === 'string' && entry.error ? entry.error : null
    }));
}

function resolveTargetPeerTitle(peerId, targetPeers) {
  if(Array.isArray(targetPeers)) {
    const found = targetPeers.find((p) => String(p?.peerId ?? p?.id) === String(peerId));
    if(found && typeof found.title === 'string' && found.title.trim()) {
      return found.title.trim();
    }
  }
  return `Chat ${peerId}`;
}

function buildInitialDeliveries(targetPeerIds, targetPeers) {
  const ids = Array.isArray(targetPeerIds) ? targetPeerIds : [];
  return ids.map((peerId) => ({
    peerId,
    title:  resolveTargetPeerTitle(peerId, targetPeers),
    status: 'pending',
    error:  null
  }));
}

function buildDeliveriesFromForwardResult(targetPeerIds, targetPeers, forwardResult) {
  const ids = Array.isArray(targetPeerIds) ? targetPeerIds : [];
  const rawResults = Array.isArray(forwardResult?.results) ? forwardResult.results : null;

  if(!rawResults) {
    const ok = forwardResult?.forwarded !== false;
    return ids.map((peerId) => ({
      peerId,
      title:  resolveTargetPeerTitle(peerId, targetPeers),
      status: ok ? 'sent' : 'failed',
      error:  ok ? null : (forwardResult?.error || 'Forward failed')
    }));
  }

  const byPeerKey = new Map();
  for(const res of rawResults) {
    if(res && res.peerId !== undefined && res.peerId !== null) {
      byPeerKey.set(String(res.peerId), res);
    }
  }

  return ids.map((peerId) => {
    const res = byPeerKey.get(String(peerId));
    const ok = Boolean(res?.ok);
    return {
      peerId,
      title:  resolveTargetPeerTitle(peerId, targetPeers),
      status: ok ? 'sent' : 'failed',
      error:  ok ? null : (typeof res?.error === 'string' && res.error.trim() ? res.error.trim() : 'Forward failed')
    };
  });
}

function settleLiveTimelineEntries(target) {
  if(!target || !Array.isArray(target.timeline)) {
    return;
  }
  for(const entry of target.timeline) {
    if(entry.status === 'live') {
      entry.status = 'info';
    }
  }
}

function appendTimelineEntry(target, {at, status = 'info', text, msgId = null}) {
  if(!target || typeof text !== 'string' || !text.trim()) {
    return;
  }
  if(!Array.isArray(target.timeline)) {
    target.timeline = [];
  }

  const cleanText = text.trim();
  const last = target.timeline[target.timeline.length - 1];

  // Update live progress entry in-place when editing the same status message
  if(
    status === 'live' &&
    last &&
    last.status === 'live' &&
    ((msgId !== null && msgId !== undefined && last.msgId !== undefined && String(last.msgId) === String(msgId)) ||
      last.text === cleanText)
  ) {
    last.text = cleanText;
    last.at = at;
    return;
  }

  if(status !== 'info') {
    settleLiveTimelineEntries(target);
  }

  const nextEntry = {
    at,
    status,
    text: cleanText,
    ...(msgId !== null && msgId !== undefined ? {msgId} : {})
  };
  target.timeline.push(nextEntry);
  if(target.timeline.length > MAX_TIMELINE_ENTRIES) {
    target.timeline.splice(0, target.timeline.length - MAX_TIMELINE_ENTRIES);
  }
}

const VALID_TRIGGER_TYPES = new Set([
  'x.like',
  'x.bookmark',
  'reddit.upvote',
  'reddit.save',
  'whatsapp.incoming',
  'telegram.incoming',
  'clipboard.url',
  'manual.bridge'
]);

const VALID_ACTION_TYPES = new Set([
  'telegram.send',
  'telegram.waitReplyAndForward',
  'telegram.forward',
  'bridge.share',
  'clipboard.copy',
  'notify'
]);

const VALID_MEDIA_FILTERS = new Set(['any', 'media', 'video', 'photo', 'document', 'link']);

function createEmptyStore() {
  return {
    version:       AUTOMATION_SCHEMA_VERSION,
    masterEnabled: true,
    rules:         [],
    seenKeys:      {},
    pendingJobs:   [],
    runs:          []
  };
}

function normalizePeerId(value) {
  if(value === null || value === undefined || value === '') {
    return null;
  }
  if(typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  const str = String(value).trim();
  if(!str) {
    return null;
  }
  if(/^-?\d+$/.test(str)) {
    const num = Number(str);
    if(Number.isSafeInteger(num)) {
      return num;
    }
  }
  return str;
}

function normalizeStringArray(values) {
  if(!Array.isArray(values)) {
    return [];
  }
  const seen = new Set();
  const out = [];
  for(const raw of values) {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if(!trimmed) {
      continue;
    }
    const lower = trimmed.toLowerCase();
    if(seen.has(lower)) {
      continue;
    }
    seen.add(lower);
    out.push(trimmed);
  }
  return out;
}

function normalizeTargetPeers(targetPeerIds, targetPeers) {
  const peerMap = new Map();

  if(Array.isArray(targetPeers)) {
    for(const entry of targetPeers) {
      const peerId = normalizePeerId(entry?.peerId ?? entry?.id);
      if(peerId === null) {
        continue;
      }
      const key = String(peerId);
      peerMap.set(key, {
        peerId,
        title: typeof entry?.title === 'string' ? entry.title.trim() : ''
      });
    }
  }

  if(Array.isArray(targetPeerIds)) {
    for(const rawId of targetPeerIds) {
      const peerId = normalizePeerId(rawId);
      if(peerId === null) {
        continue;
      }
      const key = String(peerId);
      if(!peerMap.has(key)) {
        peerMap.set(key, {peerId, title: ''});
      }
    }
  }

  const normalizedPeers = Array.from(peerMap.values());
  return {
    targetPeerIds: normalizedPeers.map((p) => p.peerId),
    targetPeers:   normalizedPeers
  };
}

function normalizeAction(raw) {
  if(!raw || typeof raw !== 'object' || !VALID_ACTION_TYPES.has(raw.type)) {
    return null;
  }

  if(raw.type === 'telegram.send') {
    return {
      type:      'telegram.send',
      peerId:    normalizePeerId(raw.peerId),
      peerTitle: typeof raw.peerTitle === 'string' ? raw.peerTitle.trim() : '',
      template:  typeof raw.template === 'string' && raw.template.trim() ? raw.template : '{{url}}'
    };
  }

  if(raw.type === 'telegram.waitReplyAndForward') {
    const targets = normalizeTargetPeers(raw.targetPeerIds, raw.targetPeers);
    const timeoutMs = Number(raw.timeoutMs);
    return {
      type:          'telegram.waitReplyAndForward',
      botPeerId:     normalizePeerId(raw.botPeerId),
      botPeerTitle:  typeof raw.botPeerTitle === 'string' ? raw.botPeerTitle.trim() : '',
      template:      typeof raw.template === 'string' && raw.template.trim() ? raw.template : '{{url}}',
      targetPeerIds: targets.targetPeerIds,
      targetPeers:   targets.targetPeers,
      mediaOnly:     raw.mediaOnly !== false,
      dropAuthor:    Boolean(raw.dropAuthor),
      timeoutMs:     Number.isFinite(timeoutMs) && timeoutMs >= 1000 ? Math.round(timeoutMs) : DEFAULT_WAIT_TIMEOUT_MS
    };
  }

  if(raw.type === 'telegram.forward') {
    const targets = normalizeTargetPeers(raw.targetPeerIds, raw.targetPeers);
    return {
      type:          'telegram.forward',
      targetPeerIds: targets.targetPeerIds,
      targetPeers:   targets.targetPeers,
      dropAuthor:    Boolean(raw.dropAuthor)
    };
  }

  if(raw.type === 'bridge.share') {
    const target = typeof raw.target === 'string' && ['telegram', 'x', 'whatsapp', 'reddit', 'bridge'].includes(raw.target)
      ? raw.target
      : 'telegram';
    return {
      type:      'bridge.share',
      target,
      template:  typeof raw.template === 'string' ? raw.template : '{{text}}\n{{url}}',
      switchTab: Boolean(raw.switchTab)
    };
  }

  if(raw.type === 'clipboard.copy') {
    return {
      type:     'clipboard.copy',
      template: typeof raw.template === 'string' && raw.template.trim() ? raw.template : '{{url}}'
    };
  }

  return {
    type:     'notify',
    template: typeof raw.template === 'string' && raw.template.trim() ? raw.template : 'Automation triggered from {{source}}'
  };
}

function normalizeTrigger(raw) {
  const type = typeof raw?.type === 'string' && VALID_TRIGGER_TYPES.has(raw.type)
    ? raw.type
    : 'x.like';
  const mediaFilter = typeof raw?.mediaFilter === 'string' && VALID_MEDIA_FILTERS.has(raw.mediaFilter)
    ? raw.mediaFilter
    : 'any';

  return {
    type,
    sourcePeerId:    normalizePeerId(raw?.sourcePeerId),
    sourcePeerTitle: typeof raw?.sourcePeerTitle === 'string' ? raw.sourcePeerTitle.trim() : '',
    sourceAuthor:    typeof raw?.sourceAuthor === 'string' ? raw.sourceAuthor.trim() : '',
    mediaFilter,
    scanLikesPage:   Boolean(raw?.scanLikesPage)
  };
}

function normalizeFilters(raw) {
  return {
    onlyWithLinks:   Boolean(raw?.onlyWithLinks),
    onlyWithMedia:   Boolean(raw?.onlyWithMedia),
    domains:         normalizeStringArray(raw?.domains).map((d) => d.toLowerCase()),
    keywordIncludes: normalizeStringArray(raw?.keywordIncludes),
    keywordExcludes: normalizeStringArray(raw?.keywordExcludes),
    dedupe:          raw?.dedupe !== false
  };
}

function normalizeStats(raw) {
  return {
    triggered: Math.max(0, Number(raw?.triggered) || 0),
    succeeded: Math.max(0, Number(raw?.succeeded) || 0),
    skipped:   Math.max(0, Number(raw?.skipped) || 0),
    failed:    Math.max(0, Number(raw?.failed) || 0),
    lastRunAt: typeof raw?.lastRunAt === 'number' && Number.isFinite(raw.lastRunAt) ? raw.lastRunAt : null
  };
}

function normalizeRule(input, existing = null, nowFn = () => Date.now()) {
  if(!input || typeof input !== 'object') {
    throw new Error('Automation rule must be an object');
  }

  const ts = nowFn();
  const id = typeof input.id === 'string' && input.id.trim()
    ? input.id.trim()
    : (existing?.id || `rule_${ts}_${Math.random().toString(36).slice(2, 8)}`);

  const name = typeof input.name === 'string' && input.name.trim()
    ? input.name.trim().slice(0, 120)
    : (existing?.name || 'Untitled Automation');

  const description = typeof input.description === 'string'
    ? input.description.trim().slice(0, 400)
    : (existing?.description || '');

  const actions = Array.isArray(input.actions)
    ? input.actions.map(normalizeAction).filter(Boolean)
    : (Array.isArray(existing?.actions) ? existing.actions.map(normalizeAction).filter(Boolean) : []);

  return {
    id,
    name,
    description,
    enabled:    typeof input.enabled === 'boolean' ? input.enabled : (existing ? Boolean(existing.enabled) : true),
    templateId: typeof input.templateId === 'string' && input.templateId.trim()
      ? input.templateId.trim()
      : (existing?.templateId || null),
    createdAt:  typeof existing?.createdAt === 'number'
      ? existing.createdAt
      : (typeof input.createdAt === 'number' ? input.createdAt : ts),
    updatedAt:  ts,
    stats:      normalizeStats(existing?.stats || input.stats),
    trigger:    normalizeTrigger(input.trigger || existing?.trigger),
    filters:    normalizeFilters(input.filters || existing?.filters),
    actions
  };
}

function extractUrlsFromText(text) {
  if(typeof text !== 'string' || !text.trim()) {
    return [];
  }
  const matches = text.match(/https?:\/\/[^\s<>()]+/gi) || [];
  return matches.map((m) => m.replace(/[),.!?;:]+$/, ''));
}

function extractHostname(urlString) {
  if(typeof urlString !== 'string' || !urlString.trim()) {
    return '';
  }
  try {
    return new URL(urlString.trim()).hostname.toLowerCase();
  } catch(error) {
    return '';
  }
}

function renderAutomationTemplate(template, event = {}) {
  const raw = typeof template === 'string' ? template : '';
  const values = {
    url:    typeof event?.url === 'string' ? event.url.trim() : '',
    text:   typeof event?.text === 'string' ? event.text.trim() : '',
    title:  typeof event?.title === 'string' ? event.title.trim() : '',
    author: typeof event?.author === 'string' ? event.author.trim() : '',
    source: typeof event?.source === 'string' ? event.source.trim() : ''
  };

  const rendered = raw.replace(/\{\{\s*(url|text|title|author|source)\s*\}\}/gi, (_match, key) => {
    return values[key.toLowerCase()] || '';
  });

  return rendered
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function matchesTrigger(rule, event) {
  if(!rule?.trigger || !event?.type) {
    return false;
  }

  if(rule.trigger.type !== event.type) {
    return false;
  }

  if(event.type === 'x.like' && event.fromLikesPage && !rule.trigger.scanLikesPage) {
    return false;
  }

  if(event.type === 'telegram.incoming') {
    const sourcePeerId = rule.trigger.sourcePeerId;
    if(sourcePeerId !== null && sourcePeerId !== undefined && sourcePeerId !== '') {
      if(String(event.peerId) !== String(sourcePeerId)) {
        return false;
      }
    }

    const mediaFilter = rule.trigger.mediaFilter || 'any';
    if(mediaFilter === 'media' && !event.hasMedia) {
      return false;
    }
    if(mediaFilter === 'video' && event.mediaType !== 'video') {
      return false;
    }
    if(mediaFilter === 'photo' && event.mediaType !== 'photo') {
      return false;
    }
    if(mediaFilter === 'document' && event.mediaType !== 'document') {
      return false;
    }
    if(mediaFilter === 'link') {
      const hasLink = Boolean(event.url) || extractUrlsFromText(event.text).length > 0;
      if(!hasLink) {
        return false;
      }
    }
  }

  if(event.type === 'whatsapp.incoming' && rule.trigger.sourceAuthor) {
    const needle = rule.trigger.sourceAuthor.toLowerCase();
    const author = String(event.author || '').toLowerCase();
    if(!author.includes(needle)) {
      return false;
    }
  }

  return true;
}

function matchesAutomationFilters(rule, event = {}) {
  const filters = rule?.filters || {};
  const urls = [];
  if(typeof event.url === 'string' && event.url.trim()) {
    urls.push(event.url.trim());
  }
  for(const extracted of extractUrlsFromText(event.text)) {
    if(!urls.includes(extracted)) {
      urls.push(extracted);
    }
  }

  if(filters.onlyWithLinks && urls.length === 0) {
    return {matched: false, reason: 'No link in event'};
  }

  if(filters.onlyWithMedia && !event.hasMedia) {
    return {matched: false, reason: 'No media in event'};
  }

  if(Array.isArray(filters.domains) && filters.domains.length > 0) {
    const hosts = urls.map(extractHostname).filter(Boolean);
    const matchesDomain = hosts.some((host) => filters.domains.some((rawDomain) => {
      const domain = rawDomain.toLowerCase().replace(/^\.+/, '');
      return host === domain || host.endsWith(`.${domain}`);
    }));
    if(!matchesDomain) {
      return {matched: false, reason: 'Domain did not match filter'};
    }
  }

  const haystack = [event.text, event.title, event.url, event.author]
    .filter((part) => typeof part === 'string' && part.trim())
    .join('\n')
    .toLowerCase();

  if(Array.isArray(filters.keywordIncludes) && filters.keywordIncludes.length > 0) {
    const includesMatch = filters.keywordIncludes.some((kw) => haystack.includes(kw.toLowerCase()));
    if(!includesMatch) {
      return {matched: false, reason: 'Missing required keyword'};
    }
  }

  if(Array.isArray(filters.keywordExcludes) && filters.keywordExcludes.length > 0) {
    const excluded = filters.keywordExcludes.find((kw) => haystack.includes(kw.toLowerCase()));
    if(excluded) {
      return {matched: false, reason: `Excluded keyword matched: ${excluded}`};
    }
  }

  return {matched: true, reason: null};
}

function buildSeenKey(ruleId, event = {}) {
  const raw = (typeof event.itemKey === 'string' && event.itemKey.trim()) ||
    (typeof event.url === 'string' && event.url.trim()) ||
    (event.peerId !== undefined && event.mid !== undefined ? `${event.peerId}:${event.mid}` : '') ||
    (typeof event.text === 'string' && event.text.trim().slice(0, 180));
  if(!raw) {
    return '';
  }
  return `${ruleId}::${raw}`;
}

function pruneSeenKeys(seenKeys, maxEntries = MAX_SEEN_KEYS) {
  const entries = Object.entries(seenKeys || {});
  if(entries.length <= maxEntries) {
    return seenKeys;
  }
  entries.sort((a, b) => (Number(a[1]) || 0) - (Number(b[1]) || 0));
  const keep = entries.slice(entries.length - maxEntries);
  const next = {};
  for(const [k, v] of keep) {
    next[k] = v;
  }
  return next;
}

function buildSyntheticTestEvent(rule, nowFn = () => Date.now()) {
  const type = rule?.trigger?.type || 'x.like';
  const ts = nowFn();
  if(type === 'x.like' || type === 'x.bookmark') {
    return {
      type,
      itemKey:   `https://x.com/ugram_demo/status/${ts}`,
      url:       `https://x.com/ugram_demo/status/${ts}`,
      text:      'Sample X post with video clip',
      title:     '',
      author:    '@ugram_demo',
      hasMedia:  true,
      source:    'x',
      timestamp: ts
    };
  }
  if(type === 'reddit.upvote' || type === 'reddit.save') {
    return {
      type,
      itemKey:   `https://www.reddit.com/r/programming/comments/demo_${ts}/sample_post/`,
      url:       `https://www.reddit.com/r/programming/comments/demo_${ts}/sample_post/`,
      text:      '',
      title:     'Sample Reddit Post',
      author:    'u/ugram_demo',
      hasMedia:  true,
      source:    'reddit',
      timestamp: ts
    };
  }
  if(type === 'whatsapp.incoming') {
    return {
      type,
      itemKey:   `wa:demo_${ts}`,
      url:       'https://example.com/shared',
      text:      'Sample WhatsApp message https://example.com/shared',
      title:     '',
      author:    rule?.trigger?.sourceAuthor || 'Demo Contact',
      hasMedia:  false,
      source:    'whatsapp',
      timestamp: ts
    };
  }
  if(type === 'telegram.incoming') {
    return {
      type,
      itemKey:   `tg:${rule?.trigger?.sourcePeerId ?? 1001}:${ts}`,
      peerId:    rule?.trigger?.sourcePeerId ?? 1001,
      mid:       1001,
      mids:      [1001],
      text:      'Sample Telegram message https://example.com/tg',
      url:       'https://example.com/tg',
      title:     rule?.trigger?.sourcePeerTitle || 'Demo Chat',
      author:    rule?.trigger?.sourcePeerTitle || 'Demo Chat',
      hasMedia:  true,
      mediaType: rule?.trigger?.mediaFilter && rule.trigger.mediaFilter !== 'any' && rule.trigger.mediaFilter !== 'media' && rule.trigger.mediaFilter !== 'link'
        ? rule.trigger.mediaFilter
        : 'video',
      source:    'telegram',
      timestamp: ts
    };
  }
  return {
    type,
    itemKey:   `https://x.com/ugram_demo/status/${ts}`,
    url:       `https://x.com/ugram_demo/status/${ts}`,
    text:      'Sample link from Ugram Automation test',
    title:     'Sample Item',
    author:    '@ugram_demo',
    hasMedia:  false,
    source:    type === 'clipboard.url' ? 'clipboard' : 'bridge',
    timestamp: ts
  };
}

function loadStore(storePath, nowFn = () => Date.now()) {
  const store = createEmptyStore();
  if(typeof storePath !== 'string' || !storePath.trim()) {
    return store;
  }

  try {
    if(!fs.existsSync(storePath)) {
      return store;
    }
    const raw = fs.readFileSync(storePath, 'utf8');
    const parsed = JSON.parse(raw);
    if(!parsed || typeof parsed !== 'object') {
      return store;
    }

    store.version = AUTOMATION_SCHEMA_VERSION;
    store.masterEnabled = parsed.masterEnabled !== false;

    if(Array.isArray(parsed.rules)) {
      const seenRuleIds = new Set();
      for(const rawRule of parsed.rules) {
        try {
          const normalized = normalizeRule(rawRule, null, nowFn);
          if(seenRuleIds.has(normalized.id)) {
            continue;
          }
          seenRuleIds.add(normalized.id);
          // Preserve exact stored updatedAt when loading from disk
          if(typeof rawRule.updatedAt === 'number') {
            normalized.updatedAt = rawRule.updatedAt;
          }
          store.rules.push(normalized);
        } catch(error) {}
      }
    }

    if(parsed.seenKeys && typeof parsed.seenKeys === 'object' && !Array.isArray(parsed.seenKeys)) {
      const cleaned = {};
      for(const [k, v] of Object.entries(parsed.seenKeys)) {
        if(typeof k === 'string' && k) {
          cleaned[k] = typeof v === 'number' && Number.isFinite(v) ? v : nowFn();
        }
      }
      store.seenKeys = pruneSeenKeys(cleaned, MAX_SEEN_KEYS);
    }

    const currentTs = nowFn();
    if(Array.isArray(parsed.pendingJobs)) {
      store.pendingJobs = parsed.pendingJobs
        .filter((job) => job && typeof job === 'object' && job.id && job.botPeerId != null && (job.expiresAt || 0) > currentTs)
        .map((job) => ({
          ...job,
          status:              'waiting',
          collectingGroupedId: null,
          collectedMids:       [],
          lastStatusText:      typeof job.lastStatusText === 'string' ? job.lastStatusText : null,
          lastStatusAt:        typeof job.lastStatusAt === 'number' && Number.isFinite(job.lastStatusAt) ? job.lastStatusAt : null,
          liveStatusMid:       job.liveStatusMid ?? null,
          timeline:            cloneTimeline(job.timeline),
          deliveries:          Array.isArray(job.deliveries) && job.deliveries.length > 0
            ? cloneDeliveries(job.deliveries)
            : buildInitialDeliveries(job.targetPeerIds, job.targetPeers)
        }));
    }

    if(Array.isArray(parsed.runs)) {
      store.runs = parsed.runs
        .filter((r) => r && typeof r === 'object' && r.id)
        .slice(0, MAX_RUN_LOGS)
        .map((r) => ({
          ...r,
          lastStatusText: typeof r.lastStatusText === 'string' ? r.lastStatusText : null,
          lastStatusAt:   typeof r.lastStatusAt === 'number' && Number.isFinite(r.lastStatusAt) ? r.lastStatusAt : null,
          timeline:       cloneTimeline(r.timeline),
          deliveries:     cloneDeliveries(r.deliveries)
        }));
    }
  } catch(error) {
    console.warn(`Failed to load automation store (${storePath}):`, error?.message || error);
  }

  return store;
}

function createAutomationEngine({
  storePath = null,
  mainWindow = null,
  multimodal = null,
  shareBridge = null,
  ipcMain = null,
  clipboard = null,
  Notification = null,
  now = () => Date.now(),
  albumDebounceMs = DEFAULT_ALBUM_DEBOUNCE_MS,
  clipboardPollMs = DEFAULT_CLIPBOARD_POLL_MS,
  telegramRpcTimeoutMs = DEFAULT_TELEGRAM_RPC_TIMEOUT_MS
} = {}) {
  const store = loadStore(storePath, now);
  const pendingTelegramRpcs = new Map();
  const albumTimers = new Map();
  const incomingAlbumBuckets = new Map();
  const registeredIpc = [];
  let rpcCounter = 0;
  let runCounter = 0;
  let jobCounter = 0;
  let clipboardTimer = null;
  let lastClipboardText = '';
  let expiryTimer = null;
  let destroyed = false;

  function saveStore() {
    if(typeof storePath !== 'string' || !storePath.trim()) {
      return;
    }

    try {
      fs.mkdirSync(path.dirname(storePath), {recursive: true});
      const payload = JSON.stringify({
        version:       store.version,
        masterEnabled: store.masterEnabled,
        rules:         store.rules,
        seenKeys:      store.seenKeys,
        pendingJobs:   store.pendingJobs,
        runs:          store.runs
      }, null, 2);
      const tmpPath = `${storePath}.tmp.${process.pid}.${now()}`;
      fs.writeFileSync(tmpPath, payload, {encoding: 'utf8', mode: 0o600});
      fs.renameSync(tmpPath, storePath);
    } catch(error) {
      console.warn(`Failed to save automation store (${storePath}):`, error?.message || error);
    }
  }

  function hasTelegramWatchers() {
    if(!store.masterEnabled) {
      return false;
    }
    if(store.pendingJobs.length > 0) {
      return true;
    }
    return store.rules.some((rule) => rule.enabled && rule.trigger?.type === 'telegram.incoming');
  }

  function getState() {
    return {
      version:             store.version,
      masterEnabled:       store.masterEnabled,
      rules:               store.rules.map((r) => ({
        ...r,
        stats:   {...r.stats},
        trigger: {...r.trigger},
        filters: {
          ...r.filters,
          domains:         [...r.filters.domains],
          keywordIncludes: [...r.filters.keywordIncludes],
          keywordExcludes: [...r.filters.keywordExcludes]
        },
        actions: r.actions.map((a) => ({
          ...a,
          ...(Array.isArray(a.targetPeerIds) ? {targetPeerIds: [...a.targetPeerIds]} : {}),
          ...(Array.isArray(a.targetPeers) ? {targetPeers: a.targetPeers.map((p) => ({...p}))} : {})
        }))
      })),
      pendingJobs:         store.pendingJobs.map((j) => ({
        ...j,
        targetPeerIds: [...(j.targetPeerIds || [])],
        targetPeers:   Array.isArray(j.targetPeers) ? j.targetPeers.map((p) => ({...p})) : [],
        sourceEvent:   j.sourceEvent && typeof j.sourceEvent === 'object' ? {...j.sourceEvent} : null,
        timeline:      cloneTimeline(j.timeline),
        deliveries:    cloneDeliveries(j.deliveries)
      })),
      runs:                store.runs.slice(0, MAX_RUN_LOGS).map((r) => ({
        ...r,
        steps:      Array.isArray(r.steps) ? r.steps.map((s) => ({...s})) : [],
        timeline:   cloneTimeline(r.timeline),
        deliveries: cloneDeliveries(r.deliveries)
      })),
      seenCount:           Object.keys(store.seenKeys).length,
      hasTelegramWatchers: hasTelegramWatchers()
    };
  }

  function getTelegramWebContents() {
    if(multimodal && typeof multimodal.getWebContents === 'function') {
      try {
        const wc = multimodal.getWebContents('telegram', {createIfMissing: false});
        if(isWebContentsUsable(wc)) {
          return wc;
        }
      } catch(error) {}
    }
    if(isWindowUsable(mainWindow) && isWebContentsUsable(mainWindow.webContents)) {
      return mainWindow.webContents;
    }
    return null;
  }

  function emitStateChange() {
    if(destroyed) {
      return;
    }
    const snapshot = getState();
    const sentTo = new Set();

    if(isWindowUsable(mainWindow) && isWebContentsUsable(mainWindow.webContents)) {
      mainWindow.webContents.send?.(AUTOMATION_CHANNELS.stateChanged, snapshot);
      sentTo.add(mainWindow.webContents);
    }

    const tgWc = getTelegramWebContents();
    if(tgWc && !sentTo.has(tgWc)) {
      tgWc.send?.(AUTOMATION_CHANNELS.stateChanged, snapshot);
    }
  }

  function pushRunLog(entry) {
    store.runs.unshift(entry);
    if(store.runs.length > MAX_RUN_LOGS) {
      store.runs.length = MAX_RUN_LOGS;
    }
  }

  function findRule(ruleId) {
    return store.rules.find((r) => r.id === ruleId) || null;
  }

  function findRun(runId) {
    return store.runs.find((r) => r.id === runId) || null;
  }

  function clearSeenKey(seenKey) {
    if(typeof seenKey === 'string' && seenKey && Object.prototype.hasOwnProperty.call(store.seenKeys, seenKey)) {
      delete store.seenKeys[seenKey];
      return true;
    }
    return false;
  }

  function recordProgress(job, run, {at = now(), status = 'info', text, msgId = null, updateLastStatus = false}) {
    if(!text) {
      return;
    }
    if(job) {
      appendTimelineEntry(job, {at, status, text, msgId});
      if(updateLastStatus) {
        job.lastStatusText = text;
        job.lastStatusAt = at;
      }
    }
    if(run) {
      appendTimelineEntry(run, {at, status, text, msgId});
      if(updateLastStatus) {
        run.lastStatusText = text;
        run.lastStatusAt = at;
      }
    }
  }

  function pruneExpiredPendingJobs() {
    const currentTs = now();
    let changed = false;

    for(let i = store.pendingJobs.length - 1; i >= 0; i--) {
      const job = store.pendingJobs[i];
      if(job.status === 'forwarding') {
        continue;
      }
      if((job.expiresAt || 0) <= currentTs) {
        const timer = albumTimers.get(job.id);
        if(timer) {
          clearTimeout(timer);
          albumTimers.delete(job.id);
        }
        store.pendingJobs.splice(i, 1);
        const rule = findRule(job.ruleId);
        if(rule) {
          rule.stats.failed += 1;
        }
        const run = findRun(job.runId);
        clearSeenKey(job.seenKey || run?.seenKey);
        if(run && (run.status === 'waiting_reply' || run.status === 'running')) {
          run.status = 'failed';
          run.error = 'Timed out waiting for Telegram chat reply';
          run.finishedAt = currentTs;
          appendTimelineEntry(run, {at: currentTs, status: 'error', text: run.error});
        }
        changed = true;
      }
    }

    if(changed) {
      saveStore();
      emitStateChange();
    }
    return changed;
  }

  async function requestTelegramRuntime(action, payload = {}, timeoutMs = telegramRpcTimeoutMs) {
    const tgWc = getTelegramWebContents();
    if(!tgWc || typeof tgWc.send !== 'function') {
      throw new Error('Telegram view is not ready');
    }

    const requestId = `tg-auto-${now()}-${++rpcCounter}`;

    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingTelegramRpcs.delete(requestId);
        reject(new Error(`Timed out waiting for Telegram automation action: ${action}`));
      }, timeoutMs);

      pendingTelegramRpcs.set(requestId, {
        resolve: (result) => {
          clearTimeout(timer);
          pendingTelegramRpcs.delete(requestId);
          resolve(result);
        },
        reject: (err) => {
          clearTimeout(timer);
          pendingTelegramRpcs.delete(requestId);
          reject(err);
        }
      });

      try {
        tgWc.send(AUTOMATION_CHANNELS.telegramRequest, {requestId, action, payload});
      } catch(error) {
        clearTimeout(timer);
        pendingTelegramRpcs.delete(requestId);
        reject(error);
      }
    });
  }

  function showNotification(title, body) {
    if(!Notification) {
      return false;
    }
    try {
      if(typeof Notification.isSupported === 'function' && !Notification.isSupported()) {
        return false;
      }
      const notif = new Notification({title: title || 'Ugram Automation', body: body || ''});
      notif.show?.();
      return true;
    } catch(error) {
      return false;
    }
  }

  async function flushPendingJobForward(jobId) {
    const timer = albumTimers.get(jobId);
    if(timer) {
      clearTimeout(timer);
      albumTimers.delete(jobId);
    }

    const idx = store.pendingJobs.findIndex((j) => j.id === jobId);
    if(idx === -1) {
      return null;
    }

    const job = store.pendingJobs[idx];
    const mids = Array.from(new Set(job.collectedMids || [])).sort((a, b) => Number(a) - Number(b));
    if(mids.length === 0) {
      return null;
    }

    job.status = 'forwarding';
    const rule = findRule(job.ruleId);
    const run = findRun(job.runId);
    const itemLabel = mids.length === 1 ? '1 item' : `${mids.length} items`;
    const destCount = Array.isArray(job.targetPeerIds) ? job.targetPeerIds.length : 0;
    const destLabel = destCount === 1 ? '1 destination' : `${destCount} destinations`;
    recordProgress(job, run, {
      at:               now(),
      status:           'live',
      text:             `Forwarding ${itemLabel} to ${destLabel}...`,
      updateLastStatus: true
    });
    emitStateChange();

    try {
      if(!Array.isArray(job.targetPeerIds) || job.targetPeerIds.length === 0) {
        throw new Error('No target chats/channels configured for forwarding');
      }

      const forwardResult = await requestTelegramRuntime('forward', {
        fromPeerId:    job.botPeerId,
        targetPeerIds: job.targetPeerIds,
        mids,
        dropAuthor:    Boolean(job.dropAuthor)
      });

      const currentIdx = store.pendingJobs.findIndex((j) => j.id === jobId);
      if(currentIdx !== -1) {
        store.pendingJobs.splice(currentIdx, 1);
      }

      const finishTs = now();
      const deliveries = buildDeliveriesFromForwardResult(job.targetPeerIds, job.targetPeers, forwardResult);
      const sentCount = deliveries.filter((d) => d.status === 'sent').length;
      const failedDeliveries = deliveries.filter((d) => d.status === 'failed');

      if(run) {
        run.deliveries = deliveries;
        run.finishedAt = finishTs;
        run.steps.push({
          type:          'telegram.forwardedReply',
          fromPeerId:    job.botPeerId,
          targetPeerIds: [...job.targetPeerIds],
          mids,
          dropAuthor:    Boolean(job.dropAuthor),
          deliveries:    cloneDeliveries(deliveries)
        });
      }

      if(failedDeliveries.length === 0 && sentCount > 0) {
        if(rule) {
          rule.stats.succeeded += 1;
          rule.stats.lastRunAt = finishTs;
        }
        if(run) {
          run.status = 'succeeded';
          run.error = null;
          appendTimelineEntry(run, {
            at:     finishTs,
            status: 'done',
            text:   `Forwarded ${itemLabel} to ${sentCount} ${sentCount === 1 ? 'destination' : 'destinations'}`
          });
        }
        saveStore();
        emitStateChange();
        return {jobId, forwarded: true, mids, targetPeerIds: job.targetPeerIds, deliveries, forwardResult};
      }

      const failureSummary = failedDeliveries
        .map((d) => `${d.title}: ${d.error || 'Forward failed'}`)
        .join('; ');

      if(sentCount > 0) {
        if(rule) {
          rule.stats.failed += 1;
          rule.stats.lastRunAt = finishTs;
        }
        if(run) {
          run.status = 'partial';
          run.error = failureSummary;
          appendTimelineEntry(run, {
            at:     finishTs,
            status: 'warn',
            text:   `Forwarded to ${sentCount}/${deliveries.length} destinations (${failedDeliveries.length} failed)`
          });
        }
        saveStore();
        emitStateChange();
        return {
          jobId,
          forwarded:     true,
          partial:       true,
          mids,
          targetPeerIds: job.targetPeerIds,
          deliveries,
          error:         failureSummary,
          forwardResult
        };
      }

      // All destinations failed -> release dedupe seenKey so item can be retried
      clearSeenKey(job.seenKey || run?.seenKey);
      if(rule) {
        rule.stats.failed += 1;
        rule.stats.lastRunAt = finishTs;
      }
      if(run) {
        run.status = 'failed';
        run.error = failureSummary || 'Failed to forward reply';
        appendTimelineEntry(run, {
          at:     finishTs,
          status: 'error',
          text:   run.error
        });
      }
      saveStore();
      emitStateChange();
      return {
        jobId,
        forwarded:  false,
        deliveries,
        error:      failureSummary || 'Failed to forward reply',
        forwardResult
      };
    } catch(error) {
      const currentIdx = store.pendingJobs.findIndex((j) => j.id === jobId);
      if(currentIdx !== -1) {
        store.pendingJobs.splice(currentIdx, 1);
      }
      const finishTs = now();
      const errMsg = error?.message || 'Failed to forward reply';
      clearSeenKey(job.seenKey || run?.seenKey);
      if(rule) {
        rule.stats.failed += 1;
        rule.stats.lastRunAt = finishTs;
      }
      if(run) {
        run.status = 'failed';
        run.error = errMsg;
        run.finishedAt = finishTs;
        run.deliveries = (job.targetPeerIds || []).map((peerId) => ({
          peerId,
          title:  resolveTargetPeerTitle(peerId, job.targetPeers),
          status: 'failed',
          error:  errMsg
        }));
        appendTimelineEntry(run, {
          at:     finishTs,
          status: 'error',
          text:   errMsg
        });
      }
      saveStore();
      emitStateChange();
      return {jobId, forwarded: false, error: errMsg};
    }
  }

  async function executeRuleForEvent(rule, event, {bypassDedupe = false, isTest = false} = {}) {
    const filterResult = matchesAutomationFilters(rule, event);
    if(!filterResult.matched) {
      rule.stats.skipped += 1;
      if(isTest) {
        const skippedRun = {
          id:          `run_${now()}_${++runCounter}`,
          ruleId:      rule.id,
          ruleName:    rule.name,
          triggerType: event.type,
          source:      event.source || '',
          url:         event.url || '',
          summary:     event.title || (event.text || '').slice(0, 120) || event.url || event.type,
          status:      'skipped',
          isTest:      true,
          steps:       [],
          error:       filterResult.reason,
          startedAt:   now(),
          finishedAt:  now()
        };
        pushRunLog(skippedRun);
        saveStore();
        emitStateChange();
        return skippedRun;
      }
      saveStore();
      emitStateChange();
      return null;
    }

    const seenKey = buildSeenKey(rule.id, event);
    let recordedSeenKey = null;
    if(!bypassDedupe && rule.filters.dedupe !== false && seenKey) {
      if(Object.prototype.hasOwnProperty.call(store.seenKeys, seenKey)) {
        rule.stats.skipped += 1;
        saveStore();
        emitStateChange();
        return null;
      }
      store.seenKeys[seenKey] = now();
      store.seenKeys = pruneSeenKeys(store.seenKeys, MAX_SEEN_KEYS);
      recordedSeenKey = seenKey;
    }

    const startTs = now();
    rule.stats.triggered += 1;
    rule.stats.lastRunAt = startTs;

    const runEntry = {
      id:             `run_${startTs}_${++runCounter}`,
      ruleId:         rule.id,
      ruleName:       rule.name,
      triggerType:    event.type,
      source:         event.source || '',
      url:            event.url || '',
      summary:        event.title || (event.text || '').slice(0, 120) || event.url || event.type,
      status:         'running',
      isTest:         Boolean(isTest),
      steps:          [],
      timeline:       [
        {
          at:     startTs,
          status: 'done',
          text:   `Triggered from ${formatTriggerDisplayLabel(event.type)}`
        }
      ],
      lastStatusText: null,
      lastStatusAt:   null,
      deliveries:     [],
      botPeerId:      null,
      botPeerTitle:   '',
      sentMid:        null,
      seenKey:        recordedSeenKey,
      error:          null,
      startedAt:      startTs,
      finishedAt:     null
    };
    pushRunLog(runEntry);

    let hasAsyncPendingJob = false;
    let hasPartialFailure = false;

    try {
      for(const action of rule.actions) {
        if(action.type === 'telegram.send') {
          if(action.peerId === null || action.peerId === undefined) {
            throw new Error('Telegram Send action requires a destination chat');
          }
          const text = renderAutomationTemplate(action.template || '{{url}}', event);
          if(!text) {
            throw new Error('Rendered message template is empty');
          }
          const sendRes = await requestTelegramRuntime('send', {
            peerId: action.peerId,
            text
          });
          const chatLabel = action.peerTitle || `Chat ${action.peerId}`;
          const sentMid = sendRes?.sentMid ?? null;
          const midSuffix = sentMid !== null && sentMid !== undefined ? ` (msg #${sentMid})` : '';
          runEntry.botPeerId = action.peerId;
          runEntry.botPeerTitle = chatLabel;
          runEntry.sentMid = sentMid;
          runEntry.deliveries.push({
            peerId: action.peerId,
            title:  chatLabel,
            status: 'sent',
            error:  null
          });
          appendTimelineEntry(runEntry, {
            at:     now(),
            status: 'done',
            text:   `Sent message to ${chatLabel}${midSuffix}`
          });
          runEntry.steps.push({
            type:    'telegram.send',
            peerId:  action.peerId,
            sentMid,
            text
          });
          continue;
        }

        if(action.type === 'telegram.waitReplyAndForward') {
          if(action.botPeerId === null || action.botPeerId === undefined) {
            throw new Error('Wait-for-reply action requires a target Telegram chat');
          }
          if(!Array.isArray(action.targetPeerIds) || action.targetPeerIds.length === 0) {
            throw new Error('Wait-for-reply action requires at least one target channel or chat');
          }
          const text = renderAutomationTemplate(action.template || '{{url}}', event);
          if(!text) {
            throw new Error('Rendered chat message template is empty');
          }
          const sendRes = await requestTelegramRuntime('send', {
            peerId: action.botPeerId,
            text
          });

          const createdAt = now();
          const chatLabel = action.botPeerTitle || `Chat ${action.botPeerId}`;
          const sentMid = sendRes?.sentMid ?? null;
          const midSuffix = sentMid !== null && sentMid !== undefined ? ` (msg #${sentMid})` : '';
          const initialDeliveries = buildInitialDeliveries(action.targetPeerIds, action.targetPeers);

          const job = {
            id:                  `job_${createdAt}_${++jobCounter}`,
            ruleId:              rule.id,
            ruleName:            rule.name,
            runId:               runEntry.id,
            botPeerId:           action.botPeerId,
            botPeerTitle:        action.botPeerTitle || '',
            sentMid,
            sentText:            text,
            targetPeerIds:       [...action.targetPeerIds],
            targetPeers:         Array.isArray(action.targetPeers) ? action.targetPeers.map((p) => ({...p})) : [],
            mediaOnly:           action.mediaOnly !== false,
            dropAuthor:          Boolean(action.dropAuthor),
            sourceEvent:         {url: event.url || '', source: event.source || '', author: event.author || ''},
            createdAt,
            expiresAt:           createdAt + (Number(action.timeoutMs) || DEFAULT_WAIT_TIMEOUT_MS),
            status:              'waiting',
            collectingGroupedId: null,
            collectedMids:       [],
            lastStatusText:      null,
            lastStatusAt:        null,
            liveStatusMid:       null,
            seenKey:             recordedSeenKey,
            timeline:            cloneTimeline(runEntry.timeline),
            deliveries:          cloneDeliveries(initialDeliveries)
          };
          store.pendingJobs.push(job);
          hasAsyncPendingJob = true;
          runEntry.status = 'waiting_reply';
          runEntry.botPeerId = action.botPeerId;
          runEntry.botPeerTitle = chatLabel;
          runEntry.sentMid = sentMid;
          runEntry.deliveries = cloneDeliveries(initialDeliveries);
          recordProgress(job, runEntry, {
            at:               createdAt,
            status:           'done',
            text:             `Sent link to ${chatLabel}${midSuffix}`,
            updateLastStatus: false
          });
          runEntry.steps.push({
            type:          'telegram.waitReplyAndForward',
            botPeerId:     action.botPeerId,
            sentMid:       job.sentMid,
            targetPeerIds: [...action.targetPeerIds],
            jobId:         job.id
          });
          continue;
        }

        if(action.type === 'telegram.forward') {
          const fromPeerId = normalizePeerId(event.peerId);
          const mids = Array.isArray(event.mids) && event.mids.length > 0
            ? event.mids
            : (event.mid != null ? [event.mid] : []);
          if(fromPeerId === null || mids.length === 0) {
            throw new Error('Telegram Forward action requires a Telegram message trigger');
          }
          if(!Array.isArray(action.targetPeerIds) || action.targetPeerIds.length === 0) {
            throw new Error('Telegram Forward action requires at least one target chat or channel');
          }
          const itemLabel = mids.length === 1 ? '1 item' : `${mids.length} items`;
          const destLabel = action.targetPeerIds.length === 1 ? '1 destination' : `${action.targetPeerIds.length} destinations`;
          appendTimelineEntry(runEntry, {
            at:     now(),
            status: 'live',
            text:   `Forwarding ${itemLabel} to ${destLabel}...`
          });
          const forwardResult = await requestTelegramRuntime('forward', {
            fromPeerId,
            targetPeerIds: action.targetPeerIds,
            mids,
            dropAuthor:    Boolean(action.dropAuthor)
          });
          const deliveries = buildDeliveriesFromForwardResult(action.targetPeerIds, action.targetPeers, forwardResult);
          const sentCount = deliveries.filter((d) => d.status === 'sent').length;
          const failedDeliveries = deliveries.filter((d) => d.status === 'failed');
          runEntry.botPeerId = fromPeerId;
          runEntry.botPeerTitle = event.title || `Chat ${fromPeerId}`;
          runEntry.sentMid = mids[0] ?? null;
          runEntry.deliveries = deliveries;
          runEntry.steps.push({
            type:          'telegram.forward',
            fromPeerId,
            targetPeerIds: [...action.targetPeerIds],
            mids,
            dropAuthor:    Boolean(action.dropAuthor),
            deliveries:    cloneDeliveries(deliveries)
          });

          if(sentCount === 0 && failedDeliveries.length > 0) {
            const failureSummary = failedDeliveries
              .map((d) => `${d.title}: ${d.error || 'Forward failed'}`)
              .join('; ');
            throw new Error(failureSummary);
          }

          if(failedDeliveries.length > 0) {
            hasPartialFailure = true;
            runEntry.error = failedDeliveries
              .map((d) => `${d.title}: ${d.error || 'Forward failed'}`)
              .join('; ');
            appendTimelineEntry(runEntry, {
              at:     now(),
              status: 'warn',
              text:   `Forwarded to ${sentCount}/${deliveries.length} destinations (${failedDeliveries.length} failed)`
            });
          } else {
            appendTimelineEntry(runEntry, {
              at:     now(),
              status: 'done',
              text:   `Forwarded ${itemLabel} to ${sentCount} ${sentCount === 1 ? 'destination' : 'destinations'}`
            });
          }
          continue;
        }

        if(action.type === 'bridge.share') {
          if(!shareBridge || typeof shareBridge.share !== 'function') {
            throw new Error('Share Bridge is not available');
          }
          const text = renderAutomationTemplate(action.template || '{{text}}\n{{url}}', event);
          await shareBridge.share({
            source:    event.source || 'external',
            target:    action.target || 'telegram',
            text,
            url:       event.url || '',
            title:     event.title || '',
            author:    event.author || '',
            switchTab: Boolean(action.switchTab)
          });
          appendTimelineEntry(runEntry, {
            at:     now(),
            status: 'done',
            text:   `Shared to ${action.target || 'telegram'}`
          });
          runEntry.steps.push({
            type:   'bridge.share',
            target: action.target || 'telegram'
          });
          continue;
        }

        if(action.type === 'clipboard.copy') {
          const text = renderAutomationTemplate(action.template || '{{url}}', event);
          if(text && clipboard && typeof clipboard.writeText === 'function') {
            lastClipboardText = text;
            clipboard.writeText(text);
          }
          appendTimelineEntry(runEntry, {
            at:     now(),
            status: 'done',
            text:   'Copied to clipboard'
          });
          runEntry.steps.push({
            type: 'clipboard.copy',
            text
          });
          continue;
        }

        if(action.type === 'notify') {
          const body = renderAutomationTemplate(action.template || 'Automation triggered from {{source}}', event);
          showNotification(rule.name, body);
          appendTimelineEntry(runEntry, {
            at:     now(),
            status: 'done',
            text:   'Sent desktop notification'
          });
          runEntry.steps.push({
            type: 'notify',
            body
          });
        }
      }

      if(!hasAsyncPendingJob) {
        runEntry.finishedAt = now();
        if(hasPartialFailure) {
          runEntry.status = 'partial';
          rule.stats.failed += 1;
        } else {
          runEntry.status = 'succeeded';
          rule.stats.succeeded += 1;
        }
      }
    } catch(error) {
      const failTs = now();
      const errMsg = error?.message || 'Automation action failed';
      clearSeenKey(runEntry.seenKey);
      runEntry.status = 'failed';
      runEntry.error = errMsg;
      runEntry.finishedAt = failTs;
      appendTimelineEntry(runEntry, {
        at:     failTs,
        status: 'error',
        text:   errMsg
      });
      rule.stats.failed += 1;
    }

    saveStore();
    emitStateChange();
    return runEntry;
  }

  async function handleEvent(rawEvent, {ruleIdFilter = null, bypassDedupe = false, isTest = false} = {}) {
    if(destroyed || !rawEvent || typeof rawEvent !== 'object' || !rawEvent.type) {
      return [];
    }

    // Re-liking / re-bookmarking after unlike / unbookmark should immediately re-trigger
    if(rawEvent.type === 'x.unlike' || rawEvent.type === 'x.unbookmark') {
      const targetTrigger = rawEvent.type === 'x.unlike' ? 'x.like' : 'x.bookmark';
      let cleared = false;
      for(const rule of store.rules) {
        if(rule.trigger?.type !== targetTrigger) {
          continue;
        }
        const key = buildSeenKey(rule.id, {url: rawEvent.url, itemKey: rawEvent.itemKey});
        if(clearSeenKey(key)) {
          cleared = true;
        }
      }
      if(cleared) {
        saveStore();
        emitStateChange();
      }
      return [];
    }

    if(!isTest && !store.masterEnabled) {
      return [];
    }

    pruneExpiredPendingJobs();

    const matchingRules = store.rules.filter((rule) => {
      if(ruleIdFilter && rule.id !== ruleIdFilter) {
        return false;
      }
      if(!isTest && !rule.enabled) {
        return false;
      }
      return matchesTrigger(rule, rawEvent);
    });

    const runs = [];
    for(const rule of matchingRules) {
      const run = await executeRuleForEvent(rule, rawEvent, {bypassDedupe, isTest});
      if(run) {
        runs.push(run);
      }
    }
    return runs;
  }

  async function handleTelegramIncoming(rawMsg) {
    if(destroyed || !rawMsg || typeof rawMsg !== 'object') {
      return {matchedJobs: 0, triggeredRuns: 0};
    }
    if(!store.masterEnabled) {
      return {matchedJobs: 0, triggeredRuns: 0};
    }
    if(rawMsg.isOutgoing || rawMsg.isService) {
      return {matchedJobs: 0, triggeredRuns: 0};
    }

    const peerId = normalizePeerId(rawMsg.peerId);
    const mid = rawMsg.mid ?? rawMsg.id;
    if(peerId === null || mid === null || mid === undefined) {
      return {matchedJobs: 0, triggeredRuns: 0};
    }

    pruneExpiredPendingJobs();

    const groupedId = rawMsg.groupedId ? String(rawMsg.groupedId) : null;
    const hasMedia = Boolean(rawMsg.hasMedia);
    const isEdit = Boolean(rawMsg.isEdit);
    const replyToMsgId = rawMsg.replyToMsgId ?? null;
    let matchedJobs = 0;

    // 1. Match active pending reply jobs (album continuation -> exact replyToMsgId / liveStatusMid -> FIFO)
    const botJobs = store.pendingJobs.filter((job) => String(job.botPeerId) === String(peerId));
    if(botJobs.length > 0) {
      let targetJob = null;

      if(groupedId) {
        targetJob = botJobs.find((job) => job.status === 'collecting_album' && job.collectingGroupedId === groupedId) || null;
      }

      if(targetJob) {
        if(!targetJob.collectedMids.includes(mid)) {
          targetJob.collectedMids.push(mid);
        }
        const run = findRun(targetJob.runId);
        const count = targetJob.collectedMids.length;
        recordProgress(targetJob, run, {
          at:               now(),
          status:           'live',
          text:             `Media received — collecting album (${count} ${count === 1 ? 'item' : 'items'})...`,
          msgId:            groupedId,
          updateLastStatus: true
        });
        const existingTimer = albumTimers.get(targetJob.id);
        if(existingTimer) {
          clearTimeout(existingTimer);
        }
        albumTimers.set(targetJob.id, setTimeout(() => {
          void flushPendingJobForward(targetJob.id);
        }, albumDebounceMs));
        matchedJobs += 1;
        saveStore();
        emitStateChange();
      } else {
        const waitingJobs = botJobs.filter((job) => job.status === 'waiting');
        const waitingCandidates = waitingJobs.filter((job) => {
          if(job.mediaOnly && !hasMedia) {
            return false;
          }
          if(isEdit && !hasMedia) {
            return false;
          }
          return true;
        });

        const pickMatchingWaitingJob = (candidates) => {
          if(candidates.length === 0) {
            return null;
          }
          if(replyToMsgId !== null && replyToMsgId !== undefined) {
            const byReply = candidates.find(
              (job) => job.sentMid !== null && job.sentMid !== undefined && String(job.sentMid) === String(replyToMsgId)
            );
            if(byReply) {
              return byReply;
            }
          }
          const byStatusMid = candidates.find(
            (job) => job.liveStatusMid !== null && job.liveStatusMid !== undefined && String(job.liveStatusMid) === String(mid)
          );
          if(byStatusMid) {
            return byStatusMid;
          }
          return candidates.find((job) => {
            if(job.sentMid !== null && job.sentMid !== undefined && Number.isFinite(Number(mid)) && Number.isFinite(Number(job.sentMid))) {
              return Number(mid) > Number(job.sentMid);
            }
            return true;
          }) || candidates[0];
        };

        if(waitingCandidates.length > 0) {
          targetJob = pickMatchingWaitingJob(waitingCandidates);

          if(targetJob) {
            matchedJobs += 1;
            targetJob.collectedMids = [mid];
            if(groupedId) {
              targetJob.status = 'collecting_album';
              targetJob.collectingGroupedId = groupedId;
              const run = findRun(targetJob.runId);
              recordProgress(targetJob, run, {
                at:               now(),
                status:           'live',
                text:             'Media received — collecting album...',
                msgId:            groupedId,
                updateLastStatus: true
              });
              saveStore();
              emitStateChange();
              albumTimers.set(targetJob.id, setTimeout(() => {
                void flushPendingJobForward(targetJob.id);
              }, albumDebounceMs));
            } else {
              await flushPendingJobForward(targetJob.id);
            }
          }
        } else if(waitingJobs.length > 0 && !hasMedia) {
          // Live status progress update from watched chat (non-media text or edited status message)
          const statusText = sanitizeStatusText(rawMsg.text);
          if(statusText) {
            const statusJob = pickMatchingWaitingJob(waitingJobs);
            if(statusJob) {
              const statusTs = now();
              statusJob.liveStatusMid = mid;
              const run = findRun(statusJob.runId);
              recordProgress(statusJob, run, {
                at:               statusTs,
                status:           'live',
                text:             statusText,
                msgId:            mid,
                updateLastStatus: true
              });
              saveStore();
              emitStateChange();
            }
          }
        }
      }
    }

    // Edits only update live chat progress or fulfill waiting jobs — never re-trigger telegram.incoming rules
    if(isEdit) {
      return {matchedJobs, triggeredRuns: 0};
    }

    // 2. Match telegram.incoming automation rules (with album debounce for grouped messages)
    const hasIncomingRulesForPeer = store.rules.some((rule) => {
      if(!rule.enabled || rule.trigger?.type !== 'telegram.incoming') {
        return false;
      }
      if(rule.trigger.sourcePeerId !== null && rule.trigger.sourcePeerId !== undefined && rule.trigger.sourcePeerId !== '') {
        return String(rule.trigger.sourcePeerId) === String(peerId);
      }
      return true;
    });

    if(!hasIncomingRulesForPeer) {
      return {matchedJobs, triggeredRuns: 0};
    }

    const baseEvent = {
      type:      'telegram.incoming',
      itemKey:   `tg:${peerId}:${groupedId || mid}`,
      peerId,
      mid,
      mids:      [mid],
      groupedId,
      text:      typeof rawMsg.text === 'string' ? rawMsg.text : '',
      url:       typeof rawMsg.url === 'string' && rawMsg.url ? rawMsg.url : (extractUrlsFromText(rawMsg.text)[0] || ''),
      title:     typeof rawMsg.peerTitle === 'string' ? rawMsg.peerTitle : '',
      author:    typeof rawMsg.author === 'string' ? rawMsg.author : (typeof rawMsg.peerTitle === 'string' ? rawMsg.peerTitle : ''),
      hasMedia,
      mediaType: typeof rawMsg.mediaType === 'string' ? rawMsg.mediaType : (hasMedia ? 'media' : 'text'),
      source:    'telegram',
      timestamp: now()
    };

    if(groupedId) {
      const bucketKey = `${peerId}:${groupedId}`;
      const existing = incomingAlbumBuckets.get(bucketKey);
      if(existing) {
        clearTimeout(existing.timer);
        if(!existing.event.mids.includes(mid)) {
          existing.event.mids.push(mid);
        }
        if(!existing.event.text && baseEvent.text) {
          existing.event.text = baseEvent.text;
        }
        if(!existing.event.url && baseEvent.url) {
          existing.event.url = baseEvent.url;
        }
        existing.event.hasMedia = existing.event.hasMedia || baseEvent.hasMedia;
        existing.timer = setTimeout(() => {
          incomingAlbumBuckets.delete(bucketKey);
          void handleEvent(existing.event);
        }, albumDebounceMs);
      } else {
        const bucket = {
          event: baseEvent,
          timer: setTimeout(() => {
            incomingAlbumBuckets.delete(bucketKey);
            void handleEvent(baseEvent);
          }, albumDebounceMs)
        };
        incomingAlbumBuckets.set(bucketKey, bucket);
      }
      return {matchedJobs, triggeredRuns: 0, debouncedAlbum: true};
    }

    const runs = await handleEvent(baseEvent);
    return {matchedJobs, triggeredRuns: runs.length};
  }

  function reconcileClipboardWatcher() {
    const needsClipboard = !destroyed &&
      store.masterEnabled &&
      clipboard &&
      typeof clipboard.readText === 'function' &&
      store.rules.some((rule) => rule.enabled && rule.trigger?.type === 'clipboard.url');

    if(!needsClipboard) {
      if(clipboardTimer) {
        clearInterval(clipboardTimer);
        clipboardTimer = null;
      }
      return;
    }

    if(clipboardTimer) {
      return;
    }

    try {
      lastClipboardText = String(clipboard.readText() || '');
    } catch(error) {
      lastClipboardText = '';
    }

    clipboardTimer = setInterval(() => {
      if(destroyed || !store.masterEnabled) {
        return;
      }
      let current = '';
      try {
        current = String(clipboard.readText() || '');
      } catch(error) {
        return;
      }
      if(!current || current === lastClipboardText) {
        return;
      }
      lastClipboardText = current;
      const urls = extractUrlsFromText(current);
      if(urls.length === 0) {
        return;
      }
      const primaryUrl = urls[0];
      void handleEvent({
        type:      'clipboard.url',
        itemKey:   primaryUrl,
        url:       primaryUrl,
        text:      current.trim(),
        title:     '',
        author:    '',
        hasMedia:  false,
        source:    'clipboard',
        timestamp: now()
      });
    }, clipboardPollMs);
    clipboardTimer.unref?.();
  }

  function saveRule(ruleInput) {
    const existingIdx = ruleInput?.id ? store.rules.findIndex((r) => r.id === ruleInput.id) : -1;
    const existing = existingIdx !== -1 ? store.rules[existingIdx] : null;
    const normalized = normalizeRule(ruleInput, existing, now);

    if(existingIdx !== -1) {
      store.rules[existingIdx] = normalized;
    } else {
      store.rules.unshift(normalized);
    }

    saveStore();
    reconcileClipboardWatcher();
    emitStateChange();
    return {rule: normalized, state: getState()};
  }

  function deleteRule(ruleId) {
    const idx = store.rules.findIndex((r) => r.id === ruleId);
    if(idx === -1) {
      return {deletedId: null, state: getState()};
    }

    store.rules.splice(idx, 1);

    for(let i = store.pendingJobs.length - 1; i >= 0; i--) {
      const job = store.pendingJobs[i];
      if(job.ruleId === ruleId) {
        const timer = albumTimers.get(job.id);
        if(timer) {
          clearTimeout(timer);
          albumTimers.delete(job.id);
        }
        store.pendingJobs.splice(i, 1);
      }
    }

    saveStore();
    reconcileClipboardWatcher();
    emitStateChange();
    return {deletedId: ruleId, state: getState()};
  }

  function toggleRule(ruleId, enabled) {
    const rule = findRule(ruleId);
    if(!rule) {
      throw new Error(`Automation rule not found: ${String(ruleId)}`);
    }
    rule.enabled = typeof enabled === 'boolean' ? enabled : !rule.enabled;
    rule.updatedAt = now();
    saveStore();
    reconcileClipboardWatcher();
    emitStateChange();
    return {rule, state: getState()};
  }

  function setMasterEnabled(enabled) {
    const next = Boolean(enabled);
    if(store.masterEnabled !== next) {
      store.masterEnabled = next;
      saveStore();
      reconcileClipboardWatcher();
      emitStateChange();
    }
    return getState();
  }

  async function testRule(ruleId, sampleEvent = null) {
    const rule = findRule(ruleId);
    if(!rule) {
      throw new Error(`Automation rule not found: ${String(ruleId)}`);
    }
    const event = sampleEvent && typeof sampleEvent === 'object'
      ? {type: rule.trigger.type, timestamp: now(), ...sampleEvent}
      : buildSyntheticTestEvent(rule, now);

    const run = await executeRuleForEvent(rule, event, {bypassDedupe: true, isTest: true});
    return {run, state: getState()};
  }

  function clearRuns() {
    store.runs = [];
    saveStore();
    emitStateChange();
    return getState();
  }

  function deleteRun(runId) {
    if(typeof runId !== 'string' || !runId.trim()) {
      return {deletedId: null, state: getState()};
    }
    const idx = store.runs.findIndex((r) => r.id === runId);
    if(idx === -1) {
      return {deletedId: null, state: getState()};
    }
    store.runs.splice(idx, 1);
    saveStore();
    emitStateChange();
    return {deletedId: runId, state: getState()};
  }

  function pruneRuns({olderThanMs = 0, keepCount = null} = {}) {
    const currentTs = now();
    const isActiveRun = (run) => run?.status === 'waiting_reply' || run?.status === 'running';
    let removedCount = 0;

    if(Number.isFinite(Number(olderThanMs)) && Number(olderThanMs) > 0) {
      const cutoff = currentTs - Number(olderThanMs);
      const next = [];
      for(const run of store.runs) {
        const ts = run.finishedAt || run.startedAt || 0;
        if(!isActiveRun(run) && ts <= cutoff) {
          removedCount += 1;
        } else {
          next.push(run);
        }
      }
      store.runs = next;
    } else {
      const keep = Number.isFinite(Number(keepCount)) && Number(keepCount) >= 0 ? Math.floor(Number(keepCount)) : 5;
      let keptFinished = 0;
      const next = [];
      for(const run of store.runs) {
        if(isActiveRun(run)) {
          next.push(run);
        } else if(keptFinished < keep) {
          keptFinished += 1;
          next.push(run);
        } else {
          removedCount += 1;
        }
      }
      store.runs = next;
    }

    if(removedCount > 0) {
      saveStore();
      emitStateChange();
    }
    return {removedCount, state: getState()};
  }

  function cancelPendingJob(jobId) {
    const idx = store.pendingJobs.findIndex((j) => j.id === jobId);
    if(idx === -1) {
      return {cancelledId: null, state: getState()};
    }
    const [job] = store.pendingJobs.splice(idx, 1);
    const timer = albumTimers.get(jobId);
    if(timer) {
      clearTimeout(timer);
      albumTimers.delete(jobId);
    }
    const cancelTs = now();
    const run = findRun(job.runId);
    clearSeenKey(job.seenKey || run?.seenKey);
    if(run && (run.status === 'waiting_reply' || run.status === 'running')) {
      run.status = 'cancelled';
      run.finishedAt = cancelTs;
      appendTimelineEntry(run, {
        at:     cancelTs,
        status: 'info',
        text:   'Cancelled by user'
      });
    }
    saveStore();
    emitStateChange();
    return {cancelledId: jobId, state: getState()};
  }

  async function openTelegramChat(peerId, msgId = null) {
    const normalizedPeerId = normalizePeerId(peerId);
    if(normalizedPeerId === null) {
      throw new Error('Missing peerId to open Telegram chat');
    }
    const parsedMsgId = msgId !== null && msgId !== undefined && msgId !== '' ? Number(msgId) : null;
    const normalizedMsgId = parsedMsgId !== null && Number.isFinite(parsedMsgId) ? parsedMsgId : null;

    if(multimodal && typeof multimodal.focusWorkspace === 'function') {
      await multimodal.focusWorkspace('telegram');
    }

    return await requestTelegramRuntime(
      'openChat',
      {peerId: normalizedPeerId, msgId: normalizedMsgId},
      Math.min(telegramRpcTimeoutMs, 6000)
    );
  }

  function clearSeen(ruleId = null) {
    if(typeof ruleId === 'string' && ruleId.trim()) {
      const prefix = `${ruleId.trim()}::`;
      for(const key of Object.keys(store.seenKeys)) {
        if(key.startsWith(prefix)) {
          delete store.seenKeys[key];
        }
      }
    } else {
      store.seenKeys = {};
    }
    saveStore();
    emitStateChange();
    return getState();
  }

  async function listTelegramPeers() {
    try {
      const res = await requestTelegramRuntime('listPeers', {}, Math.min(telegramRpcTimeoutMs, 6000));
      return {
        peers: Array.isArray(res?.peers) ? res.peers : [],
        error: null
      };
    } catch(error) {
      return {
        peers: [],
        error: error?.message || 'Unable to load Telegram chats'
      };
    }
  }

  async function triggerManual(event = {}) {
    const runs = await handleEvent({
      source:    'bridge',
      timestamp: now(),
      ...event,
      type:      'manual.bridge'
    });
    return {runs, state: getState()};
  }

  function onServiceAutomationEvent(_event, payload) {
    void handleEvent(payload);
  }

  function onTelegramIncomingIpc(_event, payload) {
    void handleTelegramIncoming(payload);
  }

  function onTelegramResponseIpc(_event, payload) {
    const requestId = payload?.requestId;
    if(!requestId) {
      return;
    }
    const pending = pendingTelegramRpcs.get(requestId);
    if(!pending) {
      return;
    }
    if(payload.ok === false) {
      pending.reject(new Error(payload.error || 'Telegram automation action failed'));
    } else {
      pending.resolve(payload.result);
    }
  }

  function registerIpc() {
    if(!ipcMain) {
      return;
    }

    const bindHandle = (channel, handler) => {
      ipcMain.handle(channel, handler);
      registeredIpc.push(['handle', channel, handler]);
    };

    const bindOn = (channel, handler) => {
      ipcMain.on(channel, handler);
      registeredIpc.push(['on', channel, handler]);
    };

    bindHandle(AUTOMATION_CHANNELS.getState, () => getState());
    bindHandle(AUTOMATION_CHANNELS.saveRule, (_event, rule) => saveRule(rule));
    bindHandle(AUTOMATION_CHANNELS.deleteRule, (_event, ruleId) => deleteRule(ruleId));
    bindHandle(AUTOMATION_CHANNELS.toggleRule, (_event, payload) => toggleRule(payload?.ruleId ?? payload, payload?.enabled));
    bindHandle(AUTOMATION_CHANNELS.setMasterEnabled, (_event, enabled) => setMasterEnabled(enabled));
    bindHandle(AUTOMATION_CHANNELS.testRule, (_event, payload) => testRule(payload?.ruleId ?? payload, payload?.sampleEvent));
    bindHandle(AUTOMATION_CHANNELS.clearRuns, () => clearRuns());
    bindHandle(AUTOMATION_CHANNELS.deleteRun, (_event, runId) => deleteRun(runId));
    bindHandle(AUTOMATION_CHANNELS.pruneRuns, (_event, options) => pruneRuns(options || {}));
    bindHandle(AUTOMATION_CHANNELS.clearSeen, (_event, ruleId) => clearSeen(ruleId));
    bindHandle(AUTOMATION_CHANNELS.cancelPendingJob, (_event, jobId) => cancelPendingJob(jobId));
    bindHandle(AUTOMATION_CHANNELS.openChat, (_event, payload) => openTelegramChat(payload?.peerId ?? payload, payload?.msgId));
    bindHandle(AUTOMATION_CHANNELS.listTelegramPeers, () => listTelegramPeers());
    bindHandle(AUTOMATION_CHANNELS.triggerManual, (_event, payload) => triggerManual(payload));

    bindOn(SERVICE_INTERNAL_CHANNELS.automationEvent, onServiceAutomationEvent);
    bindOn(AUTOMATION_CHANNELS.telegramIncoming, onTelegramIncomingIpc);
    bindOn(AUTOMATION_CHANNELS.telegramResponse, onTelegramResponseIpc);
  }

  function destroy() {
    if(destroyed) {
      return;
    }
    destroyed = true;

    if(clipboardTimer) {
      clearInterval(clipboardTimer);
      clipboardTimer = null;
    }
    if(expiryTimer) {
      clearInterval(expiryTimer);
      expiryTimer = null;
    }
    for(const timer of albumTimers.values()) {
      clearTimeout(timer);
    }
    albumTimers.clear();

    for(const bucket of incomingAlbumBuckets.values()) {
      clearTimeout(bucket.timer);
    }
    incomingAlbumBuckets.clear();

    for(const pending of pendingTelegramRpcs.values()) {
      pending.reject(new Error('Automation engine destroyed'));
    }
    pendingTelegramRpcs.clear();

    if(ipcMain) {
      for(const [kind, channel, handler] of registeredIpc) {
        if(kind === 'handle') {
          ipcMain.removeHandler?.(channel);
        } else {
          ipcMain.removeListener?.(channel, handler);
        }
      }
      registeredIpc.length = 0;
    }
  }

  registerIpc();
  reconcileClipboardWatcher();

  expiryTimer = setInterval(() => {
    if(!destroyed && store.pendingJobs.length > 0) {
      pruneExpiredPendingJobs();
    }
  }, 15000);
  expiryTimer.unref?.();

  return {
    cancelPendingJob,
    clearRuns,
    clearSeen,
    deleteRule,
    deleteRun,
    destroy,
    flushPendingJobForward,
    getState,
    handleEvent,
    handleTelegramIncoming,
    listTelegramPeers,
    openTelegramChat,
    pruneExpiredPendingJobs,
    pruneRuns,
    saveRule,
    setMasterEnabled,
    testRule,
    toggleRule,
    triggerManual
  };
}

module.exports = {
  AUTOMATION_CHANNELS,
  AUTOMATION_SCHEMA_VERSION,
  buildSeenKey,
  buildSyntheticTestEvent,
  createAutomationEngine,
  createEmptyStore,
  extractUrlsFromText,
  loadStore,
  matchesAutomationFilters,
  matchesTrigger,
  MAX_RUN_LOGS,
  MAX_SEEN_KEYS,
  normalizeAction,
  normalizePeerId,
  normalizeRule,
  pruneSeenKeys,
  renderAutomationTemplate,
  VALID_ACTION_TYPES,
  VALID_MEDIA_FILTERS,
  VALID_TRIGGER_TYPES
};
