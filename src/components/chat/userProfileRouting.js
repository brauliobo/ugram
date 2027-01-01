import findUpClassName from '@helpers/dom/findUpClassName';
import backend from '@backend';
import {NULL_PEER_ID} from '@backend/constants';

export function openPeerProfile(peerId, options) {
  if(!peerId || peerId === NULL_PEER_ID) {
    return;
  }
  const sourceAvatarEl = options?.sourceAvatarEl;
  void import('@components/profile/peerProfileModalMount').then(({openPeerProfileModal}) => {
    openPeerProfileModal({peerId, sourceAvatarEl});
  });
}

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
    openPeerProfile(peerId);
    return peerId;
  } catch(err) {
    onError?.(err);
    return undefined;
  }
}

export function configureConversationSenderAvatar(avatar, accessibleName) {
  avatar.classList.add('bubbles-group-avatar', 'user-avatar');
  avatar.setAttribute('role', 'button');
  avatar.tabIndex = 0;
  avatar.setAttribute('aria-label', accessibleName);
  return avatar;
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
