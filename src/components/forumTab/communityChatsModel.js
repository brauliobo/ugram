import backend from '@backend';

export function shouldCloseCommunityForum(options) {
  const {community} = options;
  if(backend.model.peer.isCommunity(community) &&
    (backend.model.peer.isForbidden(community) || backend.model.peer.isLeft(community))) {
    return true;
  }
    if (options.joinedCommunities !== null &&
        !options.joinedCommunities.some((community) => {
            return community.id.toChatId() === options.communityId;
        })) {
        return true;
    }
    return options.hadCommunityDialog && !options.communityDialog;
}
function hasKind(kind) {
    return (item) => item.kind === kind;
}
export function getCommunityLinkedChatKind(peer, linked, dialog) {
  return backend.model.peer.communityLinkedPeerKind(peer, linked, dialog);
}
export function getCommunityLinkedChatOpenAction(options) {
    if (options.kind === 'hidden' ||
        options.kind === 'excluded' ||
        (options.kind === 'requestable' &&
            options.visible === false)) {
        return 'hidden';
    }
    if (options.kind === 'joined' ||
        options.kind === 'viewable' ||
        options.peerType === 'user') {
        return 'open';
    }
    if (options.kind === 'requestable') {
        return 'join';
    }
    return 'hidden';
}
export function getCommunityChatSections(items) {
    const byActivity = (a, b) => {
        return (b.activityDate || 0) - (a.activityDate || 0) ||
            a.order - b.order;
    };
    return {
        joined: items.filter(hasKind('joined')).sort(byActivity),
        viewable: items.filter(hasKind('viewable')).sort(byActivity),
        requestable: items.filter(hasKind('requestable')).sort(byActivity),
        hidden: items.filter(hasKind('hidden')).sort(byActivity)
    };
}
