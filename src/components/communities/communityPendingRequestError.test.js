import {beforeEach, describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';

const mocks = vi.hoisted(() => ({toastNew: vi.fn()}));

vi.mock('@components/toast', () => ({toastNew: mocks.toastNew}));

import showCommunityRequestError from '@components/communities/communityPendingRequestError';
import {mockBackend} from '@/tests/helpers/mockBackend';

describe('showCommunityRequestError', () => {
  beforeEach(() => mocks.toastNew.mockReset());

  it('shows the peer limit returned by the community manager', async() => {
    const getPeersLimit = vi.fn().mockResolvedValue(12);
    await showCommunityRequestError({
      error: {type: 'COMMUNITY_PEERS_TOO_MUCH'},
      peerId: 5..toPeerId(false),
      managers: ((__m) => { mockBackend({communities: {...__m.appCommunitiesManager}}); return __m; })({appCommunitiesManager: {getPeersLimit}})
    });
    expect(getPeersLimit).toHaveBeenCalledWith(true);
    expect(mocks.toastNew).toHaveBeenCalledWith({
      langPackKey: 'Community.BotPeersLimit',
      langPackArguments: [12]
    });
  });

  it('falls through to the request error when the limit cannot be loaded', async() => {
    await showCommunityRequestError({
      error: {type: 'COMMUNITY_PEERS_TOO_MUCH'},
      peerId: 5..toPeerId(true),
      managers: ((__m) => { mockBackend({communities: {...__m.appCommunitiesManager}}); return __m; })({
        appCommunitiesManager: {getPeersLimit: vi.fn().mockRejectedValue(new Error('unavailable'))}
      })
    });
    expect(mocks.toastNew).toHaveBeenCalledWith({langPackKey: 'Community.RequestFailed'});
  });

  it('shows the administrator error without loading limits', async() => {
    const getPeersLimit = vi.fn();
    await showCommunityRequestError({
      error: {type: 'CHAT_ADMIN_REQUIRED'},
      managers: ((__m) => { mockBackend({communities: {...__m.appCommunitiesManager}}); return __m; })({appCommunitiesManager: {getPeersLimit}})
    });
    expect(getPeersLimit).not.toHaveBeenCalled();
    expect(mocks.toastNew).toHaveBeenCalledWith({langPackKey: 'Community.AdminRequired'});
  });
});
