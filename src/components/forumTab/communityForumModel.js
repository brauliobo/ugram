import {createCommunitiesAdapter} from '@/vue/adapters/communities';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {
  getCommunityChatSections,
  getCommunityLinkedChatKind,
  getCommunityLinkedChatOpenAction,
  shouldCloseCommunityForum
} from '@components/forumTab/communityChatsModel';
import {getCommunityPeerSubtitle} from '@components/communities/communityPeerStatus';

function getTitle(peer, peerId) {
  if(!peer) return String(peerId);
  if(peer._ === 'user') return [peer.first_name, peer.last_name].filter(Boolean).join(' ') || peer.username || String(peerId);
  return peer.title || String(peerId);
}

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
    const linked = (full?.linked_peers || []).map((entry, order) => {
      const peerId = getPeerId(entry.peer);
      const peer = entry.peer;
      const kind = getCommunityLinkedChatKind(peer, entry, undefined);
      return {
        entry,
        peer,
        peerId,
        kind,
        order,
        title: getTitle(peer, peerId),
        subtitle: getCommunityPeerSubtitle(peer),
        action: getCommunityLinkedChatOpenAction({
          kind,
          visible: entry.visible,
          peerType: peer?._ === 'user' ? 'user' : 'chat'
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
      pendingCount: requests?.totalCount || 0,
      collapsed: !!community?.pFlags?.collapsed_in_dialogs,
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
      await options.managers.appProfileManager.getChatFull(options.communityId);
    } finally {
      publish();
    }
  }

  async function toggleCollapsed() {
    const next = !snapshot.collapsed;
    await options.managers.appCommunitiesManager.toggleCollapsedInDialogs(options.communityId, next);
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
