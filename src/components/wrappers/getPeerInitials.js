import wrapAbbreviation from '@lib/richTextProcessor/wrapAbbreviation';
import backend from '@backend';

export default function getPeerInitials(peer, accountBackend = backend) {
  const str = peer ? accountBackend.model.peer.title(peer) : '';
  return wrapAbbreviation(str);
}
