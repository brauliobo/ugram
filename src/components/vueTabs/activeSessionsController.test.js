var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import '@helpers/peerIdPolyfill';
import { createActiveSessionsController } from '@components/vueTabs/activeSessionsController';
function eventSource() {
    const listeners = new Map();
    return {
        addEventListener(name, listener) {
            listeners.set(name, listener);
        },
        removeEventListener(name, listener) {
            if (listeners.get(name) === listener)
                listeners.delete(name);
        },
        dispatch(name, value) {
            var _a;
            (_a = listeners.get(name)) === null || _a === void 0 ? void 0 : _a(value);
        }
    };
}
function authorization(hash, current) {
    return {
        _: 'authorization',
        hash,
        app_name: 'Test app',
        app_version: '1.0',
        ip: '192.0.2.1',
        country: 'Testland',
        date_active: 1700000000,
        date_created: 1690000000,
        device_model: 'Browser',
        system_version: 'Test OS',
        platform: 'Web',
        pFlags: { current }
    };
}
function connectedBot() {
    return {
        _: 'connectedBot',
        bot_id: 77,
        date: 1700000000,
        device: 'Browser',
        location: 'Testland'
    };
}
describe('active sessions controller', () => {
    it('routes manager mutations through the controller and removes rows after success', () => __awaiter(void 0, void 0, void 0, function* () {
        const resetAuthorization = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return true; }));
        const resetAuthorizations = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return true; }));
        const updateConnectedBot = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; }));
        const managers = {
            accountManager: { resetAuthorization, resetAuthorizations },
            businessManager: { updateConnectedBot }
        };
        const snapshots = [];
        const controller = createActiveSessionsController({
            authorizations: [authorization(0, true), authorization(11, false)],
            connectedBot: connectedBot(),
            managers,
            onRequestTerminate: vi.fn(),
            onError: vi.fn()
        });
        controller.subscribe((snapshot) => snapshots.push(snapshot));
        const session = controller.getSnapshot().rows.find((row) => row.kind === 'authorization');
        expect(session).toBeDefined();
        yield controller.terminateAuthorization(session);
        expect(resetAuthorization).toHaveBeenCalledWith('11');
        expect(controller.getSnapshot().rows.map((row) => row.kind)).toEqual(['connectedBot']);
        yield controller.terminateAll(true);
        expect(resetAuthorizations).toHaveBeenCalledOnce();
        expect(updateConnectedBot).toHaveBeenCalledWith({ previousBotId: 77 });
        expect(controller.getSnapshot().rows).toEqual([]);
        expect(snapshots.length).toBeGreaterThan(2);
    }));
    it('updates connected-bot state from root events and unregisters on disposal', () => {
        var _a;
        const source = eventSource();
        const controller = createActiveSessionsController({
            authorizations: [authorization(0, true)],
            eventSource: source,
            onRequestTerminate: vi.fn(),
            onError: vi.fn()
        });
        const snapshots = [];
        controller.subscribe((snapshot) => snapshots.push(snapshot));
        const nextBot = connectedBot();
        source.dispatch('chat_automation_update', nextBot);
        expect((_a = snapshots[snapshots.length - 1]) === null || _a === void 0 ? void 0 : _a.connectedBot).toBe(nextBot);
        const snapshotCount = snapshots.length;
        controller.dispose();
        source.dispatch('chat_automation_update', undefined);
        expect(snapshots).toHaveLength(snapshotCount);
    });
});
