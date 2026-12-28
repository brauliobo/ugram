/**
 * Whether one sent the message oneself, as tdesktop's `out()` tells it: an outgoing one — the server
 * may leave its sender out — or one from oneself where nothing is outgoing, in Saved Messages.
 */
export default function isOwnMessage(message, myId) {
  return !!message?.pFlags?.out || (myId !== undefined && message?.fromId === myId);
}
