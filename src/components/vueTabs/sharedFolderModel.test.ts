import '@helpers/peerIdPolyfill';
import type {Chat, DialogFilter, ExportedChatlistInvite, Peer, User} from '@layer';
import {createSharedFolderController, canSelectSharedFolderPeer} from '@components/vueTabs/sharedFolderModel';

function filter(): DialogFilter.dialogFilterChatlist {
  return {
    _: 'dialogFilterChatlist',
    id: 7,
    title: {_: 'textWithEntities', text: 'Team folder', entities: []},
    include_peers: [],
    exclude_peers: [],
    pinned_peers: [],
    pFlags: {}
  } as unknown as DialogFilter.dialogFilterChatlist;
}

function invite(peers: Peer[]): ExportedChatlistInvite {
  return {
    _: 'exportedChatlistInvite',
    title: 'Team folder',
    url: 'https://t.me/+test',
    peers
  };
}

function chatPeer(id: number): Peer.peerChannel {
  return {_: 'peerChannel', channel_id: id} as Peer.peerChannel;
}

function chat(id: number, creator = false): Chat.channel {
  return {
    _: 'channel',
    id,
    access_hash: id,
    title: `Chat ${id}`,
    photo: {_:'chatPhotoEmpty'},
    date: 1,
    pFlags: {megagroup: true},
    usernames: creator ? [{_: 'username', username: `chat${id}`, pFlags: {active: true}}] : [],
    admin_rights: creator ? {_:'chatAdminRights', pFlags: {invite_links: true}} : undefined
  } as unknown as Chat.channel;
}

function user(id: number): User {
  return {
    _: 'user',
    id,
    access_hash: id,
    first_name: 'Private',
    pFlags: {}
  } as unknown as User;
}

describe('sharedFolderModel', () => {
  it('tracks eligible selections and manager-backed edits', async() => {
    const existing = chat(101, true);
    const eligible = chat(202, true);
    const filtersStorage = {
      editExportedInvite: vi.fn(async(_id: number, _url: string, peerIds: PeerId[]) => ({...invite([chatPeer(101), chatPeer(202)]), peers: peerIds.map((peerId) => peerId === -202 ? chatPeer(202) : chatPeer(101))})),
      deleteExportedInvite: vi.fn()
    };
    const controller = createSharedFolderController({
      payload: {filter: filter(), chatlistInvite: invite([chatPeer(101)])},
      managers: {
        appPeersManager: {getPeer: vi.fn(async(peerId) => peerId === -101 ? existing : eligible)},
        filtersStorage
      }
    });

    expect(controller.canSelectPeer(user(9))).toBe(false);
    expect(controller.canSelectPeer(eligible)).toBe(true);
    controller.setSelection([-101, -202]);
    expect(controller.getSnapshot()).toMatchObject({selectedCount: 2, isDirty: true, titleText: 'Team folder'});

    await controller.save();
    expect(filtersStorage.editExportedInvite).toHaveBeenCalledWith(7, 'https://t.me/+test', [-101, -202], 'Team folder');
    expect(controller.getSnapshot().isDirty).toBe(false);
  });

  it('preserves delete events and confirmation state', async() => {
    const onDelete = vi.fn();
    const filtersStorage = {
      editExportedInvite: vi.fn(),
      deleteExportedInvite: vi.fn(async() => true)
    };
    const controller = createSharedFolderController({
      payload: {filter: filter(), chatlistInvite: invite([chatPeer(101)])},
      managers: {
        appPeersManager: {getPeer: vi.fn(async() => chat(101, true))},
        filtersStorage
      },
      onDelete
    });

    controller.setSelection([]);
    expect(controller.isConfirmationNeeded()).toBe(true);
    await controller.deleteInvite();
    expect(filtersStorage.deleteExportedInvite).toHaveBeenCalledWith(7, 'https://t.me/+test');
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it('requires an invite and either a public username or invite-link rights', () => {
    expect(canSelectSharedFolderPeer(chat(1, true), false)).toBe(false);
    expect(canSelectSharedFolderPeer(chat(1, true), true)).toBe(true);
    expect(canSelectSharedFolderPeer(chat(2), true)).toBe(false);
  });
});
