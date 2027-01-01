import { i18n } from '@lib/langPack';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import backend from '@backend';
export default async function wrapSenderToPeer(message) {
        const senderTitle = document.createElement('span');
        senderTitle.classList.add('sender-title');
        const fromMe = backend.model.message.senderPeerId(message) === backend.session.peekMyId() && message.peerId !== backend.session.peekMyId();
        senderTitle.append(fromMe ?
            i18n('FromYou') :
            await wrapPeerTitle(Object.assign(Object.assign({}, backend.model.message.senderPeerIdOrName(message)), { dialog: message.peerId === backend.session.peekMyId() })));
        if (backend.model.peer.isAnyGroup(await backend.peers.get(message.peerId)) || fromMe) {
            const peerTitle = await wrapPeerTitle({ peerId: message.peerId });
            senderTitle.append(' ➝ ', peerTitle);
        }
        return senderTitle;
    }
