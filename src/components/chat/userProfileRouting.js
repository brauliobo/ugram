import {NULL_PEER_ID} from '@appManagers/constants';
import findUpClassName from '@helpers/dom/findUpClassName';
import {ScreenSize} from '@helpers/mediaSizes';
import backend from '@backend';

export const ConversationUserProfilePresentation = Object.freeze({
  modal: 'modal',
  navigation: 'navigation'
});

export function getConversationUserProfilePresentation() {
  return ConversationUserProfilePresentation.modal;
}

export function openPeerProfile(peerId, options) {
  if(!peerId || peerId === NULL_PEER_ID) {
    return;
  }
  const sourceAvatarEl = options?.sourceAvatarEl;
  void import('@components/profile/peerProfileModalMount').then(({openPeerProfileModal}) => {
    openPeerProfileModal({peerId, sourceAvatarEl});
  });
}

export const openInConversationUserProfile = openPeerProfile;

export function isBarePeerMessageLink(link) {
  if(!link || typeof link !== 'object' || !link.domain) {
    return false;
  }
  return !link.post &&
    !link.comment &&
    !link.thread &&
    link.start === undefined &&
    link.startgroup === undefined &&
    link.startchannel === undefined &&
    link.option === undefined &&
    !link.t &&
    !link.text;
}

export async function openPeerProfileByUsername({
  username,
  resolveUsername,
  openProfile = openPeerProfile,
  onError
}) {
  if(!username || typeof resolveUsername !== 'function') {
    return;
  }
  try {
    const peer = await resolveUsername(username);
    if(!peer?.id) {
      return;
    }
    const peerId = peer.id.toPeerId(!backend.model.peer.isUser(peer));
    openProfile(peerId);
    return peerId;
  } catch(err) {
    onError?.(err);
    return undefined;
  }
}

export function tryOpenInConversationUserProfile({
  peerId,
  presentation,
  isPeerIdentity,
  sourceAvatarEl,
  openProfile = openPeerProfile
}) {
  if(presentation !== ConversationUserProfilePresentation.modal || !isPeerIdentity || !peerId || peerId === NULL_PEER_ID) {
    return false;
  }
  if(sourceAvatarEl && openProfile === openPeerProfile) {
    openPeerProfile(peerId, {sourceAvatarEl});
  } else {
    openProfile(peerId);
  }
  return true;
}

export function routeInConversationSenderAvatar({
  peerId,
  presentation,
  openConversation,
  sourceAvatarEl,
  openProfile = openPeerProfile,
  showHiddenAccount
}) {
  if(peerId === NULL_PEER_ID) {
    showHiddenAccount();
    return 'hidden';
  }

  if(tryOpenInConversationUserProfile({
    peerId,
    presentation,
    isPeerIdentity: true,
    sourceAvatarEl,
    openProfile
  })) {
    return 'profile';
  }

  openConversation(peerId);
  return 'conversation';
}

export function configureConversationSenderAvatar(avatar, accessibleName) {
  avatar.classList.add('bubbles-group-avatar', 'user-avatar');
  avatar.setAttribute('role', 'button');
  avatar.tabIndex = 0;
  avatar.setAttribute('aria-label', accessibleName);
  return avatar;
}

export function routeConversationSenderAvatarTarget({target, ...options}) {
  const avatar = findUpClassName(target, 'bubbles-group-avatar');
  if(!avatar) {
    return;
  }

  return routeInConversationSenderAvatar({
    ...options,
    sourceAvatarEl: avatar,
    peerId: avatar.dataset.peerId.toPeerId()
  });
}

export function activateConversationSenderAvatarFromKeyboard(event) {
  if(event.key !== 'Enter' && event.key !== ' ') {
    return false;
  }

  const avatar = findUpClassName(event.target, 'bubbles-group-avatar');
  if(!avatar) {
    return false;
  }

  event.preventDefault();
  avatar.click();
  return true;
}
