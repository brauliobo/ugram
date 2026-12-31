import rootScope from '@lib/rootScope';
import {toastNew} from '@components/toast';
import {NULL_PEER_ID} from '@appManagers/constants';
import confirmationPopup from '@components/confirmationPopup';
import IS_GROUP_CALL_SUPPORTED from '@environment/groupCallSupport';
import IS_CONFERENCE_CALL_SUPPORTED from '@environment/conferenceCallSupport';
import groupCallsController from '@lib/calls/groupCallsController';
import {isDirectGroupCallInput} from '@lib/calls/groupCallSignaling';
import GROUP_CALL_STATE from '@lib/calls/groupCallState';
import callsController from '@lib/calls/callsController';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import rtmpCallsController from '@lib/calls/rtmpCallsController';
import {AppMediaViewerRtmp} from '@components/mediaViewer/rtmp';
import backend from '@backend';
import {PeerFullKind} from '@backend/model';

export const callMethods = {
  async callUser(userId, type) {
    const call = callsController.getCallByUserId(userId);
    if(call) {
      return;
    }
    const userFull = await backend.profile.getProfile(userId);
    if(backend.model.peer.hasPhoneCallsPrivate(userFull)) {
      wrapPeerTitle({peerId: userId.toPeerId()}).then((element) => {
        return confirmationPopup({
          descriptionLangKey: 'Call.PrivacyErrorMessage',
          descriptionLangArgs: [element],
          button: {
            langKey: 'OK',
            isCancel: true
          }
        });
      });
      return;
    }
    await this.discardCurrentCall(userId.toPeerId(), 'Call');
    callsController.startCallInternal(userId, type === 'video');
  },

  discardCurrentCall(toPeerId, toType, ignoreGroupCall, ignoreCall, ignoreLive) {
    if(groupCallsController.groupCall && groupCallsController.groupCall !== ignoreGroupCall) {
      return this.discardGroupCallConfirmation(toPeerId, toType);
    } else if(callsController.currentCall && callsController.currentCall !== ignoreCall) {
      return this.discardCallConfirmation(toPeerId, toType);
    } else if(rtmpCallsController.currentCall && rtmpCallsController.currentCall !== ignoreLive) {
      return this.discardLiveConfirmation(toPeerId, toType);
    }
    return Promise.resolve();
  },

  async discardAnyCallConfirmation(fromPeerId, toPeerId, fromType, toType) {
    await Promise.all([
      wrapPeerTitle({peerId: fromPeerId}),
      wrapPeerTitle({peerId: toPeerId})
    ]).then(([title1, title2]) => {
      return confirmationPopup({
        titleLangKey: `Call.Confirm.Discard.${fromType}.Header`,
        descriptionLangKey: `Call.Confirm.Discard.${fromType}.To${toType}.Text`,
        descriptionLangArgs: [title1, title2],
        button: {
          langKey: 'OK'
        }
      });
    });
  },

  async discardGroupCallConfirmation(toPeerId, toType) {
    const currentCall = groupCallsController.groupCall;
    if(currentCall) {
      const fromType = currentCall.e2e ? 'Conference' : 'Voice';
      await this.discardAnyCallConfirmation(currentCall.chatId.toPeerId(true), toPeerId, fromType, toType);
      if(groupCallsController.groupCall === currentCall) {
        await currentCall.hangUp();
      }
    }
  },

  async discardCallConfirmation(toPeerId, toType) {
    const currentCall = callsController.currentCall;
    if(currentCall) {
      await this.discardAnyCallConfirmation(currentCall.interlocutorUserId.toPeerId(false), toPeerId, 'Call', toType);
      if(!currentCall.isClosing) {
        await currentCall.hangUp('phoneCallDiscardReasonDisconnect');
      }
    }
  },

  async discardLiveConfirmation(toPeerId, toType) {
    const currentCall = rtmpCallsController.currentCall;
    if(currentCall) {
      await this.discardAnyCallConfirmation(currentCall.chatId.toPeerId(true), toPeerId, 'Live', toType);
      if(rtmpCallsController.currentCall === currentCall) {
        await rtmpCallsController.leaveCall();
      }
    }
  },

  async joinGroupCall(peerId, groupCallId) {
    const chatId = peerId.toChatId();
    const hasRights = await backend.chats.hasRights(chatId, 'manage_call');
    const next = async() => {
      const chatFull = await backend.profile.getChatFull(chatId);
      if(backend.model.peer.fullKind(chatFull) === PeerFullKind.COMMUNITY) {
        return;
      }
      let call;
      const hadExistingCall = !!chatFull.call;
      if(!chatFull.call) {
        if(!hasRights) {
          return;
        }
        call = await backend.calls.createGroupCall(chatId);
      } else {
        call = chatFull.call;
      }
      let joinAsPeerId;
      let rememberJoinAs = false;
      const joinAs = await backend.calls.getGroupCallJoinAs(chatId).catch(() => undefined);
      const defaultJoinAs = joinAs?.defaultPeerId && joinAs.peerIds.some((peerId) => String(peerId) === String(joinAs.defaultPeerId)) ?
        joinAs.defaultPeerId :
        undefined;
      if(joinAs && joinAs.peerIds.length > 1 && (!defaultJoinAs || !hadExistingCall)) {
        const {default: showGroupCallJoinAsPopup} = await import('@components/groupCall/joinAsPopup');
        const selected = await showGroupCallJoinAsPopup({
          peers: joinAs.peerIds,
          selectedPeerId: defaultJoinAs || rootScope.myId
        }).catch(() => undefined);
        if(!selected) {
          return;
        }
        joinAsPeerId = selected.peerId;
        rememberJoinAs = selected.remember;
      }
      groupCallsController.joinGroupCall(chatId, call.id, true, false, undefined, joinAsPeerId);
      if(rememberJoinAs && joinAsPeerId !== undefined) {
        void backend.calls.saveDefaultGroupCallJoinAs(chatId, joinAsPeerId).catch(() => undefined);
      }
    };
    if(groupCallId) {
      const groupCall = await backend.calls.getGroupCallFull(groupCallId);
      if(backend.model.call.isGroupCallDiscarded(groupCall)) {
        if(!hasRights) {
          toastNew({
            langPackKey: 'VoiceChat.Chat.Ended'
          });
          return;
        }
        await confirmationPopup({
          descriptionLangKey: 'VoiceChat.Chat.StartNew',
          button: {
            langKey: 'VoiceChat.Chat.StartNew.OK'
          }
        });
      }
    }
    await this.discardCurrentCall(peerId, 'Voice');
    next();
  },

  /**
   * Join (or surface) a TdE2E conference call from any of its references.
   */
  async joinConference(input) {
    if(!IS_GROUP_CALL_SUPPORTED) {
      return;
    }
    if(!IS_CONFERENCE_CALL_SUPPORTED) {
      toastNew({langPackKey: 'LinkNotFound'});
      return;
    }
    const currentCall = groupCallsController.groupCall;
    if(
      currentCall &&
      currentCall.state !== GROUP_CALL_STATE.CLOSED &&
      (!isDirectGroupCallInput(input) || String(input.id) === String(currentCall.id))
    ) {
      return;
    }
    await this.discardCurrentCall(NULL_PEER_ID, 'Conference');
    try {
      await groupCallsController.joinConference({
        input,
        selfUserId: BigInt(rootScope.myId),
        muted: true,
        joinVideo: false
      });
    } catch(err) {
      const type = err?.type;
      if(
        type === 'GROUPCALL_INVALID' || type === 'GROUPCALL_FORBIDDEN' ||
        type === 'INVITE_HASH_EXPIRED' || type === 'INVITE_SLUG_EXPIRED' ||
        type === 'GROUPCALL_SSRC_DUPLICATE_MUCH'
      ) {
        toastNew({langPackKey: 'LinkNotFound'});
      } else {
        toastNew({langPackKey: 'Error.AnError'});
      }
      console.error('joinConference failed', err);
    }
  },

  async joinLiveStream(peerId) {
    await this.discardCurrentCall(peerId, 'Live');
    await rtmpCallsController.joinCall(peerId.toChatId()).catch((err) => {
      console.error(err);
      toastNew({
        langPackKey: 'Error.AnError'
      });
    });
    this.openLiveStreamPlayer(peerId);
  },

  async openLiveStreamPlayer(peerId) {
    if(AppMediaViewerRtmp.activeInstance) {
      return;
    }
    const shareUrl = await AppMediaViewerRtmp.getShareUrl(peerId.toChatId());
    new AppMediaViewerRtmp(shareUrl).openMedia({
      peerId,
      isAdmin: rtmpCallsController.currentCall.admin
    });
  }
};
