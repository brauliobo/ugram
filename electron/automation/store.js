const fs = require('node:fs');
const path = require('node:path');
const {
  AUTOMATION_SCHEMA_VERSION,
  buildInitialDeliveries,
  cloneDeliveries,
  cloneTimeline,
  createEmptyStore,
  MAX_RUN_LOGS,
  MAX_SEEN_KEYS,
  normalizeRule
} = require('./ruleNormalizer');
const {pruneSeenKeys} = require('./filters');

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
        } catch(_error) {}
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

function saveStoreToDisk(storePath, store, nowFn) {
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
    const tmpPath = `${storePath}.tmp.${process.pid}.${nowFn()}`;
    fs.writeFileSync(tmpPath, payload, {encoding: 'utf8', mode: 0o600});
    fs.renameSync(tmpPath, storePath);
  } catch(error) {
    console.warn(`Failed to save automation store (${storePath}):`, error?.message || error);
  }
}

function hasTelegramWatchers(store) {
  if(!store.masterEnabled) {
    return false;
  }
  if(store.pendingJobs.length > 0) {
    return true;
  }
  return store.rules.some((rule) => rule.enabled && rule.trigger?.type === 'telegram.incoming');
}

function snapshotAutomationState(store) {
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
    hasTelegramWatchers: hasTelegramWatchers(store)
  };
}

module.exports = {
  hasTelegramWatchers,
  loadStore,
  saveStoreToDisk,
  snapshotAutomationState
};
