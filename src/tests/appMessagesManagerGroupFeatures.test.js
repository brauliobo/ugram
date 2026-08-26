import {AppMessagesManager} from '@appManagers/appMessagesManager';
import '@helpers/peerIdPolyfill';

const channelId = (100).toPeerId(true);
const participantPeerId = (200).toPeerId(false);

function createManager() {
    const manager = new AppMessagesManager();
    const apiUpdatesManager = {
        processLocalUpdate: vi.fn(),
        processUpdateMessage: vi.fn()
    };
    const responses = [];
    const invokeApiSingleProcess = vi.fn(({processResult}) => {
        const result = responses.shift();
        return Promise.resolve(processResult(result));
    });
    Object.assign(manager, {
        apiManager: {invokeApiSingleProcess},
        apiUpdatesManager,
        appChatsManager: {
            getChannelInput: (id) => ({_: 'inputChannel', channel_id: id, access_hash: 'channel-hash'})
        },
        appPeersManager: {
            getInputPeerById: (peerId) => peerId.isUser() ?
                {_: 'inputPeerUser', user_id: peerId.toUserId(), access_hash: 'user-hash'} :
                {_: 'inputPeerChannel', channel_id: peerId.toChatId(), access_hash: 'channel-hash'},
            getPeerId: (peer) => peer,
            isBotforum: () => false,
            isForum: () => false,
            isSavedDialog: () => false
        },
        getHistoryMessagesStorage: () => new Map([
            [1, {fromId: participantPeerId, date: 1}],
            [2, {fromId: (300).toPeerId(false), date: 1}]
        ]),
        isEphemeralMessage: () => false
    });
    return {manager, apiUpdatesManager, invokeApiSingleProcess, responses};
}

describe('AppMessagesManager group and channel features', () => {
    it('preserves the participant when deleteParticipantHistory paginates', async() => {
        const {manager, invokeApiSingleProcess, responses} = createManager();
        responses.push(
            {_: 'messages.affectedHistory', pts: 1, pts_count: 1, offset: 50},
            {_: 'messages.affectedHistory', pts: 2, pts_count: 1, offset: 0}
        );

        await manager.doFlushHistory({peerId: channelId, participantPeerId});

        expect(invokeApiSingleProcess).toHaveBeenCalledTimes(2);
        expect(invokeApiSingleProcess.mock.calls.map(([request]) => request.method)).toEqual([
            'channels.deleteParticipantHistory',
            'channels.deleteParticipantHistory'
        ]);
        expect(invokeApiSingleProcess.mock.calls.map(([request]) => request.params.participant)).toEqual([
            {_: 'inputPeerUser', user_id: 200, access_hash: 'user-hash'},
            {_: 'inputPeerUser', user_id: 200, access_hash: 'user-hash'}
        ]);
    });

    it('reorders forum topics and processes returned updates', async() => {
        const {manager, apiUpdatesManager} = createManager();
        const updates = {_: 'updates', updates: []};
        manager.apiManager.invokeApi = vi.fn().mockResolvedValue(updates);

        await manager.reorderPinnedForumTopics(channelId, [31, 32], true);

        expect(manager.apiManager.invokeApi).toHaveBeenCalledWith('messages.reorderPinnedForumTopics', {
            flags: 1,
            force: true,
            peer: {_: 'inputPeerChannel', channel_id: 100, access_hash: 'channel-hash'},
            order: [31, 32]
        });
        expect(apiUpdatesManager.processUpdateMessage).toHaveBeenCalledWith(updates);
    });

    it('caches and processes the author returned for a monoforum message', async() => {
        const {manager} = createManager();
        const author = {_: 'user', id: 400, pFlags: {}};
        const saveApiUsers = vi.fn();
        manager.appUsersManager = {saveApiUsers};
        manager.apiManager.invokeApiSingleProcess = vi.fn(({processResult}) => Promise.resolve(processResult(author)));

        const first = await manager.getMessageAuthor(channelId, 77);
        const second = await manager.getMessageAuthor(channelId, 77);

        expect(first).toBe(author);
        expect(second).toBe(author);
        expect(manager.apiManager.invokeApiSingleProcess).toHaveBeenCalledOnce();
        expect(saveApiUsers).toHaveBeenCalledWith([author]);
    });
});
