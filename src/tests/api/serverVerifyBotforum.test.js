var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createTestClient } from './harness';
import { loadSeed } from './dualHarness';
const ENABLED = process.env.TG_API_E2E === '1';
const seedAPath = process.env.TG_API_SEED || './tmp/seed.json';
const describeOrSkip = ENABLED ? describe : describe.skip;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const username = '';
describeOrSkip(`Bug 5 e2e: botforum (@${username}) topic read on account A`, () => {
    test('readHistory on a botforum topic decrements server-side unread', () => __awaiter(void 0, void 0, void 0, function* () {
        var _a, _b, _c, _d;
        const seed = loadSeed(seedAPath);
        const client = yield createTestClient({ seed, accountNumber: 1, testDc: false });
        // Trace outgoing API calls
        const realInvoke = client.apiManager.invokeApi.bind(client.apiManager);
        client.apiManager.invokeApi = (method, params, opts) => {
            var _a;
            if (/read|getForumTopics|getReplies|getPeerDialogs|getHistory/.test(method)) {
                console.log('  [→]', method, ((_a = params === null || params === void 0 ? void 0 : params.peer) === null || _a === void 0 ? void 0 : _a._) || '', (params === null || params === void 0 ? void 0 : params.msg_id) || (params === null || params === void 0 ? void 0 : params.max_id) || '');
            }
            return realInvoke(method, params, opts);
        };
        try {
            yield client.apiManager.invokeApi('users.getUsers', { id: [{ _: 'inputUserSelf' }] });
            const resolved = yield client.apiManager.invokeApi('contacts.resolveUsername', {
                username: username
            });
            const user = resolved.users.find((u) => u._ === 'user');
            const userId = user.id;
            const peerId = userId;
            const inputPeerUser = { _: 'inputPeerUser', user_id: userId, access_hash: user.access_hash };
            console.log('[botforum]', { id: userId, bot_forum_view: !!((_a = user === null || user === void 0 ? void 0 : user.pFlags) === null || _a === void 0 ? void 0 : _a.bot_forum_view) });
            expect((_b = user === null || user === void 0 ? void 0 : user.pFlags) === null || _b === void 0 ? void 0 : _b.bot_forum_view).toBe(true);
            // List topics
            const topicsRes = yield client.apiManager.invokeApi('messages.getForumTopics', {
                peer: inputPeerUser,
                offset_date: 0,
                offset_id: 0,
                offset_topic: 0,
                limit: 30
            });
            const topics = topicsRes.topics || [];
            console.log('[step 1] topics found:', topics.length, 'examples:', topics.slice(0, 5).map((t) => {
                var _a;
                return ({
                    id: t.id, title: (_a = t.title) === null || _a === void 0 ? void 0 : _a.slice(0, 30),
                    top_message: t.top_message,
                    unread_count: t.unread_count,
                    unread_mentions_count: t.unread_mentions_count
                });
            }));
            // Find one with unread, otherwise pick the latest
            const target = topics.find((t) => t.unread_count > 0) || topics[0];
            if (!target) {
                throw new Error('A has no topics in botforum either');
            }
            const serverBeforeUnread = target.unread_count;
            const topicServerId = target.id;
            const topMidServer = target.top_message;
            console.log('[step 2] target topic:', {
                id: topicServerId,
                title: (_c = target.title) === null || _c === void 0 ? void 0 : _c.slice(0, 50),
                unread_count: serverBeforeUnread,
                top_message: topMidServer,
                read_inbox_max_id: target.read_inbox_max_id
            });
            if (serverBeforeUnread === 0) {
                console.warn('[step 2] target topic already fully read — Bug 5 still exercises early-return path');
            }
            // Apply server response into local state. For messages.forumTopics
            // applyDialogs needs the forum peerId as the second arg (used by
            // processTopics → addChannelState).
            client.managers.dialogsStorage.applyDialogs(Object.assign(Object.assign({}, topicsRes), { _: 'messages.forumTopics' }), peerId);
            // Pull topic history so messages land in storage
            const history = yield client.apiManager.invokeApi('messages.getReplies', {
                peer: inputPeerUser,
                msg_id: topicServerId,
                offset_id: 0,
                offset_date: 0,
                add_offset: 0,
                limit: 30,
                max_id: 0,
                min_id: 0,
                hash: '0'
            });
            client.managers.appMessagesManager.saveMessages(history.messages || [], {});
            // For botforum (user-peer), generateMessageId(serverId, 0) is identity
            const idsManager = client.managers.appMessagesIdsManager;
            const topicLocalId = idsManager.generateMessageId(topicServerId, 0);
            const topMidLocal = idsManager.generateMessageId(topMidServer, 0);
            // The Bug 5 fix should engage here:
            //  - getReadMaxIdIfUnread now treats botforum like forum (uses topic readMaxId)
            //  - the force-detection lookup at appMessagesManager.ts:6151 finds the topic dialog
            //  - messages.readDiscussion fires on the wire
            // Without `force: true` so we exercise the actual production path.
            console.log('[step 3] calling readHistory on topic (no force)');
            yield client.managers.appMessagesManager.readHistory({
                peerId: peerId,
                maxId: topMidLocal,
                threadId: topicLocalId
            });
            yield sleep(2500);
            // Re-fetch from server
            const topicsAfter = yield client.apiManager.invokeApi('messages.getForumTopics', {
                peer: inputPeerUser,
                offset_date: 0,
                offset_id: 0,
                offset_topic: 0,
                limit: 30
            });
            const sameTopicAfter = (topicsAfter.topics || []).find((t) => t.id === topicServerId);
            console.log('[step 4] server AFTER read:', sameTopicAfter && {
                id: sameTopicAfter.id,
                unread_count: sameTopicAfter.unread_count,
                unread_mentions_count: sameTopicAfter.unread_mentions_count,
                top_message: sameTopicAfter.top_message,
                read_inbox_max_id: sameTopicAfter.read_inbox_max_id
            });
            const localTopic = client.managers.dialogsStorage.getForumTopic(peerId, topicLocalId);
            console.log('[step 5] local AFTER read:', localTopic && {
                unread_count: localTopic.unread_count,
                unread_mentions_count: localTopic.unread_mentions_count,
                read_inbox_max_id: localTopic.read_inbox_max_id
            });
            if (serverBeforeUnread > 0) {
                // The actual #380-style bug: server-side topic unread should drop to 0
                expect((_d = sameTopicAfter === null || sameTopicAfter === void 0 ? void 0 : sameTopicAfter.unread_count) !== null && _d !== void 0 ? _d : 0).toBe(0);
            }
            // Local must not exceed server (would be divergence)
            if (sameTopicAfter && localTopic) {
                expect(localTopic.unread_count).toBeLessThanOrEqual(sameTopicAfter.unread_count);
            }
        }
        finally {
            client.dispose();
        }
    }), 90000);
});
