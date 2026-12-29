/**
 * Mirrors tdesktop `HistoryItem::unread()` (history_item.cpp):
 * Outgoing messages are considered read (double-check) without waiting for
 * `read_outbox_max_id` in Saved Messages (unless scheduled), migrated chats,
 * non-support bots, and broadcast channels (non-megagroup).
 */
export default function isMessageOutAlwaysRead(peer, message, myId) {
  if(!message || message.error || message.pFlags?.is_outgoing || message.pFlags?.is_scheduled) {
    return false;
  }
  if(myId !== undefined && message.peerId === myId) {
    return true;
  }
  if(!peer) {
    return false;
  }
  if(peer.migrated_to) {
    return true;
  }
  if(peer._ === 'user' && peer.pFlags?.bot && !peer.pFlags?.support) {
    return true;
  }
  if(peer._ === 'channel' && !peer.pFlags?.megagroup) {
    return true;
  }
  return false;
}
