import '@helpers/peerIdPolyfill';
import type {InputFile} from '@layer';
import type {AvatarEditPayload} from '@components/avatarEdit';
import {
  createNewChannelController,
  validateNewChannelFields
} from '@components/vueTabs/newChannelModel';

describe('newChannelModel', () => {
  it('validates the required title and optional description limits', () => {
    expect(validateNewChannelFields('', '')).toEqual({
      titleValid: false,
      aboutValid: true,
      canSubmit: false
    });
    expect(validateNewChannelFields('  ', '')).toMatchObject({titleValid: false, canSubmit: false});
    expect(validateNewChannelFields('Channel', 'a'.repeat(255))).toEqual({
      titleValid: true,
      aboutValid: true,
      canSubmit: true
    });
    expect(validateNewChannelFields('a'.repeat(129), '')).toMatchObject({titleValid: false, canSubmit: false});
    expect(validateNewChannelFields('Channel', 'a'.repeat(256))).toMatchObject({aboutValid: false, canSubmit: false});
  });

  it('creates the channel, uploads the chosen avatar, runs the callback, and navigates', async() => {
    const inputFile = {_: 'inputFile', id: 1, parts: 1, name: 'avatar.jpg', md5_checksum: ''} as InputFile;
    const upload: AvatarEditPayload = {
      file: () => Promise.resolve(inputFile) as ReturnType<AvatarEditPayload['file']>
    };
    const createChannel = vi.fn(async() => 42 as ChatId);
    const editPhoto = vi.fn(async() => true);
    const handleChannelsTooMuch = vi.fn((getPromise: () => Promise<ChatId>) => getPromise());
    const onCreate = vi.fn();
    const openChannel = vi.fn();
    const close = vi.fn();
    const controller = createNewChannelController({
      managers: {createChannel, editPhoto},
      handleChannelsTooMuch,
      openAfter: true,
      onCreate,
      close,
      openChannel
    });

    expect(await controller.submit({title: 'Announcements', about: 'Updates', uploadAvatar: upload})).toBe(true);
    await vi.waitFor(() => expect(editPhoto).toHaveBeenCalledWith(42, inputFile));

    expect(handleChannelsTooMuch).toHaveBeenCalledOnce();
    expect(createChannel).toHaveBeenCalledWith({title: 'Announcements', about: 'Updates', broadcast: true});
    expect(onCreate).toHaveBeenCalledWith(42);
    expect(openChannel).toHaveBeenCalledWith(42);
    expect(close).not.toHaveBeenCalled();
    expect(controller.isSubmitting()).toBe(false);
  });

  it('does not create invalid submissions and prevents work after disposal', async() => {
    const createChannel = vi.fn(async() => 42 as ChatId);
    const controller = createNewChannelController({
      managers: {createChannel, editPhoto: vi.fn()},
      handleChannelsTooMuch: (getPromise) => getPromise(),
      openAfter: false,
      close: vi.fn(),
      openChannel: vi.fn()
    });

    expect(await controller.submit({title: '', about: ''})).toBe(false);
    expect(createChannel).not.toHaveBeenCalled();

    controller.dispose();
    expect(await controller.submit({title: 'Channel', about: ''})).toBe(false);
    expect(createChannel).not.toHaveBeenCalled();
  });
});
