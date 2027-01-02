import {toastNew} from '@components/toast';
import confirmationPopup from '@components/confirmationPopup';
import IS_GROUP_CALL_SUPPORTED from '@environment/groupCallSupport';
import IS_CONFERENCE_CALL_SUPPORTED from '@environment/conferenceCallSupport';
import GROUP_CALL_STATE from '@lib/calls/groupCallState';
import {getLoadedCallsStack, loadCallsStack} from '@lib/calls/callsStackLoader';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import backend from '@backend';
import {BackendErrorKind, ChatRight, PeerFullKind} from '@backend/model';
import {NULL_PEER_ID} from '@backend/constants';

export const callMethods = {
  async callUser(userId, type) {
    const {callsController} = await loadCallsStack(this);
    const call = callsController.getCallByUserId(userId);
    if(call) {
      return;
    }
    const userFull = await backend.profile.getFull({peerId: userId.toPeerId(false)});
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
    const stack = getLoadedCallsStack();
    if(!stack) {
      return Promise.resolve();
    }
    const {groupCallsController, callsController, rtmpCallsController} = stack;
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
    const stack = getLoadedCallsStack();
    const currentCall = stack?.groupCallsController.groupCall;
    if(currentCall) {
      const fromType = currentCall.e2e ? 'Conference' : 'Voice';
      await this.discardAnyCallConfirmation(currentCall.chatId.toPeerId(true), toPeerId, fromType, toType);
      if(stack.groupCallsController.groupCall === currentCall) {
        await currentCall.hangUp();
      }
    }
  },

  async discardCallConfirmation(toPeerId, toType) {
    const stack = getLoadedCallsStack();
    const currentCall = stack?.callsController.currentCall;
    if(currentCall) {
      await this.discardAnyCallConfirmation(currentCall.interlocutorUserId.toPeerId(false), toPeerId, 'Call', toType);
      if(!currentCall.isClosing) {
        await currentCall.hangUp('disconnect');
      }
    }
  },

  async discardLiveConfirmation(toPeerId, toType) {
    const stack = getLoadedCallsStack();
    const currentCall = stack?.rtmpCallsController.currentCall;
    if(currentCall) {
      await this.discardAnyCallConfirmation(currentCall.peerId, toPeerId, 'Live', toType);
      if(stack.rtmpCallsController.currentCall === currentCall) {
        await stack.rtmpCallsController.leaveCall();
      }
    }
  },

  async joinGroupCall(peerId, groupCallId) {
    const chatId = peerId.toChatId();
    const hasRights = backend.model.peer.hasRights(await backend.peers.get(chatId.toPeerId(true)), ChatRight.MANAGE_CALL);
    const next = async() => {
      const chatFull = await backend.profile.getFull({peerId});
      if(backend.model.peer.fullKind(chatFull) === PeerFullKind.COMMUNITY) {
        return;
      }
      let call;
      const hadExistingCall = !!chatFull.call;
      if(!chatFull.call) {
        if(!hasRights) {
          return;
        }
        call = (await backend.calls.createGroup({peerId})).call;
      } else {
        call = chatFull.call;
      }
      let joinAsPeerId;
      let rememberJoinAs = false;
      const joinAs = await backend.calls.getGroupCallJoinAs(peerId).catch(() => undefined);
      const defaultJoinAs = joinAs?.defaultPeerId && joinAs.peerIds.some((peerId) => String(peerId) === String(joinAs.defaultPeerId)) ?
        joinAs.defaultPeerId :
        undefined;
      if(joinAs && joinAs.peerIds.length > 1 && (!defaultJoinAs || !hadExistingCall)) {
        const {default: showGroupCallJoinAsPopup} = await import('@components/groupCall/joinAsPopup');
        const selected = await showGroupCallJoinAsPopup({
          peers: joinAs.peerIds,
          selectedPeerId: defaultJoinAs || backend.session.peekMyId()
        }).catch(() => undefined);
        if(!selected) {
          return;
        }
        joinAsPeerId = selected.peerId;
        rememberJoinAs = selected.remember;
      }
      const {groupCallsController} = await loadCallsStack(this);
      groupCallsController.joinGroupCall(chatId, call.id, true, false, undefined, joinAsPeerId);
      if(rememberJoinAs && joinAsPeerId !== undefined) {
        void backend.calls.saveDefaultGroupCallJoinAs(peerId, joinAsPeerId).catch(() => undefined);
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
    const {groupCallsController} = await loadCallsStack(this);
    const currentCall = groupCallsController.groupCall;
    if(
      currentCall &&
      currentCall.state !== GROUP_CALL_STATE.CLOSED &&
      (!backend.model.call.isInputGroupCall(input) || String(input.id) === String(currentCall.id))
    ) {
      return;
    }
    await this.discardCurrentCall(NULL_PEER_ID, 'Conference');
    try {
      await groupCallsController.joinConference({
        ref: input,
        muted: true,
        joinVideo: false
      });
    } catch(err) {
      if(backend.model.error.kind(err) === BackendErrorKind.LINK_UNAVAILABLE) {
        toastNew({langPackKey: 'LinkNotFound'});
      } else {
        toastNew({langPackKey: 'Error.AnError'});
      }
      console.error('joinConference failed', err);
    }
  },

  async joinLiveStream(peerId, story) {
    await this.discardCurrentCall(peerId, 'Live');
    try {
      const {rtmpCallsController} = await loadCallsStack(this);
      await rtmpCallsController.joinCall(peerId, story);
      await this.openLiveStreamPlayer(peerId);
    } catch(err) {
      console.error(err);
      toastNew({
        langPackKey: 'Error.AnError'
      });
    }
  },

  async openLiveStreamPlayer(peerId) {
    const {rtmpCallsController} = await loadCallsStack(this);
    const call = rtmpCallsController.currentCall;
    const {AppMediaViewerRtmp} = await import('@components/mediaViewer/rtmp');
    if(call !== rtmpCallsController.currentCall || AppMediaViewerRtmp.activeInstance) {
      return;
    }
    const shareUrl = call.story ? undefined : await AppMediaViewerRtmp.getShareUrl(peerId.toChatId());
    return new AppMediaViewerRtmp(shareUrl).openMedia({
      peerId,
      isAdmin: call.admin
    });
  }
};
