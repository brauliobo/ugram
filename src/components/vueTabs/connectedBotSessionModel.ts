import type {ConnectedBot} from '@layer';
import isSameUserId from '@helpers/isSameUserId';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {subscribeToRootScopeEvent, type RootScopeEventSource} from '@/vue/adapters/rootScope';
import type {UiManagers} from '@/vue/adapters/managers';

export type ConnectedBotSessionManagers = {
  appBusinessManager: Pick<UiManagers['appBusinessManager'], 'updateConnectedBot'>
};

export type ConnectedBotSessionNavigation = {
  openAutomation: (connectedBot: ConnectedBot.connectedBot) => void,
  openProfile: (peerId: PeerId) => void
};

export type ConnectedBotSessionSnapshot = {
  connectedBot: ConnectedBot.connectedBot,
  isTerminating: boolean
};

export type ConnectedBotSessionControllerOptions = {
  connectedBot: ConnectedBot.connectedBot,
  managers: ConnectedBotSessionManagers,
  confirmTermination: () => Promise<boolean>,
  eventSource?: RootScopeEventSource,
  onClose: () => void,
  onError?: (error: unknown) => void
};

export type ConnectedBotSessionController = {
  getSnapshot: () => ConnectedBotSessionSnapshot,
  subscribe: (listener: (snapshot: ConnectedBotSessionSnapshot) => void) => () => void,
  terminate: () => Promise<boolean>,
  dispose: () => void
};

export function getConnectedBotPeerId(connectedBot: ConnectedBot.connectedBot): PeerId {
  return (connectedBot.bot_id as UserId).toPeerId(false);
}

export function isSameConnectedBot(
  first: ConnectedBot.connectedBot,
  second: ConnectedBot.connectedBot
) {
  return isSameUserId(first.bot_id as UserId, second.bot_id as UserId);
}

export function createConnectedBotSessionController(
  options: ConnectedBotSessionControllerOptions
): ConnectedBotSessionController {
  const lifecycle = createAdapterLifecycle();
  const listeners = new Set<(snapshot: ConnectedBotSessionSnapshot) => void>();
  let connectedBot = options.connectedBot;
  let isTerminating = false;
  let isClosed = false;

  const getSnapshot = (): ConnectedBotSessionSnapshot => ({
    connectedBot,
    isTerminating
  });

  const emit = () => {
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const close = () => {
    if(isClosed) return;

    isClosed = true;
    options.onClose();
  };

  const handleConnectedBotUpdate = (nextConnectedBot?: ConnectedBot.connectedBot) => {
    if(lifecycle.disposed || isClosed) return;
    if(!nextConnectedBot || !isSameConnectedBot(connectedBot, nextConnectedBot)) {
      close();
      return;
    }

    connectedBot = nextConnectedBot;
    emit();
  };

  subscribeToRootScopeEvent(
    'chat_automation_update',
    handleConnectedBotUpdate,
    lifecycle,
    options.eventSource
  );

  const onError = options.onError || (() => {});

  return {
    getSnapshot,

    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },

    async terminate() {
      if(lifecycle.disposed || isClosed || isTerminating) return false;

      if(!await options.confirmTermination()) return false;
      if(lifecycle.disposed || isClosed) return false;

      isTerminating = true;
      emit();

      try {
        await options.managers.appBusinessManager.updateConnectedBot({
          previousBotId: connectedBot.bot_id as UserId
        });
        return true;
      } catch(error) {
        onError(error);
        return false;
      } finally {
        isTerminating = false;
        emit();
      }
    },

    dispose() {
      if(lifecycle.disposed) return;

      lifecycle.dispose();
      listeners.clear();
    }
  };
}
