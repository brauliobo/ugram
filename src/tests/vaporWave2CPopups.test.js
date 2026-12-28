import {existsSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import {nextTick} from 'vue';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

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

const appSelectPeersInstances = [];
const slowModeDispose = vi.fn();

vi.mock('@lib/langPack', () => {
  const I18n = {
    format: (key, _plain, args) => args?.length ? `${key}:${args.join(',')}` : key,
    getSnapshot: () => ({isRTL: false}),
    subscribe: () => () => {},
    weakMap: new WeakMap(),
    IntlDateElement: class IntlDateElement {
      constructor({date} = {}) {
        this.element = document.createElement('span');
        this.element.textContent = date ? new Date(date).toISOString().slice(0, 10) : '';
      }
    }
  };
  const i18n = (key, args = []) => {
    const span = document.createElement('span');
    span.className = 'i18n';
    const textArgs = args.map((arg) => arg instanceof Node ? arg.textContent : String(arg));
    span.textContent = textArgs.length ? `${key}:${textArgs.join(',')}` : key;
    for(const arg of args) {
      if(arg instanceof Node) span.append(arg);
    }
    return span;
  };
  return {default: I18n, I18n, i18n};
});

vi.mock('@components/wrappers/localSticker', () => ({
  default: vi.fn(async({container}) => {
    const target = container || document.createElement('div');
    target.dataset.stickerLoaded = 'true';
    return {container: target, promise: Promise.resolve()};
  })
}));

vi.mock('@components/wrappers/stickerEmoji', () => ({
  default: vi.fn(async({div}) => {
    div.dataset.emojiSticker = 'true';
    return {render: Promise.resolve()};
  })
}));

vi.mock('@components/wrappers/wrapDuration', () => ({
  wrapStoriesStealthModeDuration: vi.fn((seconds) => `${seconds}s`),
  wrapFormattedDuration: vi.fn((formatted) => String(formatted))
}));

vi.mock('@components/chat/utils', () => ({
  slowModeTimer: vi.fn(() => {
    const element = document.createElement('span');
    element.textContent = '04:59';
    return {element, dispose: slowModeDispose};
  })
}));

vi.mock('@components/appSelectPeers', () => ({
  default: class MockAppSelectPeers {
    constructor(options) {
      this.options = options;
      this.selected = [];
      this.scrollable = {
        attachBorderListeners: vi.fn(),
        onAdditionalScroll: vi.fn()
      };
      this.checkForTriggers = vi.fn();
      this.renderResultsFunc = vi.fn((peerIds) => {
        this.peerIds = peerIds;
        options.onFirstRender?.();
      });
      this.getSelected = vi.fn(() => this.selected);
      appSelectPeersInstances.push(this);
    }
  }
}));

import {mountVueRegion} from '@/vue';
import AboutAdPopup from '@components/popups/AboutAdPopup.vue';
import ChannelsTooMuchPopup from '@components/popups/ChannelsTooMuchPopup.vue';
import DeleteMegagroupMessagesPopup from '@components/popups/DeleteMegagroupMessagesPopup.vue';
import FrozenPopup from '@components/popups/FrozenPopup.vue';
import NoForwardsPopup from '@components/popups/NoForwardsPopup.vue';
import ReportAdPopup from '@components/popups/ReportAdPopup.vue';
import StoriesStealthModePopup from '@components/popups/StoriesStealthModePopup.vue';
import ToggleReadDatePopup from '@components/popups/ToggleReadDatePopup.vue';
import '@helpers/peerIdPolyfill';

const rootDir = process.cwd();
const mountedHandles = [];

function mountPopupComponent(component, props) {
  const target = document.createElement('div');
  document.body.append(target);
  const handle = mountVueRegion({component, target, props});
  mountedHandles.push({handle, target});
  return {handle, target};
}

describe('Wave 2C Popups — Pure Vue 3.6 Vapor + Pug migration', () => {
  beforeEach(() => {
    appSelectPeersInstances.length = 0;
    slowModeDispose.mockClear();
  });

  afterEach(() => {
    while(mountedHandles.length) {
      const {handle, target} = mountedHandles.pop();
      handle.unmount();
      target.remove();
    }
  });

  it('compiles all Wave 2C SFCs in Vapor + Pug mode and removes legacy .jsx files', () => {
    const vueFiles = [
      'src/components/popups/AboutAdPopup.vue',
      'src/components/popups/FrozenPopup.vue',
      'src/components/popups/NoForwardsPopup.vue',
      'src/components/popups/StoriesStealthModePopup.vue',
      'src/components/popups/ToggleReadDatePopup.vue',
      'src/components/popups/DeleteMegagroupMessagesPopup.vue',
      'src/components/popups/ReportAdPopup.vue',
      'src/components/popups/ChannelsTooMuchPopup.vue'
    ];
    const wrapperFiles = [
      'src/components/popups/aboutAd.js',
      'src/components/popups/frozen.js',
      'src/components/popups/noForwards.js',
      'src/components/popups/storiesStealthMode.js',
      'src/components/popups/toggleReadDate.js',
      'src/components/popups/deleteMegagroupMessages.js',
      'src/components/popups/reportAd.js',
      'src/components/popups/channelsTooMuchPopup.js'
    ];
    const deletedJsxFiles = [
      'src/components/popups/aboutAd.jsx',
      'src/components/popups/frozen.jsx',
      'src/components/popups/noForwards.jsx',
      'src/components/popups/storiesStealthMode.jsx',
      'src/components/popups/toggleReadDate.jsx',
      'src/components/popups/deleteMegagroupMessages.jsx',
      'src/components/popups/reportAd.jsx',
      'src/components/popups/channelsTooMuch.jsx',
      'src/components/popups/channelsTooMuchPopup.jsx'
    ];

    for(const file of deletedJsxFiles) {
      expect(existsSync(resolve(rootDir, file)), file).toBe(false);
    }

    for(const file of vueFiles) {
      const fullPath = resolve(rootDir, file);
      const source = readFileSync(fullPath, 'utf8');
      expect(source, file).toContain('<script setup vapor>');
      expect(source, file).toContain('<template lang="pug">');
      expect(source, file).not.toContain('solid-js');
      expect(source, file).not.toContain('createApp');
      expect(source, file).not.toContain('vaporInteropPlugin');
      expect(source, file).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);

      const {descriptor, errors} = parse(source, {filename: fullPath});
      expect(errors, file).toEqual([]);
      const script = compileScript(descriptor, {id: file, vapor: true});
      const template = compileTemplate({
        filename: fullPath,
        id: file,
        preprocessLang: descriptor.template.lang,
        source: descriptor.template.content,
        vapor: true
      });
      expect(script.content, file).toContain('__vapor: true');
      expect(template.errors, file).toEqual([]);
    }

    for(const file of wrapperFiles) {
      const source = readFileSync(resolve(rootDir, file), 'utf8');
      expect(source, file).toContain("from '@/vue'");
      expect(source, file).toContain('mountVueRegion');
      expect(source, file).not.toContain('solid-js');
      expect(source, file).not.toContain('createApp');
      expect(source, file).not.toContain('vaporInteropPlugin');
    }
  });

  it('renders AboutAdPopup and closes on confirm', async() => {
    const onClose = vi.fn();
    const {target} = mountPopupComponent(AboutAdPopup, {onClose});
    await nextTick();

    expect(target.querySelector('[data-testid="about-ad-popup-content"]')).not.toBeNull();
    expect(target.querySelectorAll('li')).toHaveLength(3);
    target.querySelector('[data-testid="about-ad-confirm"]').click();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('renders FrozenPopup and triggers appeal and ok buttons', async() => {
    const onAppeal = vi.fn();
    const onClose = vi.fn();
    const {target} = mountPopupComponent(FrozenPopup, {
      username: 'SpamBot',
      untilDate: Date.now() + 86400e3,
      onAppeal,
      onClose
    });
    await nextTick();

    expect(target.querySelector('[data-testid="frozen-popup-content"]')).not.toBeNull();
    target.querySelector('[data-testid="frozen-appeal-button"]').click();
    expect(onClose).toHaveBeenCalledOnce();
    expect(onAppeal).toHaveBeenCalledOnce();

    target.querySelector('[data-testid="frozen-ok-button"]').click();
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('renders NoForwardsPopup and invokes onConfirm then closes', async() => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    const {target} = mountPopupComponent(NoForwardsPopup, {onConfirm, onClose});
    await nextTick();

    target.querySelector('[data-testid="no-forwards-confirm"]').click();
    await nextTick();
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('renders StoriesStealthModePopup for unlock, activate, and cooldown states', async() => {
    const onUnlock = vi.fn();
    const onActivate = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    const freeMount = mountPopupComponent(StoriesStealthModePopup, {
      isPremium: false,
      pastPeriod: 300,
      futurePeriod: 1500,
      cooldownUntilDate: 0,
      onUnlock,
      onActivate,
      onClose
    });
    await nextTick();
    freeMount.target.querySelector('[data-testid="stories-stealth-mode-action"]').click();
    expect(onUnlock).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();

    const premiumMount = mountPopupComponent(StoriesStealthModePopup, {
      isPremium: true,
      pastPeriod: 300,
      futurePeriod: 1500,
      cooldownUntilDate: 0,
      onUnlock,
      onActivate,
      onClose
    });
    await nextTick();
    premiumMount.target.querySelector('[data-testid="stories-stealth-mode-action"]').click();
    await nextTick();
    expect(onActivate).toHaveBeenCalledOnce();

    const cooldownMount = mountPopupComponent(StoriesStealthModePopup, {
      isPremium: true,
      pastPeriod: 300,
      futurePeriod: 1500,
      cooldownUntilDate: Math.floor(Date.now() / 1000) + 600,
      onUnlock,
      onActivate,
      onClose
    });
    await nextTick();
    expect(cooldownMount.target.querySelector('[data-testid="stories-stealth-mode-cooldown"]')).not.toBeNull();
    const lastEntry = mountedHandles.pop();
    lastEntry.handle.unmount();
    lastEntry.target.remove();
    expect(slowModeDispose).toHaveBeenCalledOnce();
  });

  it('renders ToggleReadDatePopup in unlocked and locked modes', async() => {
    const onPrimaryAction = vi.fn().mockResolvedValue(undefined);
    const onPremiumAction = vi.fn();
    const details = {
      title1: 'PremiumLastSeenHeader1',
      text1: 'PremiumLastSeenText1',
      lockedText: 'PremiumLastSeenText1Locked',
      buttonText1: 'PremiumLastSeenButton1',
      title2: 'PremiumLastSeenHeader2',
      text2: 'PremiumLastSeenText2',
      buttonText2: 'PremiumLastSeenButton2'
    };

    const unlocked = mountPopupComponent(ToggleReadDatePopup, {
      details,
      titles: [document.createTextNode('Alice'), document.createTextNode('Alice')],
      isPremiumPurchaseBlocked: false,
      stickerContainer: document.createElement('div'),
      onPrimaryAction,
      onPremiumAction
    });
    await nextTick();
    unlocked.target.querySelector('[data-testid="toggle-read-date-primary"]').click();
    expect(onPrimaryAction).toHaveBeenCalledOnce();
    unlocked.target.querySelector('[data-testid="toggle-read-date-premium"]').click();
    expect(onPremiumAction).toHaveBeenCalledOnce();

    const locked = mountPopupComponent(ToggleReadDatePopup, {
      details,
      titles: [document.createTextNode('Alice'), document.createTextNode('Alice')],
      isPremiumPurchaseBlocked: true,
      stickerContainer: document.createElement('div'),
      onPrimaryAction,
      onPremiumAction
    });
    await nextTick();
    expect(locked.target.querySelector('[data-testid="toggle-read-date-premium"]')).toBeNull();
  });

  it('renders DeleteMegagroupMessagesPopup and toggles restrict permissions', async() => {
    let pushState;
    const onRestrictingChange = vi.fn();
    const onExpandPermissions = vi.fn();
    const fieldNode = document.createElement('div');
    fieldNode.textContent = 'Ban Alice';
    const permissionsNode = document.createElement('div');
    permissionsNode.textContent = 'Permissions';

    const {target} = mountPopupComponent(DeleteMegagroupMessagesPopup, {
      className: 'popup-delete-megagroup-messages',
      createdFields: [fieldNode],
      hasBanAction: true,
      communityChatsCount: 3,
      chatPermissionsContainer: permissionsNode,
      subscribeState: (listener) => {
        pushState = listener;
        return () => {};
      },
      onRestrictingChange,
      onExpandPermissions
    });
    await nextTick();

    expect(target.textContent).toContain('Ban Alice');
    expect(onRestrictingChange).toHaveBeenLastCalledWith(false);

    pushState({banningCount: 1, communityBanning: true});
    await nextTick();
    target.querySelector('[data-testid="delete-megagroup-toggle-restrict"]').click();
    await nextTick();
    expect(onRestrictingChange).toHaveBeenLastCalledWith(true);
    expect(onExpandPermissions).toHaveBeenCalledOnce();
  });

  it('navigates ReportAdPopup options, goes back, and submits comment', async() => {
    const report = vi.fn()
      .mockResolvedValueOnce({
        _: 'reportResultAddComment',
        title: 'Add comment',
        option: new Uint8Array([2]),
        pFlags: {optional: false}
      })
      .mockResolvedValueOnce({_: 'reportResultReported'});
    const onFinish = vi.fn();
    const onError = vi.fn(() => false);
    const onClose = vi.fn();

    const {target} = mountPopupComponent(ReportAdPopup, {
      type: 'message',
      initialResult: {
        _: 'reportResultChooseOption',
        title: 'Choose reason',
        options: [{text: 'Spam', option: new Uint8Array([1])}]
      },
      report,
      getTerminalState: (res) => res._ === 'reportResultReported' ? {hasReported: true} : undefined,
      onFinish,
      onError,
      onClose
    });
    await nextTick();

    target.querySelector('[data-testid="report-ad-option-0"]').click();
    await nextTick();
    await nextTick();

    const input = target.querySelector('[data-testid="report-ad-comment-input"]');
    const sendBtn = target.querySelector('[data-testid="report-ad-send-button"]');
    expect(input).not.toBeNull();
    expect(sendBtn.disabled).toBe(true);

    input.value = 'Spam details';
    input.dispatchEvent(new Event('input'));
    await nextTick();
    expect(sendBtn.disabled).toBe(false);

    sendBtn.click();
    await nextTick();
    await nextTick();
    expect(report).toHaveBeenLastCalledWith(new Uint8Array([2]), 'Spam details');
    expect(onClose).toHaveBeenCalledOnce();
    expect(onFinish).toHaveBeenCalledWith(true);
  });

  it('mounts ChannelsTooMuchPopup and forwards selection changes', async() => {
    const onSelectionChange = vi.fn();
    const onFirstRender = vi.fn();
    mountPopupComponent(ChannelsTooMuchPopup, {
      inactiveChannels: [{id: 101, date: 1000}],
      onSelectionChange,
      onFirstRender
    });
    await nextTick();

    expect(appSelectPeersInstances).toHaveLength(1);
    expect(onFirstRender).toHaveBeenCalledOnce();
    appSelectPeersInstances[0].options.onChange(2);
    expect(onSelectionChange).toHaveBeenCalledWith(2, appSelectPeersInstances[0]);
  });
});
