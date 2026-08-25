import PeerTitle from '@components/peerTitle';
import {attachClickEvent} from '@helpers/dom/clickEvent';

export const PeerTitleTsx = (props = {}) => {
  const peerTitle = new PeerTitle();
  peerTitle.element.classList.add(...(props.class || '').split(' ').filter(Boolean));
  props.ref?.(peerTitle.element);
  peerTitle.update({
    peerId: props.peerId,
    threadId: props.threadId,
    dialog: false,
    onlyFirstName: props.onlyFirstName,
    username: props.username,
    limitSymbols: props.limitSymbols,
    withIcons: props.withIcons
  });
  if(props.onClick) attachClickEvent(peerTitle.element, props.onClick);
  return peerTitle.element;
};

export default PeerTitleTsx;
