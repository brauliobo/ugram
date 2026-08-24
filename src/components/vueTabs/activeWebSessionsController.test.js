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
import { createActiveWebSessionsController } from '@components/vueTabs/activeWebSessionsController';
function webAuthorization(hash, botId) {
    return {
        _: 'webAuthorization',
        hash,
        bot_id: botId,
        domain: 'example.test',
        browser: 'Chromium',
        platform: 'Linux',
        ip: '192.0.2.2',
        region: 'Testland',
        date_active: 1700000000,
        date_created: 1690000000
    };
}
describe('active web sessions controller', () => {
    it('cleans individual rows and closes after the final web session', () => __awaiter(void 0, void 0, void 0, function* () {
        const resetWebAuthorization = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; }));
        const resetWebAuthorizations = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; }));
        const onClose = vi.fn();
        const managers = {
            seamlessLoginManager: { resetWebAuthorization, resetWebAuthorizations }
        };
        const controller = createActiveWebSessionsController({
            authorizations: [webAuthorization(21, 91), webAuthorization(22, 92)],
            managers,
            onClose,
            onError: vi.fn()
        });
        const snapshots = [];
        controller.subscribe((snapshot) => snapshots.push(snapshot));
        const first = controller.getSnapshot().rows[0];
        yield controller.terminate(first);
        expect(resetWebAuthorization).toHaveBeenCalledWith(21);
        expect(controller.getSnapshot().rows).toHaveLength(1);
        expect(onClose).not.toHaveBeenCalled();
        yield controller.terminate(controller.getSnapshot().rows[0]);
        expect(onClose).toHaveBeenCalledOnce();
        expect(controller.getSnapshot().rows).toEqual([]);
        expect(snapshots.some((snapshot) => snapshot.rows.length === 1)).toBe(true);
    }));
    it('resets all web sessions and ignores mutations after disposal', () => __awaiter(void 0, void 0, void 0, function* () {
        const resetWebAuthorization = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; }));
        const resetWebAuthorizations = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; }));
        const onClose = vi.fn();
        const controller = createActiveWebSessionsController({
            authorizations: [webAuthorization(21, 91)],
            managers: { seamlessLoginManager: { resetWebAuthorization, resetWebAuthorizations } },
            onClose,
            onError: vi.fn()
        });
        yield controller.terminateAll();
        expect(resetWebAuthorizations).toHaveBeenCalledOnce();
        expect(onClose).toHaveBeenCalledOnce();
        controller.dispose();
        expect(yield controller.terminate(controller.getSnapshot().rows[0])).toBe(false);
        expect(resetWebAuthorization).not.toHaveBeenCalled();
    }));
});
