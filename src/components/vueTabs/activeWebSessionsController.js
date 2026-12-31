import {createWebSessionRows} from '@components/vueTabs/activeSessionsModel';
import backend from '@backend';

export function createActiveWebSessionsController(options) {
  const listeners = new Set();
  const pendingRows = new Set();
  let rows = createWebSessionRows(options.authorizations);
  let isResetting = false;
  let disposed = false;

  const getSnapshot = () => ({
    isResetting,
    rows: rows.map((row) => ({...row, disabled: isResetting || pendingRows.has(row.id)}))
  });
  let snapshot = getSnapshot();
  const onError = options.onError || (() => {});
  const emit = () => {
    if(disposed) return;
    snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  async function terminateAll() {
    if(disposed || isResetting || pendingRows.size) return false;
    isResetting = true;
    emit();
    try {
      await backend.account.resetWebAuthorizations();
      if(disposed) return false;
      rows = [];
      emit();
      options.onClose();
      return true;
    } catch(error) {
      if(!disposed) onError(error);
      return false;
    } finally {
      isResetting = false;
      emit();
    }
  }

  async function terminate(row) {
    if(disposed || isResetting || row.disabled || pendingRows.has(row.id)) return false;
    pendingRows.add(row.id);
    emit();
    try {
      await backend.account.resetWebAuthorization(row.authorization.hash);
      if(disposed) return false;
      rows = rows.filter((currentRow) => currentRow.id !== row.id);
      emit();
      if(!rows.length) options.onClose();
      return true;
    } catch(error) {
      if(!disposed) onError(error);
      return false;
    } finally {
      pendingRows.delete(row.id);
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
    terminate,
    dispose() {
      if(disposed) return;
      disposed = true;
      listeners.clear();
      pendingRows.clear();
    }
  };
}
