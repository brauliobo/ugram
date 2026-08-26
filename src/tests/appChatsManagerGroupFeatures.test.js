import {AppChatsManager} from '@appManagers/appChatsManager';
import '@helpers/peerIdPolyfill';

const groupId = 10;
const ownerId = (20).toPeerId(false);
const memberId = (30).toPeerId(false);

function createManager(chat = {
    _: 'chat',
    id: groupId,
    pFlags: {creator: true}
}) {
    const manager = new AppChatsManager();
    const invokeApi = vi.fn();
    const invokeApiSingleProcess = vi.fn();
    const saveApiUsers = vi.fn();
    const getUserInput = vi.fn((userId) => ({_: 'inputUser', user_id: userId, access_hash: 'user-hash'}));
    const saveApiChats = vi.fn();
    const processUpdateMessage = vi.fn();
    const dispatchEvent = vi.fn();
    const fullChat = {
        _: 'chatFull',
        id: groupId,
        participants: {
            _: 'chatParticipants',
            participants: [{_: 'chatParticipant', user_id: memberId.toUserId(), rank: 'old'}]
        }
    };
    Object.assign(manager, {
        chats: {[chat.id]: chat},
        apiManager: {invokeApi, invokeApiSingleProcess},
        apiUpdatesManager: {processUpdateMessage},
        appProfileManager: {
            modifyCachedFullChat: vi.fn((id, callback) => callback(fullChat))
        },
        appUsersManager: {getUserInput, saveApiUsers},
        appPeersManager: {
            getInputPeerById: vi.fn((peerId) => peerId.isUser() ?
                {_: 'inputPeerUser', user_id: peerId.toUserId(), access_hash: 'user-hash'} :
                {_: 'inputPeerChat', chat_id: peerId.toChatId()})
        },
        rootScope: {dispatchEvent}
    });
    manager.onChatUpdated = vi.fn();
    manager.onChatUpdatedForce = vi.fn();
    manager.saveApiChats = saveApiChats;
    return {manager, invokeApi, invokeApiSingleProcess, getUserInput, saveApiUsers, saveApiChats, processUpdateMessage, dispatchEvent, fullChat, onChatUpdatedForce: manager.onChatUpdatedForce};
}

