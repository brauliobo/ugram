export function getCommunityServiceTitle(community) {
    if ((community === null || community === void 0 ? void 0 : community._) !== 'community' &&
        (community === null || community === void 0 ? void 0 : community._) !== 'communityForbidden') {
        return;
    }
    return community.title || undefined;
}
export default function getCommunityServiceMessageKey({ isAdded, peerKind, authorKind }) {
    if (peerKind === 'bot') {
        return isAdded ?
            'Chat.Service.CommunityAdded.Bot' :
            'Chat.Service.CommunityRemoved.Bot';
    }
    if (peerKind === 'channel') {
        return isAdded ?
            'Chat.Service.CommunityAdded.Channel' :
            'Chat.Service.CommunityRemoved.Channel';
    }
    if (isAdded) {
        if (authorKind === 'self') {
            return 'Chat.Service.CommunityAdded.Group.You';
        }
        return authorKind === 'user' ?
            'Chat.Service.CommunityAdded.Group.By' :
            'Chat.Service.CommunityAdded.Group.Unknown';
    }
    return authorKind === 'self' ?
        'Chat.Service.CommunityRemoved.Group.You' :
        'Chat.Service.CommunityRemoved.Group.By';
}
