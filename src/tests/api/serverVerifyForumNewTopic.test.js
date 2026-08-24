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
// Regression guard for forum new-topic propagation to a cached/open list
// (reported as: "a new topic created by another account doesn't appear in the
// already-open topic list").
//
// Scenario: B is a member of the forum and has its topic list loaded (cached +
// `count` set). A creates a new topic. The server pushes the topic-create
// service message (updateNewChannelMessage w/ messageActionTopicCreate) to B —
// the same way `getChannelDifference` re-applies new channel messages.
// B's apiUpdatesManager.onUpdateNewMessage must insert the new topic into
// dialogsStorage and dispatch `dialogs_multiupdate` so the open ForumTab list
// renders it.
//
// This test feeds B that update directly (the deterministic equivalent of B
// receiving the live push) and asserts B's storage + event reflect the topic.
// It confirms the manager-level data path is correct end-to-end.
const ENABLED = process.env.TG_API_E2E === '1';
const seedAPath = process.env.TG_API_SEED || './tmp/seed.json';
const seedBPath = process.env.TG_API_SEED_B || './tmp/seed-b.json';
const describeOrSkip = ENABLED ? describe : describe.skip;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const randomLongStr = () => String(Math.floor(Math.random() * 1e15));
describeOrSkip('server-verified forum new-topic propagation to a cached list', () => {
    test('new topic created by A appears in B cached topic list + dispatches dialogs_multiupdate', () => __awaiter(void 0, void 0, void 0, function* () {
        var _a, _b, _c, _d, _e, _f, _g, _h;
        const seedA = loadSeed(seedAPath);
        const seedB = loadSeed(seedBPath);
        const dual = yield createDualClients({ seedA, seedB, testDc: process.env.TG_API_PROD_DC !== '1' });
        let channelId;
        let channelAccessHash;
        const aInputChannel = () => ({ _: 'inputChannel', channel_id: channelId, access_hash: channelAccessHash });
        const aInputPeer = () => ({ _: 'inputPeerChannel', channel_id: channelId, access_hash: channelAccessHash });
        try {
            // 0. self users (saveMessages reads getSelf().id)
            const [aMe, bMe] = yield Promise.all([
                dual.A.apiManager.invokeApi('users.getUsers', { id: [{ _: 'inputUserSelf' }] }).then((u) => u[0]),
                dual.B.apiManager.invokeApi('users.getUsers', { id: [{ _: 'inputUserSelf' }] }).then((u) => u[0])
            ]);
            const usernameB = bMe === null || bMe === void 0 ? void 0 : bMe.username;
            console.log('[0] A =', aMe === null || aMe === void 0 ? void 0 : aMe.id, '| B =', bMe === null || bMe === void 0 ? void 0 : bMe.id, usernameB ? '@' + usernameB : '(no username)');
            if (!usernameB)
                throw new Error('B needs a username so A can add it to a fresh forum');
            const resolvedB = yield dual.A.apiManager.invokeApi('contacts.resolveUsername', { username: usernameB });
            const bResolved = resolvedB.users.find((u) => u.id === bMe.id);
            const bInputUser = { _: 'inputUser', user_id: bResolved.id, access_hash: bResolved.access_hash };
            // 1. A creates a FORUM supergroup.
            const title = 'tweb-forum-newtopic-' + Date.now();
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
                throw new Error('forum create failed');
            const channelPeerId = (-channelId);
            console.log('[1] A created forum -> id', channelId, 'forum:', (_a = newChannel === null || newChannel === void 0 ? void 0 : newChannel.pFlags) === null || _a === void 0 ? void 0 : _a.forum);
            // 2. A creates an existing topic (so the list is non-empty).
            const topic1Id = yield dual.A.managers.appMessagesManager.createForumTopic({
                peerId: channelPeerId,
                title: 'First topic',
                iconColor: 0x6FB9F0,
                iconEmojiId: '0'
            });
            console.log('[2] A created first topic, encoded id', topic1Id);
            // 3. A invites B; B discovers its own access_hash for the channel.
            yield dual.A.apiManager.invokeApi('channels.inviteToChannel', {
                channel: aInputChannel(),
                users: [bInputUser]
            });
            console.log('[3] A invited B');
            yield sleep(2000);
            const bDialogs = yield dual.B.apiManager.invokeApi('messages.getDialogs', {
                offset_date: 0,
                offset_id: 0,
                offset_peer: { _: 'inputPeerEmpty' },
                limit: 50,
                hash: '0'
            });
            // saving the dialog list into B's storage (so B has the forum's MAIN dialog)
            dual.B.managers.appPeersManager.saveApiPeers(bDialogs);
            dual.B.managers.dialogsStorage.applyDialogs(bDialogs);
            const bChannelAccessHash = (_b = (bDialogs.chats || []).find((c) => c.id === channelId)) === null || _b === void 0 ? void 0 : _b.access_hash;
            if (bChannelAccessHash === undefined)
                throw new Error('B failed to obtain channel access_hash from dialogs');
            console.log('[3] B obtained channel access_hash; B has main dialog:', !!dual.B.managers.dialogsStorage.getDialogOnly(channelPeerId));
            // 4. B loads the forum topic list -> "cached and open". Sets folder.count.
            yield dual.B.managers.dialogsStorage.getForumTopicById(channelPeerId, topic1Id).catch(() => { });
            yield sleep(500);
            const bTopicsCacheBefore = dual.B.managers.dialogsStorage.getForumTopicsCache(channelPeerId);
            console.log('[4] B cached topics count:', (_c = bTopicsCacheBefore === null || bTopicsCacheBefore === void 0 ? void 0 : bTopicsCacheBefore.topics) === null || _c === void 0 ? void 0 : _c.size, '| topic1 present:', !!dual.B.managers.dialogsStorage.getForumTopic(channelPeerId, topic1Id));
            // 5. Spy on B's dialogs_multiupdate.
            const multiupdateTopicIds = [];
            dual.B.managers.rootScope.addEventListener('dialogs_multiupdate', (map) => {
                for (const [pid, { topics }] of map) {
                    if (pid !== channelPeerId || !topics)
                        continue;
                    topics.forEach((_t, id) => multiupdateTopicIds.push(id));
                }
            });
            // 6. A creates a NEW topic; capture the updateNewChannelMessage.
            const topic2Title = 'NEW topic ' + Date.now();
            const created2 = yield dual.A.apiManager.invokeApi('messages.createForumTopic', {
                peer: aInputPeer(),
                title: topic2Title,
                icon_color: 0x6FB9F0,
                random_id: randomLongStr()
            });
            const topic2ServerMsg = (_d = (created2.updates || []).find((u) => u._ === 'updateNewChannelMessage')) === null || _d === void 0 ? void 0 : _d.message;
            const topic2ServerId = topic2ServerMsg === null || topic2ServerMsg === void 0 ? void 0 : topic2ServerMsg.id;
            console.log('[6] A created NEW topic, server msg id', topic2ServerId, 'action:', (_e = topic2ServerMsg === null || topic2ServerMsg === void 0 ? void 0 : topic2ServerMsg.action) === null || _e === void 0 ? void 0 : _e._);
            if (!topic2ServerId)
                throw new Error('could not find topic2 create message');
            const topic2EncodedId = dual.B.managers.appMessagesIdsManager.generateMessageId(topic2ServerId, channelId);
            // 7. Feed B the same update the server would push to it (deterministic).
            //    Save only the USERS (for from_id) — saving the chats would clobber B's
            //    per-user channel access_hash with A's and break B's topic fetch.
            if ((_f = created2.users) === null || _f === void 0 ? void 0 : _f.length) {
                dual.B.managers.appUsersManager.saveApiUsers(created2.users);
            }
            const updateForB = JSON.parse(JSON.stringify((created2.updates || []).find((u) => u._ === 'updateNewChannelMessage')));
            // the server marks the message `out` only for A; for B it isn't outgoing.
            if ((_g = updateForB === null || updateForB === void 0 ? void 0 : updateForB.message) === null || _g === void 0 ? void 0 : _g.pFlags) {
                delete updateForB.message.pFlags.out;
                delete updateForB.message.pFlags.is_outgoing;
            }
            console.log('[7] feeding B updateNewChannelMessage; B isForum:', dual.B.managers.appChatsManager.isForum(channelId));
            dual.B.managers.apiUpdatesManager.saveUpdate(updateForB);
            // 8. Let handleNewDialogs (pause 0) + the getForumTopicsByID fetch settle.
            yield sleep(3000);
            // 9. Assert: B's storage has the new topic, and the event fired for it.
            const bTopic2 = dual.B.managers.dialogsStorage.getForumTopic(channelPeerId, topic2EncodedId);
            const bCacheAfter = dual.B.managers.dialogsStorage.getForumTopicsCache(channelPeerId);
            console.log('[9] B topic2 in storage:', !!bTopic2, '| title:', bTopic2 === null || bTopic2 === void 0 ? void 0 : bTopic2.title, '| B cached topics count now:', (_h = bCacheAfter === null || bCacheAfter === void 0 ? void 0 : bCacheAfter.topics) === null || _h === void 0 ? void 0 : _h.size, '| multiupdate topic ids seen:', multiupdateTopicIds);
            expect(bTopic2).toBeTruthy();
            expect(multiupdateTopicIds).toContain(topic2EncodedId);
        }
        finally {
            if (channelId !== undefined && channelAccessHash !== undefined) {
                try {
                    yield dual.A.apiManager.invokeApi('channels.deleteChannel', { channel: aInputChannel() });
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
