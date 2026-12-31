import {createNewChannelController, validateNewChannelFields} from '@components/vueTabs/newChannelModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createOptions(overrides = {}) {
  const chats = {
    createChannel: vi.fn().mockResolvedValue(42),
    editPhoto: vi.fn().mockResolvedValue(true)
  };
  mockBackend({chats});
  return {
    chats,
    handleChannelsTooMuch: (getPromise) => getPromise(),
    openAfter: true,
    onCreate: vi.fn(),
    close: vi.fn(),
    openChannel: vi.fn(),
    onError: vi.fn(),
    ...overrides
  };
}

describe('newChannelModel', () => {
  it('validates required titles and optional descriptions by Unicode code point', () => {
    expect(validateNewChannelFields('', '')).toEqual({titleValid: false, aboutValid: true, canSubmit: false});
    expect(validateNewChannelFields('😀'.repeat(128), 'a'.repeat(255)).canSubmit).toBe(true);
    expect(validateNewChannelFields('😀'.repeat(129), '')).toMatchObject({titleValid: false, canSubmit: false});
    expect(validateNewChannelFields('Channel', 'a'.repeat(256))).toMatchObject({aboutValid: false, canSubmit: false});
  });

  it('creates a channel, uploads the avatar, runs the callback, and navigates', async() => {
    const options = createOptions();
    const inputFile = {_: 'inputFile', id: 1, parts: 1, name: 'avatar.jpg', md5_checksum: ''};
    const controller = createNewChannelController(options);
    const snapshots = [];
    controller.subscribe((snapshot) => snapshots.push(snapshot));
    await expect(controller.submit({
      title: '  Announcements  ',
      about: ' Weekly updates ',
      uploadAvatar: {file: () => Promise.resolve(inputFile)}
    })).resolves.toBe(true);
    await vi.waitFor(() => expect(options.chats.editPhoto).toHaveBeenCalledWith(42, inputFile));
    expect(options.chats.createChannel).toHaveBeenCalledWith({
      title: 'Announcements',
      about: 'Weekly updates',
      broadcast: true
    });
    expect(options.onCreate).toHaveBeenCalledWith(42);
    expect(options.openChannel).toHaveBeenCalledWith(42);
    expect(options.close).not.toHaveBeenCalled();
    expect(snapshots.some((snapshot) => snapshot.submitting)).toBe(true);
  });

  it('closes without navigation when requested and rejects work after disposal', async() => {
    const options = createOptions({openAfter: false});
    const controller = createNewChannelController(options);
    await expect(controller.submit({title: 'Channel', about: ''})).resolves.toBe(true);
    expect(options.close).toHaveBeenCalledOnce();
    expect(options.openChannel).not.toHaveBeenCalled();
    controller.dispose();
    await expect(controller.submit({title: 'Again', about: ''})).resolves.toBe(false);
    expect(options.chats.createChannel).toHaveBeenCalledOnce();
  });

  it('prevents duplicate requests and exposes errors to subscribers', async() => {
    let rejectCreate;
    const options = createOptions();
    options.chats.createChannel.mockReturnValue(new Promise((_resolve, reject) => rejectCreate = reject));
    const controller = createNewChannelController(options);
    const snapshots = [];
    controller.subscribe((snapshot) => snapshots.push(snapshot));
    const first = controller.submit({title: 'Channel', about: ''});
    await expect(controller.submit({title: 'Again', about: ''})).resolves.toBe(false);
    rejectCreate(new Error('failed'));
    await expect(first).resolves.toBe(false);
    expect(snapshots.at(-1)).toMatchObject({submitting: false, error: expect.any(Error)});
    expect(options.onError).toHaveBeenCalledOnce();
  });
});
