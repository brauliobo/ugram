import '@helpers/peerIdPolyfill';
import type {InputFile, MissingInvitee} from '@layer';
import type {AvatarEditPayload} from '@components/avatarEdit';
import {
  createNewGroupController,
  validateNewGroupFields
} from '@components/vueTabs/newGroupModel';

describe('newGroupModel', () => {
  it('requires a title and a resolved location only for nearby groups', () => {
    expect(validateNewGroupFields('', false)).toEqual({
      titleValid: false,
      locationValid: true,
      canSubmit: false
    });
    expect(validateNewGroupFields('Group', false)).toEqual({
      titleValid: true,
      locationValid: true,
      canSubmit: true
    });
    expect(validateNewGroupFields('Nearby', true, '', 1, 2)).toMatchObject({
      titleValid: true,
      locationValid: false,
      canSubmit: false
    });
    expect(validateNewGroupFields('Nearby', true, 'Recife', 1, 2).canSubmit).toBe(true);
  });

  it('creates a group, uploads an avatar, invokes callbacks, and opens the chat', async() => {
    const inputFile = {_: 'inputFile', id: 2, parts: 1, name: 'avatar.jpg', md5_checksum: ''} as InputFile;
    const upload: AvatarEditPayload = {
      file: () => Promise.resolve(inputFile) as ReturnType<AvatarEditPayload['file']>
    };
    const createChat = vi.fn(async() => ({chatId: 42 as ChatId, missingInvitees: [] as MissingInvitee[]}));
    const editPhoto = vi.fn(async() => true);
    const onCreate = vi.fn();
    const openChat = vi.fn();
    const close = vi.fn();
    const missingInvitees = vi.fn();
    const controller = createNewGroupController({
      managers: {
        createChat,
        createChannel: vi.fn(),
        inviteToChannel: vi.fn(),
        editPhoto
      },
      handleChannelsTooMuch: (getPromise) => getPromise(),
      navigation: {openChat},
      onCreate,
      close,
      openAfter: true,
      handleMissingInvitees: missingInvitees
    });

    expect(await controller.submit({
      title: 'Friends',
      userIds: [11, 12],
      uploadAvatar: upload,
      isGeoChat: false,
      asChannel: false
    })).toBe(true);
    await vi.waitFor(() => expect(editPhoto).toHaveBeenCalledWith(42, inputFile));

    expect(createChat).toHaveBeenCalledWith('Friends', [11, 12]);
    expect(onCreate).toHaveBeenCalledWith(42);
    expect(close).toHaveBeenCalledOnce();
    expect(openChat).toHaveBeenCalledWith(42);
    expect(missingInvitees).toHaveBeenCalledWith(42, []);
    expect(controller.isSubmitting()).toBe(false);
  });

  it('creates a megagroup and invites the selected peers', async() => {
    const createChannel = vi.fn(async() => 99 as ChatId);
    const inviteToChannel = vi.fn(async() => [] as MissingInvitee[]);
    const controller = createNewGroupController({
      managers: {
        createChat: vi.fn(),
        createChannel,
        inviteToChannel,
        editPhoto: vi.fn()
      },
      handleChannelsTooMuch: (getPromise) => getPromise(),
      close: vi.fn(),
      openAfter: false,
      handleMissingInvitees: vi.fn()
    });

    expect(await controller.submit({
      title: 'Community',
      userIds: [11],
      isGeoChat: false,
      asChannel: true
    })).toBe(true);
    expect(createChannel).toHaveBeenCalledWith({megagroup: true, title: 'Community', about: ''});
    expect(inviteToChannel).toHaveBeenCalledWith(99, [11]);
  });
});
