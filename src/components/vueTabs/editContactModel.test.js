import '@helpers/peerIdPolyfill';
import {
  createContactNote,
  createEditContactController,
  isEditContactDirty,
  loadEditContactData,
  shouldSharePhone,
  validateEditContactDraft
} from '@components/vueTabs/editContactModel';

function createUser(overrides = {}) {
  return {
    _: 'user',
    id: 7,
    access_hash: 1,
    first_name: 'Initial',
    last_name: 'Contact',
    phone: '15551234567',
    pFlags: {},
    ...overrides
  };
}

function createFullUser(note) {
  return {
    _: 'userFull',
    id: 7,
    about: '',
    settings: {_: 'peerSettings'},
    pFlags: {},
    note
  };
}

function createManagers(overrides = {}) {
  return {
    usersManager: {
      isContact: vi.fn(async() => true),
      getUser: vi.fn(async() => createUser()),
      addContact: vi.fn(async() => undefined),
      deleteContacts: vi.fn(async() => undefined)
    },
    privacyManager: {getPrivacy: vi.fn(async() => [])},
    profileManager: {
      getProfile: vi.fn(async() => createFullUser()),
      refreshFullPeer: vi.fn(async() => undefined),
      updateUserNote: vi.fn(async() => undefined),
      uploadContactProfilePhoto: vi.fn(async() => undefined)
    },
    notificationsManager: {
      isPeerLocalMuted: vi.fn(async() => false),
      isMuted: vi.fn(async() => false)
    },
    messagesManager: {togglePeerMute: vi.fn(async() => undefined)},
    ...overrides
  };
}

const peerId = 7..toPeerId(false);

describe('editContactModel', () => {
  it('loads contact state and detects the exact phone-sharing exception', async() => {
    const managers = createManagers({
      privacyManager: {getPrivacy: vi.fn(async() => [{_: 'privacyValueDisallowAll'}])},
      usersManager: {
        isContact: vi.fn(async() => false),
        getUser: vi.fn(async() => createUser()),
        addContact: vi.fn(),
        deleteContacts: vi.fn()
      }
    });
    const data = await loadEditContactData(peerId, managers);
    expect(data).toMatchObject({
      userId: 7,
      isNew: true,
      originalFirstName: '',
      originalLastName: '',
      notificationsEnabled: true
    });
    expect(shouldSharePhone(data)).toBe(true);
    expect(managers.notificationsManager.isPeerLocalMuted).not.toHaveBeenCalled();
  });

  it('validates the required name and preserves rich entities until note text changes', () => {
    const original = {
      _: 'textWithEntities',
      text: 'hello',
      entities: [{_: 'messageEntityBold', offset: 0, length: 5}]
    };
    expect(createContactNote('hello', original)).toBe(original);
    expect(createContactNote('hello!', original)).toEqual({_: 'textWithEntities', text: 'hello!', entities: []});
    expect(validateEditContactDraft({firstName: '  ', lastName: ' Family '})).toMatchObject({valid: false});
    expect(validateEditContactDraft({firstName: ' Alice ', lastName: ' Family '})).toEqual({
      firstName: 'Alice',
      firstNameError: undefined,
      lastName: 'Family',
      valid: true
    });
  });

  it('saves changed contact fields and notes without leaking a phone exception for existing contacts', async() => {
    const managers = createManagers();
    const data = await loadEditContactData(peerId, managers);
    const close = vi.fn();
    const controller = createEditContactController({managers, data, close});
    const note = {_: 'textWithEntities', text: 'private note', entities: []};
    expect(isEditContactDirty({firstName: 'Initial', lastName: 'Contact'}, data)).toBe(false);
    expect(await controller.save({firstName: ' Updated ', lastName: ' Contact ', note, sharePhone: true}, data)).toBe(true);
    expect(managers.usersManager.addContact).toHaveBeenCalledWith(7, 'Updated', 'Contact', '15551234567', undefined);
    expect(managers.profileManager.updateUserNote).toHaveBeenCalledWith(7, note);
    expect(close).toHaveBeenCalledOnce();
  });

  it('applies the explicit phone-sharing choice for new contacts', async() => {
    const managers = createManagers({
      usersManager: {
        isContact: vi.fn(async() => false),
        getUser: vi.fn(async() => createUser()),
        addContact: vi.fn(async() => undefined),
        deleteContacts: vi.fn()
      },
      privacyManager: {getPrivacy: vi.fn(async() => [{_: 'privacyValueDisallowAll'}])}
    });
    const data = await loadEditContactData(peerId, managers);
    const controller = createEditContactController({managers, data, close: vi.fn()});
    await controller.save({firstName: 'Initial', lastName: 'Contact', sharePhone: false}, data);
    expect(managers.usersManager.addContact).toHaveBeenCalledWith(7, 'Initial', 'Contact', '15551234567', false);
  });

  it('handles mute, refresh, deletion, failure, and disposal without stale work', async() => {
    const managers = createManagers();
    const data = await loadEditContactData(peerId, managers);
    const onError = vi.fn();
    const close = vi.fn();
    const controller = createEditContactController({managers, data, close, onError});
    expect(await controller.toggleNotifications()).toBe(true);
    await controller.refreshProfile();
    await controller.refreshUser();
    expect(await controller.deleteContact()).toBe(true);
    expect(managers.messagesManager.togglePeerMute).toHaveBeenCalledWith({peerId});
    expect(managers.profileManager.refreshFullPeer).toHaveBeenCalledWith(peerId);
    expect(managers.usersManager.deleteContacts).toHaveBeenCalledWith([7]);
    controller.dispose();
    expect(await controller.save({firstName: 'Updated', lastName: 'Contact'}, data)).toBe(false);
    expect(await controller.deleteContact()).toBe(false);
    expect(onError).not.toHaveBeenCalled();
  });

  it('reports validation and manager failures without closing', async() => {
    const managers = createManagers();
    const data = await loadEditContactData(peerId, managers);
    const close = vi.fn();
    const onError = vi.fn();
    const controller = createEditContactController({managers, data, close, onError});
    expect(await controller.save({firstName: ' ', lastName: 'Changed'}, data)).toBe(false);
    expect(onError).toHaveBeenCalledWith({type: 'FIRST_NAME_REQUIRED'});
    managers.usersManager.addContact.mockRejectedValueOnce(new Error('network'));
    expect(await controller.save({firstName: 'Changed', lastName: 'Contact'}, data)).toBe(false);
    expect(close).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledTimes(2);
  });
});
