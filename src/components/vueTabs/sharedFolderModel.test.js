import '@helpers/peerIdPolyfill';
import {
  canSelectSharedFolderPeer,
  createSharedFolderController,
  getSharedFolderPeerRejection,
  SharedFolderRejection
} from '@components/vueTabs/sharedFolderModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

function filter(includePeerIds = [-101, -202, -303]) {
  return {
    _: 'dialogFilterChatlist',
    id: 7,
    title: {_: 'textWithEntities', text: 'Team folder', entities: []},
    include_peers: [],
    exclude_peers: [],
    pinned_peers: [],
    includePeerIds,
    excludePeerIds: [],
    pFlags: {}
  };
}

function invite(peers) {
  return {
    _: 'exportedChatlistInvite',
    title: 'Team folder',
    url: 'https://t.me/+test',
    peers
  };
}

function chatPeer(id) {
  return {_: 'peerChannel', channel_id: id};
}

function chat(id, options = {}) {
  return {
    _: 'channel',
    id,
    access_hash: id,
    title: `Chat ${id}`,
    photo: {_: 'chatPhotoEmpty'},
    date: 1,
    participants_count: options.participantsCount,
    pFlags: {megagroup: !options.broadcast, broadcast: options.broadcast},
    usernames: options.eligible ? [{_: 'username', username: `chat${id}`, pFlags: {active: true}}] : [],
    admin_rights: options.eligible ? {_: 'chatAdminRights', pFlags: {invite_links: true}} : undefined
  };
}

function user(id, bot = false) {
  return {
    _: 'user',
    id,
    access_hash: id,
    first_name: bot ? 'Bot' : 'Private',
    pFlags: {bot}
  };
}

function createManagers(peers, overrides = {}) {
  return ((__m) => { mockBackend({peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, profile: {...__m.appProfileManager}, dialogs: {...__m.filtersStorage}}); return __m; })({
    appPeersManager: {
      getPeer: vi.fn(async(peerId) => peers.get(peerId))
    },
    appProfileManager: {
      getCachedFullChat: vi.fn(async(chatId) => ({_: 'channelFull', id: chatId, participants_count: chatId === 202 ? 222 : 111, pFlags: {}}))
    },
    filtersStorage: {
      editExportedInvite: vi.fn(),
      deleteExportedInvite: vi.fn()
    },
    ...overrides
  });
}

