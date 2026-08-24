var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import getMessageSenderPeerIdOrName from '@appManagers/utils/messages/getMessageSenderPeerIdOrName';
import { i18n } from '@lib/langPack';
import rootScope from '@lib/rootScope';
import wrapPeerTitle from '@components/wrappers/peerTitle';
export default function wrapSenderToPeer(message) {
    return __awaiter(this, void 0, void 0, function* () {
        const senderTitle = document.createElement('span');
        senderTitle.classList.add('sender-title');
        const fromMe = message.fromId === rootScope.myId && message.peerId !== rootScope.myId;
        senderTitle.append(fromMe ?
            i18n('FromYou') :
            yield wrapPeerTitle(Object.assign(Object.assign({}, getMessageSenderPeerIdOrName(message)), { dialog: message.peerId === rootScope.myId })));
        if ((yield rootScope.managers.appPeersManager.isAnyGroup(message.peerId)) || fromMe) {
            const peerTitle = yield wrapPeerTitle({ peerId: message.peerId });
            senderTitle.append(' ➝ ', peerTitle);
        }
        return senderTitle;
    });
}
