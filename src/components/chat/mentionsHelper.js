import AutocompletePeerHelper from '@components/chat/autocompletePeerHelper';
import backend from '@backend';
export default class MentionsHelper extends AutocompletePeerHelper {
    constructor(appendTo, controller, chatInput) {
        super(appendTo, controller, 'mentions-helper', (target) => {
            const peerId = target.dataset.peerId.toPeerId();
            chatInput.mentionUser(peerId, true);
        });
    }
    checkQuery(query, peerId, topMsgId, global, includeGuestBots) {
        const trimmed = query.trim(); // check that there is no whitespace
        if (query.length !== trimmed.length)
            return false;
        const middleware = this.controller.getMiddleware();
        backend.contacts.getMentions({peerId: (peerId && peerId.toChatId())?.toPeerId(true), query: trimmed, threadId: topMsgId, global, includeGuestBots}).then(async(peerIds) => {
            if (!middleware())
                return;
            peerIds = peerIds.filter((peerId) => peerId !== backend.session.peekMyId());
            // const username = trimmed.slice(1).toLowerCase();
            const p = peerIds.map(async(peerId) => {
                const user = await backend.users.getUser(peerId);
                const usernames = backend.model.peer.activeUsernames(user);
                // if(usernames.length && usernames.some((_username) => _username.toLowerCase() === username)) { // hide full matched suggestion
                //   return;
                // }
                return {
                    peerId,
                    description: usernames[0] ? '@' + usernames[0] : undefined
                };
            });
            const out = (await Promise.all(p)).filter(Boolean);
            if (!middleware())
                return;
            this.render(out, middleware);
        });
        return true;
    }
}
