import {randomLong} from '@helpers/random';
import {deserializeGroupCallMessage, serializeGroupCallMessage} from '@lib/calls/e2e/groupCallMessage';

export function createE2eEncryptedMessages({worker, invoke, myUserIdNum, getCallId, log}) {
  const encryptedMessageIds = new Map();
  let nextEncryptedMessageId = -1;

  async function saveDecryptedMessage(randomId, message, from) {
    const key = String(randomId);
    if(encryptedMessageIds.has(key)) {
      return;
    }
    const id = nextEncryptedMessageId--;
    encryptedMessageIds.set(key, id);
    await invoke('appGroupCallsManager', 'saveGroupCallMessage', [
      {_: 'inputGroupCall', id: getCallId()},
      {
        _: 'groupCallMessage',
        id,
        from_id: from,
        message,
        date: Math.floor(Date.now() / 1000),
        pFlags: {}
      }
    ]);
  }

  async function sendEncryptedMessage(message) {
    const randomId = randomLong();
    const payload = serializeGroupCallMessage(randomId, message);
    const encryptedMessage = await worker.encryptGroupCallMessage(payload);
    const result = await invoke('appGroupCallsManager', 'sendGroupCallEncryptedMessage', [getCallId(), encryptedMessage]);
    const decoded = deserializeGroupCallMessage(payload);
    if(decoded) {
      await saveDecryptedMessage(randomId, decoded.message, {_: 'peerUser', user_id: myUserIdNum});
    }
    return result;
  }

  async function receiveEncryptedMessage(fromId, encryptedMessage) {
    try {
      if(typeof fromId !== 'number' || fromId <= 0) {
        return;
      }
      const payload = await worker.decryptGroupCallMessage(fromId, encryptedMessage);
      const decoded = deserializeGroupCallMessage(payload);
      if(!decoded) {
        return;
      }
      const from = await invoke('appPeersManager', 'getOutputPeer', [fromId]);
      await saveDecryptedMessage(decoded.randomId, decoded.message, from);
    } catch(error) {
      log.warn('decrypt group-call message failed', error);
    }
  }

  return {
    sendEncryptedMessage,
    receiveEncryptedMessage
  };
}
