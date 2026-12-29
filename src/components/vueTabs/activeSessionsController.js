import {createActiveSessionsSnapshot} from '@components/vueTabs/activeSessionsModel';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {subscribeToRootScopeEvent} from '@/vue/adapters/rootScope';

export const AUTHORIZATION_TTL_OPTIONS = Object.freeze([
  Object.freeze({days: 7, label: '1 week'}),
  Object.freeze({days: 30, label: '1 month'}),
  Object.freeze({days: 90, label: '3 months'}),
  Object.freeze({days: 180, label: '6 months'}),
  Object.freeze({days: 365, label: '1 year'})
]);

export function normalizeAuthorizationTtlDays(value) {
  const numeric = Number(value);
  if(!Number.isFinite(numeric)) return null;
  const days = Math.floor(numeric);
  return days > 0 ? days : null;
}

export function createActiveSessionsController(options) {
  const lifecycle = createAdapterLifecycle();
  const listeners = new Set();
  const pendingRows = new Set();
  const rawAuthorizations = Array.isArray(options.authorizations) ?
    options.authorizations :
    (Array.isArray(options.authorizations?.authorizations) ? options.authorizations.authorizations : []);
  let authorizations = rawAuthorizations.slice();
  let connectedBot = options.connectedBot;
  let isTerminatingAll = false;
  let authorizationTtlDays = normalizeAuthorizationTtlDays(
    options.authorizationTtlDays ?? options.authorizations?.authorization_ttl_days
  );
  let isLoadingTtl = false;
  let isSavingTtl = false;

  const getSnapshot = () => {
    const snapshot = createActiveSessionsSnapshot(authorizations, connectedBot);
    return {
      ...snapshot,
      authorizationTtlDays,
      isLoadingTtl,
      isSavingTtl,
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

  async function loadAuthorizationTtl() {
    const accountManager = options.managers?.accountManager;
    if(lifecycle.disposed || typeof accountManager?.getAuthorizations !== 'function') {
      return authorizationTtlDays;
    }
    isLoadingTtl = true;
    emit();
    try {
      const result = await accountManager.getAuthorizations();
      if(lifecycle.disposed) return authorizationTtlDays;
      const nextDays = normalizeAuthorizationTtlDays(result?.authorization_ttl_days);
      if(nextDays !== null) {
        authorizationTtlDays = nextDays;
      }
      if(!authorizations.length && Array.isArray(result?.authorizations) && result.authorizations.length) {
        authorizations = result.authorizations.slice();
      }
      return authorizationTtlDays;
    } catch(error) {
      return authorizationTtlDays;
    } finally {
      isLoadingTtl = false;
      emit();
    }
  }

  async function setAuthorizationTtl(days) {
    const normalized = normalizeAuthorizationTtlDays(days);
    if(lifecycle.disposed || isSavingTtl || normalized === null) return false;
    if(normalized === authorizationTtlDays) return true;
    const previousDays = authorizationTtlDays;
    authorizationTtlDays = normalized;
    isSavingTtl = true;
    emit();
    try {
      const value = await getManagers().accountManager.setAuthorizationTTL(normalized);
      if(lifecycle.disposed) return false;
      if(value === false) {
        authorizationTtlDays = previousDays;
        onError(undefined);
        return false;
      }
      return true;
    } catch(error) {
      authorizationTtlDays = previousDays;
      if(!lifecycle.disposed) onError(error);
      return false;
    } finally {
      isSavingTtl = false;
      emit();
    }
  }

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

  if(authorizationTtlDays === null && typeof options.managers?.accountManager?.getAuthorizations === 'function') {
    void loadAuthorizationTtl();
  }

  return {
    getSnapshot: () => snapshot,
    loadAuthorizationTtl,
    setAuthorizationTtl,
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
