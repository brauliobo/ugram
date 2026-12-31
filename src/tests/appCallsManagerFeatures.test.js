import {describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import {AppCallsManager} from '@appManagers/appCallsManager';

function createManager(responses = {}) {
    const manager = new AppCallsManager();
    const invokeApi = vi.fn(async(method, params) => {
        const response = responses[method];
        return typeof response === 'function' ? response(params) : response;
    });
    const invokeApiSingle = vi.fn(async(method, params) => {
        const response = responses[method];
        return typeof response === 'function' ? response(params) : response;
    });
    const call = {id: '17', access_hash: '29'};
    Object.assign(manager, {
        calls: new Map([['17', call]]),
        callInputs: new Map([['17', {_: 'inputPhoneCall', ...call}]]),
        apiManager: {invokeApi, invokeApiSingle},
        apiFileManager: {upload: vi.fn().mockResolvedValue({_: 'inputFile', id: '5'})},
        apiUpdatesManager: {
            processLocalUpdate: vi.fn(),
            processUpdateMessage: vi.fn()
        },
        rootScope: {dispatchEvent: vi.fn()},
        log: {warn: vi.fn()}
    });
    return {manager, invokeApi, invokeApiSingle, call};
}

describe('AppCallsManager private-call API wrappers', () => {
    it('acknowledges an incoming call with its server input peer', async() => {
        const {manager, invokeApiSingle} = createManager({'phone.receivedCall': true});

        await expect(manager.receivedCall('17')).resolves.toBe(true);
        expect(invokeApiSingle).toHaveBeenCalledWith('phone.receivedCall', {
            peer: {_: 'inputPhoneCall', id: '17', access_hash: '29'}
        });
    });

    it('caches and parses phone.getCallConfig until a forced refresh', async() => {
        const {manager, invokeApiSingle} = createManager({
            'phone.getCallConfig': {_: 'dataJSON', data: '{"udp_p2p":true}'}
        });

        await expect(manager.getCallConfig()).resolves.toMatchObject({
            data: {udp_p2p: true}
        });
        await manager.getCallConfig();
        await manager.getCallConfig({force: true});
        expect(invokeApiSingle).toHaveBeenCalledTimes(2);
        expect(manager.rootScope.dispatchEvent).toHaveBeenCalledWith('call_config_update', expect.objectContaining({
            data: {udp_p2p: true}
        }));
    });

    it('rates calls, reports bounded debug data, and uploads full logs', async() => {
        const {manager, invokeApi, call} = createManager({
            'phone.setCallRating': {_: 'updates', updates: []},
            'phone.saveCallDebug': true,
            'phone.saveCallLog': true
        });
        const file = new Blob(['call log']);

        await manager.setCallRating(call.id, 5, 'clear', true);
        await manager.saveCallDebug(call.id, {ice: 'connected'});
        await manager.saveCallLog(call.id, file);
        expect(await manager.saveCallDebug(call.id, 'x'.repeat(16 * 1024 + 1))).toBe(false);
        expect(invokeApi.mock.calls.map(([method]) => method)).toEqual([
            'phone.setCallRating',
            'phone.saveCallDebug',
            'phone.saveCallLog'
        ]);
        expect(invokeApi.mock.calls[0][1]).toEqual({
            user_initiative: true,
            peer: {_: 'inputPhoneCall', id: '17', access_hash: '29'},
            rating: 5,
            comment: 'clear'
        });
        expect(invokeApi.mock.calls[1][1].debug).toEqual({
            _: 'dataJSON',
            data: '{"ice":"connected"}'
        });
        expect(manager.apiUpdatesManager.processUpdateMessage).toHaveBeenCalledOnce();
    });

    it('clears call history page-by-page and projects local deletes', async() => {
        const {manager, invokeApi} = createManager({
            'messages.deletePhoneCallHistory': vi.fn()
                .mockResolvedValueOnce({pts: 3, pts_count: 1, offset: 1, messages: [10]})
                .mockResolvedValueOnce({pts: 4, pts_count: 1, offset: 0, messages: [9]})
        });

        await expect(manager.deletePhoneCallHistory(true)).resolves.toMatchObject({messages: [10, 9]});
        expect(invokeApi).toHaveBeenNthCalledWith(1, 'messages.deletePhoneCallHistory', {revoke: true});
        expect(invokeApi).toHaveBeenNthCalledWith(2, 'messages.deletePhoneCallHistory', {revoke: true});
        expect(manager.apiUpdatesManager.processLocalUpdate).toHaveBeenCalledWith({
            _: 'updateDeleteMessages',
            messages: [10],
            pts: 3,
            pts_count: 1
        });
    });
});
