import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';
import {
  createRuntimeMountGuard,
  installMockRootScopeManagers,
  stubJsdomBrowserGlobals
} from './helpers/runtimeMountGuard';

const toastNewSpy = vi.fn();
const copyTextSpy = vi.fn(async() => true);

vi.mock('@lib/langPack', () => {
  const I18n = {
    format: (key, _plain, args) => args?.length ? `${key}:${args.join(',')}` : key,
    getIsRTL: () => false,
    getSnapshot: () => ({isRTL: false}),
    subscribe: () => () => {}
  };
  const i18n = (key) => {
    const span = document.createElement('span');
    span.textContent = key;
    return span;
  };
  return {default: I18n, I18n, i18n};
});

vi.mock('@components/toast', () => ({
  toastNew: (...args) => toastNewSpy(...args)
}));

vi.mock('@helpers/clipboard', () => ({
  copyTextToClipboard: (...args) => copyTextSpy(...args)
}));

import {mountVueRegion, VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import AppBusinessManager from '@appManagers/appBusinessManager';
import TelegramBusinessTab from '@components/vueTabs/TelegramBusinessTab.vue';
import BusinessHoursTab from '@components/vueTabs/business/BusinessHoursTab.vue';
import BusinessLocationTab from '@components/vueTabs/business/BusinessLocationTab.vue';
import QuickRepliesTab from '@components/vueTabs/business/QuickRepliesTab.vue';
import BusinessMessagesTab from '@components/vueTabs/business/BusinessMessagesTab.vue';
import BusinessChatLinksTab from '@components/vueTabs/business/BusinessChatLinksTab.vue';
import {tabRegistry} from '@components/solidJsTabs/tabRegistry';
import {
  AppBusinessChatLinksTab,
  AppBusinessHoursTab,
  AppBusinessLocationTab,
  AppBusinessMessagesTab,
  AppQuickRepliesTab,
  AppTelegramBusinessTab
} from '@components/solidJsTabs/tabs/businessTabs';
import {
  QuickReplyHelper,
  extractQuickReplyPrefix,
  filterQuickReplies,
  isPrivateUserPeer
} from '@components/chat/quickReplyHelper';
import {mockBackend} from '@/tests/helpers/mockBackend';

async function flushUi() {
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 10));
  await nextTick();
}

function setInputValue(el, value) {
  el.value = value;
  el.dispatchEvent(new Event('input', {bubbles: true}));
}

async function setSelectValue(el, value) {
  el.click();
  await nextTick();
  const option = document.body.querySelector(`.standard-select-menu [data-value="${String(value)}"]`);
  if(!option) {
    throw new Error(`Select option not found for value: ${value}`);
  }
  option.click();
  await nextTick();
}

function setCheckbox(el, checked) {
  el.checked = checked;
  el.dispatchEvent(new Event('change', {bubbles: true}));
}

