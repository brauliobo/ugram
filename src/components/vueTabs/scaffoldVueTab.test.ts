import type {Component} from 'vue';

const mocks = vi.hoisted(() => ({
  mountVue: vi.fn()
}));

vi.mock('@/vue', () => ({mountVue: mocks.mountVue}));
vi.mock('@components/slider', () => ({
  SliderSuperTab: class {
    public scrollable = {append: vi.fn()};
    public titleKey: string;
    public afterCloseCalls = 0;

    public setTitle(key: string) {
      this.titleKey = key;
    }

    protected onCloseAfterTimeout() {
      this.afterCloseCalls += 1;
    }
  }
}));

import {scaffoldVueTab} from '@components/vueTabs/scaffoldVueTab';

describe('scaffoldVueTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.mountVue.mockReturnValue({unmount: vi.fn()});
  });

  it('mounts into a dedicated host and unmounts during slider destruction', async() => {
    const component = {} as Component;
    const Tab = scaffoldVueTab({
      title: 'Ugram.Settings.Title',
      getComponentModule: async() => ({default: component})
    });
    const tab = new Tab(undefined, true);

    await tab.init(undefined);

    const append = tab.scrollable.append as unknown as {mock: {calls: unknown[][]}};
    const testTab = tab as unknown as {titleKey: string, afterCloseCalls: number};
    const host = append.mock.calls[0][0] as HTMLDivElement;
    expect(host.className).toBe('vue-tab-host');
    expect(host.dataset.vueTabHost).toBe('true');
    expect(mocks.mountVue).toHaveBeenCalledWith({
      component,
      target: host
    });
    expect(testTab.titleKey).toBe('Ugram.Settings.Title');

    const {unmount} = mocks.mountVue.mock.results[0].value;
    (tab as any).onCloseAfterTimeout();
    (tab as any).onCloseAfterTimeout();

    expect(unmount).toHaveBeenCalledOnce();
    expect(testTab.afterCloseCalls).toBe(2);
  });
});
