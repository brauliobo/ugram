/*
 * Type-guard tests for GroupCallsController.joinConference. The method must:
 *   - accept all three `InputGroupCall` constructor variants:
 *       inputGroupCall(id, access_hash) — canonical
 *       inputGroupCallSlug(slug)        — invite-link join
 *       inputGroupCallInviteMessage(msg_id) — invite-message join
 *   - reject any other tag with an informative `unsupported call ref kind`
 *     error before touching the worker or polling the chain.
 *
 * We stub `EncryptWorkerHost` and mock `appCallsManager.getGroupCallChainBlocks`
 * so the call exits with a sentinel error AFTER the guard, letting us assert
 * "the guard passed" without dragging in the SFU / streamManager / SDP stack.
 */
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { beforeEach, describe, expect, it, vi } from 'vitest';
// Replace the e2e worker with a no-op host so `new EncryptWorkerHost()` doesn't
// spawn a real Web Worker (which jsdom can't run). Must be hoisted via `vi.mock`
// before the controller import.
vi.mock('@lib/calls/e2e/encryptWorkerHost', () => {
    class EncryptWorkerHost {
        createZeroBlock(_args) {
            return __awaiter(this, void 0, void 0, function* () {
                // Unreachable in these tests — the chain-blocks mock throws first.
                return new Uint8Array(0);
            });
        }
        createSelfAddBlock(_args) {
            return __awaiter(this, void 0, void 0, function* () {
                return new Uint8Array(0);
            });
        }
        terminate() {
            return __awaiter(this, void 0, void 0, function* () { });
        }
    }
    return { EncryptWorkerHost };
});
import groupCallsController from '@lib/calls/groupCallsController';
import {mockBackend} from '@/tests/helpers/mockBackend';
const SENTINEL_MESSAGE = '__guard_passed_sentinel__';
function installManagers(opts) {
    var _a;
    const appCallsManagerMock = {
        getGroupCallChainBlocks: (_a = opts.chainBlocksImpl) !== null && _a !== void 0 ? _a : (() => __awaiter(this, void 0, void 0, function* () {
            throw new Error(SENTINEL_MESSAGE);
        }))
    };
    const apiUpdatesManagerMock = {
        processUpdateMessage: () => { }
    };
    Object.assign(groupCallsController, {
        managers: ((__m) => { mockBackend({calls: {...__m.appCallsManager, ...(__m.appCallsManager?.getCallInput ? {resolveCallRef: __m.appCallsManager.getCallInput} : {}), ...(__m.appCallsManager?.savePhonePhoneCall ? {saveCallState: __m.appCallsManager.savePhonePhoneCall} : {})}, session: {...__m.apiUpdatesManager, ...(__m.apiUpdatesManager?.attach ? {attachUpdates: __m.apiUpdatesManager.attach} : {}), ...(__m.apiUpdatesManager?.forceGetDifference ? {syncUpdates: __m.apiUpdatesManager.forceGetDifference} : {}), ...(__m.apiUpdatesManager?.processUpdateMessage ? {processUpdate: __m.apiUpdatesManager.processUpdateMessage} : {})}}); return __m; })({
            appCallsManager: appCallsManagerMock,
            apiUpdatesManager: apiUpdatesManagerMock
        }),
        log: Object.assign(() => { }, { warn: () => { }, error: () => { }, info: () => { }, debug: () => { } }),
        audioAsset: {
            createAudio: () => { },
            play: () => { },
            stop: () => { },
            playWithTimeout: () => { },
            cancelDelayedPlay: () => { }
        }
    });
}
const SELF_USER_ID = BigInt(1234);
describe('GroupCallsController.joinConference — InputGroupCall type guard', () => {
    beforeEach(() => {
        installManagers({});
    });
    it('accepts inputGroupCall(id, access_hash) — guard does not throw', () => __awaiter(void 0, void 0, void 0, function* () {
        const input = { _: 'inputGroupCall', id: '777', access_hash: '888' };
        // Reaching the sentinel means we got past the guard, into
        // `fetchLastConferenceBlock` — exactly what we want to assert.
        yield expect(groupCallsController.joinConference({ input, selfUserId: SELF_USER_ID })).rejects.toThrow(SENTINEL_MESSAGE);
    }));
    it('accepts inputGroupCallSlug — guard does not throw', () => __awaiter(void 0, void 0, void 0, function* () {
        const input = { _: 'inputGroupCallSlug', slug: 'invite-link-slug' };
        yield expect(groupCallsController.joinConference({ input, selfUserId: SELF_USER_ID })).rejects.toThrow(SENTINEL_MESSAGE);
    }));
    it('accepts inputGroupCallInviteMessage — guard does not throw', () => __awaiter(void 0, void 0, void 0, function* () {
        const input = { _: 'inputGroupCallInviteMessage', msg_id: 555 };
        yield expect(groupCallsController.joinConference({ input, selfUserId: SELF_USER_ID })).rejects.toThrow(SENTINEL_MESSAGE);
    }));
    it('rejects any other tag with an informative error', () => __awaiter(void 0, void 0, void 0, function* () {
        // Cast through `any` — the type itself forbids the bad shape, but the
        // server could theoretically send any tag and we want defence-in-depth.
        const bogusInput = { _: 'inputGroupCallBogus', whatever: 1 };
        yield expect(groupCallsController.joinConference({ input: bogusInput, selfUserId: SELF_USER_ID })).rejects.toThrow(/unsupported call ref kind/);
        // And the bad-tag error must mention the offending kind so logs are
        // actionable.
        yield expect(groupCallsController.joinConference({ input: bogusInput, selfUserId: SELF_USER_ID })).rejects.toThrow(/inputGroupCallBogus/);
    }));
    it('passes the input through to getGroupCallChainBlocks unchanged', () => __awaiter(void 0, void 0, void 0, function* () {
        // Side-channel assert: the chain-blocks mock receives the same object we
        // handed `joinConference`. Confirms there's no accidental rewriting of
        // slug/inviteMessage to the canonical id-form by the controller.
        const seen = [];
        installManagers({
            chainBlocksImpl: (input) => __awaiter(void 0, void 0, void 0, function* () {
                seen.push(input);
                throw new Error(SENTINEL_MESSAGE);
            })
        });
        const slugInput = { _: 'inputGroupCallSlug', slug: 'test-slug' };
        yield expect(groupCallsController.joinConference({ input: slugInput, selfUserId: SELF_USER_ID })).rejects.toThrow(SENTINEL_MESSAGE);
        expect(seen.length).toBe(1);
        expect(seen[0]).toEqual(slugInput);
    }));
});
