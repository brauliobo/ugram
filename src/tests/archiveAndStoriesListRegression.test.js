import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {FOLDER_ID_ARCHIVE} from '@appManagers/constants';
import {joinDeepPath} from '@helpers/object/setDeepProperty';

const mocks = vi.hoisted(() => ({
  getDialogs: vi.fn(),
  getFolderUnreadCount: vi.fn(),
  getPeersStoriesSegments: vi.fn(),
  getAllStories: vi.fn(),
  setByKey: vi.fn(),
  getFolderDialogs: vi.fn(() => []),
  rootListeners: new Map(),
  peers: {
    101: {_: 'user', id: 101, first_name: 'Mineria Rig GPU Vzla'},
    102: {_: 'chat', id: 102, title: 'Escuela de Salud'}
  }
}));

vi.mock('@backend', () => ({
  default: {
    dialogs: {
      getDialogs: mocks.getDialogs,
      getFolderUnreadCount: mocks.getFolderUnreadCount
    },
    stories: {
      getPeersStoriesSegments: mocks.getPeersStoriesSegments,
      getAllStories: mocks.getAllStories,
      getStoriesArchive: vi.fn(async() => ({stories: []}))
    },
    settings: {
      setByKey: mocks.setByKey
    }
  }
}));

vi.mock('@lib/rootScope', () => ({
  default: {
    myId: 1,
    addEventListener: vi.fn((event, listener) => {
      let set = mocks.rootListeners.get(event);
      if(!set) {
        set = new Set();
        mocks.rootListeners.set(event, set);
      }
      set.add(listener);
    }),
    removeEventListener: vi.fn((event, listener) => {
      mocks.rootListeners.get(event)?.delete(listener);
    }),
    dispatchEvent: vi.fn((event, payload) => {
      mocks.rootListeners.get(event)?.forEach((listener) => listener(payload));
    }),
    managers: {
      dialogsStorage: {
        getDialogs: mocks.getDialogs,
        getFolderUnreadCount: mocks.getFolderUnreadCount
      },
      appStoriesManager: {
        getPeersStoriesSegments: mocks.getPeersStoriesSegments,
        getAllStories: mocks.getAllStories,
        getStoriesArchive: vi.fn(async() => ({stories: []}))
      },
      appStateManager: {
        setByKey: mocks.setByKey
      }
    }
  }
}));

vi.mock('@stores/dialogs', () => ({
  getFolderDialogs: mocks.getFolderDialogs
}));

vi.mock('@stores/peers', () => ({
  getPeer: (peerId) => mocks.peers[peerId],
  getPeers: () => mocks.peers,
  peersSource: {
    subscribe: () => () => {}
  }
}));

vi.mock('@stores/communities', () => ({
  communitiesStore: {
    subscribe: () => () => {}
  }
}));

vi.mock('@components/stories/viewer', () => ({
  createStoriesViewer: vi.fn()
}));

vi.mock('@components/stories/storyViewerMount', () => ({
  openStoriesViewer: vi.fn()
}));

vi.mock('@lib/langPack', () => ({
  default: {
    format: (key) => key === 'ArchivedChats' ? 'Archived Chats' : key
  }
}));

import {
  appSettingsSource,
  applyAppSettingsExternalUpdate,
  hydrateAppSettingsExternal,
  setAppSettings
} from '@stores/appSettings';
import userPreferences from '@lib/userPreferences';
import ArchiveDialog, {createArchiveDialogState} from '@components/archiveDialog';
import StoriesList from '@components/stories/list';

async function flushMicrotasks() {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((resolveTimer) => setTimeout(resolveTimer, 0));
}

