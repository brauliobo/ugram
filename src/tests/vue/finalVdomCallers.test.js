import {readFileSync} from 'node:fs';

const read = (path) => readFileSync(`${process.cwd()}/src/${path}`, 'utf8');

const productionCallers = [
  'components/passcodeLock/passcodeLockScreenController.js',
  'components/sidebarLeft/lockButton.js',
  'components/sidebarLeft/chatAutomationConnectionReview.js',
  'components/vueTabs/autoDeleteMessagesCustomTimePopup.js'
];

describe('final explicit VDOM caller cutover', () => {
  it('keeps the audited production callers on the pure Vapor region contract', () => {
    productionCallers.forEach((path) => {
      const source = read(path);
      expect(source, path).not.toMatch(/\bmountVue\(/);
      expect(source, path).toContain('mountVueRegion');
      expect(source, path).toContain('VueRegionMode.PURE_VAPOR');
    });
  });

  it('keeps passcode animation refs framework-neutral', () => {
    const controller = read('components/passcodeLock/passcodeLockScreenController.js');
    const screen = read('components/passcodeLock/PasscodeLockScreen.vue');
    const monkey = read('components/passcodeLock/PasswordMonkey.vue');

    expect(controller).toContain('mode: VueRegionMode.PURE_VAPOR');
    expect(screen).not.toContain('$el');
    expect(screen).toContain('getElement');
    expect(monkey).toContain('defineExpose({getElement})');
  });

  it('keeps the centralized interop modes explicit outside the final callers', () => {
    const bootstrap = read('vue/bootstrap.js');
    const popupLifecycle = read('components/popups/vuePopupLifecycle.js');
    const scaffold = read('components/vueTabs/scaffoldVueTab.js');

    expect(bootstrap).toContain('VueRegionMode.VAPOR_WITH_VDOM');
    expect(popupLifecycle).toContain('VueRegionMode.VAPOR_WITH_VDOM');
    expect(scaffold).toContain('VueRegionMode.VAPOR_WITH_VDOM');
  });
});
