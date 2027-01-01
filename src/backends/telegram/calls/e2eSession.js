import {logger} from '@lib/logger';
import {randomLong} from '@helpers/random';
import {E2E_MAIN_CHANNEL_ID, E2E_SCREENCAST_CHANNEL_ID} from '@lib/calls/constants';
import {EncryptWorkerHost} from '@lib/calls/e2e/encryptWorkerHost';
import {randomBytes} from '@lib/calls/e2e/crypto';
import {emojiFingerprint} from '@lib/calls/e2e/emojiFingerprint';
import {deserializeGroupCallMessage, serializeGroupCallMessage} from '@lib/calls/e2e/groupCallMessage';
import {PrivateKey} from '@lib/calls/e2e/keys';
import {BACKEND_EVENTS} from '@/backend/contract/events';
import {emitTelegramEvent} from '../events';
import {addTelegramRootScopeListener, requireTelegramRootScope} from '../transport';

const log = logger('TG-E2E-CALL');
const E2E_CHAIN_POLL_INTERVAL_MS = 1500;
const E2E_PARTICIPANTS_POLL_INTERVAL_MS = 5000;
const E2E_WATCHDOG_INTERVAL_MS = 5000;
const E2E_SYNC_STALL_MS = 15000;

export function isDirectGroupCallInput(input) {
  return input?._ === 'inputGroupCall';
}

export function validateConferenceCallInput(input) {
  if(
    input?._ !== 'inputGroupCall' &&
    input?._ !== 'inputGroupCallSlug' &&
    input?._ !== 'inputGroupCallInviteMessage'
  ) {
    throw new Error(`joinConference: unsupported call ref kind ${input?._}`);
  }
}

export function extractBlocksFromUpdates(updates) {
  if(updates?._ !== 'updates' && updates?._ !== 'updatesCombined') {
    return [];
  }
  for(const u of updates.updates) {
    if(u._ === 'updateGroupCallChainBlocks') {
      return u.blocks;
    }
  }
  return [];
}

export function findInputGroupCallFromUpdates(updates) {
  if(updates?._ !== 'updates' && updates?._ !== 'updatesCombined') {
    return undefined;
  }
  for(const u of updates.updates) {
    if(u._ === 'updateGroupCall' && u.call._ !== 'groupCallDiscarded') {
      return {_: 'inputGroupCall', id: u.call.id, access_hash: u.call.access_hash};
    }
  }
  return undefined;
}

