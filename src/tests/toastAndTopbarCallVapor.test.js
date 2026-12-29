import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import {nextTick} from 'vue';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => {
  const peerChangedListeners = new Set();
  const chatContainer = document.createElement('div');
  chatContainer.className = 'chat';

  const callSnapshots = [];
  const callSubscribers = new Set();
  let currentCallSnapshot = {
    avatarPeers: [],
    duration: '',
    kind: '',
    live: false,
    muted: undefined,
    state: '',
    statusArgs: undefined,
    statusKey: '',
    title: '',
    visible: false
  };
  let currentCallInstance;
  const controllerToggleMute = vi.fn();
  const controllerEnd = vi.fn();
  const controllerDispose = vi.fn();

  return {
    chatContainer,
    peerChangedListeners,
    callSnapshots,
    callSubscribers,
    getCallSnapshot: () => currentCallSnapshot,
    setCallSnapshot: (next) => {
      currentCallSnapshot = next;
      callSnapshots.push(next);
      callSubscribers.forEach((fn) => fn(next));
    },
    getCallInstance: () => currentCallInstance,
    setCallInstance: (instance) => {
      currentCallInstance = instance;
    },
    controllerToggleMute,
    controllerEnd,
    controllerDispose,
    i18n: vi.fn((key, args) => {
      const span = document.createElement('span');
      span.className = 'i18n-mock';
      span.textContent = args?.length ? `${key}:${args.join(',')}` : key;
      return span;
    }),
    overlayClose: vi.fn(),
    overlayOpen: vi.fn()
  };
});

vi.mock('@helpers/appWindow', () => ({
  getOverlayRoot: () => document.body
}));

vi.mock('@helpers/liteMode', () => ({
  default: {
    isAvailable: () => false
  }
}));

vi.mock('@lib/langPack', () => ({
  default: {
    format: (key) => key,
    getIsRTL: () => false,
    subscribe: () => () => {}
  },
  i18n: mocks.i18n
}));

vi.mock('@helpers/overlayClickHandler', () => ({
  default: class MockOverlayClickHandler {
    constructor() {
      this.listeners = new Set();
      this.opened = false;
    }

    addEventListener(event, listener, options) {
      if(event !== 'toggle') return;
      const entry = {listener, once: Boolean(options?.once)};
      this.listeners.add(entry);
    }

    dispatchToggle(open) {
      for(const entry of Array.from(this.listeners)) {
        if(entry.once) this.listeners.delete(entry);
        entry.listener(open);
      }
    }

    open(element) {
      mocks.overlayOpen(element);
      this.opened = true;
      this.dispatchToggle(true);
    }

    close() {
      mocks.overlayClose();
      if(this.opened) {
        this.opened = false;
        this.dispatchToggle(false);
      }
    }
  }
}));

vi.mock('@lib/appImManager', () => ({
  default: {
    chat: {
      container: mocks.chatContainer
    },
    addEventListener: (event, listener) => {
      if(event === 'peer_changed') mocks.peerChangedListeners.add(listener);
    }
  }
}));

vi.mock('@components/call/topbarController', () => ({
  createCallTopbarController: () => ({
    dispose: mocks.controllerDispose,
    end: mocks.controllerEnd,
    getInstance: () => mocks.getCallInstance(),
    getSnapshot: () => mocks.getCallSnapshot(),
    subscribe: (listener) => {
      mocks.callSubscribers.add(listener);
      return () => mocks.callSubscribers.delete(listener);
    },
    toggleMute: mocks.controllerToggleMute
  })
}));

vi.mock('@components/popups', () => ({
  default: {
    createPopup: vi.fn(() => ({show: vi.fn()})),
    getPopups: vi.fn(() => [])
  }
}));

vi.mock('@components/call', () => ({default: class PopupCall {}}));
vi.mock('@components/groupCall', () => ({default: class PopupGroupCall {}}));
vi.mock('@components/mediaViewer/rtmp', () => ({
  AppMediaViewerRtmp: {closeActivePip: vi.fn()}
}));
vi.mock('@lib/calls/callInstance', () => ({default: class CallInstance {}}));
vi.mock('@lib/calls/groupCallInstance', () => ({default: class GroupCallInstance {}}));
vi.mock('@lib/calls/rtmpCallsController', () => ({RtmpCallInstance: class RtmpCallInstance {}}));
vi.mock('@lib/rootScope', () => ({default: {}}));
vi.mock('@/vue/adapters', () => ({
  createAdapterLifecycle: () => ({
    dispose: vi.fn()
  }),
  createI18nAdapter: () => ({
    subscribe: vi.fn(),
    t: (key) => key || ''
  })
}));
vi.mock('@/vue/call/StackedCallAvatars.vue', async() => {
  const {defineVaporComponent} = await import('vue');
  return {
    default: defineVaporComponent({
      setup() {
        return document.createElement('div');
      }
    })
  };
});

