import {getElectronAutomationApi} from '@/ugram/multimodal/constants';
import {normalizeAutomationRule} from '@/ugram/multimodal/automationTemplates';
import {
  listCachedTelegramPeers,
  openTelegramChat
} from '@/ugram/multimodal/telegramAutomationRuntime';
import {
  applyAutomationState,
  cloneAutomationState,
  emitState,
  loadLocalAutomationState,
  saveLocalAutomationState,
  state
} from '@/ugram/multimodal/controller/state';
import {showToastImpl, switchModeImpl} from '@/ugram/multimodal/controller/navigation';

async function syncApiResponseState(res) {
  if(res?.state) {
    applyAutomationState(res.state);
  } else {
    await getAutomationStateImpl();
  }
}

function mutateLocalAutomationState(mutator) {
  const next = cloneAutomationState(state.automationState);
  const extra = mutator(next);
  saveLocalAutomationState(next);
  applyAutomationState(next);
  return {nextState: cloneAutomationState(state.automationState), extra};
}

export async function getAutomationStateImpl() {
  const automationApi = getElectronAutomationApi();
  if(automationApi) {
    const remote = await automationApi.getState();
    applyAutomationState(remote);
    return cloneAutomationState(state.automationState);
  }
  state.automationState = loadLocalAutomationState();
  emitState();
  return cloneAutomationState(state.automationState);
}

export async function saveAutomationRuleImpl(ruleInput, options = {}) {
  const silent = Boolean(options?.silent);
  const automationApi = getElectronAutomationApi();
  if(automationApi) {
    const res = await automationApi.saveRule(ruleInput);
    await syncApiResponseState(res);
    if(!silent) {
      showToastImpl(`Saved automation "${res?.rule?.name || ruleInput?.name || 'Rule'}"`);
    }
    return res;
  }

  const {nextState, extra: normalized} = mutateLocalAutomationState((next) => {
    const existingIdx = ruleInput?.id ? next.rules.findIndex((r) => r.id === ruleInput.id) : -1;
    const nowTs = Date.now();
    const rule = normalizeAutomationRule({
      ...ruleInput,
      id: ruleInput?.id || `rule_${nowTs}_${Math.random().toString(36).slice(2, 8)}`
    });
    rule.createdAt = existingIdx !== -1 ? (next.rules[existingIdx].createdAt || nowTs) : nowTs;
    rule.updatedAt = nowTs;
    if(existingIdx !== -1) {
      next.rules[existingIdx] = rule;
    } else {
      next.rules.unshift(rule);
    }
    return rule;
  });
  if(!silent) {
    showToastImpl(`Saved automation "${normalized.name}"`);
  }
  return {rule: normalized, state: nextState};
}

export async function deleteAutomationRuleImpl(ruleId) {
  const automationApi = getElectronAutomationApi();
  if(automationApi) {
    const res = await automationApi.deleteRule(ruleId);
    await syncApiResponseState(res);
    showToastImpl('Deleted automation');
    return res;
  }

  const {nextState} = mutateLocalAutomationState((next) => {
    next.rules = next.rules.filter((r) => r.id !== ruleId);
  });
  showToastImpl('Deleted automation');
  return {deletedId: ruleId, state: nextState};
}

export async function toggleAutomationRuleImpl(ruleId, enabled) {
  const automationApi = getElectronAutomationApi();
  if(automationApi) {
    const res = await automationApi.toggleRule(ruleId, enabled);
    await syncApiResponseState(res);
    return res;
  }

  const {nextState, extra: rule} = mutateLocalAutomationState((next) => {
    const found = next.rules.find((r) => r.id === ruleId);
    if(!found) {
      throw new Error(`Automation rule not found: ${String(ruleId)}`);
    }
    found.enabled = typeof enabled === 'boolean' ? enabled : !found.enabled;
    found.updatedAt = Date.now();
    return found;
  });
  return {rule, state: nextState};
}

export async function setAutomationMasterEnabledImpl(enabled) {
  const automationApi = getElectronAutomationApi();
  if(automationApi) {
    const nextState = await automationApi.setMasterEnabled(Boolean(enabled));
    applyAutomationState(nextState);
    showToastImpl(enabled ? 'Automations enabled' : 'Automations paused');
    return cloneAutomationState(state.automationState);
  }

  const {nextState} = mutateLocalAutomationState((next) => {
    next.masterEnabled = Boolean(enabled);
  });
  showToastImpl(enabled ? 'Automations enabled' : 'Automations paused');
  return nextState;
}

export async function testAutomationRuleImpl(ruleId, sampleEvent) {
  const automationApi = getElectronAutomationApi();
  if(automationApi) {
    const res = await automationApi.testRule(ruleId, sampleEvent);
    if(res?.state) {
      applyAutomationState(res.state);
    }
    const status = res?.run?.status || 'done';
    showToastImpl(
      status === 'failed'
        ? `Automation test failed: ${res?.run?.error || 'error'}`
        : (status === 'waiting_reply' ? 'Test sent to chat — waiting for reply' : 'Automation test completed'),
      status === 'failed' ? 'error' : 'info'
    );
    return res;
  }

  const {nextState, extra: run} = mutateLocalAutomationState((next) => {
    const rule = next.rules.find((r) => r.id === ruleId);
    if(!rule) {
      throw new Error(`Automation rule not found: ${String(ruleId)}`);
    }
    const ts = Date.now();
    const simulated = {
      id: `run_${ts}`,
      ruleId: rule.id,
      ruleName: rule.name,
      triggerType: rule.trigger?.type || 'manual.bridge',
      source: 'test',
      url: sampleEvent?.url || 'https://x.com/ugram_demo/status/1',
      summary: 'Simulated browser test run',
      status: 'succeeded',
      isTest: true,
      steps: [],
      error: null,
      startedAt: ts,
      finishedAt: ts
    };
    next.runs.unshift(simulated);
    rule.stats.triggered += 1;
    rule.stats.succeeded += 1;
    rule.stats.lastRunAt = ts;
    return simulated;
  });
  showToastImpl('Simulated automation test succeeded');
  return {run, state: nextState};
}

