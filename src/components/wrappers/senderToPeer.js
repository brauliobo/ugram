import getMessageSenderPeerIdOrName from '@appManagers/utils/messages/getMessageSenderPeerIdOrName';
import { i18n } from '@lib/langPack';
import rootScope from '@lib/rootScope';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import backend from '@backend';
export default async function wrapSenderToPeer(message) {
        const senderTitle = document.createElement('span');
        senderTitle.classList.add('sender-title');
        const fromMe = message.fromId === rootScope.myId && message.peerId !== rootScope.myId;
        senderTitle.append(fromMe ?
            i18n('FromYou') :
            await wrapPeerTitle(Object.assign(Object.assign({}, getMessageSenderPeerIdOrName(message)), { dialog: message.peerId === rootScope.myId })));
        if ((await backend.peers.isAnyGroup(message.peerId)) || fromMe) {
            const peerTitle = await wrapPeerTitle({ peerId: message.peerId });
            senderTitle.append(' ➝ ', peerTitle);
        }
        return senderTitle;
    }
