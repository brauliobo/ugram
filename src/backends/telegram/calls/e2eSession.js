import {logger} from '@lib/logger';
import {E2E_MAIN_CHANNEL_ID, E2E_SCREENCAST_CHANNEL_ID} from '@lib/calls/constants';
import {EncryptWorkerHost} from '@lib/calls/e2e/encryptWorkerHost';
import {emojiFingerprint} from '@lib/calls/e2e/emojiFingerprint';
import {BACKEND_EVENTS} from '@/backend/contract/events';
import {emitTelegramEvent} from '../events';
import {addTelegramRootScopeListener, invokeTelegramManager, requireTelegramRootScope} from '../transport';
import {createE2eChainSync} from './e2e/chainSync';
import {createE2eEncryptedMessages} from './e2e/encryptedMessages';
import {
  createJoinBlockBuilder,
  extractBlocksFromUpdates,
  findInputGroupCallFromUpdates,
  isDirectGroupCallInput,
  validateConferenceCallInput
} from './e2e/joinBlock';
import {createE2eSourceMap} from './e2e/sourceMap';

export {
  extractBlocksFromUpdates,
  findInputGroupCallFromUpdates,
  isDirectGroupCallInput,
  validateConferenceCallInput
};

const log = logger('TG-E2E-CALL');

