import getPeerId from '@appManagers/utils/peers/getPeerId';
export default function getPeerIdsFromMessage(message) {
    var _a, _b, _c, _d, _e;
    const peerIds = [
        message.fromId,
        message.viaBotId,
        message.fwdFromId
    ];
    const media = message.media;
    if (media) {
        const userIds = [
            media.user_id,
            ...(media.winners || [])
        ];
        peerIds.push(...userIds.filter(Boolean).map((userId) => userId.toPeerId()));
        const chatIds = [
            ...(media.channels || []),
            media.channel_id
        ];
        peerIds.push(...chatIds.filter(Boolean).map((chatId) => chatId.toPeerId(true)));
        const peers = [
            ...(((_a = media.results) === null || _a === void 0 ? void 0 : _a.recent_voters) || []),
            media.peer
        ];
        const webPage = media === null || media === void 0 ? void 0 : media.webpage;
        if (webPage) {
            const storyAttribute = (_b = webPage.attributes) === null || _b === void 0 ? void 0 : _b.find((attribute) => attribute._ === 'webPageAttributeStory');
            peers.push(storyAttribute === null || storyAttribute === void 0 ? void 0 : storyAttribute.peer);
        }
        peerIds.push(...peers.filter(Boolean).map((peer) => getPeerId(peer)));
    }
    const recentReactions = (_c = (message.reactions)) === null || _c === void 0 ? void 0 : _c.recent_reactions;
    if (recentReactions === null || recentReactions === void 0 ? void 0 : recentReactions.length) {
        peerIds.push(...recentReactions.map((reaction) => getPeerId(reaction.peer_id)));
    }
    const topReactors = (_d = (message.reactions)) === null || _d === void 0 ? void 0 : _d.top_reactors;
    if (topReactors === null || topReactors === void 0 ? void 0 : topReactors.length) {
        peerIds.push(...topReactors.map((reactor) => getPeerId(reactor.peer_id)));
    }
    const action = message.action;
    if (action) {
        const userIds = [
            ...(action.users || []),
            action.user_id,
            action.inviter_id,
            action.new_creator_id
        ];
        peerIds.push(...userIds.filter(Boolean).map((userId) => userId.toPeerId()));
        const chatIds = [
            action.channel_id,
            action.chat_id,
            action.community_id
        ];
        peerIds.push(...chatIds.filter(Boolean).map((chatId) => chatId.toPeerId(true)));
        const peers = [
            action.boost_peer,
            ...action.peers || [],
            action.from_id,
            action.to_id
        ];
        peerIds.push(...peers.filter(Boolean).map((peer) => getPeerId(peer)));
    }
    const recentRepliers = (_e = (message.replies)) === null || _e === void 0 ? void 0 : _e.recent_repliers;
    if (recentRepliers === null || recentRepliers === void 0 ? void 0 : recentRepliers.length) {
        peerIds.push(...recentRepliers.map((reply) => getPeerId(reply)));
    }
    const savedPeerId = message.saved_peer_id;
    if (savedPeerId) {
        peerIds.push(getPeerId(savedPeerId));
    }
    const replyHeader = message.reply_to;
    if (replyHeader) {
        peerIds.push(...[
            replyHeader.reply_to_peer_id
        ].filter(Boolean).map((peer) => getPeerId(peer)));
    }
    [
        message.fwd_from,
        replyHeader === null || replyHeader === void 0 ? void 0 : replyHeader.reply_from
    ].filter(Boolean).forEach((fwdHeader) => {
        peerIds.push(...[
            fwdHeader.from_id,
            fwdHeader.saved_from_id,
            fwdHeader.saved_from_peer
        ].filter(Boolean).map((peer) => getPeerId(peer)));
    });
    return new Set(peerIds.filter(Boolean));
}
