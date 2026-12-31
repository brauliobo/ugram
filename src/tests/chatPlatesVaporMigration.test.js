import {readFileSync} from 'node:fs';
import {nextTick} from 'vue';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {mockBackend} from '@/tests/helpers/mockBackend';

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
  vi.stubGlobal('IntersectionObserver', class IntersectionObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  vi.stubGlobal('CSS', {supports: () => false});
});

vi.mock('@lib/langPack', () => {
  const I18n = {
    format: (key, _plain, args) => args?.length ? `${key}:${args.join(',')}` : key,
    getIsRTL: () => false,
    getSnapshot: () => ({}),
    subscribe: () => () => {}
  };
  const i18n = (key, args = []) => {
    const span = document.createElement('span');
    span.className = 'i18n';
    span.append(key, ...args);
    return span;
  };
  return {default: I18n, I18n, i18n};
});
vi.mock('@components/ripple', () => ({default: vi.fn()}));
vi.mock('@components/stackedAvatars', () => ({
  default: class StackedAvatars {
    constructor() {
      this.container = document.createElement('div');
      this.container.className = 'stacked-avatars';
    }
    render(peerIds, loadPromises) {
      this.container.dataset.peers = peerIds.join(',');
      loadPromises.push(Promise.resolve());
    }
  }
}));
vi.mock('@components/peerTitle', () => ({
  default: class PeerTitle {
    constructor() {
      this.element = document.createElement('span');
      this.element.className = 'peer-title';
    }
    update({peerId}) {
      this.element.textContent = `Peer ${peerId}`;
    }
  }
}));
vi.mock('@components/wrappers/peerTitle', () => ({
  default: vi.fn(async({peerId}) => {
    const span = document.createElement('span');
    span.textContent = `Peer ${peerId}`;
    return span;
  })
}));
vi.mock('@components/confirmationPopup', () => ({
  default: vi.fn(async() => false)
}));
vi.mock('@components/sidebarRight', () => ({
  default: {
    isTabExists: vi.fn(() => false),
    createTab: vi.fn(() => ({open: vi.fn(async() => {})})),
    toggleSidebar: vi.fn()
  }
}));
vi.mock('@components/solidJsTabs/tabs', () => ({
  AppChatRequestsTab: class AppChatRequestsTab {}
}));
vi.mock('@stores/fullPeers', () => ({
  getCachedFullPeer: vi.fn(() => undefined),
  fullPeersStore: {request: vi.fn(async() => undefined)}
}));
vi.mock('@stores/dialogs', () => ({
  getMonoforumDialog: vi.fn(() => undefined)
}));
vi.mock('@stores/peers', async(importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getPeer: vi.fn(() => undefined)
  };
});
vi.mock('@stores/chatQueries', () => ({
  getCachedPeerSettings: vi.fn(() => undefined),
  peerSettingsStore: {request: vi.fn(async() => undefined)}
}));

import '@helpers/peerIdPolyfill';
import {mountVueRegion, VueRegionMode} from '@/vue';
import createChatRequestsPlate from '@components/chat/requests.js';
import createChatRemoveFeePlate from '@components/chat/removeFee.js';
import createChatActionsPlate from '@components/chat/actions.js';
import ChatSelectionBar from '@/vue/chat/ChatSelectionBar.vue';
import appSidebarRight from '@components/sidebarRight';
import {getCachedFullPeer} from '@stores/fullPeers';

function read(path) {
  return readFileSync(`${process.cwd()}/src/${path}`, 'utf8');
}

