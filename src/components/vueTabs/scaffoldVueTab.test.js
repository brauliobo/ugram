var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
const mocks = vi.hoisted(() => ({
    mountVue: vi.fn(),
    mountVueRegion: vi.fn()
}));
vi.mock('@/vue', () => ({
    mountVue: mocks.mountVue,
    mountVueRegion: mocks.mountVueRegion,
    VueRegionMode: {PURE_VAPOR: 'pure-vapor'}
}));
vi.mock('@components/slider', () => ({
    SliderSuperTab: class {
        constructor() {
            this.scrollable = { append: vi.fn() };
            this.afterCloseCalls = 0;
        }
        setTitle(key) {
            this.titleKey = key;
        }
        onCloseAfterTimeout() {
            this.afterCloseCalls += 1;
        }
    }
}));
import { scaffoldVueTab } from '@components/vueTabs/scaffoldVueTab';
describe('scaffoldVueTab', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.mountVue.mockReturnValue({ unmount: vi.fn() });
        mocks.mountVueRegion.mockReturnValue({ unmount: vi.fn() });
    });
    it('mounts into a dedicated host and unmounts during slider destruction', () => __awaiter(void 0, void 0, void 0, function* () {
        const component = {};
        const Tab = scaffoldVueTab({
            title: 'Ugram.Settings.Title',
            getComponentModule: () => __awaiter(void 0, void 0, void 0, function* () { return ({ default: component }); })
        });
        const tab = new Tab(undefined, true);
        yield tab.init(undefined);
        const append = tab.scrollable.append;
        const testTab = tab;
        const host = append.mock.calls[0][0];
        expect(host.className).toBe('vue-tab-host');
        expect(host.dataset.vueTabHost).toBe('true');
        expect(mocks.mountVue).toHaveBeenCalledWith({
            component,
            target: host
        });
        expect(testTab.titleKey).toBe('Ugram.Settings.Title');
        const { unmount } = mocks.mountVue.mock.results[0].value;
        tab.onCloseAfterTimeout();
        tab.onCloseAfterTimeout();
        expect(unmount).toHaveBeenCalledOnce();
        expect(testTab.afterCloseCalls).toBe(2);
    }));
    it('mounts pure Vapor tabs without enabling the VDOM compatibility bridge', async() => {
        const component = {};
        const Tab = scaffoldVueTab({
            getComponentModule: async() => ({default: component}),
            title: 'PrivacySettings.VoiceCalls',
            vapor: true
        });
        const tab = new Tab(undefined, true);
        await tab.init(undefined);
        expect(mocks.mountVueRegion).toHaveBeenCalledWith({
            component,
            target: tab.scrollable.append.mock.calls[0][0],
            mode: 'pure-vapor'
        });
        expect(mocks.mountVue).not.toHaveBeenCalled();
    });
});
