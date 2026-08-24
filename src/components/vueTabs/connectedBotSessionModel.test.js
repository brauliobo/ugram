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
import { createConnectedBotSessionController } from '@components/vueTabs/connectedBotSessionModel';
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
function connectedBot(botId = 77, device = 'Browser') {
    return {
        _: 'connectedBot',
        bot_id: botId,
        date: 1700000000,
        device,
        location: 'Testland'
    };
}
function managers(updateConnectedBot) {
    return {
        appBusinessManager: { updateConnectedBot }
    };
}
describe('connected bot session controller', () => {
    it('updates the displayed session and closes for another bot', () => {
        var _a;
        const source = eventSource();
        const onClose = vi.fn();
        const controller = createConnectedBotSessionController({
            connectedBot: connectedBot(),
            managers: managers(vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; }))),
            confirmTermination: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return true; })),
            eventSource: source,
            onClose
        });
        const snapshots = [];
        controller.subscribe((snapshot) => snapshots.push(snapshot));
        const updatedBot = connectedBot(77, 'Updated browser');
        source.dispatch('chat_automation_update', updatedBot);
        expect(controller.getSnapshot().connectedBot).toBe(updatedBot);
        expect((_a = snapshots[snapshots.length - 1]) === null || _a === void 0 ? void 0 : _a.connectedBot.device).toBe('Updated browser');
        source.dispatch('chat_automation_update', connectedBot(78));
        expect(onClose).toHaveBeenCalledOnce();
        source.dispatch('chat_automation_update', connectedBot(79));
        expect(onClose).toHaveBeenCalledOnce();
    });
    it('confirms and routes termination through the business manager', () => __awaiter(void 0, void 0, void 0, function* () {
        const updateConnectedBot = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; }));
        const confirmTermination = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return true; }));
        const controller = createConnectedBotSessionController({
            connectedBot: connectedBot(),
            managers: managers(updateConnectedBot),
            confirmTermination,
            onClose: vi.fn()
        });
        expect(yield controller.terminate()).toBe(true);
        expect(confirmTermination).toHaveBeenCalledOnce();
        expect(updateConnectedBot).toHaveBeenCalledWith({ previousBotId: 77 });
        expect(controller.getSnapshot().isTerminating).toBe(false);
    }));
    it('skips canceled termination and reports manager failures', () => __awaiter(void 0, void 0, void 0, function* () {
        const updateConnectedBot = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () {
            throw new Error('failed');
        }));
        const onError = vi.fn();
        const canceledController = createConnectedBotSessionController({
            connectedBot: connectedBot(),
            managers: managers(updateConnectedBot),
            confirmTermination: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return false; })),
            onClose: vi.fn(),
            onError
        });
        expect(yield canceledController.terminate()).toBe(false);
        expect(updateConnectedBot).not.toHaveBeenCalled();
        const failedController = createConnectedBotSessionController({
            connectedBot: connectedBot(),
            managers: managers(updateConnectedBot),
            confirmTermination: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return true; })),
            onClose: vi.fn(),
            onError
        });
        expect(yield failedController.terminate()).toBe(false);
        expect(onError).toHaveBeenCalledWith(expect.any(Error));
    }));
    it('unsubscribes from updates when disposed', () => {
        const source = eventSource();
        const onClose = vi.fn();
        const controller = createConnectedBotSessionController({
            connectedBot: connectedBot(),
            managers: managers(vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; }))),
            confirmTermination: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return true; })),
            eventSource: source,
            onClose
        });
        controller.dispose();
        source.dispatch('chat_automation_update', undefined);
        expect(onClose).not.toHaveBeenCalled();
    });
});