export async function clearAutomationRunsImpl() {
  const automationApi = getElectronAutomationApi();
  if(automationApi) {
    const nextState = await automationApi.clearRuns();
    applyAutomationState(nextState);
    return cloneAutomationState(state.automationState);
  }

  const {nextState} = mutateLocalAutomationState((next) => {
    next.runs = [];
  });
  return nextState;
}

export async function deleteAutomationRunImpl(runId) {
  const automationApi = getElectronAutomationApi();
  if(automationApi && typeof automationApi.deleteRun === 'function') {
    const res = await automationApi.deleteRun(runId);
    await syncApiResponseState(res);
    return res;
  }

  const {nextState} = mutateLocalAutomationState((next) => {
    next.runs = next.runs.filter((r) => r.id !== runId);
  });
  return {deletedId: runId, state: nextState};
}

export async function pruneAutomationRunsImpl(options = {}) {
  const automationApi = getElectronAutomationApi();
  if(automationApi && typeof automationApi.pruneRuns === 'function') {
    const res = await automationApi.pruneRuns(options);
    await syncApiResponseState(res);
    return res;
  }

  const {nextState, extra: removedCount} = mutateLocalAutomationState((next) => {
    const keep = Number.isFinite(Number(options?.keepCount)) ? Math.max(0, Math.floor(Number(options.keepCount))) : 5;
    let keptFinished = 0;
    let removed = 0;
    const filtered = [];
    for(const run of next.runs) {
      if(run.status === 'waiting_reply' || run.status === 'running') {
        filtered.push(run);
      } else if(keptFinished < keep) {
        keptFinished += 1;
        filtered.push(run);
      } else {
        removed += 1;
      }
    }
    next.runs = filtered;
    return removed;
  });
  return {removedCount, state: nextState};
}

export async function cancelAutomationPendingJobImpl(jobId) {
  const automationApi = getElectronAutomationApi();
  if(automationApi && typeof automationApi.cancelPendingJob === 'function') {
    const res = await automationApi.cancelPendingJob(jobId);
    await syncApiResponseState(res);
    showToastImpl('Cancelled waiting job');
    return res;
  }

  const {nextState} = mutateLocalAutomationState((next) => {
    const job = next.pendingJobs.find((j) => j.id === jobId);
    next.pendingJobs = next.pendingJobs.filter((j) => j.id !== jobId);
    if(job?.runId) {
      const run = next.runs.find((r) => r.id === job.runId);
      if(run && (run.status === 'waiting_reply' || run.status === 'running')) {
        run.status = 'cancelled';
        run.finishedAt = Date.now();
      }
    }
  });
  showToastImpl('Cancelled waiting job');
  return {cancelledId: jobId, state: nextState};
}

export async function openAutomationChatImpl(peerId, msgId = null) {
  if(peerId === null || peerId === undefined || peerId === '') {
    throw new Error('Missing peerId to open Telegram chat');
  }
  const automationApi = getElectronAutomationApi();
  if(automationApi && typeof automationApi.openChat === 'function') {
    return await automationApi.openChat(peerId, msgId ?? null);
  }
  if(state.activeMode !== 'telegram') {
    await switchModeImpl('telegram');
  }
  return await openTelegramChat({peerId, msgId: msgId ?? null});
}

export async function clearAutomationSeenImpl(ruleId) {
  const automationApi = getElectronAutomationApi();
  if(automationApi) {
    const nextState = await automationApi.clearSeen(ruleId);
    applyAutomationState(nextState);
    showToastImpl('Cleared deduplication history');
    return cloneAutomationState(state.automationState);
  }

  const {nextState} = mutateLocalAutomationState((next) => {
    next.seenCount = 0;
  });
  showToastImpl('Cleared deduplication history');
  return nextState;
}

export async function listTelegramPeersImpl() {
  const automationApi = getElectronAutomationApi();
  if(automationApi && typeof automationApi.listTelegramPeers === 'function') {
    const res = await automationApi.listTelegramPeers();
    const peers = Array.isArray(res?.peers) ? res.peers : [];
    state.telegramPeers = peers.map((p) => ({...p}));
    emitState();
    return {peers: state.telegramPeers.map((p) => ({...p})), error: res?.error || null};
  }

  try {
    const peers = await listCachedTelegramPeers();
    state.telegramPeers = peers.map((p) => ({...p}));
    emitState();
    return {peers: state.telegramPeers.map((p) => ({...p})), error: null};
  } catch(err) {
    return {peers: [], error: err?.message || 'Unable to load Telegram chats'};
  }
}

export async function triggerManualAutomationImpl(event = {}) {
  const automationApi = getElectronAutomationApi();
  if(automationApi && typeof automationApi.triggerManual === 'function') {
    const res = await automationApi.triggerManual(event);
    if(res?.state) {
      applyAutomationState(res.state);
    }
    return res;
  }
  return {runs: [], state: cloneAutomationState(state.automationState)};
}
