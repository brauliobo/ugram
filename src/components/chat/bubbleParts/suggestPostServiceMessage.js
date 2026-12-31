import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import PeerTitle from '@components/peerTitle';
import backend from '@backend';
export function checkIfNotMePosted({ peerId, message, canManageDirectMessages }) {
    var _c, _d;
    if (!canManageDirectMessages)
        return message.fromId !== rootScope.myId;
    if (backend.model.message.isRegular(message))
        return !backend.model.message.isOut(message);
    const chat = apiManagerProxy.getChat(peerId);
    const linkedChat = backend.model.peer.isMonoforum(chat) && chat.linked_monoforum_id ?
        apiManagerProxy.getChat(chat.linked_monoforum_id) : undefined;
    return message.fromId !== ((_d = (_c = linkedChat === null || linkedChat === void 0 ? void 0 : linkedChat.id) === null || _c === void 0 ? void 0 : _c.toPeerId) === null || _d === void 0 ? void 0 : _d.call(_c, true));
}
export default function addSuggestedPostServiceMessage({ bubble, message, peerId, canManageDirectMessages, loadPromises }) {
    const suggestedPost = backend.model.message.isRegular(message) && message.suggested_post;
    if (!suggestedPost)
        return;
    return (async () => {
        bubble.classList.add('has-fake-service', 'is-forced-rounded');
        const fakeServiceMessage = document.createElement('div');
        fakeServiceMessage.classList.add('service-msg');
        let peerTitle;
        if (checkIfNotMePosted({ message, peerId, canManageDirectMessages })) {
            peerTitle = new PeerTitle;
            loadPromises.push(peerTitle.update({ peerId: message.fromId, onlyFirstName: canManageDirectMessages, limitSymbols: 20 }));
        }
        const { default: SuggestedPostActionContent } = await import('./suggestedPostActionContent');
        const content = new SuggestedPostActionContent;
        content.feedProps({
            message,
            canManageDirectMessages,
            fromPeerTitle: peerTitle === null || peerTitle === void 0 ? void 0 : peerTitle.element
        });
        fakeServiceMessage.append(content);
        bubble.prepend(fakeServiceMessage);
    })();
}
