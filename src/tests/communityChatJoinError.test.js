import { afterEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
    toastNew: vi.fn()
}));
vi.mock('@components/toast', () => ({
    toastNew: mocks.toastNew
}));
import handleCommunityChatJoinError from '@components/communities/handleCommunityChatJoinError';
import {mockBackend} from '@/tests/helpers/mockBackend';
function createOptions(errorType, isBroadcast = false) {
    const getChatFull = vi.fn().mockResolvedValue(undefined);
    const options = {
        error: { type: errorType },
        isBroadcast,
        communityId: 10,
        managers: ((__m) => { mockBackend({profile: {...__m.appProfileManager}}); return __m; })({
            appProfileManager: { getChatFull }
        })
    };
    return { getChatFull, options };
}
afterEach(() => {
    vi.clearAllMocks();
});
describe('handleCommunityChatJoinError', () => {
    it.each([
        [false, 'Community.GroupRequestSent'],
        [true, 'Community.ChannelRequestSent']
    ])('handles a sent join request for broadcast=%s', (isBroadcast, langPackKey) => {
        const { getChatFull, options } = createOptions('INVITE_REQUEST_SENT', isBroadcast);
        expect(handleCommunityChatJoinError(options)).toBe(true);
        expect(mocks.toastNew).toHaveBeenCalledWith({ langPackKey });
        expect(getChatFull).not.toHaveBeenCalled();
    });
    it.each(['USERS_TOO_MUCH', 'GROUP_FULL'])('handles %s as a full group', (errorType) => {
        const { options } = createOptions(errorType);
        expect(handleCommunityChatJoinError(options)).toBe(true);
        expect(mocks.toastNew).toHaveBeenCalledWith({
            langPackKey: 'Community.GroupFull'
        });
    });
    it.each([
        'CHANNEL_PRIVATE',
        'CHANNEL_PUBLIC_GROUP_NA',
        'USER_BANNED_IN_CHANNEL',
        'ACCESS_DENIED'
    ])('handles %s as an inaccessible peer', (errorType) => {
        const { getChatFull, options } = createOptions(errorType, true);
        expect(handleCommunityChatJoinError(options)).toBe(true);
        expect(mocks.toastNew).toHaveBeenCalledWith({
            langPackKey: 'Community.ChannelNotAccessible'
        });
        expect(getChatFull).toHaveBeenCalledWith(10, true);
    });
    it('leaves an unknown error to the caller', () => {
        const { getChatFull, options } = createOptions('UNKNOWN');
        expect(handleCommunityChatJoinError(options)).toBe(false);
        expect(mocks.toastNew).not.toHaveBeenCalled();
        expect(getChatFull).not.toHaveBeenCalled();
    });
});
