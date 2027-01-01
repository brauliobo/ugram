import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {defineVaporComponent, nextTick} from 'vue';
import {afterEach, describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
  vi.stubGlobal('Worker', class Worker {
    addEventListener() {}
    removeEventListener() {}
    postMessage() {}
    terminate() {}
  });
  vi.stubGlobal('SharedWorker', class SharedWorker {
    constructor() {
      this.port = {
        addEventListener() {},
        removeEventListener() {},
        postMessage() {},
        start() {}
      };
    }
    addEventListener() {}
  });
});

vi.mock('@lib/langPack', () => {
  const I18n = {
    format: (key, _plain, args) => args?.length ? `${key}:${args.join(',')}` : key,
    getSnapshot: () => ({isRTL: false}),
    subscribe: () => () => {}
  };
  return {default: I18n, I18n};
});

vi.mock('@components/sidebarLeft/StackedAvatars.vue', () => ({
  default: defineVaporComponent({
    props: ['peerIds', 'avatarSize'],
    setup() {
      return document.createElement('div');
    }
  })
}));

vi.mock('@components/vueTabs/CommunityAvatar.vue', () => ({
  default: defineVaporComponent({
    setup() {
      return document.createElement('div');
    }
  })
}));

vi.mock('@components/vueTabs/SessionAvatar.vue', () => ({
  default: defineVaporComponent({
    setup() {
      return document.createElement('div');
    }
  })
}));

vi.mock('@helpers/dom/sortable', () => ({
  default: class MockSortable {}
}));

vi.mock('@components/vueTabs/legacyAnimation', () => ({
  mountLegacyAnimation: vi.fn(async() => () => {})
}));

vi.mock('@components/vueTabs/chatFoldersModel', () => ({
  createChatFoldersController: vi.fn(() => {
    let snapshot = {
      folders: [{
        filter: {id: 2, title: {text: 'Work', entities: []}},
        summary: []
      }],
      suggested: [],
      isReady: true,
      isAdding: false,
      tabsInSidebar: true,
      canCreateFolder: true
    };
    const listeners = new Set();
    return {
      getSnapshot: () => snapshot,
      subscribe(listener) {
        listeners.add(listener);
        listener(snapshot);
        return () => listeners.delete(listener);
      },
      load: vi.fn(async() => {}),
      applyOrder: vi.fn(),
      commitOrder: vi.fn(async() => {}),
      dispose: vi.fn()
    };
  })
}));

vi.mock('@/vue/folders/FolderTitle.vue', () => ({
  default: defineVaporComponent({
    props: ['title', 'middleware'],
    setup(props) {
      const span = document.createElement('span');
      span.textContent = props.title?.text || '';
      return span;
    }
  })
}));

import {mountVueRegion, VueRegionMode} from '@/vue';
import NativePopup from '@components/popups/NativePopup.vue';
import BirthdaySuggestion from '@components/sidebarLeft/BirthdaySuggestion.vue';
import SidebarSuggestionBanner from '@/vue/sidebar/SidebarSuggestionBanner.vue';
import ChatFoldersTab from '@components/vueTabs/ChatFoldersTab.vue';
import suggestionStyles from '@components/sidebarLeft/pendingSuggestion.module.scss';

const cleanups = [];

