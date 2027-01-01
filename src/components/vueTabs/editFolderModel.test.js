import {createEmptyFolder} from '@components/vueTabs/chatFoldersModel';
import {createEditFolderController} from '@components/vueTabs/editFolderModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

function invite(url = 'https://t.me/+folder') {
  return {
    _: 'exportedChatlistInvite',
    title: 'Folder',
    url,
    peers: [{_: 'peerUser', user_id: 10}]
  };
}

function setupServices(saved = []) {
  const dialogs = {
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
    exportChatlistInvite: vi.fn(async(filter) => ({filter, invite: invite()})),
    deleteExportedInvite: vi.fn(async() => undefined)
  };
  const session = {
    getLimits: vi.fn(async() => ({folders: 3, folderInviteLinks: 3}))
  };
  mockBackend({dialogs, session});
  return {dialogs, session};
}

describe('editFolderModel', () => {
  it('requires a name and an included chat/category before saving', async() => {
    const saved = [];
    setupServices(saved);
    const controller = createEditFolderController({
      payload: {initFilter: createEmptyFolder()},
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
    const initial = createEmptyFolder();
    initial.id = 7;
    initial.title.text = 'Work';
    initial.includePeerIds = [10];
    initial.include_peers = [{_: 'inputPeerUser', user_id: 10, access_hash: 1}];
    const {dialogs} = setupServices();
    const controller = createEditFolderController({
      payload: {initFilter: initial},
      deleteFolder: vi.fn(async() => undefined)
    });
    await controller.load();
    const created = await controller.createInvite();
    expect(created?.url).toBe('https://t.me/+folder');
    expect(dialogs.exportChatlistInvite).toHaveBeenCalledOnce();
    await controller.deleteInvite(created);
    expect(dialogs.deleteExportedInvite).toHaveBeenCalledWith(7, 'https://t.me/+folder');
    controller.dispose();
  });

  it('tracks emoticon selection, normalization, clearing, and save payload', async() => {
    const saved = [];
    const initial = createEmptyFolder();
    initial.id = 9;
    initial.title.text = 'Music';
    initial.pFlags = {groups: true};
    setupServices(saved);
    const controller = createEditFolderController({
      payload: {initFilter: initial},
      deleteFolder: vi.fn(async() => undefined)
    });
    await controller.load();
    expect(controller.getSnapshot().emoticon).toBe('');
    expect(controller.getSnapshot().isDirty).toBe(false);

    controller.setEmoticon('❤');
    expect(controller.getSnapshot().emoticon).toBe('❤️');
    expect(controller.getSnapshot().filter.emoticon).toBe('❤️');
    expect(controller.getSnapshot().isDirty).toBe(true);

    controller.setEmoticon('');
    expect(controller.getSnapshot().emoticon).toBe('');
    expect(controller.getSnapshot().filter.emoticon).toBeUndefined();
    expect(controller.getSnapshot().isDirty).toBe(false);

    controller.setEmoticon('🎵');
    expect(controller.getSnapshot().isDirty).toBe(true);
    await expect(controller.save()).resolves.toMatchObject({emoticon: '🎵'});
    expect(saved[0].emoticon).toBe('🎵');
    expect(controller.getSnapshot().isDirty).toBe(false);

    controller.setEmoticon('   ');
    expect(controller.getSnapshot().isDirty).toBe(true);
    await expect(controller.save()).resolves.toBeDefined();
    expect(saved[1].emoticon).toBeUndefined();
    controller.dispose();
  });

  it('builds deep-equal dialogFilter TL payload on toggle/save and round-trips categories', async() => {
    const saved = [];
    setupServices(saved);
    const controller = createEditFolderController({
      payload: {},
      deleteFolder: vi.fn(async() => undefined)
    });
    await controller.load();
    controller.setTitle('Work');
    controller.toggleCategory('contacts');
    controller.toggleCategory('exclude_muted');
    controller.toggleCategory('bots');
    controller.toggleCategory('bots');

    await controller.save();
    expect(saved[0]).toStrictEqual({
      _: 'dialogFilter',
      id: 0,
      title: {_: 'textWithEntities', text: 'Work', entities: []},
      pFlags: {
        contacts: true,
        exclude_muted: true
      },
      pinned_peers: [],
      include_peers: [],
      exclude_peers: [],
      pinnedPeerIds: [],
      includePeerIds: [],
      excludePeerIds: []
    });
    expect('bots' in saved[0].pFlags).toBe(false);

    const roundTrip = createEditFolderController({
      payload: {initFilter: saved[0]},
      deleteFolder: vi.fn(async() => undefined)
    });
    expect(roundTrip.getSnapshot().includeCategoryKeys).toEqual(['contacts']);
    expect(roundTrip.getSnapshot().excludeCategoryKeys).toEqual(['exclude_muted']);
    roundTrip.dispose();
    controller.dispose();
  });
});
