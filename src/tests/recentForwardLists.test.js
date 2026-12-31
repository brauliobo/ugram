import {readdirSync, readFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';

vi.hoisted(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches: false,
    media: '',
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {}
  })));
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
    subscribe: () => () => {},
    weakMap: new WeakMap()
  };
  return {default: I18n, I18n};
});

vi.mock('@components/vueTabs/SessionAvatar.vue', () => ({
  default: {
    name: 'SessionAvatarStub',
    props: ['peerId', 'size', 'middleware'],
    render: () => null
  }
}));

vi.mock('@components/wrappers/messageActionTextNewUnsafe', () => ({
  wrapTopicIcon: vi.fn(async({topic}) => {
    const icon = document.createElement('span');
    icon.className = 'topic-icon';
    icon.dataset.topicId = String(topic?.id ?? '');
    return icon;
  })
}));

vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    getPeer: (peerId) => ({
      _: peerId > 0 ? 'user' : 'channel',
      id: Math.abs(peerId),
      first_name: peerId > 0 ? `User ${peerId}` : undefined,
      title: peerId < 0 ? `Group ${Math.abs(peerId)}` : undefined,
      pFlags: peerId === -5010 ? {forum: true} : {}
    }),
    isBotforum: () => false,
    isForum: (peerId) => peerId === -5010
  }
}));

import {
  canonicalizeRecentForwardListId,
  getRecentForwardLists,
  getRecentForwardTargets,
  isRecentForwardListSelected,
  MAX_RECENT_FORWARD_LISTS,
  MAX_RECENT_FORWARD_TARGETS,
  partitionByRecentTargets,
  recordRecentForwardList,
  recordRecentForwardTargets,
  removeRecentForwardList,
  toggleRecentForwardListSelection
} from '@components/popups/recentForwardLists';
import showNativeSharingPickerPopup from '@components/popups/nativeSharePicker';
import rootScope from '@lib/rootScope';
import '@helpers/peerIdPolyfill';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => map.has(key) ? map.get(key) : null,
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key)
  };
}

