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
  const peerId = backend.model.message.peerId(message);
  if(!peerId) return false;
  return backend.model.message.canForward(message, getPeer(peerId), peerId.isUser() ? getFullPeer() : undefined);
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
  const unsubscribes = [
    eventSource.on(BACKEND_EVENTS.CHAT_UPDATE, onChatUpdate),
    eventSource.on(BACKEND_EVENTS.USER_UPDATE, onUserUpdate),
    eventSource.on(BACKEND_EVENTS.PEER_FULL_UPDATE, onFullPeerUpdate)
  ];
  const dispose = () => unsubscribes.forEach((unsubscribe) => unsubscribe());

  middleware.onDestroy(dispose);
  refresh();
  return {dispose, refresh};
}