function createBusinessManagersMock(overrides = {}) {
  return ((__m) => { mockBackend({business: {...__m.appBusinessManager}, profile: {...__m.appProfileManager}}); return __m; })({
    appBusinessManager: {
      getQuickReplies: vi.fn(async() => ({
        quick_replies: [
          {shortcut_id: 1, shortcut: 'hello', top_message: 101, count: 1},
          {shortcut_id: 2, shortcut: 'pricing', top_message: 102, count: 2}
        ],
        messages: [
          {id: 101, message: 'Hello! How can I help?'},
          {id: 102, message: 'Our plans start at $9/mo.'}
        ]
      })),
      checkQuickReplyShortcut: vi.fn(async() => true),
      createQuickReplyMessage: vi.fn(async() => ({_: 'updates'})),
      editQuickReplyShortcut: vi.fn(async() => ({_: 'boolTrue'})),
      deleteQuickReplyShortcut: vi.fn(async() => ({_: 'boolTrue'})),
      reorderQuickReplies: vi.fn(async() => ({_: 'boolTrue'})),
      sendQuickReplyShortcut: vi.fn(async() => ({_: 'updates'})),
      getBusinessChatLinks: vi.fn(async() => ({
        links: [
          {_: 'businessChatLink', link: 'https://t.me/m/abc123', title: 'Support', message: 'Hi support!', views: 42}
        ]
      })),
      createBusinessChatLink: vi.fn(async({title, message}) => ({
        _: 'businessChatLink',
        link: 'https://t.me/m/newlink',
        title,
        message,
        views: 0
      })),
      editBusinessChatLink: vi.fn(async(slug, {title, message}) => ({
        _: 'businessChatLink',
        link: `https://t.me/m/${slug}`,
        title,
        message,
        views: 42
      })),
      deleteBusinessChatLink: vi.fn(async() => ({_: 'boolTrue'})),
      updateBusinessWorkHours: vi.fn(async() => ({_: 'boolTrue'})),
      updateBusinessLocation: vi.fn(async() => ({_: 'boolTrue'})),
      updateBusinessIntro: vi.fn(async() => ({_: 'boolTrue'})),
      updateBusinessGreetingMessage: vi.fn(async() => ({_: 'boolTrue'})),
      updateBusinessAwayMessage: vi.fn(async() => ({_: 'boolTrue'})),
      getConnectedBot: vi.fn(async() => ({_: 'connectedBot', bot_id: 777})),
      ...(overrides.appBusinessManager || {})
    },
    appProfileManager: {
      getProfile: vi.fn(async() => ({
        _: 'userFull',
        business_work_hours: {
          timezone_id: 'Europe/Lisbon',
          weekly_open: [{start_minute: 540, end_minute: 1020}]
        },
        business_location: {
          address: 'Rua Augusta 100',
          geo_point: {_: 'geoPoint', lat: 38.71, long: -9.13}
        },
        business_intro: {
          title: 'Welcome!',
          description: 'Ask us anything.'
        }
      })),
      ...(overrides.appProfileManager || {})
    }
  });
}

