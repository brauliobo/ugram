/*
 * Conference-sync watchdog (GroupCallInstance) + the manager signal it keys off.
 *
 * Background: a TdE2E conference whose cached `groupCall` goes missing/discarded
 * makes BOTH pollers (pollE2eChain, refreshConferenceParticipants) bail SILENTLY
 * — media keeps flowing but unmutes/joins stop being learned, so a participant
 * who unmutes is seen but not heard (their audio SSRC never enters the e2e recv
 * map). Observed live as a ~19-minute stall that only cleared on manual re-join.
 *
 * The watchdog detects that stall (a poller hasn't reached the server in a
 * while) and forces recovery; these tests pin the wiring deterministically so we
 * don't have to wait for the bug in the wild.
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
// Stub the e2e worker host so importing GroupCallInstance (→ groupCallsController
// → encryptWorkerHost → `?worker`) doesn't try to spawn a real Web Worker.
vi.mock('@lib/calls/e2e/encryptWorkerHost', () => {
    class EncryptWorkerHost {
        terminate() {
            return __awaiter(this, void 0, void 0, function* () { });
        }
    }
    return { EncryptWorkerHost };
});
import GroupCallInstance from '@lib/calls/groupCallInstance';
import { AppGroupCallsManager } from '@lib/appManagers/appGroupCallsManager';
import {mockBackend} from '@/tests/helpers/mockBackend';
const FAKE_CALL = { _: 'groupCall', id: '777', access_hash: '888' };
function makeInstance() {
    const getGroupCallFull = vi.fn(() => __awaiter(this, void 0, void 0, function* () { return FAKE_CALL; }));
    const saveGroupCall = vi.fn(() => __awaiter(this, void 0, void 0, function* () { }));
    const managers = ((__m) => { mockBackend({calls: {...__m.appGroupCallsManager, ...(__m.appGroupCallsManager?.saveApiParticipant ? {saveParticipant: __m.appGroupCallsManager.saveApiParticipant} : {}), ...__m.appCallsManager, ...(__m.appCallsManager?.getCallInput ? {resolveCallRef: __m.appCallsManager.getCallInput} : {}), ...(__m.appCallsManager?.savePhonePhoneCall ? {saveCallState: __m.appCallsManager.savePhonePhoneCall} : {})}, session: {...__m.apiUpdatesManager, ...(__m.apiUpdatesManager?.attach ? {attachUpdates: __m.apiUpdatesManager.attach} : {}), ...(__m.apiUpdatesManager?.forceGetDifference ? {syncUpdates: __m.apiUpdatesManager.forceGetDifference} : {}), ...(__m.apiUpdatesManager?.processUpdateMessage ? {processUpdate: __m.apiUpdatesManager.processUpdateMessage} : {})}}); return __m; })({
        appGroupCallsManager: { getGroupCallFull, saveGroupCall, refreshConferenceParticipants: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return false; })) },
        appCallsManager: {},
        apiUpdatesManager: { processUpdateMessage: () => { } }
    });
    const instance = new GroupCallInstance({ id: '777', chatId: 0, managers });
    // connectionState getter reads connections.main.connection.iceConnectionState.
    instance.connections = { main: { connection: { iceConnectionState: 'connected' } } };
    instance.e2e = {}; // truthy = conference mode
    instance.groupCall = FAKE_CALL;
    // Isolate the watchdog→recovery wiring from the pollers' own internals.
    const pollSpy = vi.spyOn(instance, 'pollE2eChain').mockResolvedValue(undefined);
    const refreshSpy = vi.spyOn(instance, 'refreshConferenceParticipants').mockResolvedValue(undefined);
    return { instance, getGroupCallFull, saveGroupCall, pollSpy, refreshSpy };
}
describe('GroupCallInstance — conference-sync watchdog', () => {
    beforeEach(() => {
        self.__conferenceBug = undefined;
        self.__conferenceBugs = [];
        vi.spyOn(console, 'warn').mockImplementation(() => { });
        // jsdom has no real <audio>.play(); the constructor's fixSafariAudio calls it.
        vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    });
    it('forces recovery + reports a bug when a poller has not reached the server', () => __awaiter(void 0, void 0, void 0, function* () {
        var _a;
        const { instance, getGroupCallFull, saveGroupCall, pollSpy, refreshSpy } = makeInstance();
        instance.lastChainPollAt = 0; // long stale
        instance.lastParticipantsRefreshAt = 0;
        instance.e2eWatchdogTick();
        // Re-seed cache from our copy, force a fresh fetch, re-kick both pollers.
        yield vi.waitFor(() => expect(getGroupCallFull).toHaveBeenCalledWith('777', true));
        expect(saveGroupCall).toHaveBeenCalledTimes(1);
        expect(pollSpy).toHaveBeenCalled();
        expect(refreshSpy).toHaveBeenCalled();
        // User-facing breadcrumb is set so the user knows to export logs.
        expect((_a = self.__conferenceBug) === null || _a === void 0 ? void 0 : _a.reason).toMatch(/stalled/i);
        expect(self.__conferenceBugs.length).toBe(1);
    }));
    it('does nothing while pollers are fresh', () => __awaiter(void 0, void 0, void 0, function* () {
        const { instance, getGroupCallFull, pollSpy } = makeInstance();
        instance.lastChainPollAt = Date.now();
        instance.lastParticipantsRefreshAt = Date.now();
        instance.e2eWatchdogTick();
        yield new Promise((r) => setTimeout(r, 5));
        expect(getGroupCallFull).not.toHaveBeenCalled();
        expect(pollSpy).not.toHaveBeenCalled();
        expect(self.__conferenceBug).toBeUndefined();
    }));
    it('does nothing while the connection is closed', () => __awaiter(void 0, void 0, void 0, function* () {
        const { instance, getGroupCallFull } = makeInstance();
        instance.connections.main.connection.iceConnectionState = 'closed';
        instance.lastChainPollAt = 0;
        instance.lastParticipantsRefreshAt = 0;
        instance.e2eWatchdogTick();
        yield new Promise((r) => setTimeout(r, 5));
        expect(getGroupCallFull).not.toHaveBeenCalled();
    }));
    it('does not re-trigger once a poll has freshly stamped the clock', () => __awaiter(void 0, void 0, void 0, function* () {
        const { instance, getGroupCallFull } = makeInstance();
        instance.lastChainPollAt = 0;
        instance.lastParticipantsRefreshAt = 0;
        instance.e2eWatchdogTick();
        yield vi.waitFor(() => expect(getGroupCallFull).toHaveBeenCalledTimes(1));
        // Simulate the pollers having reached the server.
        instance.lastChainPollAt = Date.now();
        instance.lastParticipantsRefreshAt = Date.now();
        instance.e2eWatchdogTick();
        yield new Promise((r) => setTimeout(r, 5));
        expect(getGroupCallFull).toHaveBeenCalledTimes(1); // not called again
    }));
});
describe('AppGroupCallsManager.refreshConferenceParticipants — silent-bail signal', () => {
    it('resolves false when the call is not cached (so the watchdog can detect the stall)', () => __awaiter(void 0, void 0, void 0, function* () {
        const manager = new AppGroupCallsManager();
        Object.assign(manager, {
            groupCalls: new Map(),
            log: Object.assign(() => { }, { warn: () => { }, error: () => { }, info: () => { }, debug: () => { } })
        });
        yield expect(manager.refreshConferenceParticipants('not-cached')).resolves.toBe(false);
    }));
});
