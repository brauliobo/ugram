import type {DialogFilter, DialogFilterSuggested} from '@layer';
import type {MyDialogFilter} from '@lib/storages/filters';
import {
  createChatFoldersController,
  getFolderSummary,
  type ChatFoldersManagers
} from '@components/vueTabs/chatFoldersModel';

function folder(id: number, title: string, pFlags: DialogFilter.dialogFilter['pFlags'] = {}): MyDialogFilter {
  return {
    _: 'dialogFilter',
    id,
    title: {_: 'textWithEntities', text: title, entities: []},
    pFlags,
    pinned_peers: [],
    include_peers: [{_: 'inputPeerUser', user_id: 10, access_hash: 1}],
    exclude_peers: [],
    pinnedPeerIds: [],
    includePeerIds: [10 as PeerId],
    excludePeerIds: []
  };
}

function managers(filters: MyDialogFilter[], suggested: DialogFilterSuggested[] = []): ChatFoldersManagers {
  return {
    filtersStorage: {
      getDialogFilters: vi.fn(async() => filters),
      getSuggestedDialogsFilters: vi.fn(async() => suggested),
      createDialogFilter: vi.fn(async() => undefined),
      updateDialogFiltersOrder: vi.fn(async() => undefined)
    },
    dialogsStorage: {
      getFolderDialogs: vi.fn(async() => [{peerId: 10 as PeerId}, {peerId: -20 as PeerId}])
    },
    appPeersManager: {
      isAnyGroup: vi.fn(async(peerId) => peerId === -20),
      isBroadcast: vi.fn(async() => false)
    },
    apiManager: {
      getLimit: vi.fn(async() => 5)
    }
  };
}

describe('chatFoldersModel', () => {
  it('summarizes one category and counted folder dialogs', () => {
    expect(getFolderSummary(folder(7, 'Contacts', {contacts: true}))).toEqual([{key: 'FilterAllContacts'}]);
    expect(getFolderSummary(folder(7, 'Chats'), {chats: 2, channels: 1, groups: 3})).toEqual([
      {key: 'Chats', args: [2]},
      {key: 'Channels', args: [1]},
      {key: 'Groups', args: [3]}
    ]);
  });

  it('loads folders, adds a suggestion, and applies a manager-backed order', async() => {
    const filters = [folder(0, 'All'), folder(7, 'Work')];
    const suggested = [{
      _: 'dialogFilterSuggested' as const,
      filter: folder(8, 'Suggested'),
      description: 'Recommended'
    } as DialogFilterSuggested];
    const folderManagers = managers(filters, suggested);
    const controller = createChatFoldersController({payload: {filters}, managers: folderManagers});

    await controller.load();
    expect(controller.getSnapshot().folders.map(({filter}) => filter.id)).toEqual([0, 7]);
    expect(folderManagers.dialogsStorage.getFolderDialogs).toHaveBeenCalledWith(7);
    expect(controller.getSnapshot().suggested.map(({filter}) => filter.id)).toEqual([8]);

    await expect(controller.addSuggested(8)).resolves.toBe(true);
    expect(folderManagers.filtersStorage.createDialogFilter).toHaveBeenCalledWith(expect.objectContaining({id: 8}), true);
    expect(controller.getSnapshot().suggested).toHaveLength(0);

    await controller.updateOrder([7, 0]);
    expect(controller.getSnapshot().folders.map(({filter}) => filter.id)).toEqual([7, 0]);
    expect(folderManagers.filtersStorage.updateDialogFiltersOrder).toHaveBeenCalledWith([7, 0]);
    controller.dispose();
  });
});
