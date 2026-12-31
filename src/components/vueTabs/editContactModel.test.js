import '@helpers/peerIdPolyfill';
import {
  createContactNote,
  createEditContactController,
  isEditContactDirty,
  loadEditContactData,
  shouldSharePhone,
  validateEditContactDraft
} from '@components/vueTabs/editContactModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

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

function setupBackend(overrides = {}) {
  const services = {
    users: {
      isContact: vi.fn(async() => true),
      getUser: vi.fn(async() => createUser()),
      addContact: vi.fn(async() => undefined),
      deleteContacts: vi.fn(async() => undefined),
      ...overrides.users
    },
    privacy: {
      getPrivacy: vi.fn(async() => []),
      ...overrides.privacy
    },
    profile: {
      getProfile: vi.fn(async() => createFullUser()),
      refreshFullPeer: vi.fn(async() => undefined),
      updateUserNote: vi.fn(async() => undefined),
      uploadContactProfilePhoto: vi.fn(async() => undefined),
      ...overrides.profile
    },
    account: {
      isPeerLocalMuted: vi.fn(async() => false),
      isMuted: vi.fn(async() => false),
      ...overrides.account
    },
    messages: {
      togglePeerMute: vi.fn(async() => undefined),
      ...overrides.messages
    }
  };
  mockBackend(services);
  return services;
}

const peerId = 7..toPeerId(false);

describe('editContactModel', () => {
  it('loads contact state and detects the exact phone-sharing exception', async() => {
    const services = setupBackend({
      privacy: {getPrivacy: vi.fn(async() => [{_: 'privacyValueDisallowAll'}])},
      users: {isContact: vi.fn(async() => false)}
    });
    const data = await loadEditContactData(peerId);
    expect(data).toMatchObject({
      userId: 7,
      isNew: true,
      originalFirstName: '',
      originalLastName: '',
      notificationsEnabled: true
    });
    expect(shouldSharePhone(data)).toBe(true);
    expect(services.account.isPeerLocalMuted).not.toHaveBeenCalled();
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
    const services = setupBackend();
    const data = await loadEditContactData(peerId);
    const close = vi.fn();
    const controller = createEditContactController({data, close});
    const note = {_: 'textWithEntities', text: 'private note', entities: []};
    expect(isEditContactDirty({firstName: 'Initial', lastName: 'Contact'}, data)).toBe(false);
    expect(await controller.save({firstName: ' Updated ', lastName: ' Contact ', note, sharePhone: true}, data)).toBe(true);
    expect(services.users.addContact).toHaveBeenCalledWith(7, 'Updated', 'Contact', '15551234567', undefined);
    expect(services.profile.updateUserNote).toHaveBeenCalledWith(7, note);
    expect(close).toHaveBeenCalledOnce();
  });

  it('applies the explicit phone-sharing choice for new contacts', async() => {
    const services = setupBackend({
      users: {isContact: vi.fn(async() => false)},
      privacy: {getPrivacy: vi.fn(async() => [{_: 'privacyValueDisallowAll'}])}
    });
    const data = await loadEditContactData(peerId);
    const controller = createEditContactController({data, close: vi.fn()});
    await controller.save({firstName: 'Initial', lastName: 'Contact', sharePhone: false}, data);
    expect(services.users.addContact).toHaveBeenCalledWith(7, 'Initial', 'Contact', '15551234567', false);
  });

  it('handles mute, refresh, deletion, failure, and disposal without stale work', async() => {
    const services = setupBackend();
    const data = await loadEditContactData(peerId);
    const onError = vi.fn();
    const close = vi.fn();
    const controller = createEditContactController({data, close, onError});
    expect(await controller.toggleNotifications()).toBe(true);
    await controller.refreshProfile();
    await controller.refreshUser();
    expect(await controller.deleteContact()).toBe(true);
    expect(services.messages.togglePeerMute).toHaveBeenCalledWith({peerId});
    expect(services.profile.refreshFullPeer).toHaveBeenCalledWith(peerId);
    expect(services.users.deleteContacts).toHaveBeenCalledWith([7]);
    controller.dispose();
    expect(await controller.save({firstName: 'Updated', lastName: 'Contact'}, data)).toBe(false);
    expect(await controller.deleteContact()).toBe(false);
    expect(onError).not.toHaveBeenCalled();
  });

  it('reports validation and service failures without closing', async() => {
    const services = setupBackend();
    const data = await loadEditContactData(peerId);
    const close = vi.fn();
    const onError = vi.fn();
    const controller = createEditContactController({data, close, onError});
    expect(await controller.save({firstName: ' ', lastName: 'Changed'}, data)).toBe(false);
    expect(onError).toHaveBeenCalledWith({type: 'FIRST_NAME_REQUIRED'});
    services.users.addContact.mockRejectedValueOnce(new Error('network'));
    expect(await controller.save({firstName: 'Changed', lastName: 'Contact'}, data)).toBe(false);
    expect(close).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledTimes(2);
  });
});
