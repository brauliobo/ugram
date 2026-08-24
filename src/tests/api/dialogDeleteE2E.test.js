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
// Verifies that a private dialog disappears from local state (dialogsStorage +
// 'dialog_drop' event, which every dialog list in the UI listens to) when:
//   1. the dialog is deleted from ANOTHER SESSION of the same account
//      (simulated by a raw messages.deleteHistory that bypasses the manager
//      stack, so the client only learns about it via updates/getDifference);
//   2. the OTHER SIDE deletes the dialog with revoke=true (delete for both).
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
function trace(client, tag) {
    const realInvoke = client.apiManager.invokeApi.bind(client.apiManager);
    client.apiManager.invokeApi = (method, params, opts) => {
        console.log(`  [${tag} → server]`, method, summarize(params));
        const p = realInvoke(method, params, opts);
        p.then((r) => {
            let extra = '';
            if (method === 'messages.getPeerDialogs') {
                extra = ' dialogs=' + JSON.stringify((r.dialogs || []).map((d) => ({
                    _: d._, top_message: d.top_message, unread: d.unread_count
                })));
            }
            console.log(`  [${tag} ← server]`, method, 'OK', ((r === null || r === void 0 ? void 0 : r._) || typeof r) + extra);
        }, (err) => console.warn(`  [${tag} ← server]`, method, 'ERR', (err === null || err === void 0 ? void 0 : err.type) || (err === null || err === void 0 ? void 0 : err.message) || err));
        return p;
    };
    return realInvoke;
}
describeOrSkip('dialog deletion propagation (other session / other side)', () => {
    test('dialog drops locally on remote deleteHistory', () => __awaiter(void 0, void 0, void 0, function* () {
        const seedA = loadSeed(seedAPath);
        const seedB = loadSeed(seedBPath);
        const dual = yield createDualClients({ seedA, seedB, testDc: process.env.TG_API_PROD_DC !== '1' });
        // A stray AUTH_KEY_DUPLICATED/SESSION_REVOKED makes apiManager.logOut()
        // revoke the seed's auth keys on EVERY dc — never allow that in tests.
        dual.A.managers.apiManager.logOut = () => console.warn('  [A] logOut suppressed');
        dual.B.managers.apiManager.logOut = () => console.warn('  [B] logOut suppressed');
        const realInvokeA = trace(dual.A, 'A');
        const realInvokeB = trace(dual.B, 'B');
        try {
            // 0. selves (saveMessages reads getSelf().id)
            yield Promise.all([
                dual.A.apiManager.invokeApi('users.getUsers', { id: [{ _: 'inputUserSelf' }] }),
                dual.B.apiManager.invokeApi('users.getUsers', { id: [{ _: 'inputUserSelf' }] })
            ]);
            // 1. A resolves B
            const bMe = (yield dual.B.apiManager.invokeApi('users.getUsers', { id: [{ _: 'inputUserSelf' }] }))[0];
            const aMe = (yield dual.A.apiManager.invokeApi('users.getUsers', { id: [{ _: 'inputUserSelf' }] }))[0];
            if (!(bMe === null || bMe === void 0 ? void 0 : bMe.username))
                throw new Error('B has no username');
            const resolved = yield dual.A.apiManager.invokeApi('contacts.resolveUsername', { username: bMe.username });
            const bUser = resolved.users.find((u) => u.id === bMe.id);
            const bInputPeer = { _: 'inputPeerUser', user_id: bUser.id, access_hash: bUser.access_hash };
            const bPeerId = bUser.id.toPeerId(false);
            console.log('[setup] A =', aMe.id, ' B =', bMe.id, '@' + bMe.username, ' bPeerId =', bPeerId);
            // 2. Live updates on A (the observer side in both scenarios)
            dual.A.managers.apiUpdatesManager.attach();
            yield sleep(3000);
            // Trace every update A applies
            const updatesA = dual.A.managers.apiUpdatesManager;
            const realSaveUpdate = updatesA.saveUpdate.bind(updatesA);
            updatesA.saveUpdate = (u) => {
                console.log('  [A update]', u._, u.messages ? `messages=[len=${u.messages.length}]` : '');
                return realSaveUpdate(u);
            };
            // dialog_drop listener — this event is what dialog lists in the UI react to
            const drops = [];
            dual.A.managers.rootScope.addEventListener('dialog_drop', (dialog) => {
                console.log('  [A event] dialog_drop peerId =', dialog === null || dialog === void 0 ? void 0 : dialog.peerId);
                drops.push(dialog === null || dialog === void 0 ? void 0 : dialog.peerId);
            });
            const loadDialogOnA = () => __awaiter(void 0, void 0, void 0, function* () {
                var _a;
                const peerDialogs = yield dual.A.apiManager.invokeApi('messages.getPeerDialogs', {
                    peers: [{ _: 'inputDialogPeer', peer: bInputPeer }]
                });
                dual.A.managers.dialogsStorage.applyDialogs(peerDialogs);
                const history = yield dual.A.apiManager.invokeApi('messages.getHistory', {
                    peer: bInputPeer, offset_id: 0, offset_date: 0, add_offset: 0,
                    limit: 50, max_id: 0, min_id: 0, hash: '0'
                });
                dual.A.managers.appMessagesManager.saveMessages(history.messages, {});
                return { dialog: peerDialogs.dialogs[0], historyCount: (_a = history.count) !== null && _a !== void 0 ? _a : history.messages.length };
            });
            const waitForDrop = (timeoutMs) => __awaiter(void 0, void 0, void 0, function* () {
                const t0 = Date.now();
                while (Date.now() - t0 < timeoutMs) {
                    if (!dual.A.managers.dialogsStorage.getDialogOnly(bPeerId))
                        return true;
                    yield sleep(500);
                }
                return !dual.A.managers.dialogsStorage.getDialogOnly(bPeerId);
            });
            const deleteHistoryLoop = (invoke, peer, revoke) => __awaiter(void 0, void 0, void 0, function* () {
                for (;;) {
                    const affected = yield invoke('messages.deleteHistory', Object.assign({ peer, max_id: 0 }, (revoke ? { revoke: true } : {})));
                    console.log('  [deleteHistory] pts =', affected.pts, 'pts_count =', affected.pts_count, 'offset =', affected.offset);
                    if (!affected.offset)
                        break;
                }
            });
            // ============ CASE 1: deleted from "another session" of account A ============
            console.log('\n===== CASE 1: delete from another session (same account) =====');
            yield dual.A.apiManager.invokeApi('messages.sendMessage', {
                peer: bInputPeer, message: 'tweb-test-dialog-delete case1 #' + Date.now(), random_id: randomLongStr()
            });
            yield sleep(2000);
            const before1 = yield loadDialogOnA();
            console.log('[case1] dialog before:', summarize(before1.dialog), 'history count =', before1.historyCount);
            expect(dual.A.managers.dialogsStorage.getDialogOnly(bPeerId)).toBeTruthy();
            // raw call = the manager stack does NOT know about it (as if another session did it)
            yield deleteHistoryLoop(realInvokeA, bInputPeer, false);
            // the other session's deletion reaches us via getDifference / pushed updates
            updatesA.forceGetDifference();
            const dropped1 = yield waitForDrop(20000);
            const eventFired1 = drops.includes(bPeerId);
            console.log('[case1] dialog dropped from dialogsStorage:', dropped1, '| dialog_drop event fired:', eventFired1);
            expect(dropped1).toBe(true);
            expect(eventFired1).toBe(true);
            // ============ CASE 2: the OTHER SIDE deletes the dialog (revoke) ============
            console.log('\n===== CASE 2: other side deletes with revoke =====');
            drops.length = 0;
            yield dual.A.apiManager.invokeApi('messages.sendMessage', {
                peer: bInputPeer, message: 'tweb-test-dialog-delete case2 #' + Date.now(), random_id: randomLongStr()
            });
            yield sleep(2000);
            const before2 = yield loadDialogOnA();
            console.log('[case2] dialog before:', summarize(before2.dialog), 'history count =', before2.historyCount);
            expect(dual.A.managers.dialogsStorage.getDialogOnly(bPeerId)).toBeTruthy();
            // B finds A's access_hash from its own dialog list
            const bDialogs = yield dual.B.apiManager.invokeApi('messages.getDialogs', {
                offset_date: 0, offset_id: 0, offset_peer: { _: 'inputPeerEmpty' }, limit: 20, hash: '0'
            });
            const aUserFromB = (bDialogs.users || []).find((u) => u.id === aMe.id);
            if (!aUserFromB)
                throw new Error('B cannot find A in its dialogs');
            const aInputPeerFromB = { _: 'inputPeerUser', user_id: aUserFromB.id, access_hash: aUserFromB.access_hash };
            yield deleteHistoryLoop(realInvokeB, aInputPeerFromB, true);
            // first give the live push a chance, then fall back to getDifference
            let dropped2 = yield waitForDrop(15000);
            let via = 'live push';
            if (!dropped2) {
                console.log('[case2] not dropped after live-push window, forcing getDifference');
                updatesA.forceGetDifference();
                dropped2 = yield waitForDrop(10000);
                via = 'getDifference';
            }
            const eventFired2 = drops.includes(bPeerId);
            console.log('[case2] dialog dropped:', dropped2, '(via ' + via + ') | dialog_drop event fired:', eventFired2);
            expect(dropped2).toBe(true);
            expect(eventFired2).toBe(true);
        }
        finally {
            dual.dispose();
        }
    }), 180000);
});
