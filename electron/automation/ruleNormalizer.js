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

module.exports = {
  appendTimelineEntry,
  AUTOMATION_SCHEMA_VERSION,
  buildDeliveriesFromForwardResult,
  buildInitialDeliveries,
  cloneDeliveries,
  cloneTimeline,
  createEmptyStore,
  DEFAULT_ALBUM_DEBOUNCE_MS,
  DEFAULT_CLIPBOARD_POLL_MS,
  DEFAULT_TELEGRAM_RPC_TIMEOUT_MS,
  DEFAULT_WAIT_TIMEOUT_MS,
  formatTriggerDisplayLabel,
  MAX_RUN_LOGS,
  MAX_SEEN_KEYS,
  normalizeAction,
  normalizePeerId,
  normalizeRule,
  resolveTargetPeerTitle,
  sanitizeStatusText,
  VALID_ACTION_TYPES,
  VALID_MEDIA_FILTERS,
  VALID_TRIGGER_TYPES
};
