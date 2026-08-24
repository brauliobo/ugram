import type {Authorization, ConnectedBot} from '@layer';
import {
  createActiveSessionsSnapshot,
  type ActiveSessionRow,
  type ActiveSessionsSnapshot
} from '@components/vueTabs/activeSessionsModel';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {subscribeToRootScopeEvent, type RootScopeEventSource} from '@/vue/adapters/rootScope';
import type {UiManagers} from '@/vue/adapters/managers';

export type ActiveSessionsManagers = {
  accountManager: Pick<UiManagers['appAccountManager'], 'resetAuthorization' | 'resetAuthorizations'>,
  businessManager: Pick<UiManagers['appBusinessManager'], 'updateConnectedBot'>
};

export type ActiveSessionsControllerOptions = {
  authorizations: Authorization.authorization[],
  connectedBot?: ConnectedBot.connectedBot,
  managers?: ActiveSessionsManagers,
  eventSource?: RootScopeEventSource,
  onRequestTerminate: (row: ActiveSessionRow) => void,
  onError?: (error: unknown) => void
};

export type ActiveSessionsController = {
  getSnapshot: () => ActiveSessionsSnapshot,
  subscribe: (listener: (snapshot: ActiveSessionsSnapshot) => void) => () => void,
  terminateAll: (terminateConnectedBot: boolean) => Promise<boolean>,
  terminateAuthorization: (row: ActiveSessionRow) => Promise<boolean>,
  terminateConnectedBot: (row: ActiveSessionRow) => Promise<boolean>,
  dispose: () => void
};

export function createActiveSessionsController(
  options: ActiveSessionsControllerOptions
): ActiveSessionsController {
  const lifecycle = createAdapterLifecycle();
  const listeners = new Set<(snapshot: ActiveSessionsSnapshot) => void>();
  let authorizations = options.authorizations.slice();
  let connectedBot = options.connectedBot;
  let snapshot = createActiveSessionsSnapshot(authorizations, connectedBot);

  const emit = () => {
    snapshot = createActiveSessionsSnapshot(authorizations, connectedBot);
    listeners.forEach((listener) => listener(snapshot));
  };

  const setConnectedBot = (nextConnectedBot?: ConnectedBot.connectedBot) => {
    if(connectedBot === nextConnectedBot) return;
    connectedBot = nextConnectedBot;
    emit();
  };

  const onError = options.onError || (() => {});
  const getManagers = () => {
    if(!options.managers) {
      throw new Error('Active sessions managers are unavailable');
    }

    return options.managers;
  };

  subscribeToRootScopeEvent('chat_automation_update', setConnectedBot, lifecycle, options.eventSource);

  const terminateAuthorization = async(row: ActiveSessionRow) => {
    if(row.kind !== 'authorization' || !row.authorization) return false;

    try {
      const value = await getManagers().accountManager.resetAuthorization(String(row.authorization.hash));
      if(!value) return false;

      authorizations = authorizations.filter((authorization) => String(authorization.hash) !== row.id);
      emit();
      return true;
    } catch(error) {
      onError(error);
      return false;
    }
  };

  const terminateConnectedBot = async(row: ActiveSessionRow) => {
    if(row.kind !== 'connectedBot' || !row.connectedBot) return false;

    try {
      await getManagers().businessManager.updateConnectedBot({
        previousBotId: row.connectedBot.bot_id as UserId
      });
      if(connectedBot === row.connectedBot) {
        connectedBot = undefined;
        emit();
      }
      return true;
    } catch(error) {
      onError(error);
      return false;
    }
  };

  const terminateAll = async(terminateConnectedBot: boolean) => {
    const connectedBotSnapshot = connectedBot;

    try {
      const value = await getManagers().accountManager.resetAuthorizations();
      if(!value) {
        onError(undefined);
        return false;
      }

      authorizations = authorizations.filter((authorization) => authorization.pFlags.current);
      emit();

      if(terminateConnectedBot && connectedBotSnapshot) {
        await getManagers().businessManager.updateConnectedBot({
          previousBotId: connectedBotSnapshot.bot_id as UserId
        });
        if(connectedBot === connectedBotSnapshot) {
          connectedBot = undefined;
          emit();
        }
      }

      return true;
    } catch(error) {
      onError(error);
      return false;
    }
  };

  return {
    getSnapshot: () => snapshot,

    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },

    terminateAll,
    terminateAuthorization,
    terminateConnectedBot,

    dispose() {
      if(lifecycle.disposed) return;

      lifecycle.dispose();
      listeners.clear();
    }
  };
}
