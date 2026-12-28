import {effectScope} from 'vue';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';

const mocks = vi.hoisted(() => ({
  hideToast: vi.fn(),
  toast: vi.fn(),
  toastNew: vi.fn()
}));

vi.mock('@components/toast', () => mocks);

import createCommunityPendingRequestActions from '@components/communities/communityPendingRequestActions';

const request = (channelId) => ({
  _: 'communityPeerRequest',
  pFlags: {visible: true},
  peer: {_: 'peerChannel', channel_id: channelId},
  requested_by: 1,
  date: 1
});

describe('community pending request actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('restores a staged row and skips the RPC when Undo is clicked', () => {
    const apply = vi.fn().mockResolvedValue(undefined);
    const scope = effectScope();
    const actions = scope.run(() => createCommunityPendingRequestActions({
      apply,
      onError: vi.fn()
    }));
    const value = request(10);
    const peerId = (10).toPeerId(true);
    actions.stage(value, false);
    expect(actions.stagedPeerIds().has(peerId)).toBe(true);
    expect(apply).not.toHaveBeenCalled();
    const [content, onClose] = mocks.toast.mock.calls[0];
    content.querySelector('a').click();
    onClose();
    expect(actions.stagedPeerIds().has(peerId)).toBe(false);
    expect(mocks.hideToast).toHaveBeenCalledOnce();
    expect(apply).not.toHaveBeenCalled();
    scope.stop();
  });

  it('commits after the Undo toast closes and flushes on cleanup', async() => {
    const apply = vi.fn().mockResolvedValue(undefined);
    const scope = effectScope();
    const actions = scope.run(() => createCommunityPendingRequestActions({
      apply,
      onError: vi.fn()
    }));
    const first = request(10);
    const second = request(11);
    actions.stage(first, true);
    const onFirstClose = mocks.toast.mock.calls[0][1];
    onFirstClose();
    await actions.flush();
    expect(apply).toHaveBeenCalledWith(first, true);
    actions.stage(second, false);
    scope.stop();
    await vi.waitFor(() => {
      expect(apply).toHaveBeenCalledWith(second, false);
    });
  });
});
