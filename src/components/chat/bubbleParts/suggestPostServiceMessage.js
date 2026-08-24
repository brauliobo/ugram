var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import PeerTitle from '@components/peerTitle';
export function checkIfNotMePosted({ peerId, message, canManageDirectMessages }) {
    var _a, _b, _c, _d;
    if (!canManageDirectMessages)
        return message.fromId !== rootScope.myId;
    if (message._ === 'message')
        return !((_a = message.pFlags) === null || _a === void 0 ? void 0 : _a.out);
    const chat = apiManagerProxy.getChat(peerId);
    const linkedChat = (chat === null || chat === void 0 ? void 0 : chat._) === 'channel' && ((_b = chat === null || chat === void 0 ? void 0 : chat.pFlags) === null || _b === void 0 ? void 0 : _b.monoforum) && (chat === null || chat === void 0 ? void 0 : chat.linked_monoforum_id) ?
        apiManagerProxy.getChat(chat.linked_monoforum_id) : undefined;
    return message.fromId !== ((_d = (_c = linkedChat === null || linkedChat === void 0 ? void 0 : linkedChat.id) === null || _c === void 0 ? void 0 : _c.toPeerId) === null || _d === void 0 ? void 0 : _d.call(_c, true));
}
export default function addSuggestedPostServiceMessage({ bubble, message, peerId, canManageDirectMessages, loadPromises }) {
    const suggestedPost = message._ === 'message' && message.suggested_post;
    if (!suggestedPost)
        return;
    return (() => __awaiter(this, void 0, void 0, function* () {
        bubble.classList.add('has-fake-service', 'is-forced-rounded');
        const fakeServiceMessage = document.createElement('div');
        fakeServiceMessage.classList.add('service-msg');
        let peerTitle;
        if (checkIfNotMePosted({ message, peerId, canManageDirectMessages })) {
            peerTitle = new PeerTitle;
            loadPromises.push(peerTitle.update({ peerId: message.fromId, onlyFirstName: canManageDirectMessages, limitSymbols: 20 }));
        }
        const { default: SuggestedPostActionContent } = yield import('./suggestedPostActionContent');
        const content = new SuggestedPostActionContent;
        content.feedProps({
            message,
            canManageDirectMessages,
            fromPeerTitle: peerTitle === null || peerTitle === void 0 ? void 0 : peerTitle.element
        });
        fakeServiceMessage.append(content);
        bubble.prepend(fakeServiceMessage);
    }))();
}
