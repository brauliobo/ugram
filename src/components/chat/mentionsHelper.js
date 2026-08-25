import AutocompletePeerHelper from '@components/chat/autocompletePeerHelper';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import rootScope from '@lib/rootScope';
export default class MentionsHelper extends AutocompletePeerHelper {
    constructor(appendTo, controller, chatInput, managers) {
        super(appendTo, controller, 'mentions-helper', (target) => {
            const peerId = target.dataset.peerId.toPeerId();
            chatInput.mentionUser(peerId, true);
        });
        this.managers = managers;
    }
    checkQuery(query, peerId, topMsgId, global, includeGuestBots) {
        const trimmed = query.trim(); // check that there is no whitespace
        if (query.length !== trimmed.length)
            return false;
        const middleware = this.controller.getMiddleware();
        this.managers.appProfileManager.getMentions(peerId && peerId.toChatId(), trimmed, topMsgId, global, includeGuestBots).then(async(peerIds) => {
            if (!middleware())
                return;
            peerIds = peerIds.filter((peerId) => peerId !== rootScope.myId);
            // const username = trimmed.slice(1).toLowerCase();
            const p = peerIds.map(async(peerId) => {
                const user = await this.managers.appUsersManager.getUser(peerId);
                const usernames = getPeerActiveUsernames(user);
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
