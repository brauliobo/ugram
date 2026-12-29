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

vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    getPeer: (peerId) => ({
      _: peerId > 0 ? 'user' : 'channel',
      id: Math.abs(peerId),
      first_name: peerId > 0 ? `User ${peerId}` : undefined,
      title: peerId < 0 ? `Group ${Math.abs(peerId)}` : undefined,
      pFlags: {}
    }),
    isBotforum: () => false,
    isForum: () => false
  }
}));

import {
  canonicalizeRecentForwardListId,
  getRecentForwardLists,
  isRecentForwardListSelected,
  MAX_RECENT_FORWARD_LISTS,
  recordRecentForwardList,
  removeRecentForwardList,
  toggleRecentForwardListSelection
} from '@components/popups/recentForwardLists';
import showNativeSharingPickerPopup from '@components/popups/nativeSharePicker';
import rootScope from '@lib/rootScope';
import '@helpers/peerIdPolyfill';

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
    rootScope.managers = {
      appPeersManager: {
        canManageDirectMessages: vi.fn(async() => false),
        isMonoforum: vi.fn(async() => false)
      },
      appUsersManager: {
        getContactsPeerIds: vi.fn(async() => []),
        searchContacts: vi.fn(async() => ({my_results: [], results: []}))
      },
      dialogsStorage: {
        getDialogs: vi.fn(async() => ({dialogs: fiftyDialogs, isEnd: true}))
      }
    };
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
