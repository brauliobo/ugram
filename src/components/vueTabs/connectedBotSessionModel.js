var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import isSameUserId from '@helpers/isSameUserId';
import { createAdapterLifecycle } from '@/vue/adapters/lifecycle';
import { subscribeToRootScopeEvent } from '@/vue/adapters/rootScope';
export function getConnectedBotPeerId(connectedBot) {
    return connectedBot.bot_id.toPeerId(false);
}
export function isSameConnectedBot(first, second) {
    return isSameUserId(first.bot_id, second.bot_id);
}
export function createConnectedBotSessionController(options) {
    const lifecycle = createAdapterLifecycle();
    const listeners = new Set();
    let connectedBot = options.connectedBot;
    let isTerminating = false;
    let isClosed = false;
    const getSnapshot = () => ({
        connectedBot,
        isTerminating
    });
    const emit = () => {
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    const close = () => {
        if (isClosed)
            return;
        isClosed = true;
        options.onClose();
    };
    const handleConnectedBotUpdate = (nextConnectedBot) => {
        if (lifecycle.disposed || isClosed)
            return;
        if (!nextConnectedBot || !isSameConnectedBot(connectedBot, nextConnectedBot)) {
            close();
            return;
        }
        connectedBot = nextConnectedBot;
        emit();
    };
    subscribeToRootScopeEvent('chat_automation_update', handleConnectedBotUpdate, lifecycle, options.eventSource);
    const onError = options.onError || (() => { });
    return {
        getSnapshot,
        subscribe(listener) {
            listeners.add(listener);
            listener(getSnapshot());
            return () => listeners.delete(listener);
        },
        terminate() {
            return __awaiter(this, void 0, void 0, function* () {
                if (lifecycle.disposed || isClosed || isTerminating)
                    return false;
                if (!(yield options.confirmTermination()))
                    return false;
                if (lifecycle.disposed || isClosed)
                    return false;
                isTerminating = true;
                emit();
                try {
                    yield options.managers.appBusinessManager.updateConnectedBot({
                        previousBotId: connectedBot.bot_id
                    });
                    return true;
                }
                catch (error) {
                    onError(error);
                    return false;
                }
                finally {
                    isTerminating = false;
                    emit();
                }
            });
        },
        dispose() {
            if (lifecycle.disposed)
                return;
            lifecycle.dispose();
            listeners.clear();
        }
    };
}
