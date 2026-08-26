import {describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import {AppGroupCallsManager} from '@appManagers/appGroupCallsManager';

function makeManager(apiResponses = {}) {
    const calls = new Map([['42', {
        _: 'groupCall',
        id: '42',
        access_hash: '99',
        pFlags: {}
    }]]);
    const manager = new AppGroupCallsManager();
    const invokeApi = vi.fn(async(method, params) => {
        const response = apiResponses[method];
        return typeof response === 'function' ? response(params) : (response || {
            _: 'updates',
            updates: [],
            users: [],
            chats: [],
            date: 0,
            seq: 0
        });
    });
    const invokeApiSingle = vi.fn(async(method, params) => {
        const response = apiResponses[method];
        return typeof response === 'function' ? response(params) : response;
    });
    const invokeApiSingleProcess = vi.fn(async(options) => options.processResult(apiResponses[options.method]));
    Object.assign(manager, {
        groupCalls: calls,
        nextOffsets: new Map(),
        participants: new Map(),
        joinAsCache: new Map(),
        joinAsRequests: new Map(),
        groupCallStars: new Map(),
        groupCallMessages: new Map(),
        apiManager: {invokeApi, invokeApiSingle, invokeApiSingleProcess},
        apiUpdatesManager: {processUpdateMessage: vi.fn()},
        appPeersManager: {
            peerId: 7..toPeerId(false),
            saveApiPeers: vi.fn(),
            getInputPeerSelf: () => ({_: 'inputPeerSelf'}),
            getInputPeerById: (id) => ({_: 'inputPeer', id: String(id)}),
            getOutputPeer: (id) => ({_: 'peerUser', user_id: String(id)})
        },
        appUsersManager: {
            getUserInput: (id) => ({_: 'inputUser', user_id: String(id)})
        },
        appProfileManager: {
            getCachedFullChat: () => undefined,
            modifyCachedFullChat: vi.fn()
        },
        rootScope: {dispatchEvent: vi.fn()},
        log: {warn: vi.fn()}
    });
    return {manager, invokeApi, invokeApiSingle, invokeApiSingleProcess};
}

describe('AppGroupCallsManager group-call API wrappers', () => {
    it('maps phone.checkGroupCall signed Int32 results to UInt32 SSRCs', async() => {
        const {manager, invokeApiSingle} = makeManager({
            'phone.checkGroupCall': [-1, 0x7fffffff]
        });
        const result = await manager.checkGroupCall('42', [0xffffffff, 0x7fffffff, 0xffffffff]);
        expect(result).toEqual([0xffffffff, 0x7fffffff]);
        expect(invokeApiSingle).toHaveBeenCalledWith('phone.checkGroupCall', {
            call: {_: 'inputGroupCall', id: '42', access_hash: '99'},
            sources: [-1, 0x7fffffff]
        }, {noErrorBox: true});
    });

    it('returns an empty seen set on checkGroupCall transport errors', async() => {
        const {manager} = makeManager();
        manager.apiManager.invokeApiSingle.mockRejectedValueOnce(new Error('offline'));
        await expect(manager.checkGroupCall('42', [1])).resolves.toEqual([]);
    });

    it('forwards join-as identity, scheduling, invitations and moderation through managers', async() => {
        const updates = {_: 'updates', updates: [], users: [], chats: [], date: 0, seq: 0};
        const {manager, invokeApi, invokeApiSingle} = makeManager({
            'phone.startScheduledGroupCall': updates,
            'phone.toggleGroupCallStartSubscription': updates,
            'phone.editGroupCallTitle': updates,
            'phone.inviteToGroupCall': updates,
            'phone.deleteGroupCallMessages': updates,
            'phone.deleteGroupCallParticipantMessages': updates,
            'phone.saveDefaultGroupCallJoinAs': true,
            'phone.saveDefaultSendAs': true
        });
        await manager.startScheduledGroupCall('42');
        await manager.toggleGroupCallStartSubscription('42', true);
        await manager.editGroupCallTitle('42', 'Town hall');
        await manager.inviteToGroupCall('42', [11..toPeerId(false), 11..toPeerId(false)]);
        await manager.saveDefaultGroupCallJoinAs(1..toPeerId(true), 11..toPeerId(false));
        await manager.saveDefaultGroupCallSendAs('42', 11..toPeerId(false));
        await manager.deleteGroupCallMessages('42', [3, 3, 4], true);
        await manager.deleteGroupCallParticipantMessages('42', 11..toPeerId(false));
        expect(invokeApi.mock.calls.map(([method]) => method)).toEqual([
            'phone.startScheduledGroupCall',
            'phone.toggleGroupCallStartSubscription',
            'phone.editGroupCallTitle',
            'phone.inviteToGroupCall',
            'phone.deleteGroupCallMessages',
            'phone.deleteGroupCallParticipantMessages'
        ]);
        expect(invokeApiSingle.mock.calls.map(([method]) => method)).toEqual([
            'phone.saveDefaultGroupCallJoinAs',
            'phone.saveDefaultSendAs'
        ]);
        expect(invokeApi.mock.calls[3][1].users).toHaveLength(1);
        expect(invokeApi.mock.calls[4][1].messages).toEqual([3, 4]);
        expect(invokeApi.mock.calls[4][1].report_spam).toBe(true);
    });

    it('sends plain and encrypted chat messages and exposes update-driven deletes', async() => {
        const updates = {_: 'updates', updates: [], users: [], chats: [], date: 0, seq: 0};
        const {manager, invokeApi, invokeApiSingleProcess} = makeManager({
            'phone.sendGroupCallMessage': updates,
            'phone.sendGroupCallEncryptedMessage': true,
            'phone.getGroupCallJoinAs': {
                peers: [{_: 'peerUser', user_id: 11}],
                users: [],
                chats: []
            }
        });
        await manager.sendGroupCallMessage('42', {message: 'hello', randomId: '17'});
        await manager.sendGroupCallEncryptedMessage('42', new Uint8Array([1, 2]));
        expect(invokeApi.mock.calls[0][1].message).toEqual({
            _: 'textWithEntities',
            text: 'hello',
            entities: []
        });
        const raw = await manager.getGroupCallJoinAs(1..toPeerId(true));
        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({method: 'phone.getGroupCallJoinAs'}));
        expect(raw.peerIds).toHaveLength(1);
        manager.saveGroupCallMessage({_: 'inputGroupCall', id: '42'}, {id: 2, date: 2, message: 'two'});
        manager.saveGroupCallMessage({_: 'inputGroupCall', id: '42'}, {id: 1, date: 1, message: 'one'});
        expect(manager.getCachedGroupCallMessages('42').map((message) => message.id)).toEqual([1, 2]);
        manager.deleteCachedGroupCallMessages({_: 'inputGroupCall', id: '42'}, [1]);
        expect(manager.getCachedGroupCallMessages('42').map((message) => message.id)).toEqual([2]);
    });
});
