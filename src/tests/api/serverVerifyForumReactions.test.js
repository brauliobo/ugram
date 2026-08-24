var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createDualClients, loadSeed } from './dualHarness';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
// Server-verified end-to-end test for the forum-topic reaction/mention badge.
//
// Bug: in forum topics `unread_reactions_count` never cleared. The per-message
// read path (readMessages -> updateChannelReadMessagesContents) re-dispatched a
// synthetic `updateMessageReactions` WITHOUT `top_msg_id`, so the local count
// landed on the parent forum dialog instead of the topic, and `readMessages`
// read the "had unread reactions" flag off the parent dialog (always 0 for a
// forum) so the dedicated server-side `messages.readReactions` never fired.
//
// This test creates a real forum + topic with two accounts, makes account B
// react to (and reply-mention) account A's message inside the topic, then has
// account A read them and asserts BOTH the server-side and local topic counters
// drop to 0 — for reactions AND mentions (unread_count is the control).
const ENABLED = process.env.TG_API_E2E === '1';
const seedAPath = process.env.TG_API_SEED || './tmp/seed.json';
const seedBPath = process.env.TG_API_SEED_B || './tmp/seed-b.json';
const describeOrSkip = ENABLED ? describe : describe.skip;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const randomLongStr = () => String(Math.floor(Math.random() * 1e15));
function summarize(params) {
    if (!params || typeof params !== 'object')
        return params;
    const o = {};
    for (const k of Object.keys(params).slice(0, 6)) {
        const v = params[k];
        if (v == null)
            o[k] = v;
        else if (Array.isArray(v))
            o[k] = `[len=${v.length}]`;
        else if (typeof v === 'object')
            o[k] = v._ || '{…}';
        else
            o[k] = String(v).slice(0, 40);
    }
    return o;
}
describeOrSkip('server-verified forum-topic reaction/mention reads', () => {
    test('topic unread_reactions_count + unread_mentions_count drop to 0 after readMessages', () => __awaiter(void 0, void 0, void 0, function* () {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s;
        const seedA = loadSeed(seedAPath);
        const seedB = loadSeed(seedBPath);
        const dual = yield createDualClients({ seedA, seedB, testDc: process.env.TG_API_PROD_DC !== '1' });
        let channelId;
        let channelAccessHash;
        // Trace what actually goes over the wire from A (the reader). The fix is
        // proven if `messages.readReactions` (with top_msg_id) appears here.
        const realInvokeA = dual.A.apiManager.invokeApi.bind(dual.A.apiManager);
        const aCalls = [];
        dual.A.apiManager.invokeApi = (method, params, opts) => {
            if (method === 'messages.readReactions' || method === 'messages.readMentions') {
                aCalls.push({ method, params });
                console.log('  [A → server]', method, summarize(params));
            }
            return realInvokeA(method, params, opts);
        };
        const aInputChannel = () => ({ _: 'inputChannel', channel_id: channelId, access_hash: channelAccessHash });
        const aInputPeer = () => ({ _: 'inputPeerChannel', channel_id: channelId, access_hash: channelAccessHash });
        try {
            // 0. Make sure each side knows its own User (saveMessages reads getSelf().id).
            const [aMe, bMe] = yield Promise.all([
                dual.A.apiManager.invokeApi('users.getUsers', { id: [{ _: 'inputUserSelf' }] }).then((u) => u[0]),
                dual.B.apiManager.invokeApi('users.getUsers', { id: [{ _: 'inputUserSelf' }] }).then((u) => u[0])
            ]);
            const usernameA = aMe === null || aMe === void 0 ? void 0 : aMe.username;
            const usernameB = bMe === null || bMe === void 0 ? void 0 : bMe.username;
            console.log('[0] A =', aMe === null || aMe === void 0 ? void 0 : aMe.id, usernameA ? '@' + usernameA : '(no username)', '| B =', bMe === null || bMe === void 0 ? void 0 : bMe.id, usernameB ? '@' + usernameB : '(no username)');
            if (!usernameB)
                throw new Error('B needs a username so A can add it to a fresh forum');
            // 0b. A resolves B -> InputUser (with access_hash valid for A).
            const resolvedB = yield dual.A.apiManager.invokeApi('contacts.resolveUsername', { username: usernameB });
            const bResolved = resolvedB.users.find((u) => u.id === bMe.id);
            const bInputUser = { _: 'inputUser', user_id: bResolved.id, access_hash: bResolved.access_hash };
            // 1. A creates a FORUM supergroup (megagroup + forum flag).
            const title = 'tweb-forum-test-' + Date.now();
            const created = yield dual.A.apiManager.invokeApi('channels.createChannel', {
                megagroup: true,
                forum: true,
                title,
                about: ''
            });
            dual.A.managers.apiUpdatesManager.processUpdateMessage(created);
            const newChannel = (created.chats || []).find((c) => c._ === 'channel');
            channelId = newChannel === null || newChannel === void 0 ? void 0 : newChannel.id;
            channelAccessHash = newChannel === null || newChannel === void 0 ? void 0 : newChannel.access_hash;
            if (!channelId)
                throw new Error('forum create failed: ' + JSON.stringify(created).slice(0, 300));
            const channelPeerId = (-channelId);
            console.log('[1] A created forum', title, '-> id', channelId, 'forum:', (_a = newChannel === null || newChannel === void 0 ? void 0 : newChannel.pFlags) === null || _a === void 0 ? void 0 : _a.forum);
            // 2. A creates a topic (manager method populates A's local topic + returns
            //    the ENCODED topic id). Derive the raw server id for API calls.
            const topicId = yield dual.A.managers.appMessagesManager.createForumTopic({
                peerId: channelPeerId,
                title: 'Reactions topic',
                iconColor: 0x6FB9F0,
                iconEmojiId: '0'
            });
            const topicServerId = getServerMessageId(topicId);
            console.log('[2] A created topic, encoded id', topicId, 'server id', topicServerId);
            // 3. A posts a message INTO the topic — this is the message B will react to
            //    (unread reactions are reactions to OUR OWN messages).
            const aMsgRes = yield dual.A.apiManager.invokeApi('messages.sendMessage', {
                peer: aInputPeer(),
                message: 'A: message inside the topic ' + Date.now(),
                random_id: randomLongStr(),
                reply_to: { _: 'inputReplyToMessage', reply_to_msg_id: topicServerId, top_msg_id: topicServerId }
            });
            const aMsgUpdate = (aMsgRes.updates || []).find((u) => u._ === 'updateNewChannelMessage' || u._ === 'updateNewMessage' || u._ === 'updateMessageID');
            const aMsgServerId = (_d = (_c = ((_b = aMsgUpdate === null || aMsgUpdate === void 0 ? void 0 : aMsgUpdate.message) === null || _b === void 0 ? void 0 : _b.id)) !== null && _c !== void 0 ? _c : aMsgRes.id) !== null && _d !== void 0 ? _d : (aMsgRes.updates || []).map((u) => { var _a; return (_a = u.message) === null || _a === void 0 ? void 0 : _a.id; }).find(Boolean);
            console.log('[3] A posted in topic, msg id', aMsgServerId);
            if (!aMsgServerId)
                throw new Error('could not determine A message id: ' + JSON.stringify(aMsgRes).slice(0, 300));
            // 4. A adds B to the forum (A is the creator/admin). Then B discovers its
            //    OWN access_hash for the channel from its dialog list — a private
            //    supergroup's access_hash is per-user.
            yield dual.A.apiManager.invokeApi('channels.inviteToChannel', {
                channel: aInputChannel(),
                users: [bInputUser]
            });
            console.log('[4] A invited B');
            yield sleep(2000);
            const bDialogs = yield dual.B.apiManager.invokeApi('messages.getDialogs', {
                offset_date: 0,
                offset_id: 0,
                offset_peer: { _: 'inputPeerEmpty' },
                limit: 50,
                hash: '0'
            });
            const bChannelAccessHash = (_e = (bDialogs.chats || []).find((c) => c.id === channelId)) === null || _e === void 0 ? void 0 : _e.access_hash;
            if (bChannelAccessHash === undefined)
                throw new Error('B failed to obtain channel access_hash from dialogs');
            const bInputPeer = { _: 'inputPeerChannel', channel_id: channelId, access_hash: bChannelAccessHash };
            console.log('[4] B obtained channel access_hash');
            // 5. B reacts to A's message (-> A gets an unread reaction in the topic).
            yield dual.B.apiManager.invokeApi('messages.sendReaction', {
                peer: bInputPeer,
                msg_id: aMsgServerId,
                reaction: [{ _: 'reactionEmoji', emoticon: '\u{1F44D}' }]
            });
            console.log('[5] B reacted to A message');
            // 6. B replies to A's message inside the topic (a reply to your message is
            //    an unread mention). Add an @username text-mention too when available.
            const mentionText = usernameA ?
                ('@' + usernameA + ' B: reply-mention') :
                'B: reply-mention';
            const mentionEntities = usernameA ?
                [{ _: 'messageEntityMention', offset: 0, length: ('@' + usernameA).length }] :
                undefined;
            const bMsgRes = yield dual.B.apiManager.invokeApi('messages.sendMessage', {
                peer: bInputPeer,
                message: mentionText,
                random_id: randomLongStr(),
                reply_to: { _: 'inputReplyToMessage', reply_to_msg_id: aMsgServerId, top_msg_id: topicServerId },
                entities: mentionEntities
            });
            const bMsgServerId = (_f = (bMsgRes.updates || []).map((u) => { var _a; return (_a = u.message) === null || _a === void 0 ? void 0 : _a.id; }).find(Boolean)) !== null && _f !== void 0 ? _f : bMsgRes.id;
            console.log('[6] B replied/mentioned, msg id', bMsgServerId);
            // 7. Let the server fan the reaction + mention out.
            yield sleep(2500);
            // 8. A loads the topic from the server (truth source AND populates A's local
            //    topic dialog with the counters). Then loads the topic history so the
            //    reaction/mention messages are in A's local message storage.
            const topicBefore = yield dual.A.managers.dialogsStorage.getForumTopicById(channelPeerId, topicId);
            console.log('[8] topic BEFORE read:', {
                unread_count: topicBefore === null || topicBefore === void 0 ? void 0 : topicBefore.unread_count,
                unread_mentions_count: topicBefore === null || topicBefore === void 0 ? void 0 : topicBefore.unread_mentions_count,
                unread_reactions_count: topicBefore === null || topicBefore === void 0 ? void 0 : topicBefore.unread_reactions_count
            });
            const replies = yield dual.A.apiManager.invokeApi('messages.getReplies', {
                peer: aInputPeer(),
                msg_id: topicServerId,
                offset_id: 0,
                offset_date: 0,
                add_offset: 0,
                limit: 50,
                max_id: 0,
                min_id: 0,
                hash: '0'
            });
            dual.A.managers.appPeersManager.saveApiPeers(replies);
            dual.A.managers.appMessagesManager.saveMessages(replies.messages, {});
            const idsMgr = dual.A.managers.appMessagesIdsManager;
            const aMsgLocalMid = idsMgr.generateMessageId(aMsgServerId, channelId);
            const bMsgLocalMid = bMsgServerId ? idsMgr.generateMessageId(bMsgServerId, channelId) : undefined;
            // Sanity: confirm A actually sees the unread reaction + mention locally.
            const aMsgLocal = dual.A.managers.appMessagesManager.getMessageByPeer(channelPeerId, aMsgLocalMid);
            const bMsgLocal = bMsgLocalMid && dual.A.managers.appMessagesManager.getMessageByPeer(channelPeerId, bMsgLocalMid);
            const aMsgUnreadReaction = (_h = (_g = aMsgLocal === null || aMsgLocal === void 0 ? void 0 : aMsgLocal.reactions) === null || _g === void 0 ? void 0 : _g.recent_reactions) === null || _h === void 0 ? void 0 : _h.some((r) => { var _a; return (_a = r.pFlags) === null || _a === void 0 ? void 0 : _a.unread; });
            console.log('[8] local A msg unread reaction =', !!aMsgUnreadReaction, '| local B msg mentioned/media_unread =', !!((_j = bMsgLocal === null || bMsgLocal === void 0 ? void 0 : bMsgLocal.pFlags) === null || _j === void 0 ? void 0 : _j.mentioned), '/', !!((_k = bMsgLocal === null || bMsgLocal === void 0 ? void 0 : bMsgLocal.pFlags) === null || _k === void 0 ? void 0 : _k.media_unread));
            expect((_l = topicBefore === null || topicBefore === void 0 ? void 0 : topicBefore.unread_reactions_count) !== null && _l !== void 0 ? _l : 0).toBeGreaterThanOrEqual(1);
            // 9. A reads the content of both messages — the exact path bubbles.ts drives
            //    when the messages scroll into view. Then a history read to fully catch up.
            const readMids = [aMsgLocalMid, bMsgLocalMid].filter(Boolean);
            yield dual.A.managers.appMessagesManager.readMessages(channelPeerId, readMids);
            yield dual.A.managers.appMessagesManager.readHistory({
                peerId: channelPeerId,
                maxId: Math.max(...readMids),
                threadId: topicId,
                force: true
            });
            // 10. Let the server register the reads.
            yield sleep(2500);
            // 11. Truth source: re-fetch the topic straight from the server.
            const after = yield dual.A.apiManager.invokeApi('messages.getForumTopicsByID', {
                peer: aInputPeer(),
                topics: [topicServerId]
            });
            const serverTopic = (after.topics || []).find((t) => t._ === 'forumTopic');
            console.log('[11] topic AFTER read — SERVER:', {
                unread_count: serverTopic === null || serverTopic === void 0 ? void 0 : serverTopic.unread_count,
                unread_mentions_count: serverTopic === null || serverTopic === void 0 ? void 0 : serverTopic.unread_mentions_count,
                unread_reactions_count: serverTopic === null || serverTopic === void 0 ? void 0 : serverTopic.unread_reactions_count
            });
            // 12. Local state on A's side.
            const localTopic = dual.A.managers.dialogsStorage.getForumTopic(channelPeerId, topicId);
            console.log('[12] topic AFTER read — LOCAL:', {
                unread_count: localTopic === null || localTopic === void 0 ? void 0 : localTopic.unread_count,
                unread_mentions_count: localTopic === null || localTopic === void 0 ? void 0 : localTopic.unread_mentions_count,
                unread_reactions_count: localTopic === null || localTopic === void 0 ? void 0 : localTopic.unread_reactions_count
            });
            console.log('[trace] A dedicated read calls:', aCalls.map((c) => { var _a; return c.method + '(top_msg_id=' + ((_a = c.params) === null || _a === void 0 ? void 0 : _a.top_msg_id) + ')'; }));
            // The reported bug: reactions in a topic.
            expect((_m = serverTopic === null || serverTopic === void 0 ? void 0 : serverTopic.unread_reactions_count) !== null && _m !== void 0 ? _m : 0).toBe(0);
            expect((_o = localTopic === null || localTopic === void 0 ? void 0 : localTopic.unread_reactions_count) !== null && _o !== void 0 ? _o : 0).toBe(0);
            // The dedicated topic-scoped server reset must have fired.
            expect(aCalls.some((c) => { var _a; return c.method === 'messages.readReactions' && ((_a = c.params) === null || _a === void 0 ? void 0 : _a.top_msg_id) === topicServerId; })).toBe(true);
            // The other counters must clear too (control + sibling counter).
            expect((_p = serverTopic === null || serverTopic === void 0 ? void 0 : serverTopic.unread_mentions_count) !== null && _p !== void 0 ? _p : 0).toBe(0);
            expect((_q = localTopic === null || localTopic === void 0 ? void 0 : localTopic.unread_mentions_count) !== null && _q !== void 0 ? _q : 0).toBe(0);
            expect((_r = serverTopic === null || serverTopic === void 0 ? void 0 : serverTopic.unread_count) !== null && _r !== void 0 ? _r : 0).toBe(0);
            expect((_s = localTopic === null || localTopic === void 0 ? void 0 : localTopic.unread_count) !== null && _s !== void 0 ? _s : 0).toBe(0);
        }
        finally {
            if (channelId !== undefined && channelAccessHash !== undefined) {
                try {
                    yield dual.A.apiManager.invokeApi('channels.deleteChannel', {
                        channel: aInputChannel()
                    });
                    console.log('[cleanup] A deleteChannel ok');
                }
                catch (err) {
                    console.warn('[cleanup] A deleteChannel failed:', (err === null || err === void 0 ? void 0 : err.type) || (err === null || err === void 0 ? void 0 : err.message) || err);
                }
            }
            dual.dispose();
        }
    }), 120000);
});
