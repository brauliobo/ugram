import {existsSync, readFileSync} from 'node:fs';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import {defineVaporComponent, markRaw, nextTick} from 'vue';
import {describe, expect, it, vi} from 'vitest';
import {mountVueRegion, VueRegionMode} from '@/vue';
import MyQrCodePopup from './MyQrCodePopup.vue';

vi.mock('@/vue/chat/chatThemesPickerController', () => ({
  createChatThemesPickerController: vi.fn((options) => ({
    mount: vi.fn((host) => {
      const button = document.createElement('button');
      button.dataset.testid = 'default-chat-themes-picker';
      button.addEventListener('click', () => options.onSelect({id: 'default-picked'}));
      host.replaceChildren(button);
    }),
    setSelectedId: vi.fn(),
    setBaseTheme: vi.fn(),
    dispose: vi.fn()
  }))
}));

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('my QR code Vue boundary', () => {
  it('compiles the native Vue 3 Pug layout in Vapor mode', () => {
    const path = './MyQrCodePopup.vue';
    const parsed = parse(read(path), {filename: path});
    expect(parsed.errors).toEqual([]);
    expect(parsed.descriptor.vapor).toBe(true);
    const script = compileScript(parsed.descriptor, {id: path, vapor: true});
    expect(script.content).toContain('__vapor: true');
    const template = parsed.descriptor.template;
    const compiled = compileTemplate({
      filename: path,
      id: path,
      preprocessLang: template.lang,
      source: template.content,
      vapor: true
    });
    expect(compiled.errors).toEqual([]);
  });

  it('mounts MyQrCodePopup in PURE_VAPOR mode with both custom and default themePickerComponent', async() => {
    const createModel = () => {
      let snapshot = {
        activeWallPaper: {theme: {id: '', settings: []}, wallPaper: undefined, wallpaperStops: ['#000', '#111']},
        baseTheme: 'day',
        nightMode: false,
        peer: {_: 'user', id: 42, first_name: 'Alice'},
        peerId: 42,
        profileUrl: 'https://t.me/alice',
        selectedThemeId: '',
        username: 'alice'
      };
      return {
        getSnapshot: () => snapshot,
        subscribe: () => () => {},
        load: async() => {},
        setNightMode: vi.fn(),
        setSelectedTheme: vi.fn(),
        dispose: vi.fn()
      };
    };

    const AvatarStub = markRaw(defineVaporComponent({
      props: ['peerId', 'size'],
      setup() {
        const el = document.createElement('div');
        el.dataset.testid = 'custom-vapor-avatar';
        return el;
      }
    }));

    const ThemePickerStub = markRaw(defineVaporComponent({
      emits: ['select'],
      props: ['baseTheme', 'selectedId'],
      setup(_props, {emit}) {
        const btn = document.createElement('button');
        btn.dataset.testid = 'custom-vapor-theme-picker';
        btn.addEventListener('click', () => emit('select', {id: 'custom-7'}));
        return btn;
      }
    }));

    const customModel = createModel();
    const target1 = document.createElement('div');
    document.body.append(target1);
    const mount1 = mountVueRegion({
      component: MyQrCodePopup,
      mode: VueRegionMode.PURE_VAPOR,
      target: target1,
      props: {
        controller: {middleware: () => true, requestClose: vi.fn()},
        popupProps: {
          avatarComponent: AvatarStub,
          copyQrCode: vi.fn(),
          createWallpaperSource: async() => ({dispose() {}, draw() {}}),
          loadQrConstructor: async() => function() {},
          managers: {},
          model: customModel,
          paintQrCode: async() => {},
          testId: 'qr-custom',
          themeController: {applyTheme: vi.fn()},
          themePickerComponent: ThemePickerStub
        }
      }
    });
    await nextTick();
    expect(target1.querySelector('[data-testid="custom-vapor-avatar"]')).toBeTruthy();
    const customPicker = target1.querySelector('[data-testid="custom-vapor-theme-picker"]');
    expect(customPicker).toBeTruthy();
    customPicker.click();
    expect(customModel.setSelectedTheme).toHaveBeenCalledWith({id: 'custom-7'});
    mount1.unmount();
    target1.remove();

    const defaultModel = createModel();
    const target2 = document.createElement('div');
    document.body.append(target2);
    const mount2 = mountVueRegion({
      component: MyQrCodePopup,
      mode: VueRegionMode.PURE_VAPOR,
      target: target2,
      props: {
        controller: {middleware: () => true, requestClose: vi.fn()},
        popupProps: {
          avatarComponent: AvatarStub,
          copyQrCode: vi.fn(),
          createWallpaperSource: async() => ({dispose() {}, draw() {}}),
          loadQrConstructor: async() => function() {},
          managers: {},
          model: defaultModel,
          paintQrCode: async() => {},
          testId: 'qr-default',
          themeController: {applyTheme: vi.fn()}
        }
      }
    });
    await nextTick();
    const defaultPicker = target2.querySelector('[data-testid="default-chat-themes-picker"]');
    expect(defaultPicker).toBeTruthy();
    defaultPicker.click();
    expect(defaultModel.setSelectedTheme).toHaveBeenCalledWith({id: 'default-picked'});
    mount2.unmount();
    target2.remove();
  });

  it('keeps the owner and its popup-owned transitive sources on Vue without procedural or Solid rendering', () => {
    const sources = [
      './myQrCode.js',
      './MyQrCodePopup.vue',
      './myQrCodeModel.js',
      './myQrCodeCanvas.js'
    ].map(read).join('\n');
    expect(sources).toContain("from '@components/popups/vuePopupLifecycle'");
    expect(sources).toContain('<template lang="pug">');
    expect(sources).not.toMatch(/solid-js|PopupElement|createPopup|AvatarNewTsx|ChatBackgroundLayer|__awaiter/);
    expect(sources).not.toMatch(/apiManager\.invokeApi|apiManagerProxy\.invoke/);
  });

  it('removes the superseded zero-consumer Solid owner and scoped stylesheet', () => {
    expect(existsSync(new URL('./myQrCode.jsx', import.meta.url))).toBe(false);
    expect(existsSync(new URL('./myQrCode.module.scss', import.meta.url))).toBe(false);
  });

  it('keeps the public default call signature and all consumers on the extensionless owner', () => {
    const owner = read('./myQrCode.js');
    expect(owner).toContain('export default async function showMyQrCodePopup(peerId = rootScope.myId, options)');
    const consumers = [
      '../../vue/settings/settingsOverviewProfileActions.js',
      '../../lib/solidjs/hotReloadGuardProvider.jsx',
      '../profile/userProfileDialogProduction.js',
      '../profile/PeerProfile.vue'
    ].map(read).join('\n');
    expect(consumers).not.toContain('@components/popups/myQrCode.jsx');
    expect(consumers.match(/@components\/popups\/myQrCode/g)).toHaveLength(3);
  });
});
