import '@helpers/peerIdPolyfill';
import { createActiveSessionsSnapshot, createWebSessionRows } from '@components/vueTabs/activeSessionsModel';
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
describe('active session view models', () => {
    it('separates the current session and keeps the connected bot before other sessions', () => {
        var _a, _b;
        const snapshot = createActiveSessionsSnapshot([
            authorization(0, true),
            authorization(11, false)
        ], connectedBot());
        expect((_a = snapshot.current) === null || _a === void 0 ? void 0 : _a.id).toBe('0');
        expect((_b = snapshot.current) === null || _b === void 0 ? void 0 : _b.interactive).toBe(false);
        expect(snapshot.rows.map((row) => row.kind)).toEqual(['connectedBot', 'authorization']);
        expect(snapshot.rows[0].peerId).toBe(77..toPeerId(false));
        expect(snapshot.rows[1].hash).toBe('11');
        expect(snapshot.rows[1].details).toBe('Browser, Test OS');
    });
    it('maps web sessions to peer rows with the cleanup metadata intact', () => {
        const [row] = createWebSessionRows([webAuthorization(21, 91)]);
        expect(row.kind).toBe('web');
        expect(row.id).toBe('21');
        expect(row.hash).toBe(21);
        expect(row.peerId).toBe(91..toPeerId());
        expect(row.details).toBe('example.test, Chromium, Linux');
        expect(row.disabled).toBe(false);
    });
});
