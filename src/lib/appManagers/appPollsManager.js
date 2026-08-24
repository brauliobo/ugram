var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { AppManager } from '@appManagers/manager';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import assumeType from '@helpers/assumeType';
import compareUint8Arrays from '@helpers/bytes/compareUint8Arrays';
import deferredPromise from '@helpers/cancellablePromise';
import copy from '@helpers/object/copy';
import { randomLong } from '@helpers/random';
import { oneHourInSeconds } from '@lib/constants';
import { LogTypes } from '@lib/logger';
import parseMarkdown from '@lib/richTextProcessor/parseMarkdown';
import { isPollVoteRestrictionActive, parsePollVoteRestrictionError } from '@appManagers/utils/polls/pollVoteRestriction';
import getDocumentInput from './utils/docs/getDocumentInput';
import getMessageThreadId from './utils/messages/getMessageThreadId';
import getPhotoInput from './utils/photos/getPhotoInput';
import makeError from '@helpers/makeError';
export class AppPollsManager extends AppManager {
    constructor() {
        super();
        this.polls = {};
        this.results = {};
        this.pollToMessages = {};
        this.refetchResultsTimeouts = {};
        this.createdPollIds = new Set();
        this.uploadingFileNamesByPollId = new Map();
        this.uploadingCancelCallbacks = new Map();
        this.tempMessageByPollId = new Map();
        this.pollIdsByWebPageId = new Map();
        this.webPageIdsByPollId = new Map();
        this.voteRestrictionsByPollId = new Map();
        this.clear = (init) => {
            if (init)
                return;
            this.polls = {};
            this.results = {};
            this.pollToMessages = {};
            Object.values(this.refetchResultsTimeouts).forEach(({ timerId }) => {
                self.clearTimeout(timerId);
            });
            this.refetchResultsTimeouts = {};
            this.createdPollIds.clear();
            this.pollIdsByWebPageId.clear();
            this.webPageIdsByPollId.clear();
            this.voteRestrictionsByPollId.clear();
        };
        this.name = 'POLLS';
        this.logTypes = LogTypes.Error;
    }
    after() {
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateMessagePoll: (update) => {
                var _a, _b, _c, _d, _e, _f;
                this.log('updateMessagePoll:', update);
                const poll = update.poll || this.polls[update.poll_id];
                if (!poll) {
                    return;
                }
                const results = update.results;
                if (!results)
                    return;
                const prev = this.getPoll(poll.id);
                const wasUnread = (_b = (_a = prev === null || prev === void 0 ? void 0 : prev.results) === null || _a === void 0 ? void 0 : _a.pFlags) === null || _b === void 0 ? void 0 : _b.has_unread_votes;
                this.saveAndDispatchPoll(poll, results);
                // When the server signals that the poll has unread votes, bump the
                // dialog's `unread_poll_votes_count` so the badge appears. This is
                // the poll-vote analogue of the unread-reactions tracking on
                // `updateMessageReactions` in AppMessagesManager.
                if (!((_c = results === null || results === void 0 ? void 0 : results.pFlags) === null || _c === void 0 ? void 0 : _c.min) && ((_d = results.pFlags) === null || _d === void 0 ? void 0 : _d.has_unread_votes) && !wasUnread) {
                    this.bumpUnreadPollVotes(update, true);
                }
                if (!((_e = results === null || results === void 0 ? void 0 : results.pFlags) === null || _e === void 0 ? void 0 : _e.min) && !((_f = results.pFlags) === null || _f === void 0 ? void 0 : _f.has_unread_votes) && wasUnread) {
                    this.bumpUnreadPollVotes(update, false);
                }
            }
        });
        this.rootScope.addEventListener('webpage_updated', ({ id }) => {
            var _a, _b, _c, _d;
            const pollIds = this.pollIdsByWebPageId.get(id);
            if (!pollIds)
                return;
            const webpage = this.appWebPagesManager.getCachedWebPage(id);
            if (!webpage || webpage._ === 'webPageNotModified')
                return;
            for (const pollId of [...pollIds]) {
                const poll = this.polls[pollId];
                if (!poll)
                    continue;
                let hasWebPage = false;
                for (const answer of poll.answers) {
                    if (answer._ !== 'pollAnswer' || ((_a = answer.media) === null || _a === void 0 ? void 0 : _a._) !== 'messageMediaWebPage')
                        continue;
                    hasWebPage = this.replacePollWebPage(answer.media, id, webpage) || hasWebPage;
                }
                const results = this.results[poll.id];
                if (((_b = results === null || results === void 0 ? void 0 : results.solution_media) === null || _b === void 0 ? void 0 : _b._) === 'messageMediaWebPage') {
                    hasWebPage = this.replacePollWebPage(results.solution_media, id, webpage) || hasWebPage;
                }
                for (const message of this.getPollMessages(poll.id)) {
                    if (((_c = message.media) === null || _c === void 0 ? void 0 : _c._) !== 'messageMediaPoll' || ((_d = message.media.attached_media) === null || _d === void 0 ? void 0 : _d._) !== 'messageMediaWebPage')
                        continue;
                    if (!this.replacePollWebPage(message.media.attached_media, id, webpage))
                        continue;
                    hasWebPage = true;
                    this.appMessagesManager.dispatchMessageEditEvent(message);
                }
                if (hasWebPage) {
                    this.indexPollWebPages(poll, results);
                    if (results)
                        this.rootScope.dispatchEvent('poll_update', { poll, results });
                }
            }
        });
    }
    bumpUnreadPollVotes(update, add) {
        // Resolve which message(s) the unread vote applies to. The update may
        // carry the message context directly (peer + msg_id); otherwise we fall
        // back to the local poll→messages map populated by `updatePollToMessage`.
        const messageRefs = [];
        if (update.peer && update.msg_id) {
            const peerId = this.appPeersManager.getPeerId(update.peer);
            const channelId = peerId.isAnyChat() ? peerId.toChatId() : 0;
            const mid = this.appMessagesIdsManager.generateMessageId(update.msg_id, channelId);
            messageRefs.push({ peerId, mid });
        }
        else {
            const pollMessageKeys = this.pollToMessages[update.poll_id];
            if (!(pollMessageKeys === null || pollMessageKeys === void 0 ? void 0 : pollMessageKeys.size))
                return;
            for (const key of pollMessageKeys) {
                const { peerId, mid, isScheduled } = this.getPollMessageByKey(key);
                if (!isScheduled)
                    messageRefs.push({ peerId, mid });
            }
        }
        for (const { peerId, mid } of messageRefs) {
            const message = this.appMessagesManager.getMessageByPeer(peerId, mid);
            // `has_unread_votes` is only meaningful on polls we own.
            if (!message || !message.pFlags.out) {
                continue;
            }
            const threadId = getMessageThreadId(message, {
                isForum: this.appPeersManager.isForum(peerId),
                isBotforum: this.appPeersManager.isBotforum(peerId)
            });
            this.appMessagesManager.modifyCachedMentionsAndSave({
                peerId,
                mid: message.mid,
                threadId,
                addPollVote: add
            });
        }
    }
    unindexPollWebPages(pollId) {
        const webPageIds = this.webPageIdsByPollId.get(pollId);
        if (!webPageIds)
            return;
        for (const id of webPageIds) {
            const pollIds = this.pollIdsByWebPageId.get(id);
            if (!pollIds)
                continue;
            pollIds.delete(pollId);
            if (!pollIds.size)
                this.pollIdsByWebPageId.delete(id);
        }
        this.webPageIdsByPollId.delete(pollId);
    }
    getPollMessageKey(message) {
        return `${message.peerId}_${message.mid}${message.pFlags.is_scheduled ? '_s' : ''}`;
    }
    getPollMessageByKey(key) {
        const [peerIdString, midString, scheduledMarker] = key.split('_');
        const peerId = +peerIdString;
        const mid = +midString;
        const isScheduled = scheduledMarker === 's';
        const message = isScheduled ?
            this.appMessagesManager.getScheduledMessageByPeer(peerId, mid) :
            this.appMessagesManager.getMessageByPeer(peerId, mid);
        return {
            peerId,
            mid,
            isScheduled,
            message: (message === null || message === void 0 ? void 0 : message._) === 'message' ? message : undefined
        };
    }
    replacePollWebPage(media, id, webpage) {
        const current = media.webpage;
        if (!current || current._ === 'webPageNotModified' || current.id !== id)
            return false;
        const currentUrl = current.url;
        media.webpage = webpage._ === 'webPage' && !webpage.url && currentUrl ? Object.assign(Object.assign({}, webpage), { url: currentUrl }) :
            webpage;
        return true;
    }
    getPollMessages(pollId, currentMessage) {
        const messages = [];
        const currentKey = currentMessage && this.getPollMessageKey(currentMessage);
        if (currentMessage)
            messages.push(currentMessage);
        for (const key of this.pollToMessages[pollId] || []) {
            if (key === currentKey)
                continue;
            const { message } = this.getPollMessageByKey(key);
            if (message)
                messages.push(message);
        }
        return messages;
    }
    indexPollWebPages(poll, results, currentMessage) {
        var _a;
        this.unindexPollWebPages(poll.id);
        const webPageIds = new Set();
        const addMedia = (media) => {
            if ((media === null || media === void 0 ? void 0 : media._) !== 'messageMediaWebPage')
                return;
            const webpage = media.webpage;
            if (!webpage || webpage._ === 'webPageNotModified' || webpage._ === 'webPageEmpty' || !webpage.id)
                return;
            webPageIds.add(webpage.id);
        };
        for (const answer of poll.answers) {
            if (answer._ === 'pollAnswer')
                addMedia(answer.media);
        }
        addMedia(results === null || results === void 0 ? void 0 : results.solution_media);
        for (const message of this.getPollMessages(poll.id, currentMessage)) {
            if (((_a = message.media) === null || _a === void 0 ? void 0 : _a._) === 'messageMediaPoll')
                addMedia(message.media.attached_media);
        }
        for (const webPageId of webPageIds) {
            let pollIds = this.pollIdsByWebPageId.get(webPageId);
            if (!pollIds)
                this.pollIdsByWebPageId.set(webPageId, pollIds = new Set());
            pollIds.add(poll.id);
        }
        if (webPageIds.size)
            this.webPageIdsByPollId.set(poll.id, webPageIds);
    }
    savePoll(poll, results, message) {
        if (message) {
            this.updatePollToMessage(message, true);
        }
        const id = poll.id;
        if (this.polls[id]) {
            poll = Object.assign(this.polls[id], poll);
            results = this.saveResults(poll, results);
        }
        else {
            this.polls[id] = poll;
            poll.chosenIndexes = [];
            poll.correctIndexes = [];
            results = this.saveResults(poll, results);
        }
        poll.answers.forEach((answer) => {
            if (answer._ !== 'pollAnswer')
                return;
            this.appMessagesManager.saveMessageMedia(answer, 'media');
        });
        this.indexPollWebPages(poll, results, message);
        this.appMessagesManager.saveMessageMedia(results, 'solution_media');
        this.checkRefetchPollTimeout(poll);
        return { poll, results };
    }
    checkRefetchPollTimeout(poll) {
        const id = poll.id;
        if (this.createdPollIds.has(id.toString()))
            return;
        const refetchResultTimeout = this.refetchResultsTimeouts[id];
        if (refetchResultTimeout && refetchResultTimeout.closeTimestamp !== poll.close_date) {
            self.clearTimeout(refetchResultTimeout.timerId);
            delete this.refetchResultsTimeouts[id];
        }
        const nowInSeconds = Date.now() / 1000;
        const closeDate = poll.close_date ? poll.close_date - this.timeManager.getServerTimeOffset() : 0;
        if (!closeDate || closeDate <= nowInSeconds || this.refetchResultsTimeouts[id])
            return;
        const diffInSeconds = closeDate - nowInSeconds;
        if (diffInSeconds >= oneHourInSeconds)
            return;
        this.refetchResultsTimeouts[id] = {
            timerId: self.setTimeout(() => {
                this.refetchResultsForPoll(id);
            }, diffInSeconds * 1000),
            closeTimestamp: poll.close_date
        };
    }
    saveAndDispatchPoll(poll, results, message) {
        const ret = this.savePoll(poll, results, message);
        this.rootScope.dispatchEvent('poll_update', { poll: ret.poll, results: ret.results });
    }
    mergeMinAnswerResults(poll, existingResults = [], minResults) {
        const mergedResults = [];
        for (const answer of poll.answers) {
            if (answer._ !== 'pollAnswer')
                continue;
            const existingResult = existingResults.find((result) => compareUint8Arrays(result.option, answer.option));
            const minResult = minResults.find((result) => compareUint8Arrays(result.option, answer.option));
            if (!minResult) {
                mergedResults.push(existingResult || {
                    _: 'pollAnswerVoters',
                    pFlags: {},
                    option: answer.option
                });
                continue;
            }
            const pFlags = Object.assign(Object.assign({}, existingResult === null || existingResult === void 0 ? void 0 : existingResult.pFlags), minResult.pFlags);
            // A min result can update counts and mark an answer as correct, but it
            // must not change which answers the current user has chosen.
            if (existingResult === null || existingResult === void 0 ? void 0 : existingResult.pFlags.chosen)
                pFlags.chosen = true;
            else
                delete pFlags.chosen;
            if ((existingResult === null || existingResult === void 0 ? void 0 : existingResult.pFlags.correct) || minResult.pFlags.correct)
                pFlags.correct = true;
            else
                delete pFlags.correct;
            mergedResults.push(existingResult ?
                Object.assign(existingResult, minResult, { pFlags }) : Object.assign(Object.assign({}, minResult), { pFlags }));
        }
        return mergedResults.length ? mergedResults : existingResults;
    }
    saveResults(poll, results) {
        var _a, _b;
        if (this.results[poll.id]) {
            const existingResults = this.results[poll.id];
            const isMin = !!results.pFlags.min;
            const pFlags = isMin ? Object.assign(Object.assign({}, existingResults.pFlags), results.pFlags) : results.pFlags;
            const answerResults = isMin && results.results ?
                this.mergeMinAnswerResults(poll, existingResults.results, results.results) :
                results.results;
            // in some cases, results are returned without results or pFlags.min, so we need to clear chosen indexes
            // for example when retracting vote from a poll with close_date and hide_results_until_close
            if (!results.pFlags.min && !results.results) {
                (_a = existingResults.results) === null || _a === void 0 ? void 0 : _a.forEach(result => {
                    delete result.pFlags.chosen;
                });
            }
            results = Object.assign(existingResults, results, { pFlags }, answerResults ? { results: answerResults } : undefined);
        }
        else {
            this.results[poll.id] = results;
        }
        if (!results.pFlags.min) { // ! https://core.telegram.org/constructor/pollResults - min
            poll.chosenIndexes.length = 0;
            poll.correctIndexes.length = 0;
            if ((_b = results === null || results === void 0 ? void 0 : results.results) === null || _b === void 0 ? void 0 : _b.length) {
                results.results.forEach((answer, idx) => {
                    var _a, _b;
                    if ((_a = answer.pFlags) === null || _a === void 0 ? void 0 : _a.chosen) {
                        poll.chosenIndexes.push(idx);
                    }
                    if ((_b = answer.pFlags) === null || _b === void 0 ? void 0 : _b.correct) {
                        poll.correctIndexes.push(idx);
                    }
                });
            }
        }
        return results;
    }
    getPoll(pollId) {
        return {
            poll: this.polls[pollId],
            results: this.results[pollId]
        };
    }
    getPollVoteRestriction(pollId) {
        const state = this.voteRestrictionsByPollId.get(pollId);
        if (isPollVoteRestrictionActive(state))
            return state;
        if (state)
            this.voteRestrictionsByPollId.delete(pollId);
    }
    setPollVoteRestriction(pollId, restriction) {
        const previous = this.voteRestrictionsByPollId.get(pollId);
        const state = restriction ? { restriction, updatedAt: Date.now() } : undefined;
        if (state)
            this.voteRestrictionsByPollId.set(pollId, state);
        else
            this.voteRestrictionsByPollId.delete(pollId);
        if (!previous && !state)
            return;
        this.rootScope.dispatchEvent('poll_vote_restriction', { pollId, state });
    }
    getInputPollMedia(media) {
        var _a, _b;
        if (media._ === 'messageMediaPhoto' && ((_a = media.photo) === null || _a === void 0 ? void 0 : _a._) === 'photo') {
            return {
                _: 'inputMediaPhoto',
                pFlags: {},
                id: getPhotoInput(media.photo)
            };
        }
        if (media._ === 'messageMediaDocument' && ((_b = media.document) === null || _b === void 0 ? void 0 : _b._) === 'document') {
            return {
                _: 'inputMediaDocument',
                pFlags: {},
                id: getDocumentInput(media.document)
            };
        }
        if (media._ === 'messageMediaGeo' && media.geo._ === 'geoPoint') {
            return {
                _: 'inputMediaGeoPoint',
                geo_point: {
                    _: 'inputGeoPoint',
                    lat: media.geo.lat,
                    long: media.geo.long,
                    accuracy_radius: media.geo.accuracy_radius
                }
            };
        }
        if (media._ === 'messageMediaWebPage' && media.webpage._ !== 'webPageNotModified' && media.webpage.url) {
            return {
                _: 'inputMediaWebPage',
                pFlags: { optional: true },
                url: media.webpage.url
            };
        }
        throw new Error(`Unsupported poll media: ${media._}`);
    }
    getInputMediaPoll(poll, correctAnswers, solution, solutionEntities, attachedMedia, solutionMedia) {
        const pollForInput = Object.assign({}, poll);
        delete pollForInput.chosenIndexes;
        delete pollForInput.correctIndexes;
        const answers = poll.answers.map((answer) => {
            if (answer._ !== 'pollAnswer') {
                return {
                    _: 'inputPollAnswer',
                    text: answer.text,
                    media: answer.media
                };
            }
            if (!answer.media) {
                return {
                    _: 'pollAnswer',
                    text: answer.text,
                    option: answer.option
                };
            }
            return {
                _: 'inputPollAnswer',
                text: answer.text,
                media: this.getInputPollMedia(answer.media)
            };
        });
        return {
            _: 'inputMediaPoll',
            poll: Object.assign(Object.assign({}, pollForInput), { hash: 0, answers }),
            correct_answers: correctAnswers,
            attached_media: attachedMedia ? this.getInputPollMedia(attachedMedia) : undefined,
            solution,
            solution_entities: solution ? solutionEntities : undefined,
            solution_media: solutionMedia ? this.getInputPollMedia(solutionMedia) : undefined
        };
    }
    updatePollToMessage(message, add) {
        const { id } = message.media.poll;
        let set = this.pollToMessages[id];
        if (!add && !set) {
            return;
        }
        if (!set) {
            set = this.pollToMessages[id] = new Set();
        }
        const key = this.getPollMessageKey(message);
        if (add)
            set.add(key);
        else
            set.delete(key);
        if (!add && !set.size) {
            delete this.polls[id];
            delete this.results[id];
            delete this.pollToMessages[id];
            this.voteRestrictionsByPollId.delete(id);
            this.unindexPollWebPages(id);
        }
        else if (!add && this.polls[id]) {
            this.indexPollWebPages(this.polls[id], this.results[id]);
        }
    }
    sendVote(message, optionIndexes) {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.appMessagesManager.isEphemeralMessage(message)) {
                return;
            }
            const messageId = message.mid;
            if (message.pFlags.is_outgoing) {
                return this.appMessagesManager.invokeAfterMessageIsSent(messageId, 'sendVote', (message) => {
                    this.log('invoke sendVote callback');
                    return this.sendVote(message, optionIndexes);
                });
            }
            const poll = message.media.poll;
            const peerId = message.peerId;
            const inputPeer = this.appPeersManager.getInputPeerById(peerId);
            const options = optionIndexes.map((index) => {
                const answer = poll.answers[index];
                if ((answer === null || answer === void 0 ? void 0 : answer._) !== 'pollAnswer')
                    return;
                return answer.option;
            }).filter(Boolean);
            let updates;
            try {
                updates = yield this.apiManager.invokeApi('messages.sendVote', {
                    peer: inputPeer,
                    msg_id: getServerMessageId(message.mid),
                    options
                });
            }
            catch (error) {
                const restriction = parsePollVoteRestrictionError(error === null || error === void 0 ? void 0 : error.type);
                if (restriction)
                    this.setPollVoteRestriction(poll.id, restriction);
                throw error;
            }
            this.log('sendVote updates:', updates);
            this.setPollVoteRestriction(poll.id);
            this.apiUpdatesManager.processUpdateMessage(updates);
        });
    }
    addPollAnswer(message, text, media) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (this.appMessagesManager.isEphemeralMessage(message))
                return;
            if (((_a = message.media) === null || _a === void 0 ? void 0 : _a._) !== 'messageMediaPoll')
                return;
            const peerId = this.appPeersManager.getPeerMigratedTo(message.peerId) || message.peerId;
            const messageId = message.mid;
            const uploadingMedia = media ? this.uploadPollMedia(peerId, media) : undefined;
            if (message.pFlags.is_outgoing) {
                return this.appMessagesManager.invokeAfterMessageIsSent(messageId, 'addPollAnswer', (message) => {
                    if ((message === null || message === void 0 ? void 0 : message._) !== 'message')
                        return;
                    return this.finalizeAddingPollAnswer(message, text, uploadingMedia);
                });
            }
            return this.finalizeAddingPollAnswer(message, text, uploadingMedia);
        });
    }
    finalizeAddingPollAnswer(message, text, uploadingMedia) {
        return __awaiter(this, void 0, void 0, function* () {
            const peerId = this.appPeersManager.getPeerMigratedTo(message.peerId) || message.peerId;
            const inputPeer = this.appPeersManager.getInputPeerById(peerId);
            const updates = yield this.apiManager.invokeApi('messages.addPollAnswer', {
                peer: inputPeer,
                msg_id: getServerMessageId(message.mid),
                answer: {
                    _: 'inputPollAnswer',
                    text,
                    media: yield (uploadingMedia === null || uploadingMedia === void 0 ? void 0 : uploadingMedia.deferred)
                }
            });
            this.apiUpdatesManager.processUpdateMessage(updates);
        });
    }
    getResults(message) {
        var _a, _b, _c;
        if (this.appMessagesManager.isEphemeralMessage(message)) {
            return Promise.resolve();
        }
        const inputPeer = this.appPeersManager.getInputPeerById(message.peerId);
        assumeType(message.media);
        return this.apiManager.invokeApi('messages.getPollResults', {
            peer: inputPeer,
            msg_id: getServerMessageId(message.mid),
            poll_hash: (_c = (_b = (_a = message.media) === null || _a === void 0 ? void 0 : _a.poll) === null || _b === void 0 ? void 0 : _b.hash) !== null && _c !== void 0 ? _c : 0
        }).then((updates) => {
            this.apiUpdatesManager.processUpdateMessage(updates);
            this.log('getResults updates:', updates);
        });
    }
    refetchResultsForPoll(pollId) {
        const messages = this.pollToMessages[pollId];
        if (!messages)
            return;
        for (const key of messages) {
            const { message, isScheduled } = this.getPollMessageByKey(key);
            if (message && !isScheduled) {
                this.getResults(message);
            }
        }
    }
    getVotes(message, option, offset, limit = 20) {
        if (this.appMessagesManager.isEphemeralMessage(message)) {
            throw makeError('UNKNOWN');
        }
        return this.apiManager.invokeApi('messages.getPollVotes', {
            peer: this.appPeersManager.getInputPeerById(message.peerId),
            id: getServerMessageId(message.mid),
            option,
            offset,
            limit
        }).then((votesList) => {
            this.log('getPollVotes messages:', votesList);
            this.appUsersManager.saveApiUsers(votesList.users);
            this.appChatsManager.saveApiChats(votesList.chats);
            return votesList;
        });
    }
    stopPoll(message) {
        var _a;
        const media = message.media;
        const poll = media.poll;
        if (poll.pFlags.closed)
            return Promise.resolve();
        const newPoll = copy(poll);
        newPoll.pFlags.closed = true;
        const results = this.results[poll.id] || media.results;
        return this.appMessagesManager.editMessage(message, undefined, {
            newMedia: this.getInputMediaPoll(newPoll, ((_a = poll.correctIndexes) === null || _a === void 0 ? void 0 : _a.length) ? poll.correctIndexes : undefined, results.solution, results.solution_entities, media.attached_media, results.solution_media)
        }).then(() => {
            // console.log('stopped poll');
        }, (err) => {
            this.log.error('stopPoll error:', err);
        });
    }
    uploadPollMedia(peerId, media) {
        if (media.type === 'sticker') {
            return this.makeStickerPollMedia(media);
        }
        if (media.type === 'link') {
            return this.makeLinkPollMedia(media);
        }
        if (media.type === 'video') {
            return this.uploadVideoPollMedia(peerId, media);
        }
        return this.uploadPhotoPollMedia(peerId, media);
    }
    uploadVideoPollMedia(peerId, media) {
        const mediaTempId = this.appMessagesManager.getMediaTempId();
        const { document, fileType, apiFileName, attachType, attributes, actionName } = this.appMessagesManager.makeDocumentAndMetaForSendingFile({
            file: media.blob,
            objectURL: media.objectUrl,
            isDocument: false,
            mediaTempId,
            width: media.width,
            height: media.height,
            duration: media.duration,
            isAnimated: media.isAnimated,
            thumb: media.thumb,
            isMedia: true
        });
        if (!document)
            throw new Error('Expected a document for poll video media');
        const { deferred, uploadingFileName } = this.appMessagesManager.makeMediaUploadDeferred({ file: media.blob });
        const messageMedia = {
            _: 'messageMediaDocument',
            pFlags: {},
            document
        };
        let uploadFileDeferred, uploadThumbnailDeferred;
        this.appMessagesManager.sendSmthLazyLoadQueue.push({
            load: () => {
                const inputMediaPromise = this.appMessagesManager.uploadMediaFile({
                    peerId,
                    file: media.blob,
                    uploadingFileName,
                    fileType,
                    apiFileName,
                    attachType,
                    attributes,
                    actionName,
                    thumb: media.thumb,
                    onUploadDeferred: (promise) => {
                        uploadFileDeferred = promise;
                        this.appMessagesManager.syncSentAndUploadPromises({
                            sentDeferred: deferred,
                            uploadFileDeferred: promise,
                            file: media.blob
                        });
                    },
                    onThumbnailUploadDeferred: (promise) => {
                        uploadThumbnailDeferred = promise;
                    }
                });
                inputMediaPromise.then((inputMedia) => __awaiter(this, void 0, void 0, function* () {
                    const uploaded = yield this.apiManager.invokeApi('messages.uploadMedia', {
                        media: inputMedia,
                        peer: this.appPeersManager.getInputPeerById(peerId)
                    });
                    if (uploaded._ !== 'messageMediaDocument')
                        throw new Error('Unexpected media type');
                    if (uploaded.document._ !== 'document')
                        throw new Error('Unexpected document type');
                    const doc = this.appDocsManager.saveDoc(uploaded.document);
                    deferred.resolve({
                        _: 'inputMediaDocument',
                        id: getDocumentInput(doc),
                        pFlags: {}
                    });
                })).catch((e) => deferred.reject(e));
                return uploadFileDeferred;
            }
        });
        return {
            uploadingFileName,
            deferred,
            messageMedia,
            cancel: () => {
                uploadFileDeferred === null || uploadFileDeferred === void 0 ? void 0 : uploadFileDeferred.cancel();
                uploadThumbnailDeferred === null || uploadThumbnailDeferred === void 0 ? void 0 : uploadThumbnailDeferred.cancel();
            }
        };
    }
    uploadPhotoPollMedia(peerId, media) {
        const mediaTempId = this.appMessagesManager.getMediaTempId();
        const { photo } = this.appMessagesManager.makeDocumentAndMetaForSendingFile({
            file: media.blob,
            objectURL: media.objectUrl,
            isDocument: false,
            mediaTempId,
            width: media.width,
            height: media.height,
            isMedia: true
        });
        if (!photo)
            throw new Error('Expected a photo for poll media');
        const { deferred, uploadingFileName } = this.appMessagesManager.makeMediaUploadDeferred({ file: media.blob });
        const messageMedia = {
            _: 'messageMediaPhoto',
            pFlags: {},
            photo
        };
        let uploadFileDeferred;
        this.appMessagesManager.sendSmthLazyLoadQueue.push({
            load: () => {
                uploadFileDeferred = this.apiFileManager.upload({ file: media.blob, fileName: uploadingFileName });
                this.appMessagesManager.syncSentAndUploadPromises({ sentDeferred: deferred, uploadFileDeferred, file: media.blob });
                uploadFileDeferred.then((inputFile) => __awaiter(this, void 0, void 0, function* () {
                    const media = yield this.apiManager.invokeApi('messages.uploadMedia', {
                        media: {
                            _: 'inputMediaUploadedPhoto',
                            file: inputFile,
                            pFlags: {}
                        },
                        peer: this.appPeersManager.getInputPeerById(peerId)
                    });
                    if (media._ !== 'messageMediaPhoto')
                        throw new Error('Unexpected media type');
                    const photo = this.appPhotosManager.savePhoto(media.photo);
                    deferred.resolve({
                        _: 'inputMediaPhoto',
                        id: getPhotoInput(photo),
                        pFlags: {}
                    });
                }), (e) => deferred.reject(e));
                return uploadFileDeferred;
            }
        });
        return {
            uploadingFileName,
            deferred,
            messageMedia,
            cancel: () => uploadFileDeferred.cancel()
        };
    }
    makeStickerPollMedia(media) {
        // Stickers are referenced by an existing server document, so there's nothing
        // to upload. We resolve the deferred immediately with an inputMediaDocument.
        const doc = this.appDocsManager.getDoc(media.docId);
        const deferred = deferredPromise();
        deferred.resolve({
            _: 'inputMediaDocument',
            id: getDocumentInput(doc),
            pFlags: {}
        });
        const messageMedia = {
            _: 'messageMediaDocument',
            pFlags: {},
            document: doc
        };
        return {
            uploadingFileName: undefined,
            deferred,
            messageMedia
        };
    }
    makeLinkPollMedia(media) {
        const deferred = deferredPromise();
        deferred.resolve({
            _: 'inputMediaWebPage',
            pFlags: { optional: true },
            url: media.url
        });
        let preview = media.preview;
        const previewWebPage = preview === null || preview === void 0 ? void 0 : preview.webpage;
        if (previewWebPage && previewWebPage._ !== 'webPageNotModified' && previewWebPage.id) {
            const cachedWebPage = this.appWebPagesManager.getCachedWebPage(previewWebPage.id);
            if (cachedWebPage)
                preview = Object.assign(Object.assign({}, preview), { webpage: cachedWebPage });
        }
        const messageMedia = preview || {
            _: 'messageMediaWebPage',
            pFlags: {},
            webpage: {
                _: 'webPageEmpty',
                id: 0,
                url: media.url
            }
        };
        return {
            deferred,
            messageMedia
        };
    }
    startUploadingAllPollMedia(peerId, payload) {
        const uploadBodyMedia = (media) => media && media.type !== 'link' ? this.uploadPollMedia(peerId, media) : undefined;
        const description = uploadBodyMedia(payload.descriptionAttachment);
        const explanation = uploadBodyMedia(payload.explanationAttachment);
        const pollOptions = new Map;
        for (const [index, option] of payload.pollOptions.entries()) {
            if (option.attachment) {
                pollOptions.set(index, this.uploadPollMedia(peerId, option.attachment));
            }
        }
        return {
            description,
            explanation,
            pollOptions
        };
    }
    parseAllPollMarkdown(payload) {
        const toTextAndEntities = (ret) => ({ text: ret[0], entities: ret[1] });
        // Note: question and poll options do not support formatting entities
        const question = toTextAndEntities([payload.question, payload.questionEntities]);
        const description = toTextAndEntities(parseMarkdown(payload.description, structuredClone(payload.descriptionEntities)));
        const explanation = toTextAndEntities(parseMarkdown(payload.explanation, structuredClone(payload.explanationEntities)));
        const pollOptions = payload.pollOptions.map((option) => toTextAndEntities([option.text, option.entities]));
        return {
            question,
            description,
            explanation,
            pollOptions
        };
    }
    makePollMedia({ peerId, payload, parsedPayload, uploadingMedia }) {
        var _a, _b, _c, _d;
        const pollId = randomLong();
        this.createdPollIds.add(pollId);
        const flag = (value) => value ? true : undefined;
        const pollWithoutAnswers = {
            _: 'poll',
            question: Object.assign({ _: 'textWithEntities' }, parsedPayload.question),
            id: pollId,
            hash: undefined,
            pFlags: {
                hide_results_until_close: flag(payload.hideResults),
                multiple_choice: flag(payload.allowMultipleAnswers),
                public_voters: flag(payload.showWhoVoted),
                revoting_disabled: flag(!payload.allowRevoting),
                shuffle_answers: flag(payload.shuffleOptions),
                quiz: flag(payload.hasCorrectAnswer),
                open_answers: flag(payload.allowAddingOptions),
                subscribers_only: flag(payload.restrictToSubscribers),
                creator: true
            },
            countries_iso2: payload.limitByCountry && payload.countriesIso2.length ? payload.countriesIso2 : undefined,
            close_date: ((_a = payload.timeLimit) === null || _a === void 0 ? void 0 : _a.type) === 'timestamp' ? payload.timeLimit.timestamp : undefined,
            close_period: ((_b = payload.timeLimit) === null || _b === void 0 ? void 0 : _b.type) === 'duration' ? payload.timeLimit.duration : undefined
        };
        const answersForMedia = payload.pollOptions.map((_, index) => {
            var _a;
            return ({
                _: 'pollAnswer',
                text: Object.assign({ _: 'textWithEntities' }, parsedPayload.pollOptions[index]),
                option: new Uint8Array(Array.from(index.toString()).map((c) => c.charCodeAt(0))),
                added_by: this.appPeersManager.getOutputPeer(peerId),
                media: (_a = uploadingMedia.pollOptions.get(index)) === null || _a === void 0 ? void 0 : _a.messageMedia
            });
        });
        const pollForMedia = Object.assign(Object.assign({}, pollWithoutAnswers), { answers: answersForMedia });
        const savePollResult = this.appPollsManager.savePoll(pollForMedia, {
            _: 'pollResults',
            total_voters: 0,
            pFlags: {},
            recent_voters: [],
            solution: parsedPayload.explanation.text,
            solution_entities: parsedPayload.explanation.entities,
            solution_media: (_c = uploadingMedia.explanation) === null || _c === void 0 ? void 0 : _c.messageMedia
        });
        const messageMedia = {
            _: 'messageMediaPoll',
            poll: savePollResult.poll,
            results: savePollResult.results,
            attached_media: (_d = uploadingMedia.description) === null || _d === void 0 ? void 0 : _d.messageMedia
        };
        return {
            pollWithoutAnswers,
            messageMedia
        };
    }
    invokeSendPoll(_a) {
        return __awaiter(this, arguments, void 0, function* ({ peerId, params, randomId, pollWithoutAnswers, payload, parsedPayload, uploadingMedia }) {
            var _b, _c, _d, _e;
            const getCorrectAnswers = () => {
                const result = payload.pollOptions
                    .map((option, index) => ({ option, index }))
                    .filter(({ option }) => option.checked)
                    .map(({ index }) => index);
                if (!result.length)
                    return;
                return result;
            };
            const inputMediaPoll = {
                _: 'inputMediaPoll',
                poll: Object.assign(Object.assign({}, pollWithoutAnswers), { hash: 0, question: {
                        _: 'textWithEntities',
                        text: parsedPayload.question.text,
                        entities: this.appMessagesManager.getInputEntities(parsedPayload.question.entities) || []
                    }, answers: yield Promise.all(parsedPayload.pollOptions.map((option, index) => __awaiter(this, void 0, void 0, function* () {
                        var _a;
                        const text = {
                            _: 'textWithEntities',
                            text: option.text,
                            entities: this.appMessagesManager.getInputEntities(option.entities) || []
                        };
                        const media = yield ((_a = uploadingMedia.pollOptions.get(index)) === null || _a === void 0 ? void 0 : _a.deferred);
                        return media ? {
                            _: 'inputPollAnswer',
                            text,
                            media
                        } : {
                            _: 'pollAnswer',
                            text,
                            option: new Uint8Array(Array.from(index.toString()).map((c) => c.charCodeAt(0)))
                        };
                    }))) }),
                correct_answers: getCorrectAnswers(),
                attached_media: yield ((_b = uploadingMedia.description) === null || _b === void 0 ? void 0 : _b.deferred),
                solution: parsedPayload.explanation.text || undefined,
                solution_entities: parsedPayload.explanation.text ? this.appMessagesManager.getInputEntities(parsedPayload.explanation.entities) || [] : undefined,
                solution_media: yield ((_c = uploadingMedia.explanation) === null || _c === void 0 ? void 0 : _c.deferred)
            };
            const paidStars = ((_d = params.confirmedPaymentResult) === null || _d === void 0 ? void 0 : _d.starsAmount) || undefined;
            const updates = yield this.apiManager.invokeApi('messages.sendMedia', {
                peer: this.appPeersManager.getInputPeerById(peerId),
                media: inputMediaPoll,
                message: parsedPayload.description.text,
                entities: this.appMessagesManager.getInputEntities(parsedPayload.description.entities) || [],
                random_id: randomId,
                reply_to: params.replyTo,
                schedule_date: params.scheduleDate,
                schedule_repeat_period: params.scheduleRepeatPeriod || undefined,
                silent: params.silent,
                send_as: params.sendAsPeerId ? this.appPeersManager.getInputPeerById(params.sendAsPeerId) : undefined,
                update_stickersets_order: params.updateStickersetOrder,
                invert_media: params.invertMedia,
                effect: params.effect,
                allow_paid_stars: paidStars
            });
            this.apiUpdatesManager.processUpdateMessage(updates);
            this.apiUpdatesManager.processPaidMessageUpdate({
                paidStars,
                wereStarsReserved: (_e = params.confirmedPaymentResult) === null || _e === void 0 ? void 0 : _e.canUndo
            });
        });
    }
    sendPollMessage(params, payload) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c, _d, _e, _f, _g, _h;
            if (params.ephemeral) {
                return;
            }
            const peerId = this.appPeersManager.getPeerMigratedTo(params.peerId) || params.peerId;
            this.appMessagesManager.stripEphemeralReply(params);
            yield this.appMessagesManager.checkSendOptions(params);
            const message = this.appMessagesManager.generateOutgoingMessage(peerId, params);
            const uploadingMedia = this.startUploadingAllPollMedia(peerId, payload);
            const parsedPayload = this.parseAllPollMarkdown(payload);
            const { pollWithoutAnswers, messageMedia } = this.makePollMedia({ peerId, payload, parsedPayload, uploadingMedia });
            const pollId = messageMedia.poll.id;
            this.tempMessageByPollId.set(pollId, message);
            this.uploadingFileNamesByPollId.set(pollId, {
                description: (_a = uploadingMedia.description) === null || _a === void 0 ? void 0 : _a.uploadingFileName,
                explanation: (_b = uploadingMedia.explanation) === null || _b === void 0 ? void 0 : _b.uploadingFileName,
                answers: payload.pollOptions.map((_, i) => { var _a; return (_a = uploadingMedia.pollOptions.get(i)) === null || _a === void 0 ? void 0 : _a.uploadingFileName; })
            });
            const cancelCallbacks = [
                (_c = uploadingMedia.description) === null || _c === void 0 ? void 0 : _c.cancel,
                (_d = uploadingMedia.explanation) === null || _d === void 0 ? void 0 : _d.cancel,
                ...Array.from(uploadingMedia.pollOptions.values()).map(option => option.cancel)
            ].filter(Boolean);
            this.uploadingCancelCallbacks.set(pollId, cancelCallbacks);
            Promise.all([
                (_e = uploadingMedia.description) === null || _e === void 0 ? void 0 : _e.deferred,
                (_f = uploadingMedia.explanation) === null || _f === void 0 ? void 0 : _f.deferred,
                ...Array.from(uploadingMedia.pollOptions.values()).map(option => option.deferred)
            ]).catch(() => {
                // Run canceling for others in case one fails
                this.runUploadingCancelCallbacksForPoll(pollId);
            }).finally(() => {
                this.uploadingCancelCallbacks.delete(pollId);
                this.uploadingFileNamesByPollId.delete(pollId);
                // Was needed for canceling the uploads, get rid of it now
                this.tempMessageByPollId.delete(pollId);
            });
            message.media = messageMedia;
            message.message = parsedPayload.description.text;
            message.entities = parsedPayload.description.entities;
            message.uploadingFileName = [
                (_g = uploadingMedia.description) === null || _g === void 0 ? void 0 : _g.uploadingFileName,
                (_h = uploadingMedia.explanation) === null || _h === void 0 ? void 0 : _h.uploadingFileName,
                ...Array.from(uploadingMedia.pollOptions.values()).map((attachment) => attachment.uploadingFileName)
            ].filter(Boolean);
            message.send = () => __awaiter(this, void 0, void 0, function* () {
                var _a, _b;
                // await pause(12_000);
                try {
                    yield this.invokeSendPoll({
                        peerId,
                        params,
                        randomId: message.random_id,
                        pollWithoutAnswers,
                        payload,
                        parsedPayload,
                        uploadingMedia
                    });
                }
                catch (err) {
                    const error = err;
                    const repayRequest = this.appMessagesManager.repayRequestHandler.tryRegisterRequest({
                        error,
                        messageCount: 1,
                        paidStars: ((_a = params.confirmedPaymentResult) === null || _a === void 0 ? void 0 : _a.starsAmount) || undefined,
                        repayCallback: (override) => {
                            this.sendPollMessage(Object.assign(Object.assign({}, params), override), payload);
                        },
                        wereStarsReserved: (_b = params.confirmedPaymentResult) === null || _b === void 0 ? void 0 : _b.canUndo
                    });
                    this.appMessagesManager.toggleError(message, error, repayRequest);
                }
            });
            this.appMessagesManager.beforeMessageSending(message, {
                isScheduled: !!params.scheduleDate || undefined,
                threadId: params.threadId
            });
        });
    }
    getUploadingFileNamesForPoll(pollId) {
        return this.uploadingFileNamesByPollId.get(pollId);
    }
    runUploadingCancelCallbacksForPoll(pollId) {
        const callbacks = this.uploadingCancelCallbacks.get(pollId);
        callbacks === null || callbacks === void 0 ? void 0 : callbacks.forEach(callback => {
            try {
                callback === null || callback === void 0 ? void 0 : callback();
            }
            catch (_a) { }
        });
        this.uploadingCancelCallbacks.delete(pollId);
    }
    getRandomIdByUploadingFileName(filename) {
        var _a, _b;
        let pollId;
        for (const [id, uploadingFileNames] of this.uploadingFileNamesByPollId.entries()) {
            if (uploadingFileNames.description === filename)
                pollId = id;
            if ((_a = uploadingFileNames.answers) === null || _a === void 0 ? void 0 : _a.includes(filename))
                pollId = id;
            if (uploadingFileNames.explanation === filename)
                pollId = id;
        }
        return pollId ? (_b = this.tempMessageByPollId.get(pollId)) === null || _b === void 0 ? void 0 : _b.random_id : undefined;
    }
}