describe('left chatlist archive & stories regressions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rootListeners.clear();
    userPreferences.clear();
    appSettingsSource.setSilent({showArchiveInChatList: true});
    mocks.getFolderDialogs.mockReturnValue([]);
    mocks.getFolderUnreadCount.mockResolvedValue({unreadCount: 5});
    mocks.getPeersStoriesSegments.mockResolvedValue([]);
    mocks.getAllStories.mockResolvedValue({peer_stories: [], state: 'empty', has_more: false});
    mocks.getDialogs.mockResolvedValue({
      dialogs: [
        {_: 'dialog', peerId: 101, folder_id: FOLDER_ID_ARCHIVE, unread_count: 3, index_1: 20},
        {_: 'dialog', peerId: 102, folder_id: FOLDER_ID_ARCHIVE, unread_count: 2, index_1: 10}
      ]
    });
  });

  afterEach(() => {
    userPreferences.clear();
    document.body.replaceChildren();
  });

  it('collapses empty stories rail to 0px and expands when stories exist', async() => {
    const railSource = readFileSync(resolve('src/components/stories/StoriesRail.vue'), 'utf8');
    expect(railSource).toMatch(/\.stories-rail\.is-empty\s*\{[^}]*height:\s*0;[^}]*min-height:\s*0;[^}]*max-height:\s*0;[^}]*padding:\s*0;/s);

    const host = StoriesList({});
    document.body.append(host);
    await flushMicrotasks();

    const rail = host.querySelector('[data-testid="stories-rail"]');
    expect(host.classList.contains('is-empty')).toBe(true);
    expect(rail.classList.contains('is-empty')).toBe(true);
    expect(rail.getAttribute('aria-hidden')).toBe('true');

    host.destroy();

    mocks.getAllStories.mockResolvedValueOnce({
      peer_stories: [{peerId: 101, title: 'Alice', stories: [{id: 1}]}],
      state: 'loaded',
      has_more: false
    });

    const populatedHost = StoriesList({});
    document.body.append(populatedHost);
    await flushMicrotasks();

    const populatedRail = populatedHost.querySelector('[data-testid="stories-rail"]');
    expect(populatedHost.classList.contains('is-empty')).toBe(false);
    expect(populatedRail.classList.contains('is-empty')).toBe(false);
    expect(populatedRail.querySelectorAll('.stories-rail-item')).toHaveLength(1);

    populatedHost.destroy();
  });

  it('stacks archive dialog title and subtitle vertically with proper chatlist row structure', async() => {
    const surfaceSource = readFileSync(resolve('src/components/archiveDialog/ArchiveDialog.vue'), 'utf8');
    expect(surfaceSource).toMatch(/\.archive-dialog-surface\s*\{[^}]*flex-direction:\s*column;/s);

    const model = createArchiveDialogState({onHasArchiveDialogChanged: vi.fn()});
    await model.state.ensureHydrated();

    const element = new ArchiveDialog();
    element.feedProps({state: model.state});
    document.body.append(element);
    await flushMicrotasks();

    const surface = element.querySelector('[data-testid="native-archive-dialog"]');
    const titleRow = surface.querySelector('.row-row.row-title-row');
    const subtitleRow = surface.querySelector('.row-row.row-subtitle-row');
    const title = titleRow.querySelector('.archive-dialog-title.row-title');
    const subtitle = subtitleRow.querySelector('.archive-dialog-subtitle.row-subtitle');
    const badge = subtitleRow.querySelector('.archive-dialog-unread-badge');

    expect(titleRow).toBeTruthy();
    expect(subtitleRow).toBeTruthy();
    expect(title.textContent).toContain('Archived Chats');
    expect(subtitle.textContent).toContain('Mineria Rig GPU Vzla');
    expect(subtitle.textContent).toContain('Escuela de Salud');
    expect(badge.textContent.trim()).toBe('5');

    element.remove();
    model.dispose();
  });

  it('shows Archived Chats collapsed when showArchiveInChatList is false and toggles cleanly', async() => {
    appSettingsSource.setSilent({showArchiveInChatList: false});
    const onHasArchiveDialogChanged = vi.fn();
    const model = createArchiveDialogState({onHasArchiveDialogChanged});

    await model.state.ensureHydrated();
    expect(model.hasArchiveDialog()).toBe(true);
    expect(model.state.getSnapshot().collapsed).toBe(true);
    expect(onHasArchiveDialogChanged).toHaveBeenLastCalledWith(true);

    setAppSettings('showArchiveInChatList', true);
    expect(mocks.setByKey).toHaveBeenCalledWith(joinDeepPath('settings', 'showArchiveInChatList'), true);
    expect(model.hasArchiveDialog()).toBe(true);
    expect(model.state.getSnapshot().collapsed).toBe(false);

    setAppSettings('showArchiveInChatList', false);
    expect(mocks.setByKey).toHaveBeenCalledWith(joinDeepPath('settings', 'showArchiveInChatList'), false);
    expect(model.hasArchiveDialog()).toBe(true);
    expect(model.state.getSnapshot().collapsed).toBe(true);

    const callsBeforeDispose = onHasArchiveDialogChanged.mock.calls.length;
    model.dispose();
    setAppSettings('showArchiveInChatList', true);
    expect(onHasArchiveDialogChanged).toHaveBeenCalledTimes(callsBeforeDispose);
  });

  it('keeps Archived Chats collapsed across unread updates, dialog updates, folder re-hydration, and stale worker broadcasts', async() => {
    const onHasArchiveDialogChanged = vi.fn();
    const model = createArchiveDialogState({onHasArchiveDialogChanged});

    await model.state.ensureHydrated();
    expect(model.hasArchiveDialog()).toBe(true);
    expect(model.state.getSnapshot().collapsed).toBe(false);

    // Click Hide from Chat List -> collapses into compact single-line bar
    setAppSettings('showArchiveInChatList', false);
    expect(model.hasArchiveDialog()).toBe(true);
    expect(model.state.getSnapshot().collapsed).toBe(true);

    // Unread update on archive folder (FOLDER_ID_ARCHIVE) must NEVER expand it
    mocks.getFolderUnreadCount.mockResolvedValueOnce({unreadCount: 12});
    mocks.rootListeners.get('folder_unread')?.forEach((fn) => fn({id: FOLDER_ID_ARCHIVE}));
    await flushMicrotasks();
    expect(model.hasArchiveDialog()).toBe(true);
    expect(model.state.getSnapshot().collapsed).toBe(true);
    expect(model.state.getSnapshot().totalUnreadCount).toBe(12);

    // New/flushed archived dialog events must NEVER expand it
    const updatedDialog = {_: 'dialog', peerId: 101, folder_id: FOLDER_ID_ARCHIVE, unread_count: 9, index_1: 50};
    mocks.rootListeners.get('dialog_flush')?.forEach((fn) => fn({dialog: updatedDialog}));
    mocks.rootListeners.get('dialog_unread')?.forEach((fn) => fn({dialog: updatedDialog}));
    mocks.rootListeners.get('dialogs_multiupdate')?.forEach((fn) => fn(new Map([[101, {dialog: updatedDialog}]])));
    expect(model.hasArchiveDialog()).toBe(true);
    expect(model.state.getSnapshot().collapsed).toBe(true);

    // Repeated hydration (e.g. switching folders back to All Chats) must keep it collapsed
    await model.state.ensureHydrated();
    expect(model.hasArchiveDialog()).toBe(true);
    expect(model.state.getSnapshot().collapsed).toBe(true);

    // Stale IDB/loadAllStates hydration and stale worker settings_updated must NOT overwrite false -> true
    hydrateAppSettingsExternal({showArchiveInChatList: true});
    applyAppSettingsExternalUpdate(['showArchiveInChatList'], true);
    applyAppSettingsExternalUpdate([], {showArchiveInChatList: true});
    expect(appSettingsSource.get().showArchiveInChatList).toBe(false);
    expect(model.hasArchiveDialog()).toBe(true);
    expect(model.state.getSnapshot().collapsed).toBe(true);

    model.dispose();
  });

  it('positions dialogs directly beneath a shorter collapsed pinned first item in VerticalVirtualList', async() => {
    const {default: VerticalVirtualList} = await import('@components/verticalVirtualList');
    const scrollableHost = document.createElement('div');
    Object.defineProperty(scrollableHost, 'clientHeight', {value: 500, configurable: true});

    let collapsed = true;
    const items = [{id: 'archive'}, {id: 'chat-1'}, {id: 'chat-2'}];
    const list = VerticalVirtualList({
      itemHeight: 62,
      scrollableHost,
      list: items,
      extraPaddingBottom: 8,
      getFirstItemHeight: (first) => first?.id === 'archive' && collapsed ? 32 : undefined,
      ListItem: ({item}) => {
        const el = document.createElement('li');
        el.dataset.id = item.id;
        return el;
      }
    });

    const rows = () => Array.from(list.children);
    expect(rows().map((el) => el.style.top)).toEqual(['0px', '32px', '94px']);
    expect(list.style.height).toBe('164px');

    collapsed = false;
    list.refresh();
    expect(rows().map((el) => el.style.top)).toEqual(['0px', '62px', '124px']);
    expect(list.style.height).toBe('194px');

    const {applyInterfaceScale} = await import('@helpers/interfaceAppearance');
    applyInterfaceScale({defaultInterfaceScale: false, interfaceScale: 125});
    expect(rows().map((el) => el.style.top)).toEqual(['0px', '78px', '156px']);
    applyInterfaceScale({defaultInterfaceScale: true, interfaceScale: 100});
    expect(rows().map((el) => el.style.top)).toEqual(['0px', '62px', '124px']);

    list.destroy();
  });
});
