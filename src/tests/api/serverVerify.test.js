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
            o[k] = String(v).slice(0, 30);
    }
    return o;
}
describeOrSkip('server-verified mention reads (issue #380)', () => {
    test('Bug 6 e2e: server-side unread_mentions_count drops to 0 after readMessages', () => __awaiter(void 0, void 0, void 0, function* () {
        var _a, _b;
        const seedA = loadSeed(seedAPath);
        const seedB = loadSeed(seedBPath);
        const dual = yield createDualClients({ seedA, seedB, testDc: process.env.TG_API_PROD_DC !== '1' });
        let createdChatId;
        // Trace B's outgoing API calls so we can see what actually went over the wire.
        const realInvokeB = dual.B.apiManager.invokeApi.bind(dual.B.apiManager);
        dual.B.apiManager.invokeApi = (method, params, opts) => {
            console.log('  [B → server]', method, summarize(params));
            const p = realInvokeB(method, params, opts);
            p.then((r) => {
                console.log('  [B ← server]', method, 'OK', (r === null || r === void 0 ? void 0 : r._) || (Array.isArray(r) ? `[${r.length}]` : typeof r));
            }, (err) => {
                console.warn('  [B ← server]', method, 'ERR', (err === null || err === void 0 ? void 0 : err.type) || (err === null || err === void 0 ? void 0 : err.message) || err);
            });
            return p;
        };
        try {
            // 0. Make sure each side knows its own User (saveMessages reads getSelf().id)
            yield Promise.all([
                dual.A.apiManager.invokeApi('users.getUsers', { id: [{ _: 'inputUserSelf' }] }),
                dual.B.apiManager.invokeApi('users.getUsers', { id: [{ _: 'inputUserSelf' }] })
            ]);
            // 1. B's username
            const bMe = (yield dual.B.apiManager.invokeApi('users.getUsers', { id: [{ _: 'inputUserSelf' }] }))[0];
            const usernameB = bMe === null || bMe === void 0 ? void 0 : bMe.username;
            if (!usernameB)
                throw new Error('B has no username; needed to add to a fresh group');
            console.log('[step 1] B is', bMe === null || bMe === void 0 ? void 0 : bMe.id, '@' + usernameB);
            // 2. A resolves B by username -> InputUser with access_hash
            const resolved = yield dual.A.apiManager.invokeApi('contacts.resolveUsername', {
                username: usernameB
            });
            const bResolvedUser = resolved.users.find((u) => u.id === bMe.id);
            const bInputUser = {
                _: 'inputUser',
                user_id: bResolvedUser.id,
                access_hash: bResolvedUser.access_hash
            };
            console.log('[step 2] A resolved @' + usernameB, '-> id', bResolvedUser.id);
            // 3. A creates a small group with B as member
            const title = 'tweb-test-' + Date.now();
            const created = yield dual.A.apiManager.invokeApi('messages.createChat', {
                users: [bInputUser],
                title,
                ttl_period: 0
            });
            const updates = created.updates || created;
            const newChat = (updates.chats || []).find((c) => c._ === 'chat' || c._ === 'channel');
            createdChatId = newChat === null || newChat === void 0 ? void 0 : newChat.id;
            console.log('[step 3] A created chat', title, '-> id', createdChatId);
            if (!createdChatId) {
                throw new Error('Failed to create chat: ' + JSON.stringify(updates).slice(0, 300));
            }
            // 4. A sends message with @mention entity
            const messageText = '@' + usernameB + ' test mention #' + Date.now();
            yield dual.A.apiManager.invokeApi('messages.sendMessage', {
                peer: { _: 'inputPeerChat', chat_id: createdChatId },
                message: messageText,
                random_id: randomLongStr(),
                entities: [{
                        _: 'messageEntityMention',
                        offset: 0,
                        length: ('@' + usernameB).length
                    }]
            });
            console.log('[step 4] A sent:', messageText);
            // 5. Give server a moment to fan out the update
            yield sleep(2000);
            // 6. B fetches the dialog from server (truth source)
            const bDialogPeer = {
                _: 'inputDialogPeer',
                peer: { _: 'inputPeerChat', chat_id: createdChatId }
            };
            const bDialogsBefore = yield dual.B.apiManager.invokeApi('messages.getPeerDialogs', {
                peers: [bDialogPeer]
            });
            const serverBefore = bDialogsBefore.dialogs[0];
            console.log('[step 6] server BEFORE read:', {
                unread_count: serverBefore === null || serverBefore === void 0 ? void 0 : serverBefore.unread_count,
                unread_mentions_count: serverBefore === null || serverBefore === void 0 ? void 0 : serverBefore.unread_mentions_count,
                top_message: serverBefore === null || serverBefore === void 0 ? void 0 : serverBefore.top_message
            });
            expect(serverBefore === null || serverBefore === void 0 ? void 0 : serverBefore.unread_mentions_count).toBeGreaterThanOrEqual(1);
            // 7. Apply the dialogs response into B's local state so the local-apply
            //    path (the one Bug 6 fixes) actually has the dialog + message present.
            dual.B.managers.dialogsStorage.applyDialogs(bDialogsBefore);
            const groupPeerId = (-createdChatId);
            // 8. Pull the actual chat history (so the mention message lands in
            //    historyMessagesStorage — same as bubbles.ts does on chat open).
            const history = yield dual.B.apiManager.invokeApi('messages.getHistory', {
                peer: { _: 'inputPeerChat', chat_id: createdChatId },
                offset_id: 0,
                offset_date: 0,
                add_offset: 0,
                limit: 30,
                max_id: 0,
                min_id: 0,
                hash: '0'
            });
            dual.B.managers.appMessagesManager.saveMessages(history.messages, {});
            // Find the actual mention text message in history (top_message can be
            // a "user added" service message inserted by the server after createChat).
            const mentionMsg = history.messages.find((m) => {
                var _a, _b;
                return m._ === 'message' &&
                    (((_a = m.pFlags) === null || _a === void 0 ? void 0 : _a.mentioned) || ((_b = m.entities) === null || _b === void 0 ? void 0 : _b.some((e) => e._ === 'messageEntityMention')));
            });
            if (!mentionMsg) {
                console.warn('[debug] history.messages =', history.messages.map((m) => { var _a, _b; return ({ _: m._, id: m.id, action: (_a = m.action) === null || _a === void 0 ? void 0 : _a._, mentioned: (_b = m.pFlags) === null || _b === void 0 ? void 0 : _b.mentioned }); }));
                throw new Error('Could not find mention message in history');
            }
            const mentionServerMid = mentionMsg.id;
            const mentionLocalMid = dual.B.managers.appMessagesIdsManager.generateMessageId(mentionServerMid, 0);
            console.log('[step 8] mention message id:', mentionServerMid, 'local mid:', mentionLocalMid);
            // 9. B fires real readMessages (no stub). This is the path #380 covers.
            // The fix in readMessages should also fire messages.readMentions
            // automatically when any of the read mids is a mention.
            yield dual.B.managers.appMessagesManager.readMessages(groupPeerId, [mentionLocalMid]);
            // also fire history-read so the dialog is fully marked read
            yield dual.B.managers.appMessagesManager.readHistory({
                peerId: groupPeerId,
                maxId: mentionLocalMid,
                force: true
            });
            // 10. Give server time to register the read
            yield sleep(2000);
            // 11. Re-fetch the dialog from server to learn the truth
            const bDialogsAfter = yield dual.B.apiManager.invokeApi('messages.getPeerDialogs', {
                peers: [bDialogPeer]
            });
            const serverAfter = bDialogsAfter.dialogs[0];
            console.log('[step 11] server AFTER read:', {
                unread_count: serverAfter === null || serverAfter === void 0 ? void 0 : serverAfter.unread_count,
                unread_mentions_count: serverAfter === null || serverAfter === void 0 ? void 0 : serverAfter.unread_mentions_count,
                top_message: serverAfter === null || serverAfter === void 0 ? void 0 : serverAfter.top_message
            });
            // 12. Local state on B side
            const localDialog = dual.B.managers.dialogsStorage.getDialogOnly(groupPeerId);
            console.log('[step 12] local AFTER read:', {
                unread_count: localDialog === null || localDialog === void 0 ? void 0 : localDialog.unread_count,
                unread_mentions_count: localDialog === null || localDialog === void 0 ? void 0 : localDialog.unread_mentions_count
            });
            expect((_a = serverAfter === null || serverAfter === void 0 ? void 0 : serverAfter.unread_mentions_count) !== null && _a !== void 0 ? _a : 0).toBe(0);
            expect((_b = localDialog === null || localDialog === void 0 ? void 0 : localDialog.unread_mentions_count) !== null && _b !== void 0 ? _b : 0).toBe(0);
        }
        finally {
            // Cleanup: A (creator) deletes the chat for both sides.
            if (createdChatId !== undefined) {
                try {
                    yield dual.A.apiManager.invokeApi('messages.deleteChat', { chat_id: createdChatId });
                    console.log('[cleanup] A deleteChat ok');
                }
                catch (err) {
                    console.warn('[cleanup] A deleteChat failed:', (err === null || err === void 0 ? void 0 : err.type) || (err === null || err === void 0 ? void 0 : err.message) || err);
                }
                // B also clears its inbox copy (without revoke — non-admins cannot revoke chat)
                try {
                    yield dual.B.apiManager.invokeApi('messages.deleteHistory', {
                        peer: { _: 'inputPeerChat', chat_id: createdChatId },
                        max_id: 0
                    });
                }
                catch (_c) { }
            }
            dual.dispose();
        }
    }), 90000);
});
