import {createActiveSessionsSnapshot} from '@components/vueTabs/activeSessionsModel';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {subscribeToRootScopeEvent} from '@/vue/adapters/rootScope';

export function createActiveSessionsController(options) {
  const lifecycle = createAdapterLifecycle();
  const listeners = new Set();
  const pendingRows = new Set();
  let authorizations = options.authorizations.slice();
  let connectedBot = options.connectedBot;
  let isTerminatingAll = false;

  const getSnapshot = () => {
    const snapshot = createActiveSessionsSnapshot(authorizations, connectedBot);
    return {
      ...snapshot,
      isTerminatingAll,
      rows: snapshot.rows.map((row) => ({
        ...row,
        disabled: isTerminatingAll || pendingRows.has(row.id)
      }))
    };
  };
  let snapshot = getSnapshot();

  const emit = () => {
    if(lifecycle.disposed) return;
    snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };
  const setConnectedBot = (nextConnectedBot) => {
    if(connectedBot === nextConnectedBot) return;
    connectedBot = nextConnectedBot;
    emit();
  };
  const onError = options.onError || (() => {});
  const getManagers = () => {
    if(!options.managers) throw new Error('Active sessions managers are unavailable');
    return options.managers;
  };
  const beginRowMutation = (row) => {
    if(lifecycle.disposed || isTerminatingAll || row.disabled || pendingRows.has(row.id)) return false;
    pendingRows.add(row.id);
    emit();
    return true;
  };
  const finishRowMutation = (row) => {
    pendingRows.delete(row.id);
    emit();
  };

  subscribeToRootScopeEvent('chat_automation_update', setConnectedBot, lifecycle, options.eventSource);

  async function terminateAuthorization(row) {
    if(row.kind !== 'authorization' || !row.authorization || !beginRowMutation(row)) return false;
    try {
      const value = await getManagers().accountManager.resetAuthorization(String(row.authorization.hash));
      if(lifecycle.disposed) return false;
      if(!value) {
        onError(undefined);
        return false;
      }
      authorizations = authorizations.filter((authorization) => String(authorization.hash) !== row.id);
      return true;
    } catch(error) {
      if(!lifecycle.disposed) onError(error);
      return false;
    } finally {
      finishRowMutation(row);
    }
  }

  async function terminateConnectedBot(row) {
    if(row.kind !== 'connectedBot' || !row.connectedBot || !beginRowMutation(row)) return false;
    try {
      await getManagers().businessManager.updateConnectedBot({previousBotId: row.connectedBot.bot_id});
      if(lifecycle.disposed) return false;
      if(connectedBot === row.connectedBot) connectedBot = undefined;
      return true;
    } catch(error) {
      if(!lifecycle.disposed) onError(error);
      return false;
    } finally {
      finishRowMutation(row);
    }
  }

  async function terminateAll(terminateConnectedBot) {
    if(lifecycle.disposed || isTerminatingAll || pendingRows.size) return false;
    const connectedBotSnapshot = connectedBot;
    isTerminatingAll = true;
    emit();
    try {
      const value = await getManagers().accountManager.resetAuthorizations();
      if(lifecycle.disposed) return false;
      if(!value) {
        onError(undefined);
        return false;
      }
      authorizations = authorizations.filter((authorization) => authorization.pFlags.current);
      emit();
      if(terminateConnectedBot && connectedBotSnapshot) {
        await getManagers().businessManager.updateConnectedBot({previousBotId: connectedBotSnapshot.bot_id});
        if(lifecycle.disposed) return false;
        if(connectedBot === connectedBotSnapshot) connectedBot = undefined;
      }
      return true;
    } catch(error) {
      if(!lifecycle.disposed) onError(error);
      return false;
    } finally {
      isTerminatingAll = false;
      emit();
    }
  }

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
      pendingRows.clear();
    }
  };
}
