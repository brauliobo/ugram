import { _tgico } from '@helpers/tgico';
import Icon from '@components/icon';
import isMessageOutAlwaysRead from '@appManagers/utils/messages/isMessageOutAlwaysRead';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
/* import findUpClassName from "@helpers/dom/findUpClassName";
import rootScope from "@lib/rootScope";
import Transition from "@components/transition"; */
export var SENDING_STATUS;
(function (SENDING_STATUS) {
    SENDING_STATUS[SENDING_STATUS["Error"] = -1] = "Error";
    SENDING_STATUS[SENDING_STATUS["Pending"] = 0] = "Pending";
    SENDING_STATUS[SENDING_STATUS["Sent"] = 1] = "Sent";
    SENDING_STATUS[SENDING_STATUS["Read"] = 2] = "Read";
})(SENDING_STATUS || (SENDING_STATUS = {}));
function isOutgoingUnread(message) {
    if(!message?.pFlags?.unread) {
        return false;
    }
    const peer = message.peerId !== undefined ? apiManagerProxy.getPeer(message.peerId) : undefined;
    return !isMessageOutAlwaysRead(peer, message, rootScope.myId);
}
export function getSendingStatus(message) {
    return message.pFlags.is_outgoing ?
        SENDING_STATUS.Pending : (isOutgoingUnread(message) ?
        SENDING_STATUS.Sent :
        SENDING_STATUS.Read);
}
export function setSendingStatus(container, message, disableAnimationIfRippleFound) {
    let className;
    if (typeof (message) === 'string') {
        className = message;
    }
    else if(message?.error) {
        className = 'sendingerror';
    }
    else if(message?.pFlags?.is_outgoing) {
        className = 'sending';
    }
    else if (message === null || message === void 0 ? void 0 : message.pFlags.out) {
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
    const element = Icon(className, 'sending-status-icon', 'sending-status-icon-' + className /* 'transition-item', */);
    container.append(element);
    container.classList.remove('hide');
    lastElement === null || lastElement === void 0 ? void 0 : lastElement.remove();
    /* if(!lastElement) {
      element.classList.add('active');
      return;
    }
  
    const select = Transition(container, undefined, 350, () => {
      lastElement.remove();
    }, false, true, false);
  
    let animate = rootScope.settings.animationsEnabled && className !== 'sending' && !lastElement.classList.contains('tgico-sending');
    if(disableAnimationIfRippleFound && animate) {
      const parent = findUpClassName(container, 'rp');
      if(parent.querySelector('.c-ripple__circle') || parent.matches(':hover')) {
        animate = false;
      }
    }
  
    select(element, animate, lastElement); */
    /* SetTransition(lastElement, 'is-visible', false, 350, () => {
      // lastElement.remove();
    }, 2);
    SetTransition(element, 'is-visible', true, 350, undefined, 2); */
}
