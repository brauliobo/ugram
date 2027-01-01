import {canManageDirectMessagesFromPeer, canSendFromPeer, isPremiumRequiredFromPeer, readNoForwards, readPeerFlags, readStarsAmount} from '@stores/peerFlags';
import {getCachedFullPeer, getFullPeerAccessor} from '@stores/fullPeers';
import {getDialog, getDialogAccessor} from '@stores/dialogs';
import {getPeer, getPeerAccessor} from '@stores/peers';
import {getCachedGlobalPrivacy, getCachedPeerSettings, getCachedScheduledMessages, getGlobalPrivacyAccessor, getPeerSettingsAccessor, getScheduledMessagesAccessor} from '@stores/chatQueries';
import backend from '@backend';
import {ChatRight} from '@backend/model';

function readAppConfig(getAppConfig) {
  const appConfig = getAppConfig();
  return appConfig && typeof appConfig === 'object' && typeof appConfig.then !== 'function' ? appConfig : {};
}

export function readChatChromeSnapshot(peerId, dependencies = {}) {
  const getPeerValue = dependencies.getPeer || getPeer;
  const getFullPeer = dependencies.getFullPeer || getCachedFullPeer;
  const getDialogValue = dependencies.getDialog || getDialog;
  const getPrivacy = dependencies.getPrivacy || getCachedGlobalPrivacy;
  const getScheduled = dependencies.getScheduled || getCachedScheduledMessages;
  const getPeerSettings = dependencies.getPeerSettings || getCachedPeerSettings;
  const getAppConfig = dependencies.getAppConfig || (() => ({}));
  const peer = getPeerValue(peerId);
  const fullPeer = getFullPeer(peerId);
  const dialog = getDialogValue(peerId);
  const peerSettings = getPeerSettings(peerId);
  const flags = readPeerFlags(peer);
  const appConfig = readAppConfig(getAppConfig);
  const sendOptions = {
    freezeAppealPeerId: dependencies.freezeAppealPeerId,
    isThread: !!dependencies.isThread,
    peerId
  };
  return {
    ...flags,
    appConfig,
    autoDeletePeriod: backend.model.dialog.autoDeletePeriod(dialog) ?? backend.model.peer.autoDeletePeriod(fullPeer),
    canManageDirectMessages: canManageDirectMessagesFromPeer(peer, getPeerValue),
    canSend: peer ? canSendFromPeer(peer, ChatRight.SEND_MESSAGES, sendOptions) : true,
    canSendPlain: peer ? canSendFromPeer(peer, ChatRight.SEND_TEXT, sendOptions) : true,
    dialog,
    fullPeer,
    globalPrivacy: getPrivacy(),
    isPremiumRequired: isPremiumRequiredFromPeer(peer, fullPeer, backend.session.peekPremium()),
    isUserBlocked: backend.model.peer.isBlocked(fullPeer),
    noForwards: readNoForwards(peer, fullPeer),
    peer,
    peerMuted: backend.model.notification.isMuted(backend.model.dialog.notifySettings(dialog)),
    peerSettings,
    scheduledMids: getScheduled(peerId),
    starsAmount: readStarsAmount(peer, fullPeer)
  };
}

export function subscribeChatChrome(peerId, listener, dependencies = {}) {
  const peerAccessor = dependencies.getPeerAccessor || getPeerAccessor;
  const fullPeerAccessor = dependencies.getFullPeerAccessor || getFullPeerAccessor;
  const dialogAccessor = dependencies.getDialogAccessor || getDialogAccessor;
  const privacyAccessor = dependencies.getPrivacyAccessor || getGlobalPrivacyAccessor;
  const scheduledAccessor = dependencies.getScheduledAccessor || getScheduledMessagesAccessor;
  const peerSettingsAccessor = dependencies.getPeerSettingsAccessor || getPeerSettingsAccessor;
  const unsubs = [
    peerAccessor(peerId).subscribe(listener),
    fullPeerAccessor(peerId).subscribe(listener),
    dialogAccessor(peerId).subscribe(listener),
    privacyAccessor().subscribe(listener)
  ];
  if(dependencies.withScheduled !== false) unsubs.push(scheduledAccessor(peerId).subscribe(listener));
  if(dependencies.withPeerSettings !== false) unsubs.push(peerSettingsAccessor(peerId).subscribe(listener));
  return () => unsubs.forEach((unsubscribe) => unsubscribe());
}

export function bindChatChrome(target, peerId, listener, dependencies) {
  target.unbindChatChrome?.();
  target.unbindChatChrome = subscribeChatChrome(peerId, listener, dependencies);
  return target.unbindChatChrome;
}

export function createCoalescedCallback(callback) {
  let scheduled = false;
  const schedule = () => {
    if(scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      if(!scheduled) return;
      scheduled = false;
      callback();
    });
  };
  schedule.cancel = () => {
    scheduled = false;
  };
  return schedule;
}

export function applyPeerChangeCallback(callback) {
  if(typeof callback === 'function') callback();
}
