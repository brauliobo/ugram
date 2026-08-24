import {render} from 'solid-js/web';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';

const mocks = vi.hoisted(() => ({
  mountVue: vi.fn(),
  tab: undefined as any
}));

vi.mock('@/vue', () => ({
  mountVue: mocks.mountVue
}));

vi.mock('@components/vueTabs/EditBotTab.vue', () => ({
  default: {}
}));

vi.mock('@components/solidJsTabs/superTabProvider', () => ({
  useSuperTab: () => [mocks.tab]
}));

import EditBot from '@components/sidebarRight/tabs/editBot';

describe('EditBot Solid compatibility boundary', () => {
  let container: HTMLDivElement;
  let dispose: VoidFunction;

  beforeEach(() => {
    vi.clearAllMocks();
    container = document.createElement('div');
    document.body.append(container);
    mocks.tab = {
      payload: (10 as UserId).toPeerId(false),
      managers: {
        apiManager: {
          getLimit: vi.fn().mockResolvedValue(128)
        },
        appUsersManager: {},
        appProfileManager: {},
        appCommunitiesManager: {}
      }
    };
    mocks.mountVue.mockReturnValue({unmount: vi.fn()});
  });

  afterEach(() => {
    dispose?.();
    document.body.replaceChildren();
  });

  it('mounts the Vue surface with the existing tab and manager boundary, then unmounts it', async() => {
    dispose = render(() => <EditBot />, container);

    await vi.waitFor(() => {
      expect(mocks.mountVue).toHaveBeenCalledOnce();
    });

    const [options] = mocks.mountVue.mock.calls[0];
    expect(options.props.tab).toBe(mocks.tab);
    expect(options.props.payload.peerId).toBe(mocks.tab.payload);
    await expect(options.props.payload.bioMaxLength).resolves.toBe(128);
    expect(options.props.managers).toEqual({
      appUsersManager: mocks.tab.managers.appUsersManager,
      appProfileManager: mocks.tab.managers.appProfileManager,
      appCommunitiesManager: mocks.tab.managers.appCommunitiesManager
    });

    const unmount = mocks.mountVue.mock.results[0].value.unmount;
    dispose();
    expect(unmount).toHaveBeenCalledOnce();
  });
});
