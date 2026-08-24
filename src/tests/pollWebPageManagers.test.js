var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { AppPollsManager } from '@appManagers/appPollsManager';
import { AppMessagesManager } from '@appManagers/appMessagesManager';
import { AppWebPagesManager } from '@appManagers/appWebPagesManager';
function makeWebPage(id, url = `https://example.com/${id}`) {
    return {
        _: 'webPage',
        pFlags: {},
        id,
        url,
        display_url: url,
        hash: id
    };
}
function makePoll(id, webPageIds) {
    return {
        _: 'poll',
        id,
        pFlags: {},
        question: { _: 'textWithEntities', text: 'Question', entities: [] },
        answers: webPageIds.map((webPageId, index) => ({
            _: 'pollAnswer',
            text: { _: 'textWithEntities', text: `Answer ${index}`, entities: [] },
            option: new Uint8Array([index]),
            media: {
                _: 'messageMediaWebPage',
                pFlags: {},
                webpage: makeWebPage(webPageId)
            }
        })),
        hash: id
    };
}
function makeResults() {
    return { _: 'pollResults', pFlags: {} };
}
function makePollMessage(poll, attachedMedia, isScheduled = false) {
    return {
        _: 'message',
        id: 1,
        peer_id: { _: 'peerUser', user_id: 1 },
        date: 0,
        message: '',
        pFlags: { is_scheduled: isScheduled || undefined },
        media: { _: 'messageMediaPoll', poll, results: makeResults(), attached_media: attachedMedia },
        peerId: 1,
        mid: 1,
        storageKey: isScheduled ? '1_scheduled' : '1_history'
    };
}
function makePollsManager(messages = []) {
    const listeners = new Map();
    const dispatched = [];
    const saveMessageMedia = vi.fn();
    const manager = new AppPollsManager();
    Object.assign(manager, {
        apiUpdatesManager: { addMultipleEventsListeners: () => { } },
        appMessagesManager: {
            saveMessageMedia,
            getMessageByPeer: (peerId, mid) => messages.find((message) => !message.pFlags.is_scheduled && message.peerId === peerId && message.mid === mid),
            getScheduledMessageByPeer: (peerId, mid) => messages.find((message) => message.pFlags.is_scheduled && message.peerId === peerId && message.mid === mid),
            dispatchMessageEditEvent: (message) => dispatched.push({
                event: message.pFlags.ephemeral ? 'ephemeral_history_edit' : 'message_edit',
                payload: { message }
            })
        },
        appWebPagesManager: { getCachedWebPage: () => undefined },
        rootScope: {
            addEventListener: (event, callback) => listeners.set(event, callback),
            dispatchEvent: (event, payload) => dispatched.push({ event, payload })
        },
        log: () => { }
    });
    manager.after();
    return { manager, listeners, dispatched, saveMessageMedia };
}
function makeWebPagesManager(invokeApiSingle) {
    const manager = new AppWebPagesManager();
    Object.assign(manager, {
        apiManager: { invokeApiSingle },
        appPeersManager: { saveApiPeers: () => { } },
        appPhotosManager: { savePhoto: (photo) => photo },
        appDocsManager: { saveDoc: (doc) => doc },
        rootScope: { dispatchEvent: () => { } },
        log: Object.assign(() => { }, { warn: () => { } })
    });
    return manager;
}
describe('AppPollsManager webpage index', () => {
    test('unindexes webpages when the last message for a poll is removed', () => {
        const { manager } = makePollsManager();
        const poll = makePoll(1, [10, 20]);
        const message = makePollMessage(poll);
        manager.savePoll(poll, makeResults(), message);
        manager.savePoll(makePoll(2, [10]), makeResults());
        manager.updatePollToMessage(message, false);
        const pollIdsByWebPageId = manager.pollIdsByWebPageId;
        const webPageIdsByPollId = manager.webPageIdsByPollId;
        expect(pollIdsByWebPageId.get(10)).toEqual(new Set([2]));
        expect(pollIdsByWebPageId.has(20)).toBe(false);
        expect(webPageIdsByPollId.has(1)).toBe(false);
        expect(webPageIdsByPollId.get(2)).toEqual(new Set([10]));
        expect(manager.getPoll(poll.id)).toEqual({ poll: undefined, results: undefined });
    });
    test('unindexes a poll webpage after it resolves to empty', () => {
        const { manager, listeners, dispatched } = makePollsManager();
        const poll = makePoll(1, [10]);
        manager.savePoll(poll, makeResults());
        manager.appWebPagesManager.getCachedWebPage = () => ({
            _: 'webPageEmpty',
            id: 10,
            url: 'https://example.com/10'
        });
        listeners.get('webpage_updated')({ id: 10 });
        const media = poll.answers[0].media;
        expect(media.webpage).toMatchObject({ _: 'webPageEmpty', id: 10, url: 'https://example.com/10' });
        expect(manager.pollIdsByWebPageId.has(10)).toBe(false);
        expect(dispatched).toContainEqual({ event: 'poll_update', payload: { poll, results: manager.results[poll.id] } });
    });
    test('sends webpage media in the poll answer instead of attached_media', () => __awaiter(void 0, void 0, void 0, function* () {
        const { manager } = makePollsManager();
        const invokeApi = vi.fn((_method, _params) => __awaiter(void 0, void 0, void 0, function* () { return ({ _: 'updatesTooLong' }); }));
        Object.assign(manager, {
            apiManager: { invokeApi },
            apiUpdatesManager: {
                processUpdateMessage: vi.fn(),
                processPaidMessageUpdate: vi.fn()
            },
            appMessagesManager: {
                getInputEntities: () => undefined
            },
            appPeersManager: {
                getInputPeerById: () => ({ _: 'inputPeerSelf' }),
                getOutputPeer: () => ({ _: 'peerUser', user_id: 1 })
            },
            appPollsManager: {
                savePoll: (poll, results) => ({ poll, results })
            }
        });
        const link = { type: 'link', url: 'https://example.com' };
        const payload = {
            question: 'Question',
            questionEntities: [],
            description: 'Description',
            descriptionEntities: [],
            descriptionAttachment: link,
            pollOptions: [
                { text: 'One', entities: [], attachment: link },
                { text: 'Two', entities: [] }
            ],
            showWhoVoted: true,
            allowMultipleAnswers: false,
            allowAddingOptions: false,
            allowRevoting: true,
            shuffleOptions: false,
            hasCorrectAnswer: false,
            restrictToSubscribers: true,
            limitByCountry: true,
            countriesIso2: ['US', 'FT'],
            durationLimited: false,
            explanation: '',
            explanationEntities: [],
            explanationAttachment: link,
            hideResults: false
        };
        const uploadingMedia = manager.startUploadingAllPollMedia(1, payload);
        const parsedPayload = manager.parseAllPollMarkdown(payload);
        const { pollWithoutAnswers } = manager.makePollMedia({
            peerId: 1,
            payload,
            parsedPayload,
            uploadingMedia
        });
        yield manager.invokeSendPoll({
            peerId: 1,
            params: {},
            randomId: '1',
            pollWithoutAnswers,
            payload,
            parsedPayload,
            uploadingMedia
        });
        const sentMedia = invokeApi.mock.calls[0][1].media;
        expect(sentMedia.attached_media).toBeUndefined();
        expect(sentMedia.solution_media).toBeUndefined();
        expect(sentMedia.poll.pFlags.subscribers_only).toBe(true);
        expect(sentMedia.poll.countries_iso2).toEqual(['US', 'FT']);
        expect(sentMedia.poll.answers[0].media).toEqual({
            _: 'inputMediaWebPage',
            pFlags: { optional: true },
            url: link.url
        });
        expect(sentMedia.poll.answers[0]._).toBe('inputPollAnswer');
        expect(sentMedia.poll.answers[1].media).toBeUndefined();
        expect(sentMedia.poll.answers[1]).toMatchObject({
            _: 'pollAnswer',
            option: new Uint8Array([49])
        });
    }));
    test('preserves and converts all poll media when stopping a poll', () => __awaiter(void 0, void 0, void 0, function* () {
        const { manager } = makePollsManager();
        const poll = makePoll(1, [10]);
        poll.pFlags.quiz = true;
        poll.chosenIndexes = [0];
        poll.correctIndexes = [0];
        poll.answers.push({
            _: 'pollAnswer',
            flags: 3,
            text: { _: 'textWithEntities', text: 'Plain answer', entities: [] },
            option: new Uint8Array([1]),
            added_by: { _: 'peerUser', user_id: 99 },
            date: 123
        });
        poll.answers.push({
            _: 'pollAnswer',
            text: { _: 'textWithEntities', text: 'Geo answer', entities: [] },
            option: new Uint8Array([2]),
            media: {
                _: 'messageMediaGeo',
                geo: {
                    _: 'geoPoint',
                    lat: 25.2048,
                    long: 55.2708,
                    access_hash: 40,
                    accuracy_radius: 15
                }
            }
        });
        const attachedMedia = {
            _: 'messageMediaPhoto',
            pFlags: {},
            photo: {
                _: 'photo',
                pFlags: {},
                id: 20,
                access_hash: 21,
                file_reference: new Uint8Array([22]),
                date: 0,
                sizes: [],
                dc_id: 1
            }
        };
        const solutionMedia = {
            _: 'messageMediaDocument',
            pFlags: {},
            document: {
                _: 'document',
                pFlags: {},
                id: 30,
                access_hash: 31,
                file_reference: new Uint8Array([32]),
                date: 0,
                dc_id: 1,
                attributes: []
            }
        };
        const message = makePollMessage(poll, attachedMedia);
        const solutionEntity = { _: 'messageEntityBold', offset: 0, length: 8 };
        manager.results[poll.id] = {
            _: 'pollResults',
            pFlags: {},
            solution: 'Solution',
            solution_entities: [solutionEntity],
            solution_media: solutionMedia
        };
        const editMessage = vi.fn((_message, _text, _options) => __awaiter(void 0, void 0, void 0, function* () { return undefined; }));
        Object.assign(manager, {
            appMessagesManager: { editMessage },
            log: Object.assign(() => { }, { error: vi.fn() })
        });
        yield manager.stopPoll(message);
        const newMedia = editMessage.mock.calls[0][2].newMedia;
        expect(newMedia.poll).not.toHaveProperty('chosenIndexes');
        expect(newMedia.poll).not.toHaveProperty('correctIndexes');
        expect(newMedia.poll).toMatchObject({
            hash: 0,
            pFlags: { quiz: true, closed: true }
        });
        expect(newMedia.poll.answers[0]).toEqual({
            _: 'inputPollAnswer',
            text: poll.answers[0].text,
            media: {
                _: 'inputMediaWebPage',
                pFlags: { optional: true },
                url: 'https://example.com/10'
            }
        });
        expect(newMedia.poll.answers[1]).toEqual({
            _: 'pollAnswer',
            text: poll.answers[1].text,
            option: new Uint8Array([1])
        });
        expect(newMedia.poll.answers[2]).toEqual({
            _: 'inputPollAnswer',
            text: poll.answers[2].text,
            media: {
                _: 'inputMediaGeoPoint',
                geo_point: {
                    _: 'inputGeoPoint',
                    lat: 25.2048,
                    long: 55.2708,
                    accuracy_radius: 15
                }
            }
        });
        expect(newMedia.correct_answers).toEqual([0]);
        expect(newMedia.attached_media).toEqual({
            _: 'inputMediaPhoto',
            pFlags: {},
            id: {
                _: 'inputPhoto',
                id: 20,
                access_hash: 21,
                file_reference: new Uint8Array([22])
            }
        });
        expect(newMedia.solution).toBe('Solution');
        expect(newMedia.solution_entities).toEqual([solutionEntity]);
        expect(newMedia.solution_media).toEqual({
            _: 'inputMediaDocument',
            pFlags: {},
            id: {
                _: 'inputDocument',
                id: 30,
                access_hash: 31,
                file_reference: new Uint8Array([32])
            }
        });
    }));
    test('indexes and updates webpage media in answers, solution and description', () => {
        const poll = makePoll(1, [10]);
        const results = makeResults();
        results.solution_media = {
            _: 'messageMediaWebPage',
            pFlags: {},
            webpage: makeWebPage(20)
        };
        const attachedMedia = {
            _: 'messageMediaWebPage',
            pFlags: {},
            webpage: makeWebPage(30)
        };
        const message = makePollMessage(poll, attachedMedia);
        const { manager, listeners, dispatched } = makePollsManager([message]);
        manager.savePoll(poll, results, message);
        const pollIdsByWebPageId = manager.pollIdsByWebPageId;
        expect([...pollIdsByWebPageId.keys()]).toEqual([10, 20, 30]);
        manager.appWebPagesManager.getCachedWebPage = (id) => makeWebPage(id, `https://updated.example/${id}`);
        listeners.get('webpage_updated')({ id: 20 });
        listeners.get('webpage_updated')({ id: 30 });
        expect(results.solution_media.webpage).toMatchObject({ url: 'https://updated.example/20' });
        expect(attachedMedia.webpage).toMatchObject({ url: 'https://updated.example/30' });
        expect(dispatched.filter(({ event }) => event === 'poll_update')).toHaveLength(2);
        expect(dispatched.filter(({ event }) => event === 'message_edit')).toHaveLength(1);
    });
    test('keeps scheduled poll descriptions indexed after a reindex', () => {
        const poll = makePoll(1, []);
        const results = makeResults();
        const attachedMedia = {
            _: 'messageMediaWebPage',
            pFlags: {},
            webpage: makeWebPage(30)
        };
        const message = makePollMessage(poll, attachedMedia, true);
        const { manager, listeners, dispatched } = makePollsManager([message]);
        manager.savePoll(poll, results, message);
        manager.savePoll(poll, results);
        expect(manager.pollToMessages[poll.id]).toEqual(new Set(['1_1_s']));
        expect(manager.pollIdsByWebPageId.get(30)).toEqual(new Set([poll.id]));
        manager.appWebPagesManager.getCachedWebPage = () => makeWebPage(30, 'https://updated.example/30');
        listeners.get('webpage_updated')({ id: 30 });
        expect(attachedMedia.webpage).toMatchObject({ url: 'https://updated.example/30' });
        expect(dispatched.filter(({ event }) => event === 'message_edit')).toHaveLength(1);
    });
    test('uses the ephemeral event namespace for attached webpage updates', () => {
        const poll = makePoll(1, []);
        const attachedMedia = {
            _: 'messageMediaWebPage',
            pFlags: {},
            webpage: makeWebPage(30)
        };
        const message = makePollMessage(poll, attachedMedia);
        message.pFlags.ephemeral = true;
        const { manager, listeners, dispatched } = makePollsManager([message]);
        manager.savePoll(poll, makeResults(), message);
        manager.appWebPagesManager.getCachedWebPage = () => makeWebPage(30, 'https://updated.example/30');
        listeners.get('webpage_updated')({ id: 30 });
        expect(dispatched.filter(({ event }) => event === 'ephemeral_history_edit')).toHaveLength(1);
        expect(dispatched.filter(({ event }) => event === 'message_edit')).toHaveLength(0);
    });
    test('passes empty webpage placeholders through media saving', () => {
        const poll = makePoll(1, []);
        poll.answers = [{
                _: 'pollAnswer',
                text: { _: 'textWithEntities', text: 'Answer', entities: [] },
                option: new Uint8Array([0]),
                media: {
                    _: 'messageMediaWebPage',
                    pFlags: {},
                    webpage: { _: 'webPageEmpty', id: 0, url: 'https://answer.example' }
                }
            }];
        const results = makeResults();
        results.solution_media = {
            _: 'messageMediaWebPage',
            pFlags: {},
            webpage: { _: 'webPageEmpty', id: 0, url: 'https://solution.example' }
        };
        const { manager, saveMessageMedia } = makePollsManager();
        manager.savePoll(poll, results);
        expect(saveMessageMedia).toHaveBeenNthCalledWith(1, poll.answers[0], 'media');
        expect(saveMessageMedia).toHaveBeenNthCalledWith(2, results, 'solution_media');
        expect(poll.answers[0].media).toMatchObject({
            webpage: { _: 'webPageEmpty', url: 'https://answer.example' }
        });
        expect(results.solution_media).toMatchObject({
            webpage: { _: 'webPageEmpty', url: 'https://solution.example' }
        });
    });
    test('preserves an empty webpage placeholder in attached poll media', () => {
        const poll = makePoll(1, []);
        const results = makeResults();
        const attachedMedia = {
            _: 'messageMediaWebPage',
            pFlags: {},
            webpage: { _: 'webPageEmpty', id: 0, url: 'https://description.example' }
        };
        const media = {
            _: 'messageMediaPoll',
            poll,
            results,
            attached_media: attachedMedia
        };
        const manager = new AppMessagesManager();
        Object.assign(manager, {
            appPollsManager: { savePoll: () => ({ poll, results }) }
        });
        manager.saveMessageMedia({ media }, 'media');
        expect(media.attached_media).toBe(attachedMedia);
        expect(attachedMedia.webpage).toMatchObject({
            _: 'webPageEmpty',
            url: 'https://description.example'
        });
    });
});
describe('AppWebPagesManager preview cache', () => {
    const emptyPreview = {
        _: 'messages.webPagePreview',
        media: { _: 'messageMediaEmpty' },
        chats: [],
        users: []
    };
    test('dispatches webpage_updated without pending messages', () => {
        const manager = makeWebPagesManager(() => __awaiter(void 0, void 0, void 0, function* () { return emptyPreview; }));
        const dispatchEvent = vi.fn();
        manager.rootScope.dispatchEvent = dispatchEvent;
        manager.saveWebPage(makeWebPage(10));
        manager.saveWebPage(Object.assign(Object.assign({}, makeWebPage(10)), { hash: 11 }));
        expect(dispatchEvent).toHaveBeenCalledWith('webpage_updated', { id: 10, msgs: [] });
    });
    test('keeps preview-cache webpages bound to the canonical cached object', () => __awaiter(void 0, void 0, void 0, function* () {
        const previewPage = Object.assign(Object.assign({}, makeWebPage(10)), { hash: 2, title: 'Preview' });
        const preview = {
            _: 'messages.webPagePreview',
            media: { _: 'messageMediaWebPage', pFlags: {}, webpage: previewPage },
            chats: [],
            users: []
        };
        const manager = makeWebPagesManager(vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return preview; })));
        const canonicalPage = Object.assign(Object.assign({}, makeWebPage(10)), { hash: 1, title: 'Initial' });
        manager.saveWebPage(canonicalPage);
        const first = yield manager.getWebPagePreview(previewPage.url);
        const updatedPage = Object.assign(Object.assign({}, makeWebPage(10)), { hash: 3, title: 'Updated' });
        manager.saveWebPage(updatedPage);
        const cached = yield manager.getWebPagePreview(previewPage.url);
        expect(first.webpage).toBe(canonicalPage);
        expect(cached.webpage).toBe(canonicalPage);
        expect(cached.webpage.title).toBe('Updated');
    }));
    test('resolves pending webpages to empty and preserves their URL', () => {
        const manager = makeWebPagesManager(() => __awaiter(void 0, void 0, void 0, function* () { return emptyPreview; }));
        const dispatchEvent = vi.fn();
        manager.rootScope.dispatchEvent = dispatchEvent;
        const pending = {
            _: 'webPagePending',
            id: 10,
            date: 1,
            url: 'https://example.com/10'
        };
        const messageKey = manager.getMessageKeyForPendingWebPage(1, 2, true);
        manager.saveWebPage(pending, messageKey);
        const resolved = manager.saveWebPage({ _: 'webPageEmpty', id: 10 });
        expect(resolved).toBe(pending);
        expect(resolved).toMatchObject({ _: 'webPageEmpty', id: 10, url: 'https://example.com/10' });
        expect(dispatchEvent).toHaveBeenCalledWith('webpage_updated', {
            id: 10,
            msgs: [{ peerId: 1, mid: 2, isScheduled: true }]
        });
    });
});