describe('Telegram Business UI & Quick Replies (Wave A3)', () => {
  const guard = createRuntimeMountGuard();
  let restoreManagers;

  beforeEach(() => {
    stubJsdomBrowserGlobals();
    document.body.replaceChildren();
    toastNewSpy.mockClear();
    copyTextSpy.mockClear();
    restoreManagers = installMockRootScopeManagers(rootScope, {}, {myId: 1001, premium: true});
    guard.start();
  });

  afterEach(() => {
    guard.stop();
    restoreManagers?.();
    restoreManagers = undefined;
    document.body.replaceChildren();
  });

  it('registers all Business Vapor tabs in tabRegistry', () => {
    expect(tabRegistry.AppTelegramBusinessTab).toBe(AppTelegramBusinessTab);
    expect(tabRegistry.AppBusinessHoursTab).toBe(AppBusinessHoursTab);
    expect(tabRegistry.AppBusinessLocationTab).toBe(AppBusinessLocationTab);
    expect(tabRegistry.AppQuickRepliesTab).toBe(AppQuickRepliesTab);
    expect(tabRegistry.AppBusinessMessagesTab).toBe(AppBusinessMessagesTab);
    expect(tabRegistry.AppBusinessChatLinksTab).toBe(AppBusinessChatLinksTab);
  });

  it('mounts TelegramBusinessTab hub, displays live summaries, navigates to all 6 sections, and saves intro', async() => {
    const managers = createBusinessManagersMock();
    const navigation = {
      openHours: vi.fn(),
      openLocation: vi.fn(),
      openQuickReplies: vi.fn(),
      openMessages: vi.fn(),
      openChatLinks: vi.fn(),
      openChatbots: vi.fn()
    };

    const host = document.createElement('div');
    const container = document.createElement('div');
    document.body.append(host);

    const handle = mountVueRegion({
      component: TelegramBusinessTab,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props: {tab: {container}, managers, navigation}
    });

    await flushUi();

    expect(host.querySelector('[data-testid="telegram-business-tab"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="business-row-hours-value"]')?.textContent).toContain('1/7 days');
    expect(host.querySelector('[data-testid="business-row-location-value"]')?.textContent).toContain('Rua Augusta 100');
    expect(host.querySelector('[data-testid="business-row-quick-replies-value"]')?.textContent).toBe('2');
    expect(host.querySelector('[data-testid="business-row-chat-links-value"]')?.textContent).toBe('1');
    expect(host.querySelector('[data-testid="business-row-chatbots-value"]')?.textContent).toBe('On');

    host.querySelector('[data-testid="business-row-hours"]').click();
    host.querySelector('[data-testid="business-row-location"]').click();
    host.querySelector('[data-testid="business-row-quick-replies"]').click();
    host.querySelector('[data-testid="business-row-messages"]').click();
    host.querySelector('[data-testid="business-row-chat-links"]').click();
    host.querySelector('[data-testid="business-row-chatbots"]').click();

    expect(navigation.openHours).toHaveBeenCalledTimes(1);
    expect(navigation.openLocation).toHaveBeenCalledTimes(1);
    expect(navigation.openQuickReplies).toHaveBeenCalledTimes(1);
    expect(navigation.openMessages).toHaveBeenCalledTimes(1);
    expect(navigation.openChatLinks).toHaveBeenCalledTimes(1);
    expect(navigation.openChatbots).toHaveBeenCalledWith({_: 'connectedBot', bot_id: 777});

    setInputValue(host.querySelector('[data-testid="business-intro-title"]'), 'Hello Store');
    setInputValue(host.querySelector('[data-testid="business-intro-description"]'), 'Open daily');
    await nextTick();
    host.querySelector('[data-testid="business-intro-save"]').click();
    await flushUi();

    expect(managers.appBusinessManager.updateBusinessIntro).toHaveBeenCalledWith({
      title: 'Hello Store',
      description: 'Open daily'
    });

    handle.unmount();
    guard.assertClean('TelegramBusinessTab');
  });

  it('supports QuickRepliesTab CRUD: list, create, edit shortcut, reorder, and delete', async() => {
    const managers = createBusinessManagersMock();
    const host = document.createElement('div');
    document.body.append(host);

    const handle = mountVueRegion({
      component: QuickRepliesTab,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props: {tab: {container: document.createElement('div')}, managers}
    });

    await flushUi();

    expect(host.querySelector('[data-testid="quick-reply-item-1"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="quick-reply-item-2"]')).not.toBeNull();

    // Create a shortcut
    setInputValue(host.querySelector('[data-testid="quick-reply-new-shortcut"]'), '/thanks');
    setInputValue(host.querySelector('[data-testid="quick-reply-new-message"]'), 'Thank you!');
    await nextTick();
    host.querySelector('[data-testid="quick-reply-create-btn"]').click();
    await flushUi();

    expect(managers.appBusinessManager.checkQuickReplyShortcut).toHaveBeenCalledWith('thanks');
    expect(managers.appBusinessManager.createQuickReplyMessage).toHaveBeenCalledWith({
      shortcut: 'thanks',
      message: 'Thank you!'
    });

    // Edit shortcut #1
    host.querySelector('[data-testid="quick-reply-edit-1"]').click();
    await nextTick();
    setInputValue(host.querySelector('[data-testid="quick-reply-edit-input-1"]'), 'welcome');
    await nextTick();
    host.querySelector('[data-testid="quick-reply-edit-save-1"]').click();
    await flushUi();

    expect(managers.appBusinessManager.editQuickReplyShortcut).toHaveBeenCalledWith(1, 'welcome');

    // Reorder: move item #2 up
    host.querySelector('[data-testid="quick-reply-move-up-2"]').click();
    await flushUi();
    expect(managers.appBusinessManager.reorderQuickReplies).toHaveBeenCalledWith([2, 1]);

    // Delete item #2
    host.querySelector('[data-testid="quick-reply-delete-2"]').click();
    await flushUi();
    expect(managers.appBusinessManager.deleteQuickReplyShortcut).toHaveBeenCalledWith(2);
    expect(host.querySelector('[data-testid="quick-reply-item-2"]')).toBeNull();

    handle.unmount();
    guard.assertClean('QuickRepliesTab');
  });

  it('saves and clears BusinessHoursTab timezone and per-day intervals', async() => {
    const managers = createBusinessManagersMock();
    const host = document.createElement('div');
    document.body.append(host);

    const handle = mountVueRegion({
      component: BusinessHoursTab,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        tab: {container: document.createElement('div')},
        managers,
        payload: {
          workHours: {
            timezone_id: 'Europe/Lisbon',
            weekly_open: [{start_minute: 540, end_minute: 1020}]
          }
        }
      }
    });

    await flushUi();

    await setSelectValue(host.querySelector('[data-testid="business-hours-timezone"]'), 'UTC');
    setInputValue(host.querySelector('[data-testid="business-hours-start-mon-0"]'), '08:30');
    setInputValue(host.querySelector('[data-testid="business-hours-end-mon-0"]'), '18:00');
    await nextTick();

    host.querySelector('[data-testid="business-hours-save"]').click();
    await flushUi();

    expect(managers.appBusinessManager.updateBusinessWorkHours).toHaveBeenCalledWith({
      timezoneId: 'UTC',
      weeklyOpen: [{startMinute: 510, endMinute: 1080}]
    });

    host.querySelector('[data-testid="business-hours-clear"]').click();
    await flushUi();
    expect(managers.appBusinessManager.updateBusinessWorkHours).toHaveBeenLastCalledWith(undefined);

    handle.unmount();
    guard.assertClean('BusinessHoursTab');
  });

  it('validates coordinates, saves, and clears BusinessLocationTab', async() => {
    const managers = createBusinessManagersMock();
    const host = document.createElement('div');
    document.body.append(host);

    const handle = mountVueRegion({
      component: BusinessLocationTab,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props: {tab: {container: document.createElement('div')}, managers, payload: {}}
    });

    await flushUi();

    // Invalid partial coordinates rejected before API call
    setInputValue(host.querySelector('[data-testid="business-location-address"]'), 'Av. Paulista 1000');
    setInputValue(host.querySelector('[data-testid="business-location-lat"]'), '999');
    setInputValue(host.querySelector('[data-testid="business-location-lng"]'), '-46.65');
    await nextTick();
    host.querySelector('[data-testid="business-location-save"]').click();
    await flushUi();

    expect(host.querySelector('[data-testid="business-location-error"]')).not.toBeNull();
    expect(managers.appBusinessManager.updateBusinessLocation).not.toHaveBeenCalled();

    // Valid address + coordinates
    setInputValue(host.querySelector('[data-testid="business-location-lat"]'), '-23.56');
    await nextTick();
    host.querySelector('[data-testid="business-location-save"]').click();
    await flushUi();

    expect(managers.appBusinessManager.updateBusinessLocation).toHaveBeenCalledWith({
      address: 'Av. Paulista 1000',
      coordinates: {latitude: -23.56, longitude: -46.65}
    });

    // Clear location
    host.querySelector('[data-testid="business-location-clear"]').click();
    await flushUi();
    expect(managers.appBusinessManager.updateBusinessLocation).toHaveBeenLastCalledWith(undefined);

    handle.unmount();
    guard.assertClean('BusinessLocationTab');
  });

  it('saves greeting and away auto-reply rules in BusinessMessagesTab', async() => {
    const managers = createBusinessManagersMock();
    const host = document.createElement('div');
    document.body.append(host);

    const handle = mountVueRegion({
      component: BusinessMessagesTab,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props: {tab: {container: document.createElement('div')}, managers, payload: {}}
    });

    await flushUi();

    setCheckbox(host.querySelector('[data-testid="business-greeting-enabled"]'), true);
    await nextTick();
    await setSelectValue(host.querySelector('[data-testid="business-greeting-days"]'), '14');
    await nextTick();
    host.querySelector('[data-testid="business-greeting-save"]').click();
    await flushUi();

    expect(managers.appBusinessManager.updateBusinessGreetingMessage).toHaveBeenCalledWith(expect.objectContaining({
      shortcutId: 1,
      noActivityDays: 14
    }));

    // Switch to Away Message tab
    host.querySelector('[data-testid="business-messages-tab-away"]').click();
    await nextTick();
    setCheckbox(host.querySelector('[data-testid="business-away-enabled"]'), true);
    await nextTick();
    await setSelectValue(host.querySelector('[data-testid="business-away-schedule"]'), 'outsideWorkingHours');
    setCheckbox(host.querySelector('[data-testid="business-away-offline-only"]'), true);
    await nextTick();
    host.querySelector('[data-testid="business-away-save"]').click();
    await flushUi();

    expect(managers.appBusinessManager.updateBusinessAwayMessage).toHaveBeenCalledWith(expect.objectContaining({
      shortcutId: 1,
      offlineOnly: true,
      schedule: {type: 'outsideWorkingHours'}
    }));

    handle.unmount();
    guard.assertClean('BusinessMessagesTab');
  });

  it('lists, copies, creates, edits, and deletes BusinessChatLinksTab items with click stats', async() => {
    const managers = createBusinessManagersMock();
    const host = document.createElement('div');
    document.body.append(host);

    const handle = mountVueRegion({
      component: BusinessChatLinksTab,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props: {tab: {container: document.createElement('div')}, managers}
    });

    await flushUi();

    expect(host.querySelector('[data-testid="business-chat-link-url-abc123"]')?.textContent).toBe('https://t.me/m/abc123');
    expect(host.querySelector('[data-testid="business-chat-link-views-abc123"]')?.textContent).toContain('42');

    // Copy link
    host.querySelector('[data-testid="business-chat-link-copy-abc123"]').click();
    await flushUi();
    expect(copyTextSpy).toHaveBeenCalledWith('https://t.me/m/abc123');

    // Create new link
    setInputValue(host.querySelector('[data-testid="business-chat-link-title-input"]'), 'Sales');
    setInputValue(host.querySelector('[data-testid="business-chat-link-message-input"]'), 'Tell me about pricing');
    await nextTick();
    host.querySelector('[data-testid="business-chat-link-submit"]').click();
    await flushUi();

    expect(managers.appBusinessManager.createBusinessChatLink).toHaveBeenCalledWith({
      title: 'Sales',
      message: 'Tell me about pricing'
    });
    expect(host.querySelector('[data-testid="business-chat-link-item-newlink"]')).not.toBeNull();

    // Edit existing link
    host.querySelector('[data-testid="business-chat-link-edit-abc123"]').click();
    await nextTick();
    setInputValue(host.querySelector('[data-testid="business-chat-link-title-input"]'), 'Priority Support');
    await nextTick();
    host.querySelector('[data-testid="business-chat-link-submit"]').click();
    await flushUi();
    expect(managers.appBusinessManager.editBusinessChatLink).toHaveBeenCalledWith('abc123', {
      title: 'Priority Support',
      message: 'Hi support!'
    });

    // Delete link
    host.querySelector('[data-testid="business-chat-link-delete-abc123"]').click();
    await flushUi();
    expect(managers.appBusinessManager.deleteBusinessChatLink).toHaveBeenCalledWith('abc123');
    expect(host.querySelector('[data-testid="business-chat-link-item-abc123"]')).toBeNull();

    handle.unmount();
    guard.assertClean('BusinessChatLinksTab');
  });

  it('quickReplyHelper matches /prefix only in private chats, renders suggestions, and invokes sendQuickReplyShortcut', async() => {
    expect(extractQuickReplyPrefix('/pri')).toBe('pri');
    expect(extractQuickReplyPrefix('/')).toBe('');
    expect(extractQuickReplyPrefix('/pri extra')).toBeNull();
    expect(extractQuickReplyPrefix('hello')).toBeNull();
    expect(isPrivateUserPeer(2002)).toBe(true);
    expect(isPrivateUserPeer(-5005)).toBe(false);
    expect(filterQuickReplies([
      {shortcut_id: 1, shortcut: 'hello'},
      {shortcut_id: 2, shortcut: 'pricing'}
    ], 'PR')).toEqual([{shortcut_id: 2, shortcut: 'pricing'}]);

    const managers = ((__m) => { mockBackend({users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}}); return __m; })({
      ...createBusinessManagersMock(),
      appUsersManager: {
        isBot: vi.fn(async(peerId) => peerId === 9999)
      }
    });
    const appendTo = document.createElement('div');
    document.body.append(appendTo);
    const onSent = vi.fn();
    const helper = new QuickReplyHelper({appendTo, managers, onSent});

    // Group/channel negative peerId is ignored
    expect(await helper.checkQuery('/hel', -5005)).toBe(false);
    // Bot peerId is ignored
    expect(await helper.checkQuery('/hel', 9999)).toBe(false);
    // Non-slash text is ignored
    expect(await helper.checkQuery('hello', 2002)).toBe(false);

    // Matching prefix in private chat renders suggestion and sends on click
    const matches = await helper.checkQuery('/pri', 2002);
    expect(matches).toHaveLength(1);
    expect(matches[0].shortcut_id).toBe(2);

    const suggestionBtn = appendTo.querySelector('[data-testid="quick-reply-suggestion-2"]');
    expect(suggestionBtn).not.toBeNull();
    suggestionBtn.click();
    await flushUi();

    expect(managers.appBusinessManager.sendQuickReplyShortcut).toHaveBeenCalledWith(2002, 2);
    expect(onSent).toHaveBeenCalledWith(expect.objectContaining({peerId: 2002, shortcutId: 2}));
    expect(helper.hidden).toBe(true);

    // Verify cached replies are reused without duplicate API call
    await helper.checkQuery('/hel', 2002);
    expect(managers.appBusinessManager.getQuickReplies).toHaveBeenCalledTimes(1);

    helper.destroy();
    guard.assertClean('QuickReplyHelper');
  });

  it('AppBusinessManager.sendQuickReplyShortcut resolves shortcut message IDs and calls sendQuickReplyMessages', async() => {
    const manager = new AppBusinessManager();
    const invokeApiSingleProcess = vi.fn((req) => {
      if(req.method === 'messages.getQuickReplyMessages') {
        return Promise.resolve({messages: [{id: 52}, {id: 51}]}).then((res) => req.processResult(res));
      }
      return Promise.resolve({_: 'updates'}).then((res) => req.processResult(res));
    });
    Object.assign(manager, ((__m) => { mockBackend({session: {...__m.apiManager, ...(__m.apiManager?.getBaseDcId ? {getPrimaryEndpointId: __m.apiManager.getBaseDcId} : {}), ...__m.apiUpdatesManager, ...(__m.apiUpdatesManager?.attach ? {attachUpdates: __m.apiUpdatesManager.attach} : {}), ...(__m.apiUpdatesManager?.forceGetDifference ? {syncUpdates: __m.apiUpdatesManager.forceGetDifference} : {}), ...(__m.apiUpdatesManager?.processUpdateMessage ? {processUpdate: __m.apiUpdatesManager.processUpdateMessage} : {}), ...__m.rootScope}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
      apiManager: {invokeApiSingleProcess},
      appPeersManager: {
        getInputPeerById: vi.fn(() => ({_: 'inputPeerUser', user_id: 2002, access_hash: 'h'})),
        saveApiPeers: vi.fn()
      },
      appMessagesManager: {saveMessages: vi.fn()},
      apiUpdatesManager: {processUpdateMessage: vi.fn()},
      rootScope: {dispatchEvent: vi.fn()}
    }));

    await manager.sendQuickReplyShortcut(2002, 7);

    expect(invokeApiSingleProcess).toHaveBeenNthCalledWith(2, expect.objectContaining({
      method: 'messages.sendQuickReplyMessages',
      params: expect.objectContaining({
        shortcut_id: 7,
        id: [51, 52],
        random_id: [expect.anything(), expect.anything()]
      })
    }));
  });

  it('keeps loaded items visible without showing loading block during QuickRepliesTab and BusinessChatLinksTab refreshes', async() => {
    let resolveQuickRepliesReload;
    let quickCalls = 0;
    let resolveLinksReload;
    let linkCalls = 0;
    const managers = createBusinessManagersMock(((__m) => { mockBackend({business: {...__m.appBusinessManager}}); return __m; })({
      appBusinessManager: {
        getQuickReplies: vi.fn(() => {
          quickCalls++;
          if(quickCalls === 1) {
            return Promise.resolve({
              quick_replies: [{shortcut_id: 1, shortcut: 'hello', top_message: 101, count: 1}],
              messages: [{id: 101, message: 'Hello!'}]
            });
          }
          return new Promise((resolve) => {
            resolveQuickRepliesReload = () => resolve({
              quick_replies: [
                {shortcut_id: 1, shortcut: 'hello', top_message: 101, count: 1},
                {shortcut_id: 2, shortcut: 'thanks', top_message: 102, count: 1}
              ],
              messages: [{id: 101, message: 'Hello!'}, {id: 102, message: 'Thanks!'}]
            });
          });
        }),
        getBusinessChatLinks: vi.fn(() => {
          linkCalls++;
          if(linkCalls === 1) {
            return Promise.resolve({
              links: [{_: 'businessChatLink', link: 'https://t.me/m/abc123', title: 'Support', message: 'Hi!', views: 1}]
            });
          }
          return new Promise((resolve) => {
            resolveLinksReload = () => resolve({
              links: [
                {_: 'businessChatLink', link: 'https://t.me/m/abc123', title: 'Support', message: 'Hi!', views: 1},
                {_: 'businessChatLink', link: 'https://t.me/m/def456', title: 'Sales', message: 'Yo!', views: 0}
              ]
            });
          });
        }),
        createBusinessChatLink: vi.fn(async() => undefined)
      }
    }));

    const quickHost = document.createElement('div');
    document.body.append(quickHost);
    const quickHandle = mountVueRegion({
      component: QuickRepliesTab,
      target: quickHost,
      mode: VueRegionMode.PURE_VAPOR,
      props: {tab: {container: document.createElement('div')}, managers}
    });
    await flushUi();
    expect(quickHost.querySelector('[data-testid="quick-reply-item-1"]')).not.toBeNull();

    setInputValue(quickHost.querySelector('[data-testid="quick-reply-new-shortcut"]'), '/thanks');
    setInputValue(quickHost.querySelector('[data-testid="quick-reply-new-message"]'), 'Thanks!');
    await nextTick();
    quickHost.querySelector('[data-testid="quick-reply-create-btn"]').click();
    await flushUi();
    expect(quickHost.querySelector('[data-testid="quick-replies-loading"]')).toBeNull();
    expect(quickHost.querySelector('[data-testid="quick-reply-item-1"]')).not.toBeNull();
    resolveQuickRepliesReload();
    await flushUi();
    expect(quickHost.querySelector('[data-testid="quick-reply-item-2"]')).not.toBeNull();
    quickHandle.unmount();

    const linksHost = document.createElement('div');
    document.body.append(linksHost);
    const linksHandle = mountVueRegion({
      component: BusinessChatLinksTab,
      target: linksHost,
      mode: VueRegionMode.PURE_VAPOR,
      props: {tab: {container: document.createElement('div')}, managers}
    });
    await flushUi();
    expect(linksHost.querySelector('[data-testid="business-chat-link-item-abc123"]')).not.toBeNull();

    setInputValue(linksHost.querySelector('[data-testid="business-chat-link-title-input"]'), 'Sales');
    setInputValue(linksHost.querySelector('[data-testid="business-chat-link-message-input"]'), 'Yo!');
    await nextTick();
    linksHost.querySelector('[data-testid="business-chat-link-submit"]').click();
    await flushUi();
    expect(linksHost.querySelector('[data-testid="business-chat-links-loading"]')).toBeNull();
    expect(linksHost.querySelector('[data-testid="business-chat-link-item-abc123"]')).not.toBeNull();
    resolveLinksReload();
    await flushUi();
    expect(linksHost.querySelector('[data-testid="business-chat-link-item-def456"]')).not.toBeNull();
    linksHandle.unmount();
    guard.assertClean('BusinessRefreshNoShift');
  });

  it('uses stable interval keys in BusinessHoursTab when adding and removing intervals', async() => {
    const managers = createBusinessManagersMock();
    const host = document.createElement('div');
    document.body.append(host);
    const handle = mountVueRegion({
      component: BusinessHoursTab,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        tab: {container: document.createElement('div')},
        managers,
        payload: {
          workHours: {
            timezone_id: 'UTC',
            weekly_open: [
              {start_minute: 540, end_minute: 720},
              {start_minute: 780, end_minute: 1020}
            ]
          }
        }
      }
    });
    await flushUi();

    const secondStartBefore = host.querySelector('[data-testid="business-hours-start-mon-1"]');
    expect(secondStartBefore?.value).toBe('13:00');
    const monCard = host.querySelector('[data-testid="business-hours-day-mon"]');
    const deleteButtons = monCard.querySelectorAll('button[aria-label="Delete"]');
    expect(deleteButtons.length).toBe(2);
    deleteButtons[0].click();
    await nextTick();

    const remainingStart = host.querySelector('[data-testid="business-hours-start-mon-0"]');
    expect(remainingStart).toBe(secondStartBefore);
    expect(remainingStart?.value).toBe('13:00');
    handle.unmount();
    guard.assertClean('BusinessHoursStableKeys');
  });
});
