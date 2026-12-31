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
    mockBackend({communities: {getPeersLimit}});
    await showCommunityRequestError({
      error: {type: 'COMMUNITY_PEERS_TOO_MUCH'},
      peerId: 5..toPeerId(false)
    });
    expect(getPeersLimit).toHaveBeenCalledWith(true);
    expect(mocks.toastNew).toHaveBeenCalledWith({
      langPackKey: 'Community.BotPeersLimit',
      langPackArguments: [12]
    });
  });

  it('falls through to the request error when the limit cannot be loaded', async() => {
    mockBackend({
      communities: {getPeersLimit: vi.fn().mockRejectedValue(new Error('unavailable'))}
    });
    await showCommunityRequestError({
      error: {type: 'COMMUNITY_PEERS_TOO_MUCH'},
      peerId: 5..toPeerId(true)
    });
    expect(mocks.toastNew).toHaveBeenCalledWith({langPackKey: 'Community.RequestFailed'});
  });

  it('shows the administrator error without loading limits', async() => {
    const getPeersLimit = vi.fn();
    mockBackend({communities: {getPeersLimit}});
    await showCommunityRequestError({
      error: {type: 'CHAT_ADMIN_REQUIRED'}
    });
    expect(getPeersLimit).not.toHaveBeenCalled();
    expect(mocks.toastNew).toHaveBeenCalledWith({langPackKey: 'Community.AdminRequired'});
  });
});
