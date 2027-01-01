import AutocompletePeerHelper from '@components/chat/autocompletePeerHelper';
import processPeerFullForCommands from '@components/chat/processPeerFullForCommands';
import hideCommandAutocomplete from '@components/chat/hideCommandAutocomplete';
import backend from '@backend';
export default class CommandsHelper extends AutocompletePeerHelper {
    constructor(appendTo, controller, chatInput) {
        super(appendTo, controller, 'commands-helper', (target) => {
            const targetElement = target;
            const botPeerId = targetElement.dataset.peerId.toPeerId();
            let innerHTML = target.querySelector(`.${AutocompletePeerHelper.BASE_CLASS_LIST_ELEMENT}-name`).innerHTML;
            if (chatInput.chat.peerId.isAnyChat()) {
                const username = backend.model.peer.activeUsernames(backend.peers.peekPeer(botPeerId))[0];
                if (username) {
                    innerHTML += '@' + username;
                }
            }
            const ephemeralReceiverId = chatInput.chat.peerId.isAnyChat() &&
                targetElement.dataset.ephemeral === '1' ?
                botPeerId.toUserId() :
                undefined;
            hideCommandAutocomplete(controller);
            return chatInput.getReadyToSend(() => {
                chatInput.messageInput.innerHTML = innerHTML;
                chatInput.sendMessage(true, ephemeralReceiverId);
            });
        });
    }
    async checkQuery(query, peerId) {
        const [peer, isGroup] = await Promise.all([
            backend.peers.get(peerId),
            backend.peers.isAnyGroup(peerId)
        ]);
        const isBot = backend.model.peer.isBot(peer);
        if (!isBot && !isGroup) {
            return false;
        }
        const middleware = this.controller.getMiddleware();
        backend.profile.getFull({peerId}).then((full) => {
            if (!middleware()) {
                return;
            }
            const filtered = processPeerFullForCommands(peerId, full, query);
            this.render(filtered, middleware);
            // console.log('found commands', found, filtered);
        }).catch(() => {});
        return true;
    }
}