import {hideToast, toast, toastNew} from '@components/toast';
import showChatToast from '@components/chat/chatToast';
import createTopbarCall from '@components/topbarCall';

function compileVaporSfc(relativePath, id) {
  const fullPath = resolve(process.cwd(), relativePath);
  const source = readFileSync(fullPath, 'utf8');
  const {descriptor, errors} = parse(source, {filename: fullPath});
  const script = compileScript(descriptor, {id, vapor: true});
  const template = compileTemplate({
    filename: fullPath,
    id,
    preprocessLang: descriptor.template.lang,
    source: descriptor.template.content,
    vapor: true
  });
  return {descriptor, errors, script, template, source};
}

describe('Wave 1E Pure Vue 3.6 Vapor + Pug migration', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    document.body.innerHTML = '';
    document.body.className = '';
    mocks.chatContainer.innerHTML = '';
    document.body.append(mocks.chatContainer);
    mocks.callSubscribers.clear();
    mocks.setCallInstance(undefined);
    mocks.setCallSnapshot({
      avatarPeers: [],
      duration: '',
      kind: '',
      live: false,
      muted: undefined,
      state: '',
      statusArgs: undefined,
      statusKey: '',
      title: '',
      visible: false
    });
  });

  afterEach(() => {
    hideToast();
    vi.advanceTimersByTime(300);
    vi.useRealTimers();
  });

  it('compiles all three Wave 1E SFCs as Pure Vue 3.6 Vapor + Pug with zero errors', () => {
    const sfcs = [
      ['src/vue/components/ToastBanner.vue', 'wave1e-toast-banner'],
      ['src/vue/chat/ChatToast.vue', 'wave1e-chat-toast'],
      ['src/vue/call/TopbarCallBanner.vue', 'wave1e-topbar-call-banner']
    ];

    for(const [path, id] of sfcs) {
      const {descriptor, errors, script, template, source} = compileVaporSfc(path, id);
      expect(errors).toEqual([]);
      expect(Boolean(descriptor.scriptSetup)).toBe(true);
      expect(descriptor.template.lang).toBe('pug');
      expect(script.content).toContain('__vapor: true');
      expect(template.errors).toEqual([]);
      expect(source).not.toMatch(/createApp|createVaporApp|vaporInteropPlugin/);
    }
  });

  it('routes all three thin adapters through mountVueRegion without VDOM interop', () => {
    const adapters = [
      'src/components/toast.js',
      'src/components/chat/chatToast.js',
      'src/components/topbarCall.js'
    ];

    for(const path of adapters) {
      const source = readFileSync(resolve(process.cwd(), path), 'utf8');
      expect(source).toContain("import {mountVueRegion} from '@/vue'");
      expect(source).toContain('mountVueRegion({');
      expect(source).not.toMatch(/\bmountVue\s*\(|createApp|createVaporApp|vaporInteropPlugin/);
    }
  });

  describe('Global Toast (ToastBanner.vue + toast.js)', () => {
    it('renders plain string and rich DOM nodes, auto-dismisses, and invokes onClose', () => {
      const onClose = vi.fn();
      toast('Saved to clipboard', onClose, 1500);

      const container = document.body.querySelector('.toasts-container');
      const toastEl = container?.querySelector('.toast');
      expect(container).toBeTruthy();
      expect(toastEl).toBeTruthy();
      expect(toastEl.classList.contains('is-visible')).toBe(true);
      expect(toastEl.textContent).toBe('Saved to clipboard');

      const rich = document.createElement('span');
      const link = document.createElement('a');
      link.textContent = 'Undo';
      rich.append('Archived ', link);
      toast(rich, undefined, 2000);

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(container.querySelector('.toast a')?.textContent).toBe('Undo');
      expect(container.querySelector('.toast')?.textContent).toBe('Archived Undo');

      vi.advanceTimersByTime(2000);
      expect(container.querySelector('.toast')?.classList.contains('is-visible')).toBe(false);

      vi.advanceTimersByTime(200);
      expect(container.querySelector('.toast')).toBeNull();
    });

    it('supports toastNew() localization and manual hideToast()', () => {
      toastNew({
        langPackKey: 'CopiedLink',
        langPackArguments: ['https://t.me'],
        duration: 4000
      });

      expect(mocks.i18n).toHaveBeenCalledWith('CopiedLink', ['https://t.me']);
      const toastEl = document.body.querySelector('.toasts-container .toast');
      expect(toastEl?.textContent).toBe('CopiedLink:https://t.me');

      hideToast();
      expect(toastEl?.classList.contains('is-visible')).toBe(false);
      vi.advanceTimersByTime(200);
      expect(document.body.querySelector('.toasts-container .toast')).toBeNull();
    });
  });

  describe('Chat Toast (ChatToast.vue + chatToast.js)', () => {
    it('renders title, subtitle, icon, and rightElement inside chat container and cleans up on hide', () => {
      const title = document.createElement('span');
      title.textContent = 'Stars Sent';
      const subtitle = document.createElement('span');
      subtitle.textContent = '5 Stars';
      const right = document.createElement('button');
      right.textContent = 'Undo';
      const onHide = vi.fn();

      const handle = showChatToast({
        animation: 'fade',
        class: 'paid-reaction-tooltip',
        icon: 'star',
        title,
        textElement: subtitle,
        rightElement: right,
        onHide
      });

      const tooltip = mocks.chatContainer.querySelector('.chat-toast');
      expect(tooltip).toBeTruthy();
      expect(tooltip.classList.contains('tooltip')).toBe(true);
      expect(tooltip.classList.contains('tooltip-top')).toBe(true);
      expect(tooltip.classList.contains('tooltip-with-icon')).toBe(true);
      expect(tooltip.classList.contains('chat-toast--fade')).toBe(true);
      expect(tooltip.classList.contains('paid-reaction-tooltip')).toBe(true);
      expect(title.classList.contains('text-bold')).toBe(true);
      expect(tooltip.querySelector('.tooltip-subtitle')?.textContent).toBe('5 Stars');
      expect(tooltip.querySelector('.tooltip-right button')?.textContent).toBe('Undo');

      handle.hide();
      expect(onHide).toHaveBeenCalledTimes(1);
      expect(mocks.chatContainer.querySelector('.chat-toast')).toBeNull();
    });

    it('closes on peer_changed only when closeOnPeerChange is enabled and honors duration timer', () => {
      const onHidePersistent = vi.fn();
      const first = showChatToast({
        closeOnPeerChange: false,
        textElement: 'Persistent toast',
        onHide: onHidePersistent
      });

      mocks.peerChangedListeners.forEach((fn) => fn());
      expect(onHidePersistent).not.toHaveBeenCalled();
      expect(mocks.chatContainer.querySelector('.chat-toast')).toBeTruthy();
      first.hide();

      const onHideTimed = vi.fn();
      showChatToast({
        textElement: 'Timed toast',
        duration: 1200,
        onHide: onHideTimed
      });
      expect(mocks.chatContainer.querySelector('.chat-toast')?.textContent).toContain('Timed toast');

      vi.advanceTimersByTime(1200);
      expect(onHideTimed).toHaveBeenCalledTimes(1);
      expect(mocks.chatContainer.querySelector('.chat-toast')).toBeNull();
    });
  });

  describe('Topbar Call Banner (TopbarCallBanner.vue + topbarCall.js)', () => {
    it('mounts via mountVueRegion, reflects call state transitions, and cleans up on destroy', async() => {
      const topbarCall = createTopbarCall({});
      document.body.append(topbarCall.container);

      expect(topbarCall.container.classList.contains('pinned-call')).toBe(true);
      expect(topbarCall.container.classList.contains('hide')).toBe(true);

      mocks.setCallSnapshot({
        avatarPeers: [],
        duration: '00:12',
        kind: 'private',
        live: false,
        muted: true,
        state: 'muted',
        statusArgs: undefined,
        statusKey: 'Call.StatusConnecting',
        title: 'Alice',
        visible: true
      });
      await nextTick();

      expect(topbarCall.container.classList.contains('hide')).toBe(false);
      expect(topbarCall.container.classList.contains('is-muted')).toBe(true);
      expect(topbarCall.container.classList.contains('is-private')).toBe(true);
      expect(document.body.classList.contains('is-calling')).toBe(true);

      const micBtn = topbarCall.container.querySelector('.topbar-call-mic-btn');
      const endBtn = topbarCall.container.querySelector('.topbar-call-end-btn');
      expect(micBtn).toBeTruthy();
      expect(endBtn).toBeTruthy();

      micBtn.click();
      endBtn.click();
      expect(mocks.controllerToggleMute).toHaveBeenCalledTimes(1);
      expect(mocks.controllerEnd).toHaveBeenCalledTimes(1);

      topbarCall.destroy();
      expect(mocks.controllerDispose).toHaveBeenCalledTimes(1);
      expect(document.body.classList.contains('is-calling')).toBe(false);
      expect(topbarCall.container.isConnected).toBe(false);
    });
  });
});
