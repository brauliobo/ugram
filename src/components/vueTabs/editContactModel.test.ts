import '@helpers/peerIdPolyfill';
import type {PrivacyRule, TextWithEntities, User, UserFull} from '@layer';
import {
  createEditContactController,
  isEditContactDirty,
  loadEditContactData,
  shouldSharePhone,
  type EditContactData,
  type EditContactManagers
} from '@components/vueTabs/editContactModel';

function createUser(): User.user {
  return {
    _: 'user',
    id: 7,
    access_hash: 1,
    first_name: 'Initial',
    last_name: 'Contact',
    phone: '15551234567',
    pFlags: {}
  } as User.user;
}

function createFullUser(note?: TextWithEntities): UserFull.userFull {
  return {
    _: 'userFull',
    id: 7,
    about: '',
    settings: {_: 'peerSettings'},
    pFlags: {},
    note
  } as UserFull.userFull;
}

function createManagers(overrides: Partial<Record<keyof EditContactManagers, unknown>> = {}) {
  const managers = {
    usersManager: {
      isContact: vi.fn(async() => true),
      getUser: vi.fn(async() => createUser()),
      addContact: vi.fn(async() => undefined),
      deleteContacts: vi.fn(async() => undefined)
    },
    privacyManager: {
      getPrivacy: vi.fn(async() => [] as PrivacyRule[])
    },
    profileManager: {
      getProfile: vi.fn(async() => createFullUser()),
      refreshFullPeer: vi.fn(async() => undefined),
      updateUserNote: vi.fn(async() => undefined),
      uploadContactProfilePhoto: vi.fn(async() => undefined)
    },
    notificationsManager: {
      isPeerLocalMuted: vi.fn(() => false),
      isMuted: vi.fn(() => false)
    },
    messagesManager: {
      togglePeerMute: vi.fn(async() => undefined)
    }
  } as unknown as EditContactManagers;

  return {...managers, ...overrides} as EditContactManagers;
}

async function loadData(managers: EditContactManagers, peerId = (7 as UserId).toPeerId(false)) {
  return loadEditContactData(peerId, managers);
}

describe('editContactModel', () => {
  it('loads contact state and distinguishes a phone-sharing exception', async() => {
    const managers = createManagers({
      privacyManager: {
        getPrivacy: vi.fn(async() => [{_: 'privacyValueDisallowAll'}] as PrivacyRule[])
      },
      usersManager: {
        isContact: vi.fn(async() => false),
        getUser: vi.fn(async() => createUser()),
        addContact: vi.fn(async() => undefined),
        deleteContacts: vi.fn(async() => undefined)
      }
    });

    const data = await loadData(managers);

    expect(data).toMatchObject({
      userId: 7,
      isNew: true,
      originalFirstName: '',
      originalLastName: '',
      notificationsEnabled: true
    });
    expect(shouldSharePhone(data)).toBe(true);
    expect(managers.privacyManager.getPrivacy).toHaveBeenCalledWith('inputPrivacyKeyPhoneNumber');
  });

  it('saves changed contact fields and note through domain managers', async() => {
    const managers = createManagers();
    const data = await loadData(managers);
    const close = vi.fn();
    const controller = createEditContactController({managers, data, close});
    const note: TextWithEntities = {_: 'textWithEntities', text: 'private note', entities: []};

    expect(isEditContactDirty({firstName: 'Initial', lastName: 'Contact'}, data)).toBe(false);
    expect(await controller.save({firstName: 'Updated', lastName: 'Contact', note}, data)).toBe(true);
    expect(managers.usersManager.addContact).toHaveBeenCalledWith(7, 'Updated', 'Contact', '15551234567', undefined);
    expect(managers.profileManager.updateUserNote).toHaveBeenCalledWith(7, note);
    expect(close).toHaveBeenCalledOnce();
  });

  it('does not call save managers for an unchanged contact and handles mute/delete actions', async() => {
    const managers = createManagers();
    const data = await loadData(managers);
    const controller = createEditContactController({managers, data, close: vi.fn()});

    expect(await controller.save({firstName: 'Initial', lastName: 'Contact'}, data)).toBe(false);
    await controller.toggleNotifications();
    expect(await controller.deleteContact()).toBe(true);
    expect(managers.usersManager.addContact).not.toHaveBeenCalled();
    expect(managers.messagesManager.togglePeerMute).toHaveBeenCalledWith({peerId: data.peerId});
    expect(managers.usersManager.deleteContacts).toHaveBeenCalledWith([7]);
  });

  it('stops manager work after disposal', async() => {
    const managers = createManagers();
    const data: EditContactData = await loadData(managers);
    const controller = createEditContactController({managers, data, close: vi.fn()});

    controller.dispose();

    expect(await controller.save({firstName: 'Updated', lastName: 'Contact'}, data)).toBe(false);
    expect(await controller.deleteContact()).toBe(false);
    await controller.toggleNotifications();
    expect(managers.usersManager.addContact).not.toHaveBeenCalled();
    expect(managers.usersManager.deleteContacts).not.toHaveBeenCalled();
    expect(managers.messagesManager.togglePeerMute).not.toHaveBeenCalled();
  });
});
