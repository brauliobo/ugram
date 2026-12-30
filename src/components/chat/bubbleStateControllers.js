import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import isEphemeralMessage from '@appManagers/utils/messages/isEphemeralMessage';

export function createValueController(initialValue) {
  const source = createObservableSnapshot(initialValue);
  const accessor = createSnapshotAccessor(source);
  return {
    accessor,
    get: source.getSnapshot,
    set: source.setSnapshot,
    subscribe: source.subscribe
  };
}

export function createBooleanController(initialValue = false) {
  const controller = createValueController(!!initialValue);
  return {
    ...controller,
    toggle: () => controller.set(value => !value)
  };
}

export function computeMessageForwardability({message, getFullPeer, getPeer}) {
  if(message?._ !== 'message' || message.pFlags.noforwards || isEphemeralMessage(message)) {
    return false;
  }
  if(message.media?.ttl_seconds) {
    return false;
  }
  if(message.peerId.isUser()) {
    const fullPeer = getFullPeer();
    return !fullPeer?.pFlags?.noforwards_my_enabled && !fullPeer?.pFlags?.noforwards_peer_enabled;
  }
  return !getPeer(message.peerId)?.pFlags.noforwards;
}

export function bindMessageForwardability(options) {
  const {bubble, eventSource, message, middleware, registry} = options;
  const refresh = () => {
    const canForward = computeMessageForwardability(options);
    bubble.classList.toggle('no-forwards', !canForward);
    options.onChange?.(canForward);
  };

  if(registry) {
    registry.set(bubble, refresh);
    const dispose = () => {
      registry.delete(bubble);
    };
    middleware.onDestroy(dispose);
    refresh();
    return {dispose, refresh};
  }

  const onChatUpdate = chatId => {
    if(!message.peerId.isUser() && chatId === message.peerId.toChatId()) {
      refresh();
    }
  };
  const onUserUpdate = userId => {
    if(message.peerId.isUser() && userId === message.peerId.toUserId()) {
      refresh();
    }
  };
  const onFullPeerUpdate = peerId => {
    if(peerId === message.peerId) {
      refresh();
    }
  };
  const dispose = () => {
    eventSource.removeEventListener('chat_update', onChatUpdate);
    eventSource.removeEventListener('user_update', onUserUpdate);
    eventSource.removeEventListener('peer_full_update', onFullPeerUpdate);
  };

  eventSource.addEventListener('chat_update', onChatUpdate);
  eventSource.addEventListener('user_update', onUserUpdate);
  eventSource.addEventListener('peer_full_update', onFullPeerUpdate);
  middleware.onDestroy(dispose);
  refresh();
  return {dispose, refresh};
}
