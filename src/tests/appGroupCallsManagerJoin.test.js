/*
 * Unit tests for AppGroupCallsManager.joinGroupCall — focused on the
 * `resolvedCallId` / `resolvedAccessHash` promotion the controller depends on
 * for invite-link / invite-message joins (where the placeholder instance.id
 * needs to be rewritten once the server echoes back the real id+access_hash).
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
import { describe, expect, it } from 'vitest';
import { AppGroupCallsManager } from '@appManagers/appGroupCallsManager';
// Build a fake `updateGroupCallConnection` reply, optionally accompanied by
// an `updateGroupCall` carrying the resolved id+access_hash.
function buildUpdatesReply(includeGroupCall) {
    const updates = [
        {
            _: 'updateGroupCallConnection',
            pFlags: {},
            params: { _: 'dataJSON', data: '{"answer":"sdp"}' }
        }
    ];
    if (includeGroupCall) {
        const call = includeGroupCall.discarded ? {
            _: 'groupCallDiscarded',
            id: includeGroupCall.callId,
            access_hash: includeGroupCall.accessHash,
            duration: 0
        } : {
            _: 'groupCall',
            pFlags: { conference: true },
            id: includeGroupCall.callId,
            access_hash: includeGroupCall.accessHash,
            participants_count: 0,
            unmuted_video_limit: 0,
            version: 1
        };
        updates.push({
            _: 'updateGroupCall',
            pFlags: {},
            call
        });
    }
    return {
        _: 'updates',
        updates,
        users: [],
        chats: [],
        date: 0,
        seq: 0
    };
}
// Create a minimally-wired AppGroupCallsManager: only the fields the
// `joinGroupCall` body touches need to be real. Everything else is left undef.
function makeManager(opts) {
    const manager = new AppGroupCallsManager();
    const apiManagerMock = {
        invokeApi: (_method, _params) => __awaiter(this, void 0, void 0, function* () { return opts.apiResponse; })
    };
    const apiUpdatesManagerMock = {
        processUpdateMessage: (_updates) => { }
    };
    const appPeersManagerMock = {
        getInputPeerSelf: () => { var _a; return (_a = opts.inputPeerSelf) !== null && _a !== void 0 ? _a : { _: 'inputPeerSelf' }; }
    };
    // AppManager fields are `protected`, so reach in via `as any`.
    Object.assign(manager, {
        apiManager: apiManagerMock,
        apiUpdatesManager: apiUpdatesManagerMock,
        appPeersManager: appPeersManagerMock,
        // construct() isn't run here; mirror the per-call participant-state maps it
        // initialises, since joinGroupCall (and hangUp) reset them for re-join hygiene.
        nextOffsets: new Map(),
        participants: new Map(),
        log: Object.assign(() => { }, {
            warn: () => { },
            error: () => { },
            info: () => { },
            debug: () => { }
        })
    });
    return manager;
}
const params = { _: 'dataJSON', data: '{"offer":"sdp"}' };
const baseOptions = {
    type: 'main',
    isMuted: true,
    joinVideo: false,
    e2eCallInput: { _: 'inputGroupCallSlug', slug: 'fake-slug-for-test' }
};
describe('AppGroupCallsManager.joinGroupCall — resolvedCallId / resolvedAccessHash promotion', () => {
    it('attaches resolvedCallId + resolvedAccessHash when updates contain updateGroupCall', () => __awaiter(void 0, void 0, void 0, function* () {
        const reply = buildUpdatesReply({ callId: '12345678901', accessHash: '99887766554433' });
        const manager = makeManager({ apiResponse: reply });
        const update = yield manager.joinGroupCall('placeholder-id', params, baseOptions);
        expect(update._).toBe('updateGroupCallConnection');
        expect(update.resolvedCallId).toBe('12345678901');
        expect(update.resolvedAccessHash).toBe('99887766554433');
    }));
    it('leaves resolvedCallId / resolvedAccessHash undefined when no updateGroupCall in response (legacy case)', () => __awaiter(void 0, void 0, void 0, function* () {
        const reply = buildUpdatesReply(null);
        const manager = makeManager({ apiResponse: reply });
        // For the legacy case the controller must already know the id, so we
        // wouldn't be using `e2eCallInput`. Use the id-form input + a synthetic
        // group_call cache entry so `getGroupCallInput` succeeds.
        manager.groupCalls = new Map([
            ['42', {
                    _: 'groupCall',
                    pFlags: {},
                    id: '42',
                    access_hash: '7',
                    participants_count: 0,
                    unmuted_video_limit: 0,
                    version: 1
                }]
        ]);
        const update = yield manager.joinGroupCall('42', params, {
            type: 'main',
            isMuted: true,
            joinVideo: false
        });
        expect(update._).toBe('updateGroupCallConnection');
        expect(update.resolvedCallId).toBeUndefined();
        expect(update.resolvedAccessHash).toBeUndefined();
    }));
    it('does not promote a groupCallDiscarded — leaves the extras unset', () => __awaiter(void 0, void 0, void 0, function* () {
        // If the server echoes back a discarded call there is no usable
        // id+access_hash to promote — the guard `call._ !== 'groupCallDiscarded'`
        // must keep `resolvedCallId` undefined.
        const reply = buildUpdatesReply({ callId: 'discarded-id', accessHash: 'discarded-hash', discarded: true });
        const manager = makeManager({ apiResponse: reply });
        const update = yield manager.joinGroupCall('placeholder-id', params, baseOptions);
        expect(update._).toBe('updateGroupCallConnection');
        expect(update.resolvedCallId).toBeUndefined();
        expect(update.resolvedAccessHash).toBeUndefined();
    }));
    it('forwards `e2eCallInput` straight through as the `call` field (no synth from id)', () => __awaiter(void 0, void 0, void 0, function* () {
        // The whole point of `e2eCallInput`: invitee paths (slug / inviteMessage)
        // don't yet have an access_hash, so the manager must pass the override to
        // the server rather than calling `getGroupCallInput` with the placeholder
        // id (which would throw 'Group call not found').
        const reply = buildUpdatesReply({ callId: 'resolved-1', accessHash: 'resolved-hash' });
        // Sniff the request that the apiManager mock receives.
        let sniffedRequest;
        const manager = new AppGroupCallsManager();
        Object.assign(manager, {
            apiManager: {
                invokeApi: (_method, params) => __awaiter(void 0, void 0, void 0, function* () {
                    sniffedRequest = params;
                    return reply;
                })
            },
            apiUpdatesManager: { processUpdateMessage: () => { } },
            appPeersManager: { getInputPeerSelf: () => ({ _: 'inputPeerSelf' }) },
            // construct() isn't run here; mirror the maps joinGroupCall resets.
            nextOffsets: new Map(),
            participants: new Map(),
            log: Object.assign(() => { }, { warn: () => { }, error: () => { }, info: () => { }, debug: () => { } })
        });
        const inviteMessageInput = { _: 'inputGroupCallInviteMessage', msg_id: 9999 };
        yield manager.joinGroupCall('placeholder-id', params, {
            type: 'main',
            isMuted: true,
            joinVideo: false,
            e2eCallInput: inviteMessageInput
        });
        expect(sniffedRequest.call).toEqual(inviteMessageInput);
    }));
});
