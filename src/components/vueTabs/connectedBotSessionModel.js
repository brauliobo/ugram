import isSameUserId from '@helpers/isSameUserId';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {subscribeToRootScopeEvent} from '@/vue/adapters/rootScope';
import backend, {BACKEND_EVENTS} from '@backend';

export function getConnectedBotPeerId(connectedBot) {
  return backend.model.peer.connectedBot(connectedBot)?.peerId;
}

export function isSameConnectedBot(first, second) {
  return isSameUserId(getConnectedBotPeerId(first), getConnectedBotPeerId(second));
}

export function createConnectedBotSessionController(options) {
  const lifecycle = createAdapterLifecycle();
  const listeners = new Set();
  let connectedBot = options.connectedBot;
  let isTerminating = false;
  let isClosed = false;

  const getSnapshot = () => ({connectedBot, isTerminating});
  const emit = () => {
    if(lifecycle.disposed || isClosed) return;
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };
  const close = () => {
    if(lifecycle.disposed || isClosed) return;
    isClosed = true;
    options.onClose();
  };
  const handleConnectedBotUpdate = (nextConnectedBot) => {
    if(lifecycle.disposed || isClosed) return;
    if(!nextConnectedBot || !isSameConnectedBot(connectedBot, nextConnectedBot)) {
      close();
      return;
    }
    connectedBot = nextConnectedBot;
    emit();
  };
  const onError = options.onError || (() => {});

  subscribeToRootScopeEvent(BACKEND_EVENTS.CHAT_AUTOMATION_UPDATE, handleConnectedBotUpdate, lifecycle, options.eventSource);

  async function terminate() {
    if(lifecycle.disposed || isClosed || isTerminating) return false;
    isTerminating = true;
    emit();
    try {
      await backend.business.updateConnectedBot({previousBotId: getConnectedBotPeerId(connectedBot)?.toUserId()});
      return !lifecycle.disposed && !isClosed;
    } catch(error) {
      if(!lifecycle.disposed && !isClosed) onError(error);
      return false;
    } finally {
      isTerminating = false;
      emit();
    }
  }

  return {
    getSnapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },
    terminate,
    dispose() {
      if(lifecycle.disposed) return;
      lifecycle.dispose();
      listeners.clear();
    }
  };
}
