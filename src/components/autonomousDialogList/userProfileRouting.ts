export type DialogProfilePeer = {
  _: string,
  pFlags?: unknown
};

export type DialogProfileRoutingOptions = {
  peer?: DialogProfilePeer,
  peerId: PeerId,
  myId?: PeerId,
  isMobile: boolean,
  lastMsgId?: number,
  threadId?: number,
  monoforumParentPeerId?: number,
  isAllChats?: boolean,
  shiftKey?: boolean,
  ctrlKey?: boolean,
  metaKey?: boolean,
  openProfile: (peerId: PeerId) => void
};

/**
 * Keep the profile interception at the dialog-row boundary. Message results,
 * forum rows, bot chats, and mobile rows must continue through their existing
 * open-chat behavior.
 */
export function tryOpenDialogUserProfile({
  peer,
  peerId,
  myId,
  isMobile,
  lastMsgId,
  threadId,
  monoforumParentPeerId,
  isAllChats,
  shiftKey,
  ctrlKey,
  metaKey,
  openProfile
}: DialogProfileRoutingOptions) {
  const isBot = (peer?.pFlags as {bot?: boolean} | undefined)?.bot;

  if(
    isMobile ||
    !peer ||
    peer._ !== 'user' ||
    isBot ||
    peerId === myId ||
    lastMsgId ||
    threadId ||
    monoforumParentPeerId ||
    isAllChats ||
    shiftKey ||
    ctrlKey ||
    metaKey
  ) {
    return false;
  }

  openProfile(peerId);
  return true;
}
