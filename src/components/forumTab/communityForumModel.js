import {createCommunitiesAdapter} from '@/vue/adapters/communities';
import {getPeerDisplayName} from '@helpers/peerDisplayName';
import {
  getCommunityChatSections,
  getCommunityLinkedChatKind,
  getCommunityLinkedChatOpenAction,
  shouldCloseCommunityForum
} from '@components/forumTab/communityChatsModel';
import {getCommunityPeerSubtitle} from '@components/communities/communityPeerStatus';
import backend from '@backend';

export function createCommunityForumModel(options) {
  const adapter = options.adapter || createCommunitiesAdapter();
  const listeners = new Set();
  let disposed = false;
  let unsubscribe = adapter.subscribe(() => publish(), options.lifecycle);
  let snapshot = readSnapshot();

  function readSnapshot() {
    const community = adapter.getCommunity(options.communityId);
    const full = adapter.getCommunityFull(options.communityId);
    const requests = adapter.getCommunityPeerLinkRequests(options.communityId);
    const linked = backend.model.peer.communityLinkedPeers(full).map((entry, order) => {
      const peerId = backend.model.peer.peerId(entry.peer);
      const peer = backend.peers.peek(peerId);
      const kind = getCommunityLinkedChatKind(peer, entry, undefined);
      return {
        entry,
        peer,
        peerId,
        kind,
        order,
        title: getPeerDisplayName(peer, {fallback: String(peerId)}),
        subtitle: getCommunityPeerSubtitle(peer),
        action: getCommunityLinkedChatOpenAction({
          kind,
          visible: entry.visible,
          peerType: backend.model.peer.isUser(peer) ? 'user' : 'chat'
        })
      };
    });
    const sections = getCommunityChatSections(linked);
    const joinedCommunities = adapter.getJoinedCommunities() || [];
    const loaded = !!community || !!full;
    return {
      community,
      full,
      sections,
      pendingCount: requests?.total || 0,
      collapsed: backend.model.peer.isCollapsedInDialogs(community),
      loaded,
      closing: loaded && joinedCommunities.length > 0 && shouldCloseCommunityForum({
        communityId: options.communityId,
        community,
        communityDialog: undefined,
        joinedCommunities,
        hadCommunityDialog: false
      })
    };
  }

  function publish() {
    if(disposed) return;
    snapshot = readSnapshot();
    for(const listener of listeners) listener(snapshot);
  }

  async function start() {
    try {
      await backend.profile.getFull({peerId: options.communityId.toPeerId(true)});
    } finally {
      publish();
    }
  }

  async function toggleCollapsed() {
    const next = !snapshot.collapsed;
    await backend.communities.toggleCollapsedInDialogs(options.communityId, next);
    publish();
  }

  function subscribe(listener) {
    listeners.add(listener);
    listener(snapshot);
    return () => listeners.delete(listener);
  }

  function dispose() {
    disposed = true;
    unsubscribe?.();
    unsubscribe = undefined;
    listeners.clear();
  }

  return {
    getSnapshot: () => snapshot,
    subscribe,
    start,
    toggleCollapsed,
    dispose
  };
}
