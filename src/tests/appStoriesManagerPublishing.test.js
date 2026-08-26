import {describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import AppStoriesManager from '@appManagers/appStoriesManager';

function makeManager(response = {_: 'updates', updates: []}) {
    const calls = [];
    const invokeApiSingleProcess = vi.fn(({method, params, processResult}) => {
        calls.push({method, params});
        return Promise.resolve(processResult ? processResult(response) : response);
    });
    const getInputPeerById = vi.fn((peerId) => ({_: 'inputPeer', peerId}));
    const processUpdateMessage = vi.fn();
    const dispatchEvent = vi.fn();
    const manager = new AppStoriesManager();
    Object.assign(manager, {
        apiManager: {invokeApiSingleProcess},
        apiUpdatesManager: {processUpdateMessage},
        appMessagesManager: {saveMessage: vi.fn((message) => message), uploadMediaFile: vi.fn()},
        appPeersManager: {
            peerId: (10).toPeerId(false),
            getInputPeerById,
            getPeerId: vi.fn((peer) => peer.id.toPeerId(peer._ === 'channel')),
            saveApiPeers: vi.fn()
        },
        rootScope: {dispatchEvent}
    });
    manager.clear();
    return {manager, calls, dispatchEvent, getInputPeerById, invokeApiSingleProcess, processUpdateMessage};
}

describe('AppStoriesManager publishing and destination APIs', () => {
    it('caches server-authoritative story destinations and invalidates them', async() => {
        const result = {
            _: 'messages.chats',
            chats: [
                {_: 'channel', id: 20, pFlags: {broadcast: true}},
                {_: 'chat', id: 30, pFlags: {}}
            ]
        };
        const {manager, invokeApiSingleProcess} = makeManager(result);

        const first = await manager.getChatsToSend();
        const second = await manager.getChatsToSend();
        expect(first.map((peerId) => String(peerId))).toEqual(['-20']);
        expect(second).toEqual(first);
        invokeApiSingleProcess.mockImplementation(({method, processResult}) => Promise.resolve(processResult(method === 'stories.canSendStory' ? {
            _: 'stories.canSendStoryCount',
            count_remains: 2
        } : result)));
        await expect(manager.canSendStory((-20).toPeerId(true))).resolves.toBe(true);
        expect(invokeApiSingleProcess).toHaveBeenCalledTimes(2);

        manager.invalidateChatsToSend();
        await manager.getChatsToSend();
        expect(invokeApiSingleProcess).toHaveBeenCalledTimes(3);
    });

    it('refreshes read cursors, max IDs, and public story search through the manager', async() => {
        const updates = {_: 'updates', updates: []};
        const {manager, calls, processUpdateMessage, invokeApiSingleProcess} = makeManager(updates);
        await manager.refreshReadStories();
        expect(calls[0]).toEqual({
            method: 'stories.getAllReadPeerStories',
            params: {}
        });
        expect(processUpdateMessage).toHaveBeenCalledWith(updates);

        invokeApiSingleProcess.mockImplementation(({method, params, processResult}) => {
            calls.push({method, params});
            return Promise.resolve(processResult(method === 'stories.getPeerMaxIDs' ? [
            {_: 'recentStory', max_id: 21, pFlags: {live: true}},
            {_: 'recentStory', max_id: 0, pFlags: {}}
            ] : {
                _: 'stories.foundStories',
                count: 1,
                stories: [{_: 'foundStory', peer: {_: 'peerUser', user_id: 10}, story: {_: 'storyItem', id: 7}}],
                next_offset: 'next',
                chats: [],
                users: []
            }));
        });
        const peers = [(10).toPeerId(false), (-20).toPeerId(true)];
        await expect(manager.getPeerMaxStoryIds(peers)).resolves.toEqual([
            {peerId: peers[0], maxId: 21, live: true},
            {peerId: peers[1], maxId: 0, live: false}
        ]);
        expect(calls[1]).toEqual({
            method: 'stories.getPeerMaxIDs',
            params: {id: peers.map((peerId) => ({_: 'inputPeer', peerId}))}
        });

        const searchResult = {
            _: 'stories.foundStories',
            count: 1,
            stories: [{_: 'foundStory', peer: {_: 'peerUser', user_id: 10}, story: {_: 'storyItem', id: 7}}],
            next_offset: 'next',
            chats: [],
            users: []
        };
        await expect(manager.searchPosts({hashtag: '#travel', peerId: peers[0], offset: 'old', limit: 10})).resolves.toEqual({
            count: 1,
            stories: searchResult.stories,
            nextOffset: 'next'
        });
        expect(calls[2]).toEqual({
            method: 'stories.searchPosts',
            params: {
                flags: 5,
                hashtag: 'travel',
                area: undefined,
                peer: {_: 'inputPeer', peerId: peers[0]},
                offset: 'old',
                limit: 10
            }
        });
    });

    it('uploads editor output through the message media uploader and sends a story', async() => {
        const updates = {_: 'updates', updates: []};
        const {manager, calls, processUpdateMessage} = makeManager(updates);
        manager.apiManager.invokeApiSingleProcess.mockImplementation(({method, params, processResult}) => {
            calls.push({method, params});
            return Promise.resolve(processResult(method === 'stories.canSendStory' ? {
                _: 'stories.canSendStoryCount',
                count_remains: 1
            } : updates));
        });
        const media = {_: 'inputMediaUploadedPhoto'};
        manager.appMessagesManager.uploadMediaFile.mockResolvedValue(media);

        await manager.sendStory({
            peerId: (10).toPeerId(false),
            file: new Blob(['photo'], {type: 'image/jpeg'}),
            privacyRules: [{_: 'inputPrivacyValueAllowAll'}],
            caption: 'hello',
            pinned: true,
            noForwards: true,
            period: 86400,
            randomId: 'story-random',
            albums: [4]
        });

        expect(manager.appMessagesManager.uploadMediaFile).toHaveBeenCalledWith(expect.objectContaining({
            attachType: 'photo',
            fileType: 'image/jpeg'
        }));
        expect(calls[1]).toEqual({
            method: 'stories.sendStory',
            params: expect.objectContaining({
                peer: expect.objectContaining({peerId: (10).toPeerId(false)}),
                media,
                caption: 'hello',
                noforwards: true,
                pinned: true,
                period: 86400,
                random_id: 'story-random',
                albums: [4]
            })
        });
        expect(processUpdateMessage).toHaveBeenCalledWith(updates);
    });

    it('derives required video document attributes before upload', async() => {
        const {manager} = makeManager();
        const makeDocumentAndMetaForSendingFile = vi.fn(() => ({
            actionName: 'sendMessageUploadVideoAction',
            apiFileName: 'video.mp4',
            attributes: [{_: 'documentAttributeVideo'}],
            fileType: 'video/mp4'
        }));
        manager.appMessagesManager.makeDocumentAndMetaForSendingFile = makeDocumentAndMetaForSendingFile;
        manager.appMessagesManager.uploadMediaFile.mockResolvedValue({_: 'inputMediaUploadedDocument'});

        await manager.uploadStoryMedia({
            attachType: 'video',
            duration: 3,
            file: new Blob(['video'], {type: 'video/mp4'}),
            height: 20,
            peerId: (10).toPeerId(false),
            width: 10
        });
        expect(makeDocumentAndMetaForSendingFile).toHaveBeenCalledWith(expect.objectContaining({isMedia: true, width: 10, height: 20}));
        expect(manager.appMessagesManager.uploadMediaFile).toHaveBeenCalledWith(expect.objectContaining({
            actionName: 'sendMessageUploadVideoAction',
            apiFileName: 'video.mp4',
            attributes: [{_: 'documentAttributeVideo'}]
        }));
    });

    it('edits privacy/media fields and exposes links, reactions, and album order', async() => {
        const {manager, calls, dispatchEvent} = makeManager({_: 'updates', updates: []});
        await manager.editStory({peerId: (10).toPeerId(false), id: 7, caption: '', privacyRules: []});
        expect(calls[0]).toEqual({
            method: 'stories.editStory',
            params: expect.objectContaining({id: 7, caption: '', privacy_rules: []})
        });

        const reactionsResult = {_: 'stories.storyReactionsList', count: 1, reactions: [{_: 'storyReaction'}], next_offset: 'next'};
        manager.apiManager.invokeApiSingleProcess.mockImplementationOnce(({processResult}) => Promise.resolve(processResult(reactionsResult)));
        await expect(manager.getStoryReactionsList((10).toPeerId(false), 7, 20)).resolves.toEqual({
            count: 1,
            reactions: reactionsResult.reactions,
            nextOffset: 'next'
        });

        manager.apiManager.invokeApiSingleProcess.mockImplementationOnce(({processResult}) => Promise.resolve(processResult({link: 'https://t.me/story'})));
        await expect(manager.exportStoryLink((10).toPeerId(false), 7)).resolves.toBe('https://t.me/story');

        manager.apiManager.invokeApiSingleProcess.mockImplementationOnce(({processResult}) => Promise.resolve(processResult(true)));
        await manager.reorderAlbums((10).toPeerId(false), [4, 2]);
        expect(dispatchEvent).toHaveBeenCalledWith('story_albums_reordered', {
            peerId: (10).toPeerId(false),
            order: [4, 2]
        });
    });

    it('passes reactions-first view-list flags and updates the requested peer cache', async() => {
        const {manager, calls} = makeManager({
            _: 'stories.storyViewsList',
            count: 1,
            views: [{_: 'storyView', user_id: 20, date: 1}],
            next_offset: undefined
        });
        const result = await manager.getStoryViewsList((10).toPeerId(false), 7, 50);
        expect(result.views).toHaveLength(1);
        expect(calls[0]).toEqual({
            method: 'stories.getStoryViewsList',
            params: expect.objectContaining({
                reactions_first: true,
                forwards_first: false,
                limit: 50
            })
        });
    });

    it('starts live stories and toggles the global stories archive through the manager', async() => {
        const updates = {_: 'updates', updates: []};
        const {manager, calls, dispatchEvent, processUpdateMessage} = makeManager(updates);
        await manager.toggleAllStoriesHidden(true);
        expect(calls[0]).toEqual({
            method: 'stories.toggleAllStoriesHidden',
            params: {hidden: true}
        });
        expect(dispatchEvent).toHaveBeenCalledWith('stories_all_hidden', {hidden: true});

        await manager.startLive({
            peerId: (20).toPeerId(true),
            caption: 'live now',
            entities: [{_: 'messageEntityBold', offset: 0, length: 4}],
            privacyRules: [{_: 'inputPrivacyValueAllowAll'}],
            pinned: true,
            noForwards: true,
            rtmpStream: true,
            messagesEnabled: false,
            sendPaidMessagesStars: '25',
            randomId: 'live-random'
        });
        expect(calls[1]).toEqual({
            method: 'stories.startLive',
            params: {
                pinned: true,
                noforwards: true,
                rtmp_stream: true,
                peer: {_: 'inputPeer', peerId: (20).toPeerId(true)},
                caption: 'live now',
                entities: [{_: 'messageEntityBold', offset: 0, length: 4}],
                privacy_rules: [{_: 'inputPrivacyValueAllowAll'}],
                random_id: 'live-random',
                messages_enabled: false,
                send_paid_messages_stars: '25'
            }
        });
        expect(processUpdateMessage).toHaveBeenCalledWith(updates);
    });
});
