import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import backend, {BACKEND_EVENTS} from '@backend';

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
  if(!backend.model.message.isRegular(message) || backend.model.message.isNoForwards(message) || backend.model.message.isEphemeral(message)) {
    return false;
  }
  if(message.media?.ttl_seconds) {
    return false;
  }
  if(message.peerId.isUser()) {
    const fullPeer = getFullPeer();
    return !backend.model.peer.hasNoForwards(fullPeer);
  }
  return !backend.model.peer.hasNoForwards(getPeer(message.peerId));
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
    eventSource.removeEventListener(BACKEND_EVENTS.CHAT_UPDATE, onChatUpdate);
    eventSource.removeEventListener(BACKEND_EVENTS.USER_UPDATE, onUserUpdate);
    eventSource.removeEventListener(BACKEND_EVENTS.PEER_FULL_UPDATE, onFullPeerUpdate);
  };

  eventSource.addEventListener(BACKEND_EVENTS.CHAT_UPDATE, onChatUpdate);
  eventSource.addEventListener(BACKEND_EVENTS.USER_UPDATE, onUserUpdate);
  eventSource.addEventListener(BACKEND_EVENTS.PEER_FULL_UPDATE, onFullPeerUpdate);
  middleware.onDestroy(dispose);
  refresh();
  return {dispose, refresh};
}
