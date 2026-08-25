import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {h} from 'vue';
import '@helpers/peerIdPolyfill';
import {mountVue} from '@/vue';

vi.mock('@/vue/adapters', () => ({
  createI18nAdapter: () => ({
    t: (key, args) => args?.length ? `${key}:${args.join(',')}` : key
  })
}));
vi.mock('@components/vueTabs/SessionAvatar.vue', () => ({
  default: {
    props: ['peerId', 'size'],
    setup(props) {
      return () => h('span', {
        'data-avatar-peer-id': props.peerId,
        'data-avatar-size': props.size
      });
    }
  }
}));
vi.mock('@components/vueTabs/SessionPeerTitle.vue', () => ({
  default: {
    props: ['peerId'],
    setup(props) {
      return () => h('span', {'data-peer-title': props.peerId}, `Peer ${props.peerId}`);
    }
  }
}));

import CommunityPendingRequestRow from '@components/vueTabs/CommunityPendingRequestRow.vue';

const channelId = 10;
const peerId = channelId.toPeerId(true);
const requesterId = 20..toPeerId(false);
const makeRequest = (visible) => ({
  _: 'communityPeerRequest',
  pFlags: visible ? {visible: true} : {},
  peer: {_: 'peerChannel', channel_id: channelId},
  requested_by: requesterId.toUserId(),
  date: 1
});

describe('CommunityPendingRequestRow Vue', () => {
  let app;
  let container;
  let onActivate;
  let onApply;

  function mount(visible = true) {
    const peers = {
      [peerId]: {
        _: 'channel',
        id: channelId,
        pFlags: {},
        participants_count: 42
      },
      [requesterId]: {
        _: 'user',
        id: requesterId.toUserId(),
        pFlags: {}
      }
    };
    app = mountVue({
      component: CommunityPendingRequestRow,
      target: container,
      props: {
        request: makeRequest(visible),
        middleware: vi.fn(),
        peersAdapter: {
          getPeer: (nextPeerId) => peers[nextPeerId],
          subscribe: (_listener, lifecycle) => lifecycle.onDispose(() => {})
        },
        onActivate,
        onApply
      }
    });
  }

  beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    onActivate = vi.fn();
    onApply = vi.fn();
  });

  afterEach(() => {
    app?.unmount();
    document.body.replaceChildren();
  });

  it('shows request metadata and the requester suggestion', () => {
    mount();
    expect(container.textContent).toContain('42');
    expect(container.textContent).toContain('Community.SuggestedGroup');
    expect(container.querySelector('.tgico-group_filled')).not.toBeNull();
    expect(container.querySelector('.tgico-eye2')).toBeNull();
  });

  it('shows hidden metadata only for hidden requests', () => {
    mount(false);
    expect(container.querySelector('.tgico-eye2')).not.toBeNull();
  });

  it('keeps row activation separate from Add and Decline', () => {
    mount();
    container.querySelector('[data-testid="community-pending-request-row"]').click();
    expect(onActivate).toHaveBeenCalledWith(expect.anything());
    container.querySelector('[data-testid="community-pending-add"]').click();
    container.querySelector('[data-testid="community-pending-decline"]').click();
    expect(onApply).toHaveBeenNthCalledWith(1, expect.anything(), false);
    expect(onApply).toHaveBeenNthCalledWith(2, expect.anything(), true);
    expect(onActivate).toHaveBeenCalledTimes(1);
  });
});