describe('sharedFolderModel', () => {
  it('loads selected, eligible, and unavailable included peers in production order', async() => {
    const peers = new Map([
      [-101, chat(101, {eligible: true})],
      [-202, chat(202, {eligible: true})],
      [-303, chat(303)]
    ]);
    const managers = createManagers(peers);
    const controller = createSharedFolderController({
      payload: {filter: filter(), chatlistInvite: invite([chatPeer(101)])},
      managers
    });

    await controller.load();

    expect(controller.getSnapshot().rows.map(({peerId, selected, participantsCount}) => ({peerId, selected, participantsCount}))).toEqual([
      {peerId: -101, selected: true, participantsCount: 111},
      {peerId: -202, selected: false, participantsCount: 222},
      {peerId: -303, selected: false, participantsCount: undefined}
    ]);
    expect(managers.appProfileManager.getCachedFullChat).toHaveBeenCalledTimes(2);
  });

  it('enforces eligibility and the one-chat minimum while tracking selection', async() => {
    const peers = new Map([
      [-101, chat(101, {eligible: true})],
      [-202, chat(202, {eligible: true})],
      [-303, chat(303)],
      [404, user(404)]
    ]);
    const controller = createSharedFolderController({
      payload: {filter: filter([-101, -202, -303, 404]), chatlistInvite: invite([chatPeer(101)])},
      managers: createManagers(peers)
    });
    await controller.load();

    expect(controller.togglePeer(-101)).toEqual({changed: false, rejection: SharedFolderRejection.minimum});
    expect(controller.togglePeer(-303)).toEqual({changed: false, rejection: SharedFolderRejection.group});
    expect(controller.togglePeer(404)).toEqual({changed: false, rejection: SharedFolderRejection.private});
    expect(controller.togglePeer(-202)).toEqual({changed: true});
    expect(controller.togglePeer(-101)).toEqual({changed: true});
    expect(controller.getSnapshot()).toMatchObject({selectedPeerIds: [-202], selectedCount: 1, isDirty: true});
  });

  it('refreshes include candidates without leaking excluded-only peers', async() => {
    const peers = new Map([
      [-101, chat(101, {eligible: true})],
      [-202, chat(202, {eligible: true})],
      [-404, chat(404, {eligible: true})]
    ]);
    const controller = createSharedFolderController({
      payload: {filter: filter([-101, -202]), chatlistInvite: invite([chatPeer(101)])},
      managers: createManagers(peers)
    });
    await controller.load();

    await controller.updateFilter({...filter([-101, -404]), excludePeerIds: [-202]});

    expect(controller.getSnapshot().rows.map((row) => row.peerId)).toEqual([-101, -404]);
  });

  it('saves edits through filtersStorage and clears dirty state', async() => {
    const onEdit = vi.fn();
    const peers = new Map([
      [-101, chat(101, {eligible: true})],
      [-202, chat(202, {eligible: true})]
    ]);
    const managers = createManagers(peers);
    managers.filtersStorage.editExportedInvite.mockImplementation(async(_id, _url, peerIds) => ({
      ...invite(peerIds.map((peerId) => chatPeer(Math.abs(peerId)))),
      peers: peerIds.map((peerId) => chatPeer(Math.abs(peerId)))
    }));
    const controller = createSharedFolderController({
      payload: {filter: filter([-101, -202]), chatlistInvite: invite([chatPeer(101)])},
      managers,
      onEdit
    });
    await controller.load();
    controller.togglePeer(-202);

    const result = await controller.save();

    expect(managers.filtersStorage.editExportedInvite).toHaveBeenCalledWith(7, 'https://t.me/+test', [-101, -202], 'Team folder');
    expect(onEdit).toHaveBeenCalledWith(result);
    expect(controller.getSnapshot()).toMatchObject({isDirty: false, isSaving: false, actionError: undefined});
  });

  it('exposes save and delete failures and preserves successful delete events', async() => {
    const failure = new Error('network');
    const onDelete = vi.fn();
    const peers = new Map([
      [-101, chat(101, {eligible: true})],
      [-202, chat(202, {eligible: true})]
    ]);
    const managers = createManagers(peers);
    managers.filtersStorage.editExportedInvite.mockRejectedValue(failure);
    managers.filtersStorage.deleteExportedInvite.mockRejectedValueOnce(failure).mockResolvedValueOnce(true);
    const controller = createSharedFolderController({
      payload: {filter: filter([-101, -202]), chatlistInvite: invite([chatPeer(101)])},
      managers,
      onDelete
    });
    await controller.load();
    controller.togglePeer(-202);

    await expect(controller.save()).rejects.toBe(failure);
    expect(controller.getSnapshot()).toMatchObject({isSaving: false, actionError: failure});
    await expect(controller.deleteInvite()).rejects.toBe(failure);
    await expect(controller.deleteInvite()).resolves.toBe(true);
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it('records load failures and supports a deterministic retry', async() => {
    const peer = chat(101, {eligible: true});
    const managers = createManagers(new Map([[-101, peer]]));
    managers.appPeersManager.getPeer.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(peer);
    const controller = createSharedFolderController({
      payload: {filter: filter([-101]), chatlistInvite: invite([chatPeer(101)])},
      managers
    });

    await controller.load();
    expect(controller.getSnapshot()).toMatchObject({rows: [], isLoading: false, loadError: expect.any(Error)});
    await controller.load();
    expect(controller.getSnapshot()).toMatchObject({isLoading: false, loadError: undefined});
    expect(controller.getSnapshot().rows).toHaveLength(1);
  });

  it('requires an invite and either a public username or invite-link rights', () => {
    expect(canSelectSharedFolderPeer(chat(1, {eligible: true}), false)).toBe(false);
    expect(canSelectSharedFolderPeer(chat(1, {eligible: true}), true)).toBe(true);
    expect(canSelectSharedFolderPeer(chat(2), true)).toBe(false);
    expect(getSharedFolderPeerRejection(chat(3, {broadcast: true}))).toBe(SharedFolderRejection.channel);
    expect(getSharedFolderPeerRejection(user(4, true))).toBe(SharedFolderRejection.bot);
  });
});
