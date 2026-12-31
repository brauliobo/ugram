import '@helpers/peerIdPolyfill';
import {createNewGroupController, validateNewGroupFields} from '@components/vueTabs/newGroupModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createOptions(overrides = {}) {
  const chats = {
    createChat: vi.fn().mockResolvedValue({chatId: 42, missingInvitees: []}),
    createChannel: vi.fn().mockResolvedValue(99),
    inviteToChannel: vi.fn().mockResolvedValue([]),
    editPhoto: vi.fn().mockResolvedValue(true)
  };
  mockBackend({chats});
  return {
    chats,
    handleChannelsTooMuch: (getPromise) => getPromise(),
    navigation: {openChat: vi.fn()},
    onCreate: vi.fn(),
    close: vi.fn(),
    openAfter: true,
    handleMissingInvitees: vi.fn(),
    onError: vi.fn(),
    ...overrides
  };
}

describe('newGroupModel', () => {
  it('requires a Unicode-safe title and a resolved location only for nearby groups', () => {
    expect(validateNewGroupFields('', false)).toEqual({
      titleValid: false,
      locationValid: true,
      canSubmit: false
    });
    expect(validateNewGroupFields('😀'.repeat(128), false).canSubmit).toBe(true);
    expect(validateNewGroupFields('😀'.repeat(129), false).canSubmit).toBe(false);
    expect(validateNewGroupFields('Nearby', true, '', 1, 2)).toMatchObject({
      titleValid: true,
      locationValid: false,
      canSubmit: false
    });
    expect(validateNewGroupFields('Nearby', true, 'Recife', 1, 2).canSubmit).toBe(true);
  });

  it('creates a group, uploads its avatar, invokes callbacks, and opens the chat', async() => {
    const options = createOptions();
    const inputFile = {_: 'inputFile', id: 2, parts: 1, name: 'avatar.jpg', md5_checksum: ''};
    const controller = createNewGroupController(options);
    const snapshots = [];
    controller.subscribe((snapshot) => snapshots.push(snapshot));
    await expect(controller.submit({
      title: '  Friends  ',
      userIds: [11, 12],
      uploadAvatar: {file: () => Promise.resolve(inputFile)},
      isGeoChat: false,
      asChannel: false
    })).resolves.toBe(true);
    await vi.waitFor(() => expect(options.chats.editPhoto).toHaveBeenCalledWith(42, inputFile));
    expect(options.chats.createChat).toHaveBeenCalledWith('Friends', [11, 12]);
    expect(options.onCreate).toHaveBeenCalledWith(42);
    expect(options.close).toHaveBeenCalledOnce();
    expect(options.navigation.openChat).toHaveBeenCalledWith(42);
    expect(options.handleMissingInvitees).toHaveBeenCalledWith(42, []);
    expect(snapshots.some((snapshot) => snapshot.submitting)).toBe(true);
    expect(snapshots.at(-1)).toEqual({submitting: false, error: undefined});
  });

  it('creates nearby and regular megagroups with the correct peer conversion', async() => {
    const options = createOptions({openAfter: false});
    const controller = createNewGroupController(options);
    await expect(controller.submit({
      title: 'Nearby',
      userIds: [11],
      isGeoChat: true,
      latitude: -8.05,
      longitude: -34.9,
      address: 'Recife'
    })).resolves.toBe(true);
    expect(options.chats.createChannel).toHaveBeenCalledWith({
      title: 'Nearby',
      about: '',
      geo_point: {_: 'inputGeoPoint', lat: -8.05, long: -34.9},
      address: 'Recife',
      megagroup: true
    });
    expect(options.chats.inviteToChannel).toHaveBeenCalledWith(99, [11..toPeerId(false)]);

    options.chats.createChannel.mockClear();
    const second = createNewGroupController(options);
    await second.submit({title: 'Community', userIds: [], isGeoChat: false, asChannel: true});
    expect(options.chats.createChannel).toHaveBeenCalledWith({megagroup: true, title: 'Community', about: ''});
  });

  it('prevents duplicate submissions and publishes creation errors', async() => {
    let rejectCreate;
    const options = createOptions();
    options.chats.createChat.mockReturnValue(new Promise((_resolve, reject) => rejectCreate = reject));
    const controller = createNewGroupController(options);
    const snapshots = [];
    controller.subscribe((snapshot) => snapshots.push(snapshot));
    const first = controller.submit({title: 'Friends', userIds: [], isGeoChat: false});
    await expect(controller.submit({title: 'Again', userIds: [], isGeoChat: false})).resolves.toBe(false);
    rejectCreate(new Error('failed'));
    await expect(first).resolves.toBe(false);
    expect(options.chats.createChat).toHaveBeenCalledOnce();
    expect(snapshots.at(-1)).toMatchObject({submitting: false, error: expect.any(Error)});
    expect(options.onError).toHaveBeenCalledOnce();
  });
});
