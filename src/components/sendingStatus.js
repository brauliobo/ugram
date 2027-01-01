import { _tgico } from '@helpers/tgico';
import Icon from '@components/icon';
import backend from '@backend';
function isOutgoingUnread(message) {
    if(!backend.model.message.isUnread(message)) {
        return false;
    }
    const peer = message.peerId !== undefined ? backend.peers.peek(message.peerId) : undefined;
    return !backend.model.message.isOutAlwaysRead(peer, message, backend.session.peekMyId());
}
export function setSendingStatus(container, message) {
    let className;
    if (typeof (message) === 'string') {
        className = message;
    }
    else if(message?.error) {
        className = 'sendingerror';
    }
    else if(backend.model.message.isOutgoing(message)) {
        className = 'sending';
    }
    else if (backend.model.message.isOut(message)) {
        if (isOutgoingUnread(message)) {
            className = 'check';
        }
        else {
            className = 'checks';
        }
    }
    if (!className) {
        container.textContent = '';
        container.classList.add('hide');
        return;
    }
    const lastElement = container.lastElementChild;
    if (lastElement && lastElement.classList.contains(_tgico(className))) {
        return;
    }
    const element = Icon(className, 'sending-status-icon', 'sending-status-icon-' + className);
    container.append(element);
    container.classList.remove('hide');
    lastElement?.remove();
}
