import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {createBirthdaySuggestionsController} from './birthdaySuggestionsController';
import {createGlobalPostsSearchController} from './globalPostsSearchController';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createAccessor(initial) {
  let value = initial;
  const listeners = new Set();
  const accessor = () => value;
  accessor.subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  accessor.set = (next) => {
    value = next;
    listeners.forEach((listener) => listener(value));
  };
  accessor.listenerCount = () => listeners.size;
  return accessor;
}

function createSource(initial) {
  let snapshot = initial;
  const listeners = new Set();
  return {
    getSnapshot: () => snapshot,
    listenerCount: () => listeners.size,
    set(next, change) {
      snapshot = next;
      listeners.forEach((listener) => listener(snapshot, change));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}

async function flushPromises() {
  await Promise.resolve();
  await Promise.resolve();
}

describe('sidebar auxiliary controllers', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('groups birthday contacts, tracks collapse state, and releases every subscription', async() => {
    const pending = createAccessor(new Set(['BIRTHDAY_SETUP']));
    const dismissed = createAccessor(new Set());
    const promoLoaded = createAccessor(true);
    const appState = createSource({appConfig: {premium_purchase_blocked: false}});
    const sidebar = createSource({isSidebarCollapsed: false});
    const birthdays = {
      contacts: [{peerId: 11}, {peerId: 12}, {peerId: 13}],
      today: [{peerId: 11}, {peerId: 12}],
      tomorrow: [{peerId: 13}],
      yesterday: []
    };
    const managers = ((__m) => { mockBackend({payments: {...__m.appGiftsManager}, account: {...__m.appPromoManager}}); return __m; })({
      appGiftsManager: {getStarGiftOptions: vi.fn(async() => [])},
      appPromoManager: {
        dismissSuggestion: vi.fn(async() => {}),
        getContactBirthdays: vi.fn(async() => birthdays),
        getPromoData: vi.fn(async() => ({pendingSuggestions: [], dismissedSuggestions: []}))
      }
    });
    const controller = createBirthdaySuggestionsController({
      appStateSource: appState,
      dismissedSuggestions: dismissed,
      foldersSidebarSource: sidebar,
      getPeerTitle: vi.fn(async() => 'Birthday friend'),
      managers,
      pendingSuggestions: pending,
      promoDataLoaded: promoLoaded
    });

    await flushPromises();
    expect(controller.contactAvailable()).toBe(true);
    expect(controller.setupAvailable()).toBe(true);
    expect(controller.getSnapshot().contactBirthdays).toEqual(birthdays);
    expect(managers.appGiftsManager.getStarGiftOptions).toHaveBeenCalledOnce();

    sidebar.set({isSidebarCollapsed: true});
    expect(controller.getSnapshot().collapsed).toBe(true);
    controller.dispose();
    expect(appState.listenerCount()).toBe(0);
    expect(sidebar.listenerCount()).toBe(0);
    expect(pending.listenerCount()).toBe(0);
    expect(dismissed.listenerCount()).toBe(0);
    expect(promoLoaded.listenerCount()).toBe(0);
  });

  it('debounces search, paginates by the last result, and stops after a short page', async() => {
    const premium = createAccessor(true);
    const requests = [];
    const pages = [
      Array.from({length: 30}, (_, index) => ({mid: index + 1, peerId: index + 101})),
      [{mid: 31, peerId: 201}, {mid: 32, peerId: 202}]
    ];
    const controller = createGlobalPostsSearchController({
      bindResultList: vi.fn(),
      managers: ((__m) => { mockBackend({messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
        appMessagesManager: {
          checkSearchPostsFlood: vi.fn(async() => ({
            pFlags: {query_is_free: true},
            remains: 4,
            total_daily: 5
          })),
          getHistory: vi.fn(async(options) => {
            requests.push(options);
            return {messages: pages.shift() || [], nextRate: requests.length};
          })
        }
      }),
      premium,
      renderResults: async({messages, query}) => messages.map((message) => {
        const element = document.createElement('button');
        element.dataset.mid = String(message.mid);
        element.dataset.query = query;
        return element;
      })
    });
    const host = document.createElement('div');
    controller.attachResultHost(host);
    controller.setQuery('  vapor search  ');
    await vi.advanceTimersByTimeAsync(299);
    expect(requests).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    await flushPromises();
    expect(requests).toHaveLength(1);
    expect(host.children).toHaveLength(30);
    expect(requests[0].query).toBe('vapor search');

    await controller.loadMore();
    expect(requests[1]).toMatchObject({offsetId: 30, offsetPeerId: 130, nextRate: 1});
    expect(host.children).toHaveLength(32);
    await controller.loadMore();
    expect(requests).toHaveLength(2);

    controller.dispose();
    expect(premium.listenerCount()).toBe(0);
  });
});