describe('Wave 1B Vue Vapor + Pug boundary', () => {
  afterEach(() => {
    vi.clearAllMocks();
    document.body.replaceChildren();
  });

  it('uses Pure Vapor + Pug SFCs and mountVueRegion across all four surfaces', () => {
    const sfcs = [
      'vue/chat/ChatRequestsPlate.vue',
      'vue/chat/ChatRemoveFeePlate.vue',
      'vue/chat/ChatActionsPlate.vue',
      'vue/chat/ChatSelectionBar.vue'
    ];
    for(const file of sfcs) {
      const source = read(file);
      expect(source).toMatch(/^<script setup>/);
      expect(source).toContain('<template lang="pug">');
      expect(source).not.toMatch(/\b(?:createApp|createVaporApp|vaporInteropPlugin)\b/);
      expect(source).not.toMatch(/solid-js/);
    }

    const containers = [
      'components/chat/requests.js',
      'components/chat/removeFee.js',
      'components/chat/actions.js',
      'components/chat/selection.js'
    ];
    for(const file of containers) {
      const source = read(file);
      expect(source).toContain('mountVueRegion');
      expect(source).toContain('mode: VueRegionMode.PURE_VAPOR');
      expect(source).not.toMatch(/\b(?:createApp|createVaporApp|vaporInteropPlugin)\b/);
    }
  });

  it('mounts, updates, handles actions, and destroys ChatRequestsPlate', async() => {
    mockBackend({
      peers: {isBroadcast: vi.fn(async() => false)}
    });
    const topbar = {setFloating: vi.fn()};
    const chat = {
      peerId: (-100).toPeerId(true),
      appState: {hideChatJoinRequests: {}},
      setAppState: vi.fn()
    };
    const plate = createChatRequestsPlate(topbar, chat, {});
    document.body.append(plate.container);

    const host = plate.container.querySelector('[data-vue-mount-owner="chat-requests-plate"]');
    expect(host).not.toBeNull();
    expect(plate.isVisible()).toBe(false);

    const apply = await plate.set(chat.peerId, [1, 2], 5);
    apply();
    await nextTick();

    expect(plate.isVisible()).toBe(true);
    expect(topbar.setFloating).toHaveBeenCalled();
    expect(plate.container.querySelector('.stacked-avatars')?.dataset.peers).toBe('1,2');

    const primaryBtn = plate.container.querySelector('.pinned-requests-primary-button');
    expect(primaryBtn.classList.contains('hide')).toBe(false);
    primaryBtn.click();
    await nextTick();
    expect(appSidebarRight.createTab).toHaveBeenCalled();

    const closeBtn = plate.container.querySelector('.pinned-requests-close');
    closeBtn.click();
    await nextTick();
    expect(chat.setAppState).toHaveBeenCalledWith('hideChatJoinRequests', chat.peerId, expect.any(Number));
    expect(plate.isVisible()).toBe(false);

    plate.destroy();
    expect(host.isConnected).toBe(false);
    expect(plate.container.childElementCount).toBe(0);
  });

  it('mounts, reveals, triggers remove fee popup, and destroys ChatRemoveFeePlate', async() => {
    const peerId = (42).toPeerId(false);
    getCachedFullPeer.mockReturnValue({
      settings: {charge_paid_message_stars: 50}
    });
    const topbar = {setFloating: vi.fn()};
    const getPaidMessagesRevenue = vi.fn(async() => 0);
    const toggleNoPaidMessagesException = vi.fn(async() => {});
    mockBackend({
      users: {
        getPaidMessagesRevenue,
        toggleNoPaidMessagesException
      }
    });
    const managers = {
      appUsersManager: {
        getPaidMessagesRevenue,
        toggleNoPaidMessagesException
      }
    };
    const chat = {managers, isMonoforum: false};
    const plate = createChatRemoveFeePlate(topbar, chat, managers);
    document.body.append(plate.container);

    const host = plate.container.querySelector('[data-vue-mount-owner="chat-remove-fee-plate"]');
    expect(host).not.toBeNull();
    const {result} = plate.setPeerId(peerId);
    const apply = await result;
    apply();
    await nextTick();

    expect(plate.isVisible()).toBe(true);
    expect(plate.container.querySelector('.pinned-remove-fee-content')).not.toBeNull();
    expect(plate.container.querySelector('.pinned-remove-fee-text')?.textContent).toContain('Peer 42');

    const primaryBtn = plate.container.querySelector('.pinned-remove-fee-primary-button');
    primaryBtn.click();
    await vi.waitFor(() => {
      expect(managers.appUsersManager.toggleNoPaidMessagesException).toHaveBeenCalled();
    });
    expect(plate.isVisible()).toBe(false);

    plate.destroy();
    expect(host.isConnected).toBe(false);
    expect(plate.container.childElementCount).toBe(0);
  });

  it('mounts, updates action buttons, freezes on click, and destroys ChatActionsPlate', async() => {
    const peerId = (7).toPeerId(false);
    const topbar = {
      setFloating: vi.fn(),
      addContact: vi.fn(),
      blockUser: vi.fn()
    };
    const chat = {bubbles: {setPeerSettings: vi.fn()}};
    const hidePeerSettingsBar = vi.fn();
    const editPeerFolders = vi.fn(async() => {});
    mockBackend({
      profile: {hidePeerSettingsBar},
      messages: {editPeerFolders}
    });
    const managers = {
      appProfileManager: {hidePeerSettingsBar},
      appMessagesManager: {editPeerFolders}
    };
    const plate = createChatActionsPlate(topbar, chat);
    document.body.append(plate.container);

    const host = plate.container.querySelector('[data-vue-mount-owner="chat-actions-plate"]');
    expect(host).not.toBeNull();

    const apply = plate.set(peerId, {pFlags: {add_contact: true, block_contact: true}});
    apply();
    await nextTick();

    expect(plate.isVisible()).toBe(true);
    const buttons = plate.container.querySelectorAll('.pinned-actions-button');
    expect(buttons).toHaveLength(2);
    expect(buttons[0].classList.contains('danger')).toBe(true);
    expect(buttons[0].classList.contains('half')).toBe(true);
    expect(buttons[0].classList.contains('is-first')).toBe(true);
    expect(buttons[1].classList.contains('primary')).toBe(true);
    expect(buttons[1].classList.contains('is-last')).toBe(true);

    buttons[1].click();
    expect(topbar.addContact).toHaveBeenCalled();

    const closeBtn = plate.container.querySelector('.pinned-actions-close');
    closeBtn.click();
    await nextTick();
    expect(managers.appProfileManager.hidePeerSettingsBar).toHaveBeenCalledWith(peerId);
    expect(plate.isVisible()).toBe(false);

    plate.destroy();
    expect(host.isConnected).toBe(false);
    expect(plate.container.childElementCount).toBe(0);
  });

  it('mounts ChatSelectionBar in normal, scheduled, and report modes with reactive disabled states', async() => {
    const createBar = (initial) => {
      const host = document.createElement('div');
      host.className = 'chat-input-wrapper selection-wrapper';
      document.body.append(host);
      let snapshot = {...initial};
      const subscribers = new Set();
      const controller = {
        getSnapshot: () => snapshot,
        subscribe(subscriber) {
          subscribers.add(subscriber);
          return () => subscribers.delete(subscriber);
        },
        update(patch) {
          snapshot = {...snapshot, ...patch};
          subscribers.forEach((s) => s(snapshot));
        }
      };
      const callbacks = {
        onCancel: vi.fn(),
        onDelete: vi.fn(),
        onForward: vi.fn(),
        onSendNow: vi.fn(),
        onReport: vi.fn()
      };
      const handle = mountVueRegion({
        component: ChatSelectionBar,
        target: host,
        mode: VueRegionMode.PURE_VAPOR,
        props: {controller, ...callbacks}
      });
      return {host, controller, callbacks, handle};
    };

    const normal = createBar({
      isReport: false,
      isScheduled: false,
      length: 2,
      cantForward: false,
      cantDelete: true,
      cantSend: true
    });
    expect(normal.host.querySelector('.selection-container')).not.toBeNull();
    expect(normal.host.querySelector('.selection-container-delete').hasAttribute('disabled')).toBe(true);
    expect(normal.host.querySelector('.selection-container-forward').hasAttribute('disabled')).toBe(false);

    normal.controller.update({cantDelete: false, length: 3});
    await nextTick();
    expect(normal.host.querySelector('.selection-container-delete').hasAttribute('disabled')).toBe(false);
    normal.host.querySelector('.selection-container-delete').click();
    normal.host.querySelector('.selection-container-forward').click();
    expect(normal.callbacks.onDelete).toHaveBeenCalledTimes(1);
    expect(normal.callbacks.onForward).toHaveBeenCalledTimes(1);
    normal.handle.unmount();
    expect(normal.host.querySelector('.selection-container')).toBeNull();

    const scheduled = createBar({
      isReport: false,
      isScheduled: true,
      length: 1,
      cantForward: true,
      cantDelete: false,
      cantSend: false
    });
    expect(scheduled.host.querySelector('.selection-container-send')).not.toBeNull();
    expect(scheduled.host.querySelector('.selection-container-forward')).toBeNull();
    scheduled.host.querySelector('.selection-container-send').click();
    expect(scheduled.callbacks.onSendNow).toHaveBeenCalledTimes(1);
    scheduled.handle.unmount();

    const report = createBar({
      isReport: true,
      isScheduled: false,
      length: 0,
      cantForward: true,
      cantDelete: true,
      cantSend: true
    });
    const reportBtn = report.host.querySelector('.selection-container-report');
    expect(reportBtn.hasAttribute('disabled')).toBe(true);
    report.controller.update({length: 2});
    await nextTick();
    expect(reportBtn.hasAttribute('disabled')).toBe(false);
    reportBtn.click();
    report.host.querySelector('.selection-container-close').click();
    expect(report.callbacks.onReport).toHaveBeenCalledTimes(1);
    expect(report.callbacks.onCancel).toHaveBeenCalledTimes(1);
    report.handle.unmount();
  });
});
