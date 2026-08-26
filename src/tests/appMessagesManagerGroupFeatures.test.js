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
    const invokeApiSingle = vi.fn();
    const invokeApiSingleProcess = vi.fn(({processResult}) => {
        const result = responses.shift();
        return Promise.resolve(processResult(result));
    });
    Object.assign(manager, {
        apiManager: {invokeApiSingle, invokeApiSingleProcess},
        apiUpdatesManager,
        appChatsManager: {
            getChannelInput: (id) => ({_: 'inputChannel', channel_id: id, access_hash: 'channel-hash'})
        },
        appPeersManager: {
            getInputPeerById: (peerId) => peerId.isUser() ?
                {_: 'inputPeerUser', user_id: peerId.toUserId(), access_hash: 'user-hash'} :
                {_: 'inputPeerChannel', channel_id: peerId.toChatId(), access_hash: 'channel-hash'},
            getPeerId: (peer) => peer,
            isChannel: () => true,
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
    return {manager, apiUpdatesManager, invokeApiSingle, invokeApiSingleProcess, responses};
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

    it('wraps static and venue locations in the media send pipeline', async() => {
        const {manager} = createManager();
        manager.sendOther = vi.fn().mockResolvedValue(true);

        await manager.sendLocation({peerId: channelId, latitude: 8.05, longitude: -34.9, accuracyRadius: 12});
        await manager.sendVenue({
            peerId: channelId,
            latitude: 8.05,
            longitude: -34.9,
            title: 'Recife',
            address: 'Marco Zero',
            provider: 'openstreetmap',
            venueId: 'venue-1',
            venueType: 'landmark'
        });

        expect(manager.sendOther).toHaveBeenNthCalledWith(1, expect.objectContaining({
            peerId: channelId,
            geoPoint: {_: 'geoPoint', lat: 8.05, long: -34.9, accuracy_radius: 12},
            inputMedia: {
                _: 'inputMediaGeoPoint',
                geo_point: {_: 'inputGeoPoint', lat: 8.05, long: -34.9, accuracy_radius: 12}
            }
        }));
        expect(manager.sendOther).toHaveBeenNthCalledWith(2, expect.objectContaining({
            inputMedia: expect.objectContaining({
                _: 'inputMediaVenue',
                title: 'Recife',
                address: 'Marco Zero',
                provider: 'openstreetmap',
                venue_id: 'venue-1',
                venue_type: 'landmark'
            })
        }));
    });

    it('starts, updates, and stops live locations with the correct media flags', async() => {
        const {manager} = createManager();
        manager.sendOther = vi.fn().mockResolvedValue(true);
        manager.editMessage = vi.fn().mockResolvedValue(true);

        await manager.sendLiveLocation({peerId: channelId, latitude: 8, longitude: -34, period: 600, heading: 90});
        expect(manager.sendOther).toHaveBeenCalledWith(expect.objectContaining({
            inputMedia: expect.objectContaining({
                _: 'inputMediaGeoLive',
                pFlags: {heading: true, period: true},
                period: 600,
                heading: 90
            })
        }));

        const message = {
            message: '',
            media: {
                _: 'messageMediaGeoLive',
                geo: {_: 'geoPoint', lat: 8, long: -34, accuracy_radius: 10},
                period: 600
            }
        };
        await manager.updateLiveLocation({message, latitude: 8.1, longitude: -34.1, heading: 180});
        expect(manager.editMessage).toHaveBeenCalledWith(message, '', {
            newMedia: expect.objectContaining({
                _: 'inputMediaGeoLive',
                geo_point: {_: 'inputGeoPoint', lat: 8.1, long: -34.1, accuracy_radius: 10},
                period: 600,
                heading: 180
            })
        });
        await manager.stopLiveLocation(message);
        expect(manager.editMessage).toHaveBeenLastCalledWith(message, '', {
            newMedia: expect.objectContaining({
                _: 'inputMediaGeoLive',
                pFlags: {stopped: true, period: true},
                stopped: true
            })
        });
    });

    it('loads recent locations and canonical channel links through manager wrappers', async() => {
        const {manager, invokeApiSingle, invokeApiSingleProcess, responses} = createManager();
        const locations = {_: 'messages.messages', messages: [], chats: [], users: []};
        manager.saveApiResult = vi.fn();
        responses.push(locations);
        await expect(manager.getRecentLocations({peerId: channelId, limit: 20, hash: '7'})).resolves.toBe(locations);
        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'messages.getRecentLocations',
            params: {
                peer: {_: 'inputPeerChannel', channel_id: 100, access_hash: 'channel-hash'},
                limit: 20,
                hash: '7'
            }
        }));
        expect(manager.saveApiResult).toHaveBeenCalledWith(locations);

        invokeApiSingle.mockResolvedValue({_: 'exportedMessageLink', link: 'https://t.me/c/100/22'});
        await expect(manager.exportMessageLink({peerId: channelId, mid: 22, isThread: true})).resolves.toBe('https://t.me/c/100/22');
        expect(invokeApiSingle).toHaveBeenCalledWith('channels.exportMessageLink', {
            flags: 3,
            grouped: true,
            thread: true,
            channel: {_: 'inputChannel', channel_id: 100, access_hash: 'channel-hash'},
            id: 22
        });
    });
});