afterEach(() => {
  cleanups.splice(0).forEach((fn) => fn());
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function createPopupController(snapshotOverrides = {}) {
  const snapshot = {
    visible: true,
    hiding: false,
    className: '',
    containerAttrs: {},
    containerClass: '',
    testId: 'test-popup',
    closable: true,
    overlayClosable: true,
    loading: false,
    title: 'Test Popup',
    buttons: [],
    radioOptions: [],
    checkboxes: [],
    checkedKeys: new Set(),
    layoutProps: {},
    ...snapshotOverrides
  };
  return {
    getSnapshot: () => snapshot,
    subscribe: () => () => {},
    attach: vi.fn(),
    requestClose: vi.fn(() => true),
    runDefaultAction: vi.fn(),
    runButton: vi.fn(),
    selectRadio: vi.fn(),
    toggleCheckbox: vi.fn()
  };
}

describe('UI overlap and overflow regressions', () => {
  it('applies has-layout-component on NativePopup only for custom layoutComponent popups and removes 420px clamping', async() => {
    const CustomLayout = defineVaporComponent({
      props: ['controller', 'popupProps'],
      setup() {
        const div = document.createElement('div');
        div.setAttribute('data-testid', 'custom-layout-root');
        return div;
      }
    });

    const customTarget = document.createElement('div');
    document.body.append(customTarget);
    const customMount = mountVueRegion({
      component: NativePopup,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        animate: false,
        controller: createPopupController({
          testId: 'wide-popup',
          layoutComponent: CustomLayout
        })
      },
      target: customTarget
    });
    cleanups.push(() => customMount.unmount());
    await nextTick();

    const wideOverlay = customTarget.querySelector('[data-testid="wide-popup-overlay"]');
    expect(wideOverlay).toBeTruthy();
    expect(wideOverlay.classList.contains('has-layout-component')).toBe(true);
    expect(customTarget.querySelector('[data-testid="custom-layout-root"]')).toBeTruthy();

    const standardTarget = document.createElement('div');
    document.body.append(standardTarget);
    const standardMount = mountVueRegion({
      component: NativePopup,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        animate: false,
        controller: createPopupController({testId: 'standard-popup'})
      },
      target: standardTarget
    });
    cleanups.push(() => standardMount.unmount());
    await nextTick();

    const standardOverlay = standardTarget.querySelector('[data-testid="standard-popup-overlay"]');
    expect(standardOverlay).toBeTruthy();
    expect(standardOverlay.classList.contains('has-layout-component')).toBe(false);

    const nativePopupSource = readFileSync(resolve('src/components/popups/NativePopup.vue'), 'utf8');
    expect(nativePopupSource).toMatch(/&\.has-layout-component\s*\{[\s\S]*?--popup-width:\s*auto;[\s\S]*?--popup-min-width:\s*0;[\s\S]*?--popup-max-width:\s*calc\(100vw - var\(--ds-space-8\)\);/);

    const sendGiftScss = readFileSync(resolve('src/components/popups/sendGiftPopup.module.scss'), 'utf8');
    expect(sendGiftScss).toMatch(/\.popup\s*\{[\s\S]*?max-width:\s*100%;[\s\S]*?box-sizing:\s*border-box;/);
    expect(sendGiftScss).toMatch(/\.premiumCard\s*\{[\s\S]*?overflow:\s*hidden;/);
  });

  it('applies hasClose class on BirthdaySuggestion and closable SidebarSuggestionBanner without :has()', async() => {
    const bdayTarget = document.createElement('div');
    document.body.append(bdayTarget);
    const bdayController = {
      getSnapshot: () => ({
        collapsed: false,
        firstName: 'Rodolfo Grande Guia Mauro',
        contactBirthdays: {today: [{peerId: 123}]}
      }),
      subscribe: () => () => {},
      openBirthdayContacts: vi.fn(),
      dismissContacts: vi.fn()
    };
    const bdayMount = mountVueRegion({
      component: BirthdaySuggestion,
      mode: VueRegionMode.PURE_VAPOR,
      props: {controller: bdayController, kind: 'contacts'},
      target: bdayTarget
    });
    cleanups.push(() => bdayMount.unmount());
    await nextTick();

    const bdayRow = bdayTarget.querySelector('.birthday-suggestion');
    expect(bdayRow).toBeTruthy();
    expect(bdayRow.classList.contains(suggestionStyles.hasClose)).toBe(true);

    const closableTarget = document.createElement('div');
    document.body.append(closableTarget);
    const closableMount = mountVueRegion({
      component: SidebarSuggestionBanner,
      mode: VueRegionMode.PURE_VAPOR,
      props: {closable: true, title: 'Long suggestion title', subtitle: 'Subtitle'},
      target: closableTarget
    });
    cleanups.push(() => closableMount.unmount());
    await nextTick();

    const closableRow = closableTarget.querySelector('[data-testid="pending-suggestion"]');
    expect(closableRow.classList.contains(suggestionStyles.hasClose)).toBe(true);

    const fixedTarget = document.createElement('div');
    document.body.append(fixedTarget);
    const fixedMount = mountVueRegion({
      component: SidebarSuggestionBanner,
      mode: VueRegionMode.PURE_VAPOR,
      props: {closable: false, title: 'Non-closable banner', subtitle: 'Subtitle'},
      target: fixedTarget
    });
    cleanups.push(() => fixedMount.unmount());
    await nextTick();

    const fixedRow = fixedTarget.querySelector('[data-testid="pending-suggestion"]');
    expect(fixedRow.classList.contains(suggestionStyles.hasClose)).toBe(false);

    const suggestionScss = readFileSync(resolve('src/components/sidebarLeft/pendingSuggestion.module.scss'), 'utf8');
    expect(suggestionScss).toMatch(/&\.hasClose\s*\{\s*padding-inline-end:\s*var\(--ds-space-10\);/);
    expect(suggestionScss).not.toContain(':has(');
  });

  it('lays out ChatFoldersTab reorder handle beside folder button instead of overlapping via position: absolute', async() => {
    const target = document.createElement('div');
    document.body.append(target);
    const tabContainer = document.createElement('div');
    const scrollContainer = document.createElement('div');

    const mount = mountVueRegion({
      component: ChatFoldersTab,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        tab: {
          container: tabContainer,
          scrollable: {container: scrollContainer},
          managers: {},
          middleware: () => true
        },
        payload: {},
        navigation: {openEditFolder: vi.fn()},
        settings: {tabsInSidebar: true, setTabsInSidebar: vi.fn()}
      },
      target
    });
    cleanups.push(() => mount.unmount());
    await nextTick();

    const row = target.querySelector('[data-testid="chat-folder-2"]');
    expect(row).toBeTruthy();
    const button = row.querySelector(':scope > button.folder-category-button');
    const handle = row.querySelector(':scope > button.folder-reorder-handle');
    expect(button).toBeTruthy();
    expect(handle).toBeTruthy();
    expect(button.contains(handle)).toBe(false);

    const leftSidebarScss = readFileSync(resolve('src/scss/partials/_leftSidebar.scss'), 'utf8');
    expect(leftSidebarScss).toMatch(/\.folder-reorder-handle\s*\{[^}]*?position:\s*static;[^}]*?flex:\s*0 0 var\(--ds-space-12\);/);
    expect(leftSidebarScss).not.toMatch(/\.folder-reorder-handle\s*\{[^}]*?position:\s*absolute;/);
  });

  it('keeps PickUserPopup footer in flex flow, Settings sidebar above bottom bar, and chat topbar back button clear of profile button', () => {
    const pickUserSource = readFileSync(resolve('src/components/popups/PickUserPopup.vue'), 'utf8');
    expect(pickUserSource).not.toContain('.popup-footer-floating');
    expect(pickUserSource).toMatch(/\.popup-forward-footer-item\s*\{[\s\S]*?position:\s*static\s*!important;/);

    const ugramScss = readFileSync(resolve('src/ugram/scss/ugram.scss'), 'utf8');
    expect(ugramScss).toMatch(/#column-left > \.sidebar-slider > \.settings-container\s*\{[\s\S]*?inset-block:\s*0 var\(--ugram-shell-bottom-bar-height\);/);

    const chatTopbarScss = readFileSync(resolve('src/scss/partials/_chatTopbar.scss'), 'utf8');
    expect(chatTopbarScss).toMatch(/\.chat-info\s*\{[\s\S]*?margin-inline-start:\s*var\(--ds-space-12\);/);
  });
});