function collectModuleScssFiles(dir) {
  const results = [];
  for(const entry of readdirSync(dir, {withFileTypes: true})) {
    const fullPath = join(dir, entry.name);
    if(entry.isDirectory()) {
      if(entry.name === 'vendor' || entry.name === 'node_modules') {
        continue;
      }
      results.push(...collectModuleScssFiles(fullPath));
    } else if(entry.name.endsWith('.module.scss')) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('recentForwardLists storage & selection helpers', () => {
  it('ignores fewer than 2 valid unique recipients', () => {
    const storage = createMemoryStorage();
    expect(recordRecentForwardList([], {storage})).toEqual([]);
    expect(recordRecentForwardList([{peerId: -100}], {storage})).toEqual([]);
    expect(recordRecentForwardList([
      {peerId: -100},
      {key: '-100', peerId: -100},
      {peerId: Number.NaN},
      {peerId: 'invalid'}
    ], {storage})).toEqual([]);
    expect(getRecentForwardLists({storage})).toEqual([]);
  });

  it('persists, deduplicates by canonical sorted keys, orders newest-first, and caps at 8', () => {
    const storage = createMemoryStorage();
    const first = recordRecentForwardList(
      [{peerId: -300}, {peerId: -100}, {peerId: -200}],
      {storage, now: 1000}
    );
    expect(first).toHaveLength(1);
    expect(first[0].id).toBe('-100,-200,-300');
    expect(first[0].useCount).toBe(1);

    // Same set in different order increments useCount and updates timestamp
    const second = recordRecentForwardList(
      [{peerId: -200}, {peerId: -300}, {peerId: -100}],
      {storage, now: 2000}
    );
    expect(second).toHaveLength(1);
    expect(second[0].id).toBe(canonicalizeRecentForwardListId([{peerId: -100}, {peerId: -200}, {peerId: -300}]));
    expect(second[0].useCount).toBe(2);
    expect(second[0].updatedAt).toBe(2000);

    // Add 9 more distinct lists to verify newest-first order and cap at 8
    for(let i = 1; i <= 9; i++) {
      recordRecentForwardList(
        [{peerId: -1000 - i}, {peerId: -2000 - i}],
        {storage, now: 3000 + i * 100}
      );
    }

    const stored = getRecentForwardLists({storage});
    expect(stored).toHaveLength(MAX_RECENT_FORWARD_LISTS);
    expect(stored[0].id).toBe('-1009,-2009');
    expect(stored[stored.length - 1].id).toBe('-1002,-2002');
    for(let i = 1; i < stored.length; i++) {
      expect(stored[i - 1].updatedAt).toBeGreaterThanOrEqual(stored[i].updatedAt);
    }

    // Remove one list
    const afterRemove = removeRecentForwardList('-1009,-2009', {storage});
    expect(afterRemove).toHaveLength(MAX_RECENT_FORWARD_LISTS - 1);
    expect(afterRemove.some((entry) => entry.id === '-1009,-2009')).toBe(false);
    expect(getRecentForwardLists({storage})).toHaveLength(MAX_RECENT_FORWARD_LISTS - 1);
  });

  it('checks selection and toggles list items without clobbering unrelated recipients', () => {
    const listItems = [
      {key: '-10', peerId: -10},
      {key: '-20', peerId: -20},
      {key: '-30_5', peerId: -30, threadId: 5}
    ];
    const unrelated = {key: '999', peerId: 999};

    expect(isRecentForwardListSelected(listItems, [unrelated, listItems[0]])).toBe(false);

    // Merge missing items while preserving unrelated selection and order
    const selected = toggleRecentForwardListSelection([unrelated, listItems[0]], listItems);
    expect(selected.map((item) => item.key)).toEqual(['999', '-10', '-20', '-30_5']);
    expect(isRecentForwardListSelected(listItems, selected)).toBe(true);

    // Toggling again removes only the list's items
    const deselected = toggleRecentForwardListSelection(selected, listItems);
    expect(deselected.map((item) => item.key)).toEqual(['999']);
    expect(isRecentForwardListSelected(listItems, deselected)).toBe(false);
  });

  it('records single, multi, and topic forward targets, orders newest-first, and caps at 24', () => {
    const storage = createMemoryStorage();

    // Empty / invalid input is ignored
    expect(recordRecentForwardTargets([], {storage})).toEqual([]);
    expect(recordRecentForwardTargets([{peerId: 0}, {peerId: Number.NaN}], {storage})).toEqual([]);

    // Single peer target
    const first = recordRecentForwardTargets([{peerId: -100}], {storage, now: 1000});
    expect(first).toEqual([{key: '-100', peerId: -100, updatedAt: 1000, useCount: 1}]);

    // Multi target including a forum topic
    const second = recordRecentForwardTargets(
      [{peerId: -200}, {peerId: -5010, threadId: 42}],
      {storage, now: 2000}
    );
    expect(second.map((t) => t.key)).toEqual(['-200', '-5010_42', '-100']);
    expect(second[1]).toEqual({
      key: '-5010_42',
      peerId: -5010,
      threadId: 42,
      updatedAt: 2000,
      useCount: 1
    });

    // Re-forwarding to an existing target bumps useCount and moves it to front
    const bumped = recordRecentForwardTargets([{peerId: -100}], {storage, now: 3000});
    expect(bumped[0]).toEqual({key: '-100', peerId: -100, updatedAt: 3000, useCount: 2});

    // Add 25 more distinct targets to verify cap at MAX_RECENT_FORWARD_TARGETS (24)
    for(let i = 1; i <= 25; i++) {
      recordRecentForwardTargets([{peerId: -7000 - i}], {storage, now: 4000 + i * 10});
    }
    const stored = getRecentForwardTargets({storage});
    expect(stored).toHaveLength(MAX_RECENT_FORWARD_TARGETS);
    expect(stored[0].peerId).toBe(-7025);
    expect(stored[stored.length - 1].peerId).toBe(-7002);
  });

  it('partitions items by recent targets in recency order for peers and forum topics', () => {
    const recentTargets = [
      {key: '-5010_42', peerId: -5010, threadId: 42, updatedAt: 3000, useCount: 1},
      {key: '-5005', peerId: -5005, updatedAt: 2000, useCount: 2},
      {key: '-5010_7', peerId: -5010, threadId: 7, updatedAt: 1000, useCount: 1}
    ];

    // Peer-level partition rises the forum group itself (-5010) from its topic target
    const peers = [{peerId: -5001}, {peerId: -5005}, {peerId: -5008}, {peerId: -5010}];
    const partitionedPeers = partitionByRecentTargets(peers, recentTargets, {matchBy: 'peerId'});
    expect(partitionedPeers.recent.map((p) => p.peerId)).toEqual([-5010, -5005]);
    expect(partitionedPeers.remaining.map((p) => p.peerId)).toEqual([-5001, -5008]);

    // Topic-level partition orders recently forwarded topics newest-first
    const topics = [
      {key: '-5010_1', peerId: -5010, threadId: 1},
      {key: '-5010_7', peerId: -5010, threadId: 7},
      {key: '-5010_42', peerId: -5010, threadId: 42},
      {key: '-5010_99', peerId: -5010, threadId: 99}
    ];
    const forumTargets = recentTargets.filter((t) => t.peerId === -5010 && t.threadId !== undefined);
    const partitionedTopics = partitionByRecentTargets(topics, forumTargets, {matchBy: 'threadId'});
    expect(partitionedTopics.recent.map((t) => t.threadId)).toEqual([42, 7]);
    expect(partitionedTopics.remaining.map((t) => t.threadId)).toEqual([1, 99]);

    // Custom getKey support
    const byCustomKey = partitionByRecentTargets(
      [{id: -5001}, {id: -5005}],
      recentTargets,
      {getKey: (item) => item.id}
    );
    expect(byCustomKey.recent.map((item) => item.id)).toEqual([-5005]);
    expect(byCustomKey.remaining.map((item) => item.id)).toEqual([-5001]);
  });
});

describe('PickUserPopup runtime with 50 recipients and recent lists', () => {
  let origManagers;
  let origMyId;
  let consoleErrorSpy;

  beforeEach(() => {
    document.body.replaceChildren();
    origManagers = rootScope.managers;
    origMyId = rootScope.myId;
    rootScope.myId = 1001;
    const fiftyDialogs = Array.from({length: 50}, (_, index) => ({
      peerId: -5000 - index,
      index_0: 1000 - index
    }));
    rootScope.managers = ((__m) => { mockBackend({peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}, dialogs: {...__m.dialogsStorage}}); return __m; })({
      appPeersManager: {
        canManageDirectMessages: vi.fn(async() => false),
        isMonoforum: vi.fn(async() => false)
      },
      appUsersManager: {
        getContactsPeerIds: vi.fn(async() => []),
        searchContacts: vi.fn(async() => ({my_results: [], results: []}))
      },
      dialogsStorage: {
        getDialogs: vi.fn(async({filterId, query} = {}) => {
          if(filterId === -5010) {
            return {
              dialogs: [
                {id: 1, title: 'General'},
                {id: 7, title: 'Design'},
                {id: 42, title: 'Releases'},
                {id: 99, title: 'Random'}
              ],
              isEnd: true
            };
          }
          if(filterId === 0) {
            if(query) {
              const needle = String(query).toLowerCase();
              return {
                dialogs: fiftyDialogs.filter((d) => `group ${Math.abs(d.peerId)}`.includes(needle)),
                isEnd: true
              };
            }
            return {dialogs: fiftyDialogs, isEnd: true};
          }
          return {dialogs: [], isEnd: true};
        })
      }
    });
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
    rootScope.managers = origManagers;
    rootScope.myId = origMyId;
    document.body.replaceChildren();
  });

  it('renders all 50 recipient titles and lets users toggle and remove recent multi-group lists', async() => {
    const storage = createMemoryStorage();
    const groupList = [
      {peerId: -5000},
      {peerId: -5001},
      {peerId: -5002}
    ];
    const [saved] = recordRecentForwardList(groupList, {storage, now: 10000});

    const popup = showNativeSharingPickerPopup({
      multiSelect: 'enabled',
      peerType: ['dialogs'],
      storage
    });

    await new Promise((resolveTimer) => setTimeout(resolveTimer, 30));
    await nextTick();

    expect(consoleErrorSpy).not.toHaveBeenCalled();

    const popupEl = document.querySelector('[data-testid="forward-share-popup"]');
    expect(popupEl).not.toBeNull();

    // All 50 recipients render with non-empty titles
    const titles = popupEl.querySelectorAll('.popup-forward-recipient-title');
    expect(titles).toHaveLength(50);
    for(const titleEl of titles) {
      expect(titleEl.textContent.trim().length).toBeGreaterThan(0);
    }

    // Recent lists bar renders with valid non-nested buttons
    const recentListsEl = popupEl.querySelector('[data-testid="forward-recent-lists"]');
    expect(recentListsEl).not.toBeNull();
    expect(recentListsEl.querySelectorAll('button button')).toHaveLength(0);

    const chip = popupEl.querySelector(`[data-testid="forward-recent-list-${saved.id}"]`);
    expect(chip).not.toBeNull();
    const selectBtn = chip.querySelector('.popup-forward-recent-list-select');
    expect(selectBtn).not.toBeNull();
    expect(selectBtn.getAttribute('aria-pressed')).toBe('false');

    // Clicking the recent list selects all 3 groups
    selectBtn.click();
    await nextTick();

    expect(popup.getSelected().map((item) => item.peerId)).toEqual([-5000, -5001, -5002]);
    expect(selectBtn.getAttribute('aria-pressed')).toBe('true');
    expect(chip.classList.contains('is-selected')).toBe(true);
    for(const peerId of [-5000, -5001, -5002]) {
      const recipientBtn = popupEl.querySelector(`[data-testid="forward-recipient-${peerId}"]`);
      expect(recipientBtn?.getAttribute('aria-selected')).toBe('true');
    }

    // Clicking again deselects all 3 groups
    selectBtn.click();
    await nextTick();

    expect(popup.getSelected()).toEqual([]);
    expect(selectBtn.getAttribute('aria-pressed')).toBe('false');
    expect(chip.classList.contains('is-selected')).toBe(false);

    // Removing the list hides it and deletes from storage
    const removeBtn = popupEl.querySelector(`[data-testid="forward-recent-list-remove-${saved.id}"]`);
    expect(removeBtn).not.toBeNull();
    removeBtn.click();
    await nextTick();

    expect(getRecentForwardLists({storage})).toEqual([]);
    expect(popupEl.querySelector('[data-testid="forward-recent-lists"]')).toBeNull();

    popup.hide();
  });

  it('orders recently forwarded targets first with a discreet separator in browse mode', async() => {
    const storage = createMemoryStorage();
    recordRecentForwardTargets([{peerId: -5020}], {storage, now: 1000});
    recordRecentForwardTargets([{peerId: -5010, threadId: 42}], {storage, now: 2000});

    const popup = showNativeSharingPickerPopup({
      multiSelect: 'enabled',
      peerType: ['dialogs'],
      storage
    });

    await new Promise((resolveTimer) => setTimeout(resolveTimer, 30));
    await nextTick();

    const popupEl = document.querySelector('[data-testid="forward-share-popup"]');
    const scrollEl = popupEl.querySelector('[data-testid="forward-recipients-scroll"]');
    const primaryGrid = scrollEl.querySelector('[data-testid="forward-share-recipient-list"]');
    const separator = scrollEl.querySelector('[data-testid="forward-recent-targets-separator"]');
    const remainingGrid = scrollEl.querySelector('[data-testid="forward-remaining-recipient-list"]');
    expect(separator).not.toBeNull();
    expect(remainingGrid).not.toBeNull();

    const scrollChildren = [...scrollEl.children];
    expect(scrollChildren.indexOf(primaryGrid)).toBeLessThan(scrollChildren.indexOf(separator));
    expect(scrollChildren.indexOf(separator)).toBeLessThan(scrollChildren.indexOf(remainingGrid));

    const beforeSeparator = [...primaryGrid.querySelectorAll('.popup-forward-recipient')]
      .map((el) => Number(el.dataset.peerId));
    expect(beforeSeparator).toEqual([-5010, -5020]);

    const afterSeparator = [...remainingGrid.querySelectorAll('.popup-forward-recipient')]
      .map((el) => Number(el.dataset.peerId));
    expect(afterSeparator).toHaveLength(48);
    expect(afterSeparator).not.toContain(-5010);
    expect(afterSeparator).not.toContain(-5020);
    expect(afterSeparator[0]).toBe(-5000);

    popup.hide();
  });

  it('keeps recent chats below search results separated by a discreet separator without duplicates', async() => {
    const storage = createMemoryStorage();
    recordRecentForwardTargets([{peerId: -5025}], {storage, now: 2000});

    const popup = showNativeSharingPickerPopup({
      multiSelect: 'enabled',
      peerType: ['dialogs'],
      storage
    });

    await new Promise((resolveTimer) => setTimeout(resolveTimer, 30));
    await nextTick();

    const popupEl = document.querySelector('[data-testid="forward-share-popup"]');
    const searchInput = popupEl.querySelector('[data-testid="forward-share-search"]');
    expect(searchInput).not.toBeNull();

    // Search for "5003" -> matches only Group 5003 (-5003)
    searchInput.value = '5003';
    searchInput.dispatchEvent(new Event('input', {bubbles: true}));
    await new Promise((resolveTimer) => setTimeout(resolveTimer, 250));
    await nextTick();

    const scrollEl = popupEl.querySelector('[data-testid="forward-recipients-scroll"]');
    const primaryGrid = scrollEl.querySelector('[data-testid="forward-share-recipient-list"]');
    const separator = scrollEl.querySelector('[data-testid="forward-search-recent-separator"]');
    const recentGrid = scrollEl.querySelector('[data-testid="forward-search-recent-list"]');
    expect(separator).not.toBeNull();
    expect(recentGrid).not.toBeNull();

    const scrollChildren = [...scrollEl.children];
    expect(scrollChildren.indexOf(primaryGrid)).toBeLessThan(scrollChildren.indexOf(separator));
    expect(scrollChildren.indexOf(separator)).toBeLessThan(scrollChildren.indexOf(recentGrid));

    const searchResults = [...primaryGrid.querySelectorAll('.popup-forward-recipient')]
      .map((el) => Number(el.dataset.peerId));
    const belowRecent = [...recentGrid.querySelectorAll('.popup-forward-recipient')]
      .map((el) => Number(el.dataset.peerId));

    expect(searchResults).toEqual([-5003]);
    expect(belowRecent).toHaveLength(49);
    expect(belowRecent).not.toContain(-5003);
    // Recently forwarded target (-5025) rises to top of the recent chats section below search results
    expect(belowRecent[0]).toBe(-5025);

    // Selecting a chat from the below-search recent chats updates selection state
    const belowTargetBtn = recentGrid.querySelector('[data-testid="forward-recipient--5025"]');
    belowTargetBtn.click();
    await new Promise((resolveTimer) => setTimeout(resolveTimer, 20));
    await nextTick();
    expect(belowTargetBtn.getAttribute('aria-selected')).toBe('true');
    expect(popup.getSelected().map((item) => item.peerId)).toEqual([-5025]);

    popup.hide();
  });

  it('orders recently forwarded group topics first with a discreet separator in topics mode', async() => {
    const storage = createMemoryStorage();
    recordRecentForwardTargets([{peerId: -5010, threadId: 7}], {storage, now: 1000});
    recordRecentForwardTargets([{peerId: -5010, threadId: 42}], {storage, now: 2000});
    // Topic from another forum must not leak into -5010
    recordRecentForwardTargets([{peerId: -9999, threadId: 99}], {storage, now: 3000});

    const popup = showNativeSharingPickerPopup({
      multiSelect: 'enabled',
      peerType: ['dialogs'],
      storage
    });

    await new Promise((resolveTimer) => setTimeout(resolveTimer, 30));
    await nextTick();

    const popupEl = document.querySelector('[data-testid="forward-share-popup"]');
    const forumRecipient = popupEl.querySelector('[data-testid="forward-recipient--5010"]');
    expect(forumRecipient).not.toBeNull();

    forumRecipient.click();
    await new Promise((resolveTimer) => setTimeout(resolveTimer, 30));
    await nextTick();

    const topicList = popupEl.querySelector('[data-testid="forward-topic-list"]');
    expect(topicList).not.toBeNull();

    const separator = topicList.querySelector('[data-testid="forward-topics-recent-separator"]');
    expect(separator).not.toBeNull();

    const children = [...topicList.children];
    const separatorIndex = children.indexOf(separator);
    expect(separatorIndex).toBe(2);

    const beforeSeparator = children.slice(0, separatorIndex).map((el) => el.getAttribute('data-testid'));
    const afterSeparator = children.slice(separatorIndex + 1).map((el) => el.getAttribute('data-testid'));
    expect(beforeSeparator).toEqual(['forward-topic-42', 'forward-topic-7']);
    expect(afterSeparator).toEqual(['forward-topic-1', 'forward-topic-99']);

    // Clicking a topic selects it, immediately returns to the initial share page,
    // and displays the selected topic alongside the group icon
    const topic42Btn = topicList.querySelector('[data-testid="forward-topic-42"]');
    topic42Btn.click();
    await nextTick();
    expect(popup.getSelected()).toEqual([{key: '-5010_42', peerId: -5010, threadId: 42}]);
    expect(popupEl.querySelector('[data-testid="forward-topic-list"]')).toBeNull();
    expect(popupEl.querySelector('[data-testid="forward-recipients-scroll"]')).not.toBeNull();

    const selectedForumBtn = popupEl.querySelector('[data-testid="forward-recipient--5010"]');
    expect(selectedForumBtn).not.toBeNull();
    expect(selectedForumBtn.getAttribute('aria-selected')).toBe('true');
    expect(selectedForumBtn.querySelector('[data-testid="forward-recipient-selected-topic-icon"]')).not.toBeNull();
    expect(selectedForumBtn.querySelector('[data-testid="forward-recipient-selected-topic"]')?.textContent).toBe('Releases');

    popup.hide();
  });

  it('filters topics via search input in Choose topic mode and keeps other topics below a discreet separator', async() => {
    const storage = createMemoryStorage();
    recordRecentForwardTargets([{peerId: -5010, threadId: 7}], {storage, now: 1000});

    const popup = showNativeSharingPickerPopup({
      multiSelect: 'enabled',
      peerType: ['dialogs'],
      storage
    });

    await new Promise((resolveTimer) => setTimeout(resolveTimer, 30));
    await nextTick();

    const popupEl = document.querySelector('[data-testid="forward-share-popup"]');
    popupEl.querySelector('[data-testid="forward-recipient--5010"]').click();
    await new Promise((resolveTimer) => setTimeout(resolveTimer, 30));
    await nextTick();

    const topicSearch = popupEl.querySelector('[data-testid="forward-topic-search"]');
    expect(topicSearch).not.toBeNull();

    topicSearch.value = 'gen';
    topicSearch.dispatchEvent(new Event('input', {bubbles: true}));
    await nextTick();

    const topicList = popupEl.querySelector('[data-testid="forward-topic-list"]');
    const separator = topicList.querySelector('[data-testid="forward-topic-search-recent-separator"]');
    expect(separator).not.toBeNull();

    const children = [...topicList.children];
    const sepIdx = children.indexOf(separator);
    const matchedIds = children.slice(0, sepIdx).map((el) => el.getAttribute('data-testid'));
    const otherIds = children.slice(sepIdx + 1).map((el) => el.getAttribute('data-testid'));
    expect(matchedIds).toEqual(['forward-topic-1']);
    expect(otherIds).toEqual(['forward-topic-7', 'forward-topic-42', 'forward-topic-99']);

    // Selecting a searched topic goes back to recipients view and shows it on the group card
    topicList.querySelector('[data-testid="forward-topic-1"]').click();
    await nextTick();
    expect(popupEl.querySelector('[data-testid="forward-topic-list"]')).toBeNull();
    const forumCard = popupEl.querySelector('[data-testid="forward-recipient--5010"]');
    expect(forumCard.querySelector('[data-testid="forward-recipient-selected-topic"]')?.textContent).toBe('General');

    popup.hide();
  });

  it('matches Unicode mathematical bold/italic and accented topic titles via NFKD normalization', async() => {
    const storage = createMemoryStorage();
    const origGetDialogs = rootScope.managers.dialogsStorage.getDialogs;
    mockBackend({
      dialogs: {
        getDialogs: vi.fn(async(opts = {}) => {
          if(opts.filterId === -5010) {
            return {
              dialogs: [
                {id: 101, peerId: -5010, title: '𝑯𝒊𝒔𝒕ó𝒓𝒊𝒂 · 歴史'},
                {id: 102, peerId: -5010, title: '𝑴𝒆𝒅𝒊𝒄𝒊𝒏𝒂 · 医学'},
                {id: 103, peerId: -5010, title: '𝑴𝑬𝑫𝑰𝑻𝑨𝑹'}
              ],
              isEnd: true
            };
          }
          return origGetDialogs(opts);
        })
      }
    });

    try {
      const popup = showNativeSharingPickerPopup({
        multiSelect: 'enabled',
        peerType: ['dialogs'],
        storage
      });
      await new Promise((resolveTimer) => setTimeout(resolveTimer, 30));
      await nextTick();

      const popupEl = document.querySelector('[data-testid="forward-share-popup"]');
      popupEl.querySelector('[data-testid="forward-recipient--5010"]').click();
      await new Promise((resolveTimer) => setTimeout(resolveTimer, 30));
      await nextTick();

      const topicSearch = popupEl.querySelector('[data-testid="forward-topic-search"]');
      topicSearch.value = 'medici';
      topicSearch.dispatchEvent(new Event('input', {bubbles: true}));
      await nextTick();

      const topicList = popupEl.querySelector('[data-testid="forward-topic-list"]');
      const separator = topicList.querySelector('[data-testid="forward-topic-search-recent-separator"]');
      expect(separator).not.toBeNull();
      const children = [...topicList.children];
      const sepIdx = children.indexOf(separator);
      const matchedIds = children.slice(0, sepIdx).map((el) => el.getAttribute('data-testid'));
      expect(matchedIds).toEqual(['forward-topic-102']);

      popup.hide();
    } finally {
      rootScope.managers.dialogsStorage.getDialogs = origGetDialogs;
    }
  });
});

describe('CSS module scoping guard', () => {
  it('forbids unscoped top-level bare tag selectors in src/**/*.module.scss', () => {
    const srcDir = resolve(process.cwd(), 'src');
    const files = collectModuleScssFiles(srcDir);
    const bareTagRe = /^(button|input|a|span|div|label|p|ul|li|h[1-6]|img|svg)\s*\{/;
    const offenders = [];

    for(const filePath of files) {
      const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);
      lines.forEach((line, idx) => {
        if(bareTagRe.test(line)) {
          offenders.push(`${filePath}:${idx + 1}: ${line}`);
        }
      });
    }

    expect(offenders).toEqual([]);
  });
});