describe('AppChatsManager group and channel features', () => {
    it('loads legacy chats in deduplicated manager-sized pages', async() => {
        const {manager, invokeApiSingleProcess, saveApiChats} = createManager();
        const chats = [{_: 'chat', id: 1, pFlags: {}}];
        invokeApiSingleProcess.mockImplementation(({processResult}) => Promise.resolve(processResult({
            _: 'messages.chats',
            chats
        })));

        const result = await manager.getChatsByIds([1, 1, 2], {chunkSize: 1});

        expect(invokeApiSingleProcess).toHaveBeenCalledTimes(2);
        expect(invokeApiSingleProcess).toHaveBeenNthCalledWith(1, expect.objectContaining({
            method: 'messages.getChats',
            params: {id: ['1']}
        }));
        expect(invokeApiSingleProcess).toHaveBeenNthCalledWith(2, expect.objectContaining({
            method: 'messages.getChats',
            params: {id: ['2']}
        }));
        expect(saveApiChats).toHaveBeenCalledTimes(2);
        expect(result.chats).toHaveLength(2);
    });

    it('hides all pending join requests with approved and invite-link flags', async() => {
        const {manager, invokeApi} = createManager();
        const updates = {_: 'updates', updates: []};
        invokeApi.mockResolvedValue(updates);

        await manager.hideAllChatJoinRequests(groupId, {approved: true, link: 'join-link'});

        expect(invokeApi).toHaveBeenCalledWith('messages.hideAllChatJoinRequests', {
            flags: 3,
            approved: true,
            peer: {_: 'inputPeerChat', chat_id: groupId},
            link: 'join-link'
        });
        expect(manager.onChatUpdated).toHaveBeenCalledWith(groupId, updates, true);
    });

    it('preflights future ownership and transfers a creator with an SRP password', async() => {
        const {manager, invokeApi, invokeApiSingleProcess, getUserInput, saveApiUsers} = createManager();
        const futureOwner = {_: 'user', id: 30, pFlags: {}};
        const updates = {_: 'updates', updates: []};
        invokeApiSingleProcess.mockImplementation(({processResult}) => Promise.resolve(processResult(futureOwner)));
        invokeApi.mockResolvedValue(updates);

        await expect(manager.getFutureChatCreatorAfterLeave(groupId)).resolves.toBe(futureOwner);
        await expect(manager.editChatCreator(groupId, memberId, {_: 'inputCheckPasswordSRP'})).resolves.toBe(updates);

        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'messages.getFutureChatCreatorAfterLeave',
            params: {peer: {_: 'inputPeerChat', chat_id: groupId}}
        }));
        expect(invokeApi).toHaveBeenCalledWith('messages.editChatCreator', {
            peer: {_: 'inputPeerChat', chat_id: groupId},
            user_id: {_: 'inputUser', user_id: 30, access_hash: 'user-hash'},
            password: {_: 'inputCheckPasswordSRP'}
        });
        expect(getUserInput).toHaveBeenCalledWith(30);
        expect(saveApiUsers).toHaveBeenCalledWith([futureOwner]);
        expect(manager.onChatUpdated).toHaveBeenCalledWith(groupId, updates);
    });

    it('rejects ownership changes unless the cached peer is still owned by the user', async() => {
        const {manager, invokeApi, invokeApiSingleProcess} = createManager({
            _: 'chat',
            id: groupId,
            pFlags: {}
        });

        await expect(manager.getFutureChatCreatorAfterLeave(groupId)).rejects.toMatchObject({type: 'CHAT_CREATOR_REQUIRED'});
        await expect(manager.editChatCreator(groupId, ownerId, {})).rejects.toMatchObject({type: 'CHAT_CREATOR_REQUIRED'});
        expect(invokeApi).not.toHaveBeenCalled();
        expect(invokeApiSingleProcess).not.toHaveBeenCalled();
    });

    it('edits a member tag independently from admin rank and updates the participant cache', async() => {
        const {manager, invokeApi, onChatUpdatedForce, dispatchEvent, fullChat} = createManager();
        const participant = {_: 'chatParticipant', user_id: memberId.toUserId(), rank: 'old'};
        const updates = {_: 'updates', updates: []};
        manager.apiManager.invokeApi.mockResolvedValue(updates);

        await manager.editParticipantRank(groupId, participant, '  Moderator  ');

        expect(manager.apiManager.invokeApi).toHaveBeenCalledWith('messages.editChatParticipantRank', {
            peer: {_: 'inputPeerChat', chat_id: groupId},
            participant: {_: 'inputPeerUser', user_id: 30, access_hash: 'user-hash'},
            rank: 'Moderator'
        });
        expect(fullChat.participants.participants[0].rank).toBe('Moderator');
        expect(onChatUpdatedForce).toHaveBeenCalledWith(groupId, updates);
        expect(dispatchEvent).toHaveBeenCalledWith('chat_participant_rank', {
            chatId: groupId,
            peerId: memberId,
            rank: 'Moderator'
        });
    });

    it('updates the channel participant cache when a member tag changes', async() => {
        const channel = {
            _: 'channel',
            id: 40,
            access_hash: 'channel-hash',
            pFlags: {}
        };
        const {manager, fullChat} = createManager(channel);
        fullChat.participants = {
            _: 'channels.channelParticipants',
            participants: [{_: 'channelParticipant', user_id: memberId.toUserId(), rank: 'old'}]
        };
        manager.apiManager.invokeApi.mockResolvedValue({_: 'updates', updates: []});

        await manager.editParticipantRank(40, memberId, 'Reviewer');

        expect(fullChat.participants.participants[0].rank).toBe('Reviewer');
    });

    it('edits and clears channel location through the channel manager', async() => {
        const channel = {
            _: 'channel',
            id: 40,
            access_hash: 'channel-hash',
            pFlags: {}
        };
        const {manager, invokeApi} = createManager(channel);
        invokeApi.mockResolvedValue(true);

        await manager.editLocation(40, {latitude: 1.5, longitude: 2.5, address: '  Recife  '});
        expect(invokeApi).toHaveBeenCalledWith('channels.editLocation', {
            channel: {_: 'inputChannel', channel_id: 40, access_hash: 'channel-hash'},
            geo_point: {_: 'inputGeoPoint', lat: 1.5, long: 2.5},
            address: 'Recife'
        });

        invokeApi.mockClear();
        await manager.editLocation(40, undefined);
        expect(invokeApi).toHaveBeenCalledWith('channels.editLocation', {
            channel: {_: 'inputChannel', channel_id: 40, access_hash: 'channel-hash'},
            geo_point: {_: 'inputGeoPointEmpty'},
            address: ''
        });
    });

    it('updates channel appearance and status while processing updates', async() => {
        const channel = {
            _: 'channel',
            id: 40,
            access_hash: 'channel-hash',
            pFlags: {}
        };
        const {manager, invokeApi, onChatUpdatedForce} = createManager(channel);
        const updates = {_: 'updates', updates: []};
        invokeApi.mockResolvedValue(updates);

        await manager.updateColor(40, {color: 3, backgroundEmojiId: 99});
        await manager.updateEmojiStatus(40, {_: 'emojiStatus', document_id: 99});

        expect(invokeApi).toHaveBeenNthCalledWith(1, 'channels.updateColor', {
            flags: 5,
            for_profile: undefined,
            channel: {_: 'inputChannel', channel_id: 40, access_hash: 'channel-hash'},
            color: 3,
            background_emoji_id: 99
        });
        expect(invokeApi).toHaveBeenNthCalledWith(2, 'channels.updateEmojiStatus', {
            channel: {_: 'inputChannel', channel_id: 40, access_hash: 'channel-hash'},
            emoji_status: {_: 'emojiStatus', document_id: 99}
        });
        expect(onChatUpdatedForce).toHaveBeenNthCalledWith(1, 40, updates);
        expect(onChatUpdatedForce).toHaveBeenNthCalledWith(2, 40, updates);
    });

    it('reports a channel anti-spam false positive with the original message ID', async() => {
        const channel = {
            _: 'channel',
            id: 40,
            access_hash: 'channel-hash',
            pFlags: {}
        };
        const {manager, invokeApi} = createManager(channel);
        invokeApi.mockResolvedValue(true);

        await manager.reportAntiSpamFalsePositive(40, 77);
        expect(invokeApi).toHaveBeenCalledWith('channels.reportAntiSpamFalsePositive', {
            channel: {_: 'inputChannel', channel_id: 40, access_hash: 'channel-hash'},
            msg_id: 77
        });
    });

    it('loads and caches channels left by the account', async() => {
        const {manager, invokeApiSingleProcess, saveApiChats} = createManager();
        const chats = [{_: 'channel', id: 41, pFlags: {left: true}}];
        invokeApiSingleProcess.mockImplementation(({processResult}) => Promise.resolve(processResult({
            _: 'messages.chats',
            chats
        })));

        await expect(manager.getLeftChannels(40)).resolves.toEqual({
            _: 'messages.chats',
            chats
        });
        expect(invokeApiSingleProcess).toHaveBeenCalledWith({
            method: 'channels.getLeftChannels',
            params: {offset: 40},
            processResult: expect.any(Function)
        });
        expect(saveApiChats).toHaveBeenCalledWith(chats);
    });
});
