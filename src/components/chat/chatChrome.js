import {canManageDirectMessagesFromPeer, canSendFromPeer, isPremiumRequiredFromPeer, readNoForwards, readPeerFlags, readStarsAmount} from '@stores/peerFlags';
import {getCachedFullPeer, getFullPeerAccessor} from '@stores/fullPeers';
import {getDialog, getDialogAccessor} from '@stores/dialogs';
import {getPeer, getPeerAccessor} from '@stores/peers';
import {getCachedGlobalPrivacy, getCachedPeerSettings, getCachedScheduledMessages, getGlobalPrivacyAccessor, getPeerSettingsAccessor, getScheduledMessagesAccessor} from '@stores/chatQueries';
import backend from '@backend';
import {ChatRight} from '@backend/model';

export function readChatChromeSnapshot(peerId, options = {}) {
  const peer = getPeer(peerId);
  const fullPeer = getCachedFullPeer(peerId);
  const dialog = getDialog(peerId);
  const peerSettings = getCachedPeerSettings(peerId);
  const flags = readPeerFlags(peer);
  const sendOptions = {
    isThread: !!options.isThread,
    peerId
  };
  return {
    ...flags,
    autoDeletePeriod: backend.model.dialog.autoDeletePeriod(dialog) ?? backend.model.peer.autoDeletePeriod(fullPeer),
    canManageDirectMessages: canManageDirectMessagesFromPeer(peer, getPeer),
    canSend: peer ? canSendFromPeer(peer, ChatRight.SEND_MESSAGES, sendOptions) : true,
    canSendPlain: peer ? canSendFromPeer(peer, ChatRight.SEND_TEXT, sendOptions) : true,
    dialog,
    fullPeer,
    globalPrivacy: getCachedGlobalPrivacy(),
    isPremiumRequired: isPremiumRequiredFromPeer(peer, fullPeer, backend.supports('session.premium') && backend.session.peekPremium()),
    isUserBlocked: backend.model.peer.isBlocked(fullPeer),
    noForwards: readNoForwards(peer, fullPeer),
    peer,
    peerMuted: backend.model.notification.isMuted(backend.model.dialog.notifySettings(dialog)),
    peerSettings,
    scheduledMids: getCachedScheduledMessages(peerId),
    starsAmount: readStarsAmount(peer, fullPeer)
  };
}

function subscribeChatChrome(peerId, listener, options = {}) {
  const unsubs = [
    getPeerAccessor(peerId).subscribe(listener),
    getFullPeerAccessor(peerId).subscribe(listener),
    getDialogAccessor(peerId).subscribe(listener)
  ];
  if(backend.supports('privacy.rules')) unsubs.push(getGlobalPrivacyAccessor().subscribe(listener));
  if(backend.supports('messages.schedule') && options.withScheduled !== false) unsubs.push(getScheduledMessagesAccessor(peerId).subscribe(listener));
  if(backend.supports('profile.edit') && options.withPeerSettings !== false) unsubs.push(getPeerSettingsAccessor(peerId).subscribe(listener));
  return () => unsubs.forEach((unsubscribe) => unsubscribe());
}

export function bindChatChrome(target, peerId, listener, options) {
  target.unbindChatChrome?.();
  target.unbindChatChrome = subscribeChatChrome(peerId, listener, options);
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