export function createTelegramE2eManager(context) {
  const sessionsByCallId = new Map();

  function getSessionByCallId(callId) {
    return sessionsByCallId.get(String(callId));
  }

  addTelegramRootScopeListener('group_call_chain_blocks', ({callId, subChainId, blocks, nextOffset}) => {
    const session = getSessionByCallId(callId);
    if(!session || session.closed) {
      return;
    }
    session.handleChainBlocksPush(subChainId, blocks, nextOffset);
  }, undefined, context);

  addTelegramRootScopeListener('group_call_encrypted_message', (event) => {
    const session = getSessionByCallId(event.groupCallId);
    if(!session || session.closed) {
      return;
    }
    void session.receiveEncryptedMessage(event.fromId, event.encryptedMessage);
  }, undefined, context);

  addTelegramRootScopeListener('group_call_update', (groupCall) => {
    if(!groupCall || groupCall.id === undefined) {
      return;
    }
    const session = getSessionByCallId(groupCall.id);
    if(session && !session.closed) {
      session.setGroupCall(groupCall);
    }
  }, undefined, context);

  async function openFrameCrypto({callId, ref, kind = 'group'}) {
    if(kind !== 'group') {
      return undefined;
    }
    if(ref) {
      validateConferenceCallInput(ref);
    }
    const callInvoke = (manager, method, args = []) => invokeTelegramManager(manager, method, args, context);
    const myUserIdNum = Number(requireTelegramRootScope('calls.e2e', context).myId);
    const selfUserId = BigInt(myUserIdNum);
    const worker = new EncryptWorkerHost();

    let currentCallId = callId;
    let currentRef = ref;
    let cachedGroupCall;
    let closed = false;
    let prevConferenceMembers = '';

    const statusListeners = new Set();
    const failedListeners = new Set();
    let groupState;
    let statusSnapshot = {verified: false, emojis: [], memberPeerIds: []};

    function setGroupCall(groupCall) {
      cachedGroupCall = groupCall;
      if(groupCall && groupCall._ === 'groupCall') {
        currentRef = {_: 'inputGroupCall', id: groupCall.id, access_hash: groupCall.access_hash};
      }
    }

    const joinBlock = createJoinBlockBuilder({
      worker,
      invoke: callInvoke,
      selfUserId,
      getRef: () => currentRef
    });
    const chainSync = createE2eChainSync({
      worker,
      invoke: callInvoke,
      log,
      getCallId: () => currentCallId,
      getGroupCall: () => cachedGroupCall,
      setGroupCall,
      getRef: () => currentRef,
      isClosed: () => closed
    });
    const encryptedMessages = createE2eEncryptedMessages({
      worker,
      invoke: callInvoke,
      myUserIdNum,
      getCallId: () => currentCallId,
      log
    });
    const sourceMap = createE2eSourceMap({
      worker,
      isClosed: () => closed,
      log
    });

    worker.addEventListener('status', (ev) => {
      if(closed) return;
      const hash = ev.status?.verification?.emojiHash;
      const emojis = hash ? emojiFingerprint(hash) : [];
      groupState = ev.status?.groupState;
      const memberPeerIds = (groupState?.participants || []).map((p) => Number(p.userId));
      statusSnapshot = {
        canRemoveMembers: !!groupState?.participants.find((p) => p.userId === selfUserId)?.canRemoveUsers,
        verified: emojis.length > 0,
        emojis,
        memberPeerIds
      };
      emitTelegramEvent(context, BACKEND_EVENTS.CALL_E2E_STATUS, {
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
        void chainSync.refreshConferenceParticipants();
      }
    });

    worker.addEventListener('pendingOutbound', () => {
      void chainSync.flushOutbound();
    });

    worker.addEventListener('callFailed', (ev) => {
      if(closed) return;
      const reason = ev?.message || 'e2e callFailed';
      log.error('e2e: callFailed — hanging up; reason:', reason);
      emitTelegramEvent(context, BACKEND_EVENTS.CALL_E2E_FAILED, {callId: currentCallId, reason});
      for(const listener of [...failedListeners]) {
        listener(reason);
      }
    });

    worker.addEventListener('recvDiag', (ev) => {
      const normalized = ev.ssrc >>> 0;
      const mappedUser = sourceMap.getUserForSsrc(normalized);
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
        chainSync.noteBug(ev.reason === 'unmapped' ?
          'inbound media undecryptable — unmapped SSRC (participant seen but not heard)' :
          'inbound media failed to decrypt (stale key?)', {
          ssrc: normalized,
          mappedUser: mappedUser !== undefined ? mappedUser.toString() : null,
          message: ev.message
        });
      }
    });

    try {
      const {seed, block} = await joinBlock.init();
      await worker.init({
        userId: selfUserId,
        privateSeed: seed,
        lastBlockServer: block
      });
    } catch(err) {
      await worker.terminate().catch(() => undefined);
      throw err;
    }

    if(isDirectGroupCallInput(ref)) {
      cachedGroupCall = await callInvoke('appGroupCallsManager', 'getGroupCallFull', [ref.id]).catch((err) => {
        log.warn('openFrameCrypto: getGroupCallFull failed', err);
        return undefined;
      });
    }

    const session = {
      get closed() {
        return closed;
      },
      get callId() {
        return currentCallId;
      },
      get groupCall() {
        return cachedGroupCall;
      },
      setGroupCall,
      setCallId(nextCallId, nextCall) {
        if(nextCallId !== undefined && String(nextCallId) !== String(currentCallId)) {
          if(sessionsByCallId.get(String(currentCallId)) === session) {
            sessionsByCallId.delete(String(currentCallId));
          }
          currentCallId = nextCallId;
          sessionsByCallId.set(String(nextCallId), session);
        }
        if(nextCall) {
          setGroupCall(nextCall);
        }
      },
      async removeMember(peerId) {
        const target = BigInt(peerId);
        if(!statusSnapshot.canRemoveMembers || target === selfUserId || !statusSnapshot.memberPeerIds.includes(peerId)) {
          throw new Error('Cannot remove this conference member');
        }
        const participants = groupState.participants.filter((participant) => participant.userId !== target);
        const block = await worker.buildChangeStateBlock({newGroupState: {...groupState, participants}});
        await callInvoke('appCallsManager', 'deleteConferenceCallParticipants', [{
          call: currentRef, ids: [peerId], kick: true, block
        }]);
      },
      getJoinArgs: joinBlock.getJoinArgs,
      handleChainBlocksPush: chainSync.handleChainBlocksPush,
      sendEncryptedMessage: encryptedMessages.sendEncryptedMessage,
      receiveEncryptedMessage: encryptedMessages.receiveEncryptedMessage,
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
      mapPeerSource: sourceMap.mapPeerSource,
      unmapPeerSource: sourceMap.unmapPeerSource,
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
      reloadGroupCall: chainSync.reloadGroupCall,
      async dispose() {
        if(closed) {
          return;
        }
        closed = true;
        chainSync.stop();
        if(sessionsByCallId.get(String(currentCallId)) === session) {
          sessionsByCallId.delete(String(currentCallId));
        }
        statusListeners.clear();
        failedListeners.clear();
        await worker.terminate().catch(() => undefined);
      }
    };

    if(currentCallId !== undefined) {
      sessionsByCallId.set(String(currentCallId), session);
    }

    chainSync.start();
    return session;
  }

  return {
    getSessionByCallId,
    openFrameCrypto
  };
}
