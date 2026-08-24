import type {WebAuthorization} from '@layer';
import {
  createWebSessionRows,
  type ActiveWebSessionRow
} from '@components/vueTabs/activeSessionsModel';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import type {UiManagers} from '@/vue/adapters/managers';

export type ActiveWebSessionsManagers = {
  seamlessLoginManager: Pick<UiManagers['appSeamlessLoginManager'], 'resetWebAuthorization' | 'resetWebAuthorizations'>
};

export type ActiveWebSessionsControllerOptions = {
  authorizations: WebAuthorization[],
  managers?: ActiveWebSessionsManagers,
  onClose: () => void,
  onError?: (error: unknown) => void
};

export type ActiveWebSessionsSnapshot = {
  rows: ActiveWebSessionRow[],
  isResetting: boolean
};

export type ActiveWebSessionsController = {
  getSnapshot: () => ActiveWebSessionsSnapshot,
  subscribe: (listener: (snapshot: ActiveWebSessionsSnapshot) => void) => () => void,
  terminateAll: () => Promise<boolean>,
  terminate: (row: ActiveWebSessionRow) => Promise<boolean>,
  dispose: () => void
};

export function createActiveWebSessionsController(
  options: ActiveWebSessionsControllerOptions
): ActiveWebSessionsController {
  const lifecycle = createAdapterLifecycle();
  const listeners = new Set<(snapshot: ActiveWebSessionsSnapshot) => void>();
  let rows = createWebSessionRows(options.authorizations);
  let isResetting = false;
  let disposed = false;
  let snapshot: ActiveWebSessionsSnapshot = {rows, isResetting};

  const onError = options.onError || (() => {});
  const getManagers = () => {
    if(!options.managers) {
      throw new Error('Active web sessions managers are unavailable');
    }

    return options.managers;
  };
  const emit = () => {
    snapshot = {rows, isResetting};
    listeners.forEach((listener) => listener(snapshot));
  };

  const terminateAll = async() => {
    if(disposed || isResetting) return false;

    isResetting = true;
    emit();
    try {
      await getManagers().seamlessLoginManager.resetWebAuthorizations();
      rows = [];
      emit();
      options.onClose();
      return true;
    } catch(error) {
      onError(error);
      return false;
    } finally {
      isResetting = false;
      emit();
    }
  };

  const terminate = async(row: ActiveWebSessionRow) => {
    if(disposed || row.disabled || isResetting) return false;

    row.disabled = true;
    emit();
    try {
      await getManagers().seamlessLoginManager.resetWebAuthorization(row.authorization.hash);
      rows = rows.filter((currentRow) => currentRow.id !== row.id);
      emit();
      if(!rows.length) options.onClose();
      return true;
    } catch(error) {
      row.disabled = false;
      emit();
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
    terminate,

    dispose() {
      if(disposed) return;
      disposed = true;
      lifecycle.dispose();
      listeners.clear();
    }
  };
}
