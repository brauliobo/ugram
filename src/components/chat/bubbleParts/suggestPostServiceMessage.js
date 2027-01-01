import PeerTitle from '@components/peerTitle';
import backend from '@backend';
export function checkIfNotMePosted({ peerId, message, canManageDirectMessages }) {
    if (!canManageDirectMessages)
        return backend.model.message.senderPeerId(message) !== backend.session.peekMyId();
    if (backend.model.message.isRegular(message))
        return !backend.model.message.isOut(message);
    const chat = backend.peers.peek(peerId);
    const linkedPeerId = backend.model.peer.isMonoforum(chat) ?
        backend.model.peer.linkedMonoforumPeerId(chat) : undefined;
    return backend.model.message.senderPeerId(message) !== linkedPeerId;
}
export default function addSuggestedPostServiceMessage({ bubble, message, peerId, canManageDirectMessages, loadPromises }) {
    const suggestedPost = backend.model.message.isRegular(message) && backend.model.message.suggestedPost(message);
    if (!suggestedPost)
        return;
    return (async () => {
        bubble.classList.add('has-fake-service', 'is-forced-rounded');
        const fakeServiceMessage = document.createElement('div');
        fakeServiceMessage.classList.add('service-msg');
        let peerTitle;
        if (checkIfNotMePosted({ message, peerId, canManageDirectMessages })) {
            peerTitle = new PeerTitle;
            loadPromises.push(peerTitle.update({ peerId: backend.model.message.senderPeerId(message), onlyFirstName: canManageDirectMessages, limitSymbols: 20 }));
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
