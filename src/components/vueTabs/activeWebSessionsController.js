var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createWebSessionRows } from '@components/vueTabs/activeSessionsModel';
import { createAdapterLifecycle } from '@/vue/adapters/lifecycle';
export function createActiveWebSessionsController(options) {
    const lifecycle = createAdapterLifecycle();
    const listeners = new Set();
    let rows = createWebSessionRows(options.authorizations);
    let isResetting = false;
    let disposed = false;
    let snapshot = { rows, isResetting };
    const onError = options.onError || (() => { });
    const getManagers = () => {
        if (!options.managers) {
            throw new Error('Active web sessions managers are unavailable');
        }
        return options.managers;
    };
    const emit = () => {
        snapshot = { rows, isResetting };
        listeners.forEach((listener) => listener(snapshot));
    };
    const terminateAll = () => __awaiter(this, void 0, void 0, function* () {
        if (disposed || isResetting)
            return false;
        isResetting = true;
        emit();
        try {
            yield getManagers().seamlessLoginManager.resetWebAuthorizations();
            rows = [];
            emit();
            options.onClose();
            return true;
        }
        catch (error) {
            onError(error);
            return false;
        }
        finally {
            isResetting = false;
            emit();
        }
    });
    const terminate = (row) => __awaiter(this, void 0, void 0, function* () {
        if (disposed || row.disabled || isResetting)
            return false;
        row.disabled = true;
        emit();
        try {
            yield getManagers().seamlessLoginManager.resetWebAuthorization(row.authorization.hash);
            rows = rows.filter((currentRow) => currentRow.id !== row.id);
            emit();
            if (!rows.length)
                options.onClose();
            return true;
        }
        catch (error) {
            row.disabled = false;
            emit();
            onError(error);
            return false;
        }
    });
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
            if (disposed)
                return;
            disposed = true;
            lifecycle.dispose();
            listeners.clear();
        }
    };
}
