import {isDirectGroupCallInput} from './joinBlock';

const E2E_CHAIN_POLL_INTERVAL_MS = 1500;
const E2E_PARTICIPANTS_POLL_INTERVAL_MS = 5000;
const E2E_WATCHDOG_INTERVAL_MS = 5000;
const E2E_SYNC_STALL_MS = 15000;

export function reportConferenceBug(callId, reason, details, log) {
  const now = Date.now();
  const payload = Object.assign({reason, at: new Date(now).toISOString(), callId: String(callId)}, details);
  log.error('CONFERENCE BUG —', reason, payload);
  try {
    console.warn(
      '%c⚠ TELEGRAM CONFERENCE BUG',
      'background:#c0392b;color:#fff;font-weight:bold;padding:2px 6px;border-radius:3px',
      `\n${reason}\n→ run downloadLogs() and send the file`,
      payload
    );
    const g = self;
    (g.__conferenceBugs ??= []).push(payload);
    g.__conferenceBug = payload;
  } catch{}
}

export function createE2eChainSync({worker, invoke, log, getCallId, getGroupCall, setGroupCall, getRef, isClosed}) {
  const e2eChainOffsets = {0: 0, 1: 0};
  const reportedBugAt = new Map();
  let lastPollBailReason = '';
  let refreshingConferenceParticipants = false;
  let recoveringConferenceSync = false;
  let lastChainPollAt = Date.now();
  let lastParticipantsRefreshAt = Date.now();
  let chainPollInterval;
  let participantsPollInterval;
  let watchdogInterval;

  function noteBug(reason, details) {
    const now = Date.now();
    if(now - (reportedBugAt.get(reason) || 0) < 60000) {
      return;
    }
    reportedBugAt.set(reason, now);
    reportConferenceBug(getCallId(), reason, details, log);
  }

  function toInputGroupCall() {
    const cachedGroupCall = getGroupCall();
    if(cachedGroupCall && cachedGroupCall._ === 'groupCall') {
      return {_: 'inputGroupCall', id: cachedGroupCall.id, access_hash: cachedGroupCall.access_hash};
    }
    return getRef();
  }

  function notePollBail(reason) {
    if(reason === lastPollBailReason) {
      return;
    }
    const wasBailing = !!lastPollBailReason;
    lastPollBailReason = reason;
    if(reason) {
      log.warn('pollE2eChain: not polling —', reason);
    } else if(wasBailing) {
      log('pollE2eChain: reached server, resuming');
    }
  }

  async function deliverBlocks(subChainId, blocks) {
    if(isClosed()) {
      return;
    }
    if(subChainId === 0) {
      for(const block of blocks) {
        try {
          await worker.applyBlock({serverBlock: block});
        } catch(err) {
          log.error('deliverE2eChainBlocks: applyBlock failed', err);
        }
      }
    } else if(subChainId === 1) {
      for(const b of blocks) {
        try {
          await worker.receiveInbound({serverMessage: b});
        } catch(err) {
          log.error('deliverE2eChainBlocks: receiveInbound failed', err);
        }
      }
    } else {
      log.warn('deliverE2eChainBlocks: unknown sub_chain_id', subChainId);
    }
  }

  async function flushOutbound() {
    if(isClosed()) {
      return;
    }
    const input = toInputGroupCall();
    if(!input) {
      return;
    }
    let messages;
    try {
      messages = await worker.pullOutbound();
    } catch(err) {
      log.error('flushOutbound: pullOutbound failed', err);
      return;
    }
    for(const bytes of messages) {
      try {
        await invoke('appCallsManager', 'sendConferenceCallBroadcast', [input, bytes]);
      } catch(err) {
        log.error('flushOutbound: sendConferenceCallBroadcast failed', err);
      }
    }
  }

  async function refreshConferenceParticipants() {
    if(isClosed() || refreshingConferenceParticipants) {
      return;
    }
    refreshingConferenceParticipants = true;
    try {
      const fetched = await invoke('appGroupCallsManager', 'refreshConferenceParticipants', [getCallId()]);
      if(fetched) {
        lastParticipantsRefreshAt = Date.now();
      }
    } catch(err) {
      log.warn('refreshConferenceParticipants', err);
    } finally {
      refreshingConferenceParticipants = false;
    }
  }

  async function pollE2eChain() {
    if(isClosed()) {
      return;
    }
    if(!getGroupCall()) {
      const cached = await invoke('appGroupCallsManager', 'getGroupCall', [getCallId()]).catch((err) => {
        log.warn('pollE2eChain: getGroupCall failed', err);
        return undefined;
      });
      if(cached && cached._ === 'groupCall') {
        setGroupCall(cached);
      }
    }
    const cachedGroupCall = getGroupCall();
    const ref = getRef();
    const input = cachedGroupCall ?
      (cachedGroupCall._ === 'groupCallDiscarded' ? undefined : {_: 'inputGroupCall', id: cachedGroupCall.id, access_hash: cachedGroupCall.access_hash}) :
      (isDirectGroupCallInput(ref) ? ref : undefined);
    if(!input) {
      notePollBail(cachedGroupCall ? 'groupCall discarded' : 'groupCall missing');
      return;
    }
    notePollBail('');
    lastChainPollAt = Date.now();
    await Promise.all([0, 1].map(async(subChainId) => {
      try {
        const updates = await invoke('appCallsManager', 'getGroupCallChainBlocks', [
          input,
          subChainId,
          e2eChainOffsets[subChainId],
          16
        ]);
        if(updates._ !== 'updates' && updates._ !== 'updatesCombined') {
          return;
        }
        for(const u of updates.updates) {
          if(u._ !== 'updateGroupCallChainBlocks' || u.sub_chain_id !== subChainId) {
            continue;
          }
          if(u.blocks?.length) {
            await deliverBlocks(subChainId, u.blocks);
          }
          if(typeof u.next_offset === 'number') {
            e2eChainOffsets[subChainId] = u.next_offset;
          }
        }
      } catch(err) {
        log.warn('pollE2eChain: subchain', subChainId, err);
      }
    }));
  }

  async function reloadGroupCall() {
    const cachedGroupCall = getGroupCall();
    if(cachedGroupCall && cachedGroupCall._ === 'groupCall') {
      await invoke('appGroupCallsManager', 'saveGroupCall', [cachedGroupCall])
        .catch((err) => log.warn('recoverConferenceSync: saveGroupCall', err));
    }
    const fresh = await invoke('appGroupCallsManager', 'getGroupCallFull', [getCallId(), true])
      .catch((err) => {
        log.warn('recoverConferenceSync: getGroupCallFull failed', err);
        return undefined;
      });
    if(fresh && fresh._ === 'groupCall') {
      setGroupCall(fresh);
    }
    return fresh;
  }

  async function recoverConferenceSync() {
    if(recoveringConferenceSync || isClosed()) {
      return;
    }
    recoveringConferenceSync = true;
    try {
      await reloadGroupCall();
      await Promise.all([pollE2eChain(), refreshConferenceParticipants()]);
    } finally {
      recoveringConferenceSync = false;
    }
  }

  function watchdogTick() {
    if(isClosed() || recoveringConferenceSync) {
      return;
    }
    const now = Date.now();
    const chainStall = now - lastChainPollAt;
    const participantsStall = now - lastParticipantsRefreshAt;
    if(chainStall < E2E_SYNC_STALL_MS && participantsStall < E2E_SYNC_STALL_MS) {
      return;
    }
    log.warn(
      'conference sync stalled — chainPoll',
      Math.round(chainStall / 1000) + 's ago,',
      'participants',
      Math.round(participantsStall / 1000) + 's ago;',
      'lastBail:',
      lastPollBailReason || '(none)',
      '— forcing recovery'
    );
    noteBug('conference sync stalled (pollers not reaching the server)', {
      chainStallSec: Math.round(chainStall / 1000),
      participantsStallSec: Math.round(participantsStall / 1000),
      lastBail: lastPollBailReason || '(none)'
    });
    void recoverConferenceSync();
  }

  function handleChainBlocksPush(subChainId, blocks, nextOffset) {
    if(isClosed()) return;
    void deliverBlocks(subChainId, blocks);
    if(typeof nextOffset === 'number' && (subChainId === 0 || subChainId === 1)) {
      e2eChainOffsets[subChainId] = Math.max(e2eChainOffsets[subChainId], nextOffset);
    }
  }

  function start() {
    void pollE2eChain();
    chainPollInterval = setInterval(() => {
      void pollE2eChain();
    }, E2E_CHAIN_POLL_INTERVAL_MS);
    participantsPollInterval = setInterval(() => {
      void refreshConferenceParticipants();
    }, E2E_PARTICIPANTS_POLL_INTERVAL_MS);
    watchdogInterval = setInterval(watchdogTick, E2E_WATCHDOG_INTERVAL_MS);
  }

  function stop() {
    clearInterval(chainPollInterval);
    clearInterval(participantsPollInterval);
    clearInterval(watchdogInterval);
  }

  return {
    flushOutbound,
    handleChainBlocksPush,
    noteBug,
    refreshConferenceParticipants,
    reloadGroupCall,
    start,
    stop,
    watchdogTick
  };
}
