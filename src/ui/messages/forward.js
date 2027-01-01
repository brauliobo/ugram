import backend from '@backend';

export default function resolveForwardMessage(peerId, item) {
  return item.savedMusic ?? backend.messages.get({peerId, messageId: item});
}
