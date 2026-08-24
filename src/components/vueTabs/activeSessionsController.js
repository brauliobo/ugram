var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createActiveSessionsSnapshot } from '@components/vueTabs/activeSessionsModel';
import { createAdapterLifecycle } from '@/vue/adapters/lifecycle';
import { subscribeToRootScopeEvent } from '@/vue/adapters/rootScope';
export function createActiveSessionsController(options) {
    const lifecycle = createAdapterLifecycle();
    const listeners = new Set();
    let authorizations = options.authorizations.slice();
    let connectedBot = options.connectedBot;
    let snapshot = createActiveSessionsSnapshot(authorizations, connectedBot);
    const emit = () => {
        snapshot = createActiveSessionsSnapshot(authorizations, connectedBot);
        listeners.forEach((listener) => listener(snapshot));
    };
    const setConnectedBot = (nextConnectedBot) => {
        if (connectedBot === nextConnectedBot)
            return;
        connectedBot = nextConnectedBot;
        emit();
    };
    const onError = options.onError || (() => { });
    const getManagers = () => {
        if (!options.managers) {
            throw new Error('Active sessions managers are unavailable');
        }
        return options.managers;
    };
    subscribeToRootScopeEvent('chat_automation_update', setConnectedBot, lifecycle, options.eventSource);
    const terminateAuthorization = (row) => __awaiter(this, void 0, void 0, function* () {
        if (row.kind !== 'authorization' || !row.authorization)
            return false;
        try {
            const value = yield getManagers().accountManager.resetAuthorization(String(row.authorization.hash));
            if (!value)
                return false;
            authorizations = authorizations.filter((authorization) => String(authorization.hash) !== row.id);
            emit();
            return true;
        }
        catch (error) {
            onError(error);
            return false;
        }
    });
    const terminateConnectedBot = (row) => __awaiter(this, void 0, void 0, function* () {
        if (row.kind !== 'connectedBot' || !row.connectedBot)
            return false;
        try {
            yield getManagers().businessManager.updateConnectedBot({
                previousBotId: row.connectedBot.bot_id
            });
            if (connectedBot === row.connectedBot) {
                connectedBot = undefined;
                emit();
            }
            return true;
        }
        catch (error) {
            onError(error);
            return false;
        }
    });
    const terminateAll = (terminateConnectedBot) => __awaiter(this, void 0, void 0, function* () {
        const connectedBotSnapshot = connectedBot;
        try {
            const value = yield getManagers().accountManager.resetAuthorizations();
            if (!value) {
                onError(undefined);
                return false;
            }
            authorizations = authorizations.filter((authorization) => authorization.pFlags.current);
            emit();
            if (terminateConnectedBot && connectedBotSnapshot) {
                yield getManagers().businessManager.updateConnectedBot({
                    previousBotId: connectedBotSnapshot.bot_id
                });
                if (connectedBot === connectedBotSnapshot) {
                    connectedBot = undefined;
                    emit();
                }
            }
            return true;
        }
        catch (error) {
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
        terminateAuthorization,
        terminateConnectedBot,
        dispose() {
            if (lifecycle.disposed)
                return;
            lifecycle.dispose();
            listeners.clear();
        }
    };
}
