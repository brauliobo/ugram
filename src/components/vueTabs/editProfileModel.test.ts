import type {User, UserFull} from '@layer';
import type {AvatarEditPayload} from '@components/avatarEdit';
import {
  createEditProfileConnectedBotController,
  createEditProfileController,
  isEditProfileDirty,
  loadEditProfileData,
  type EditProfileData
} from '@components/vueTabs/editProfileModel';

function profileData(overrides: Partial<EditProfileData> = {}): EditProfileData {
  return {
    bioMaxLength: 128,
    user: {
      _: 'user',
      id: 10,
      first_name: 'Ada',
      last_name: 'Lovelace',
      username: 'ada',
      pFlags: {}
    } as User.user,
    userFull: {
      _: 'userFull',
      about: 'Initial bio',
      pFlags: {}
    } as UserFull.userFull,
    ...overrides
  };
}

describe('edit profile model', () => {
  it('loads promised profile payload values together', async() => {
    const data = await loadEditProfileData({
      bioMaxLength: Promise.resolve(64),
      user: Promise.resolve(profileData().user),
      userFull: Promise.resolve(profileData().userFull),
      connectedBot: undefined
    });

    expect(data.bioMaxLength).toBe(64);
    expect(data.user.first_name).toBe('Ada');
    expect(data.userFull.about).toBe('Initial bio');
  });

  it('counts fields, username, channel, and avatar as dirty sources', () => {
    const data = profileData();
    const draft = {firstName: 'Ada', lastName: 'Lovelace', bio: 'Initial bio'};

    expect(isEditProfileDirty(draft, data, false, false, false)).toBe(false);
    expect(isEditProfileDirty({...draft, bio: 'Changed'}, data, false, false, false)).toBe(true);
    expect(isEditProfileDirty(draft, data, true, false, false)).toBe(true);
    expect(isEditProfileDirty(draft, data, false, true, false)).toBe(true);
    expect(isEditProfileDirty(draft, data, false, false, true)).toBe(true);
  });

  it('saves all changed profile domains through manager methods and closes once', async() => {
    const data = profileData();
    const file = Promise.resolve({_:'inputFile', id: 1} as never) as any;
    const video = Promise.resolve({_:'inputFile', id: 2} as never) as any;
    const uploadAvatar = {
      file: () => file,
      video: () => video,
      videoStartTs: 3
    } as AvatarEditPayload;
    const managers = {
      appUsersManager: {
        updateUsername: vi.fn(async() => {}),
        checkUsername: vi.fn(async() => true)
      },
      appProfileManager: {
        updateProfile: vi.fn(async() => {}),
        uploadProfilePhoto: vi.fn(async() => {}),
        updatePersonalChannel: vi.fn(async() => {}),
        getProfile: vi.fn(),
        getAdminedPersonalChannels: vi.fn()
      },
      appBusinessManager: {getConnectedBot: vi.fn()}
    };
    const close = vi.fn();
    const onAvatarUpload = vi.fn();
    const controller = createEditProfileController({
      data,
      managers,
      initialPersonalChannelId: 4,
      close,
      onAvatarUpload
    });

    await expect(controller.save({
      draft: {firstName: 'Ada', lastName: 'Byron', bio: 'Changed'},
      username: 'ada-new',
      usernameChanged: true,
      personalChannelId: 8,
      uploadAvatar
    })).resolves.toBe(true);

    expect(managers.appProfileManager.updateProfile).toHaveBeenCalledWith('Ada', 'Byron', 'Changed');
    expect(managers.appUsersManager.updateUsername).toHaveBeenCalledWith('ada-new');
    expect(managers.appProfileManager.updatePersonalChannel).toHaveBeenCalledWith(8);
    expect(managers.appProfileManager.uploadProfilePhoto).toHaveBeenCalledWith({
      file: await file,
      video: await video,
      videoStartTs: 3
    });
    expect(onAvatarUpload).toHaveBeenCalledWith({file, video});
    expect(close).toHaveBeenCalledOnce();
  });

  it('does not close or save again after disposal', async() => {
    const data = profileData();
    const updateProfile = vi.fn(async() => {});
    const close = vi.fn();
    const controller = createEditProfileController({
      data,
      managers: {
        appUsersManager: {updateUsername: vi.fn(async() => {}), checkUsername: vi.fn(async() => true)},
        appProfileManager: {
          updateProfile,
          uploadProfilePhoto: vi.fn(async() => {}),
          updatePersonalChannel: vi.fn(async() => {}),
          getProfile: vi.fn(),
          getAdminedPersonalChannels: vi.fn()
        },
        appBusinessManager: {getConnectedBot: vi.fn()}
      },
      initialPersonalChannelId: 0,
      close
    });

    controller.dispose();
    await expect(controller.save({
      draft: {firstName: 'Changed', lastName: 'Lovelace', bio: 'Initial bio'},
      username: 'ada',
      usernameChanged: false,
      personalChannelId: 0
    })).resolves.toBe(false);
    expect(updateProfile).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });

  it('ignores stale connected-bot loads and accepts live updates', async() => {
    let resolveFirst: (value: undefined) => void = () => {};
    const first = new Promise<undefined>((resolve) => {
      resolveFirst = resolve;
    });
    const controller = createEditProfileConnectedBotController(first);
    const snapshots: ReturnType<typeof controller.getSnapshot>[] = [];
    const unsubscribe = controller.subscribe((snapshot) => snapshots.push(snapshot));

    const secondBot = {_:'connectedBot', bot_id: 22, date: 1} as any;
    await controller.load(Promise.resolve(secondBot));
    resolveFirst(undefined);
    await Promise.resolve();
    expect(controller.getSnapshot().bot).toBe(secondBot);

    controller.update(undefined);
    expect(controller.getSnapshot()).toMatchObject({loaded: true, failed: false, bot: undefined});
    expect(snapshots.length).toBeGreaterThan(1);
    unsubscribe();
    controller.dispose();
  });
});