export function reportConferenceBug(callId, reason, details) {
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

function peerUserIdFromOutputPeer(peer) {
  if(!peer) return undefined;
  if(typeof peer === 'number' || typeof peer === 'string') {
    const id = Number(peer);
    return id > 0 ? id : undefined;
  }
  if(peer._ === 'peerUser') {
    return Number(peer.user_id);
  }
  return undefined;
}

export function createTelegramE2eManager(invoke, {createWorker} = {}) {
  const sessionsById = new Map();
  const sessionsByCallId = new Map();
  let nextSessionSeq = 0;

  function getSession(sessionId) {
    return sessionsById.get(sessionId);
  }

  function getSessionByCallId(callId) {
    return sessionsByCallId.get(String(callId));
  }

  addTelegramRootScopeListener('group_call_chain_blocks', ({callId, subChainId, blocks, nextOffset}) => {
    const session = getSessionByCallId(callId);
    if(!session || session.closed) {
      return;
    }
    session.handleChainBlocksPush(subChainId, blocks, nextOffset);
  });

  addTelegramRootScopeListener('group_call_encrypted_message', (event) => {
    const session = getSessionByCallId(event.groupCallId);
    if(!session || session.closed) {
      return;
    }
    void session.receiveEncryptedMessage(event.fromId, event.encryptedMessage);
  });

  addTelegramRootScopeListener('group_call_update', (groupCall) => {
    if(!groupCall || groupCall.id === undefined) {
      return;
    }
    const session = getSessionByCallId(groupCall.id);
    if(session && !session.closed) {
      session.setGroupCall(groupCall);
    }
  });

  async function openFrameCrypto({callId, ref, kind = 'group'}, sessionContext) {
    if(kind !== 'group') {
      return undefined;
    }
    if(ref) {
      validateConferenceCallInput(ref);
    }
    const callInvoke = (manager, method, args = []) => (
      sessionContext ? invoke(manager, method, args, sessionContext) : invoke(manager, method, args)
    );
    const myUserIdNum = Number(requireTelegramRootScope('calls.e2e').myId);
    const selfUserId = BigInt(myUserIdNum);
    const worker = createWorker ? createWorker() : new EncryptWorkerHost();
    const sessionId = `tg-e2e-${++nextSessionSeq}`;

    let currentCallId = callId;
    let currentRef = ref;
    let cachedGroupCall;
    let closed = false;
    let seed;
    let publicKey;
    let selfParticipant;
    let lastPollBailReason = '';
    let prevConferenceMembers = '';
    let refreshingConferenceParticipants = false;
    let recoveringConferenceSync = false;
    let lastChainPollAt = Date.now();
    let lastParticipantsRefreshAt = Date.now();
    let nextEncryptedMessageId = -1;
    let chainPollInterval;
    let participantsPollInterval;
    let watchdogInterval;
    let ssrcSyncPending = false;
    let ssrcSyncInFlight = false;

    const e2eChainOffsets = {0: 0, 1: 0};
    const encryptedMessageIds = new Map();
    const reportedBugAt = new Map();
    const ssrcUsers = new Map();
    const statusListeners = new Set();
    const failedListeners = new Set();
    let statusSnapshot = {verified: false, emojis: [], memberPeerIds: []};

    function noteBug(reason, details) {
      const now = Date.now();
      if(now - (reportedBugAt.get(reason) || 0) < 60000) {
        return;
      }
      reportedBugAt.set(reason, now);
      reportConferenceBug(currentCallId, reason, details);
    }

    function toInputGroupCall() {
      if(cachedGroupCall && cachedGroupCall._ === 'groupCall') {
        return {_: 'inputGroupCall', id: cachedGroupCall.id, access_hash: cachedGroupCall.access_hash};
      }
      return currentRef;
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
      if(closed) {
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
      if(closed) {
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
          await callInvoke('appCallsManager', 'sendConferenceCallBroadcast', [input, bytes]);
        } catch(err) {
          log.error('flushOutbound: sendConferenceCallBroadcast failed', err);
        }
      }
    }

    async function refreshConferenceParticipants() {
      if(closed || refreshingConferenceParticipants) {
        return;
      }
      refreshingConferenceParticipants = true;
      try {
        const fetched = await callInvoke('appGroupCallsManager', 'refreshConferenceParticipants', [currentCallId]);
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
      if(closed) {
        return;
      }
      if(!cachedGroupCall) {
        const cached = await callInvoke('appGroupCallsManager', 'getGroupCall', [currentCallId]).catch(() => undefined);
        if(cached && cached._ === 'groupCall') {
          cachedGroupCall = cached;
        }
      }
      const input = cachedGroupCall ?
        (cachedGroupCall._ === 'groupCallDiscarded' ? undefined : {_: 'inputGroupCall', id: cachedGroupCall.id, access_hash: cachedGroupCall.access_hash}) :
        (isDirectGroupCallInput(currentRef) ? currentRef : undefined);
      if(!input) {
        notePollBail(cachedGroupCall ? 'groupCall discarded' : 'groupCall missing');
        return;
      }
      notePollBail('');
      lastChainPollAt = Date.now();
      await Promise.all([0, 1].map(async(subChainId) => {
        try {
          const updates = await callInvoke('appCallsManager', 'getGroupCallChainBlocks', [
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
      if(cachedGroupCall && cachedGroupCall._ === 'groupCall') {
        await callInvoke('appGroupCallsManager', 'saveGroupCall', [cachedGroupCall])
          .catch((err) => log.warn('recoverConferenceSync: saveGroupCall', err));
      }
      const fresh = await callInvoke('appGroupCallsManager', 'getGroupCallFull', [currentCallId, true])
        .catch((err) => {
          log.warn('recoverConferenceSync: getGroupCallFull failed', err);
          return undefined;
        });
      if(fresh && fresh._ === 'groupCall') {
        cachedGroupCall = fresh;
      }
      return fresh;
    }

    async function recoverConferenceSync() {
      if(recoveringConferenceSync || closed) {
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
      if(closed || recoveringConferenceSync) {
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

    async function buildJoinBlock() {
      const updates = await callInvoke('appCallsManager', 'getGroupCallChainBlocks', [currentRef, 0, -1, 1]);
      await callInvoke('apiUpdatesManager', 'processUpdateMessage', [updates]);
      const blocks = extractBlocksFromUpdates(updates);
      const lastBlock = blocks.length ? blocks[blocks.length - 1] : undefined;
      if(!seed) {
        seed = randomBytes(32);
        const tempSk = PrivateKey.fromSeed(seed);
        publicKey = new Uint8Array(tempSk.publicKeyBytes);
        tempSk.destroy();
        selfParticipant = {
          userId: selfUserId,
          publicKey,
          canAddUsers: true,
          canRemoveUsers: true,
          version: 0
        };
      }
      return lastBlock ?
        worker.createSelfAddBlock({
          privateSeed: seed,
          previousBlockServer: lastBlock,
          self: selfParticipant
        }) :
        worker.createZeroBlock({
          privateSeed: seed,
          groupState: {participants: [selfParticipant], externalPermissions: 3}
        });
    }

    let currentJoinBlock;

    worker.addEventListener('status', (ev) => {
      if(closed) return;
      const hash = ev.status?.verification?.emojiHash;
      const emojis = hash ? emojiFingerprint(hash) : [];
      const memberPeerIds = (ev.status?.groupState?.participants || []).map((p) => Number(p.userId));
      statusSnapshot = {
        verified: emojis.length > 0,
        emojis,
        memberPeerIds
      };
      emitTelegramEvent(BACKEND_EVENTS.CALL_E2E_STATUS, {
        callId: currentCallId,
        ...statusSnapshot
      });
      for(const listener of [...statusListeners]) {
        listener(statusSnapshot);
      }
      const membersKey = (ev.status?.groupState?.participants || [])
        .map((p) => p.userId.toString())
        .sort()
        .join(',');
      if(membersKey !== prevConferenceMembers) {
        prevConferenceMembers = membersKey;
        void refreshConferenceParticipants();
      }
    });

    worker.addEventListener('pendingOutbound', () => {
      void flushOutbound();
    });

    worker.addEventListener('callFailed', (ev) => {
      if(closed) return;
      const reason = ev?.message || 'e2e callFailed';
      log.error('e2e: callFailed — hanging up; reason:', reason);
      emitTelegramEvent(BACKEND_EVENTS.CALL_E2E_FAILED, {callId: currentCallId, reason});
      for(const listener of [...failedListeners]) {
        listener(reason);
      }
    });

    worker.addEventListener('recvDiag', (ev) => {
      const normalized = ev.ssrc >>> 0;
      const mappedUser = ssrcUsers.get(normalized);
      log.warn(
        'e2e recv diagnostic:',
        ev.reason,
        ev.sustained ? '(SUSTAINED)' : '',
        'ssrc',
        normalized,
        'mappedUser',
        mappedUser !== undefined ? mappedUser.toString() : '(none)',
        ev.message || ''
      );
      if(ev.sustained) {
        noteBug(ev.reason === 'unmapped' ?
          'inbound media undecryptable — unmapped SSRC (participant seen but not heard)' :
          'inbound media failed to decrypt (stale key?)', {
          ssrc: normalized,
          mappedUser: mappedUser !== undefined ? mappedUser.toString() : null,
          message: ev.message
        });
      }
    });

    try {
      currentJoinBlock = await buildJoinBlock();
      await worker.init({
        userId: selfUserId,
        privateSeed: seed,
        lastBlockServer: currentJoinBlock
      });
    } catch(err) {
      await worker.terminate().catch(() => undefined);
      throw err;
    }

    if(isDirectGroupCallInput(ref)) {
      cachedGroupCall = await callInvoke('appGroupCallsManager', 'getGroupCallFull', [ref.id]).catch(() => undefined);
    }

    function flushSsrcMap() {
      if(closed) return;
      if(ssrcSyncInFlight) {
        ssrcSyncPending = true;
        return;
      }
      ssrcSyncInFlight = true;
      ssrcSyncPending = false;
      const entries = [];
      for(const [ssrc, userId] of ssrcUsers) {
        entries.push([ssrc, userId]);
      }
      void worker.setSsrcUsers(entries).catch((err) => {
        log.warn('syncSsrcMapToWorker failed', err);
      }).finally(() => {
        ssrcSyncInFlight = false;
        if(ssrcSyncPending && !closed) {
          flushSsrcMap();
        }
      });
    }

    async function saveDecryptedMessage(randomId, message, from) {
      const key = String(randomId);
      if(encryptedMessageIds.has(key)) {
        return;
      }
      const id = nextEncryptedMessageId--;
      encryptedMessageIds.set(key, id);
      await callInvoke('appGroupCallsManager', 'saveGroupCallMessage', [
        {_: 'inputGroupCall', id: currentCallId},
        {
          _: 'groupCallMessage',
          id,
          from_id: from,
          message,
          date: Math.floor(Date.now() / 1000),
          pFlags: {}
        }
      ]);
    }

    const session = {
      sessionId,
      get closed() {
        return closed;
      },
      get callId() {
        return currentCallId;
      },
      get groupCall() {
        return cachedGroupCall;
      },
      setGroupCall(groupCall) {
        cachedGroupCall = groupCall;
        if(groupCall && groupCall._ === 'groupCall') {
          currentRef = {_: 'inputGroupCall', id: groupCall.id, access_hash: groupCall.access_hash};
        }
      },
      setCallId(nextCallId, nextCall) {
        if(nextCallId !== undefined && String(nextCallId) !== String(currentCallId)) {
          if(sessionsByCallId.get(String(currentCallId)) === session) {
            sessionsByCallId.delete(String(currentCallId));
          }
          currentCallId = nextCallId;
          sessionsByCallId.set(String(nextCallId), session);
        }
        if(nextCall) {
          session.setGroupCall(nextCall);
        }
      },
      getJoinArgs() {
        return {
          e2eCallInput: !isDirectGroupCallInput(currentRef) ? currentRef : undefined,
          e2ePublicKey: publicKey,
          e2eBlock: currentJoinBlock,
          async rebuildBlock() {
            currentJoinBlock = await buildJoinBlock();
            return currentJoinBlock;
          }
        };
      },
      handleChainBlocksPush(subChainId, blocks, nextOffset) {
        if(closed) return;
        void deliverBlocks(subChainId, blocks);
        if(typeof nextOffset === 'number' && (subChainId === 0 || subChainId === 1)) {
          e2eChainOffsets[subChainId] = Math.max(e2eChainOffsets[subChainId], nextOffset);
        }
      },
      async sendEncryptedMessage(message) {
        const randomId = randomLong();
        const payload = serializeGroupCallMessage(randomId, message);
        const encryptedMessage = await worker.encryptGroupCallMessage(payload);
        const result = await callInvoke('appGroupCallsManager', 'sendGroupCallEncryptedMessage', [currentCallId, encryptedMessage]);
        const decoded = deserializeGroupCallMessage(payload);
        if(decoded) {
          await saveDecryptedMessage(randomId, decoded.message, {_: 'peerUser', user_id: myUserIdNum});
        }
        return result;
      },
      async receiveEncryptedMessage(fromId, encryptedMessage) {
        try {
          const userId = peerUserIdFromOutputPeer(fromId);
          if(!userId) {
            return;
          }
          const payload = await worker.decryptGroupCallMessage(userId, encryptedMessage);
          const decoded = deserializeGroupCallMessage(payload);
          if(!decoded) {
            return;
          }
          const from = await callInvoke('appPeersManager', 'getOutputPeer', [userId]);
          await saveDecryptedMessage(decoded.randomId, decoded.message, from);
        } catch(error) {
          log.warn('decrypt group-call message failed', error);
        }
      },
      attachSendTransform(sender, mediaKind, channel = 'main') {
        if(closed || !sender || sender.transform) {
          return;
        }
        try {
          const channelId = channel === 'presentation' ? E2E_SCREENCAST_CHANNEL_ID : E2E_MAIN_CHANNEL_ID;
          sender.transform = worker.newRtcScriptTransform({direction: 'send', channelId, kind: mediaKind});
        } catch(err) {
          log.error('attachE2eSendTransform', err);
        }
      },
      attachRecvTransform(receiver, mediaKind) {
        if(closed || !receiver || receiver.transform) {
          return;
        }
        try {
          receiver.transform = worker.newRtcScriptTransform({direction: 'recv', channelId: 0, kind: mediaKind});
        } catch(err) {
          log.error('attachE2eRecvTransform', err);
        }
      },
      mapPeerSource(peerId, ssrc) {
        const userId = Number(peerId);
        if(!userId || userId <= 0 || !ssrc) {
          return;
        }
        const normalized = ssrc >>> 0;
        const nextUser = BigInt(userId);
        if(ssrcUsers.get(normalized) === nextUser) {
          return;
        }
        ssrcUsers.set(normalized, nextUser);
        flushSsrcMap();
      },
      unmapPeerSource(ssrc) {
        if(!ssrc) {
          return;
        }
        if(ssrcUsers.delete(ssrc >>> 0)) {
          flushSsrcMap();
        }
      },
      getVerificationEmojis() {
        return Promise.resolve(statusSnapshot.emojis);
      },
      getStatus() {
        return statusSnapshot;
      },
      onStatus(listener) {
        statusListeners.add(listener);
        return () => statusListeners.delete(listener);
      },
      onFailed(listener) {
        failedListeners.add(listener);
        return () => failedListeners.delete(listener);
      },
      reloadGroupCall,
      watchdogTick,
      async dispose() {
        if(closed) {
          return;
        }
        closed = true;
        clearInterval(chainPollInterval);
        clearInterval(participantsPollInterval);
        clearInterval(watchdogInterval);
        sessionsById.delete(sessionId);
        if(sessionsByCallId.get(String(currentCallId)) === session) {
          sessionsByCallId.delete(String(currentCallId));
        }
        statusListeners.clear();
        failedListeners.clear();
        await worker.terminate().catch(() => undefined);
      }
    };

    sessionsById.set(sessionId, session);
    if(currentCallId !== undefined) {
      sessionsByCallId.set(String(currentCallId), session);
    }

    void pollE2eChain();
    chainPollInterval = setInterval(() => {
      void pollE2eChain();
    }, E2E_CHAIN_POLL_INTERVAL_MS);
    participantsPollInterval = setInterval(() => {
      void refreshConferenceParticipants();
    }, E2E_PARTICIPANTS_POLL_INTERVAL_MS);
    watchdogInterval = setInterval(watchdogTick, E2E_WATCHDOG_INTERVAL_MS);

    return session;
  }

  return {
    getSession,
    getSessionByCallId,
    openFrameCrypto
  };
}
