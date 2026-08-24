import type {DialogFilter, ExportedChatlistInvite} from '@layer';
import type {MyDialogFilter} from '@lib/storages/filters';
import {createEmptyFolder} from '@components/vueTabs/chatFoldersModel';
import {createEditFolderController, type EditFolderManagers} from '@components/vueTabs/editFolderModel';

function invite(url = 'https://t.me/+folder'): ExportedChatlistInvite {
  return {
    _: 'exportedChatlistInvite',
    title: 'Folder',
    url,
    peers: [{_: 'peerUser', user_id: 10}]
  } as ExportedChatlistInvite;
}

function managers(saved: MyDialogFilter[] = []): EditFolderManagers {
  return {
    filtersStorage: {
      reloadMissingPeerIds: vi.fn(async() => undefined),
      getExportedInvites: vi.fn(async() => []),
      createDialogFilter: vi.fn(async(filter) => {
        saved.push(filter);
        return filter;
      }),
      updateDialogFilter: vi.fn(async(filter) => {
        saved.push(filter);
        return filter;
      }),
      exportChatlistInvite: vi.fn(async(filter) => ({filter: filter as unknown as MyDialogFilter, invite: invite()})),
      deleteExportedInvite: vi.fn(async() => undefined)
    },
    apiManager: {
      getLimit: vi.fn(async() => 3)
    }
  };
}

describe('editFolderModel', () => {
  it('requires a name and an included chat/category before saving', async() => {
    const saved: MyDialogFilter[] = [];
    const folderManagers = managers(saved);
    const controller = createEditFolderController({
      payload: {initFilter: createEmptyFolder()},
      managers: folderManagers,
      deleteFolder: vi.fn(async() => undefined)
    });

    await controller.load();
    expect(controller.validate()).toBe('name');
    controller.setTitle('Work');
    expect(controller.validate()).toBe('include');
    controller.toggleCategory('groups');
    expect(controller.validate()).toBeUndefined();
    await expect(controller.save()).resolves.toBeDefined();
    expect(saved).toHaveLength(1);
    expect(controller.getSnapshot().isDirty).toBe(false);
    controller.dispose();
  });

  it('saves a folder before exporting a shared invite and removes invites through storage', async() => {
    const initial = createEmptyFolder() as DialogFilter.dialogFilter;
    initial.id = 7;
    initial.title.text = 'Work';
    initial.includePeerIds = [10 as PeerId];
    initial.include_peers = [{_: 'inputPeerUser', user_id: 10, access_hash: 1}];
    const folderManagers = managers();
    const controller = createEditFolderController({
      payload: {initFilter: initial},
      managers: folderManagers,
      deleteFolder: vi.fn(async() => undefined)
    });

    await controller.load();
    const created = await controller.createInvite();
    expect(created?.url).toBe('https://t.me/+folder');
    expect(folderManagers.filtersStorage.exportChatlistInvite).toHaveBeenCalledOnce();
    await controller.deleteInvite(created!);
    expect(folderManagers.filtersStorage.deleteExportedInvite).toHaveBeenCalledWith(7, 'https://t.me/+folder');
    controller.dispose();
  });
});
