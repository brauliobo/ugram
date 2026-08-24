import type {InputFile, User} from '@layer';
import type {AvatarEditPayload} from '@components/avatarEdit';
import '@helpers/peerIdPolyfill';
import {
  createEditBotController,
  isEditBotDirty,
  loadEditBotData,
  type EditBotData,
  type EditBotManagers
} from '@components/vueTabs/editBotModel';

function makeData(): EditBotData {
  return {
    botId: 10,
    peerId: (10 as UserId).toPeerId(false),
    bioMaxLength: 128,
    user: {
      _: 'user',
      id: 10,
      first_name: 'Test Bot',
      pFlags: {bot: true},
      username: 'testbot'
    } as User.user,
    botInfo: {
      _: 'bots.botInfo',
      name: 'Test Bot',
      about: 'About',
      description: 'Description'
    },
    joinedCommunities: []
  };
}

function makeManagers(overrides: Partial<EditBotManagers> = {}) {
  return {
    appUsersManager: {
      getUser: vi.fn(),
      updateUsername: vi.fn().mockResolvedValue(undefined),
      ...overrides.appUsersManager
    },
    appProfileManager: {
      getBotInfo: vi.fn(),
      setBotInfo: vi.fn().mockResolvedValue(undefined),
      uploadProfilePhoto: vi.fn().mockResolvedValue(undefined),
      ...overrides.appProfileManager
    },
    appCommunitiesManager: {
      getJoinedCommunities: vi.fn().mockResolvedValue([]),
      ...overrides.appCommunitiesManager
    }
  } as unknown as EditBotManagers;
}

describe('editBotModel', () => {
  it('loads the bot through the domain managers and keeps the bio limit in the model data', async() => {
    const user = makeData().user;
    const botInfo = makeData().botInfo;
    const communities = [{_: 'community', id: 21, title: 'Community', pFlags: {}}];
    const managers = makeManagers({
      appUsersManager: {
        getUser: vi.fn().mockResolvedValue(user)
      } as unknown as EditBotManagers['appUsersManager'],
      appProfileManager: {
        getBotInfo: vi.fn().mockResolvedValue(botInfo)
      } as unknown as EditBotManagers['appProfileManager'],
      appCommunitiesManager: {
        getJoinedCommunities: vi.fn().mockResolvedValue(communities)
      } as unknown as EditBotManagers['appCommunitiesManager']
    });

    const data = await loadEditBotData({
      peerId: makeData().peerId,
      bioMaxLength: Promise.resolve(255)
    }, managers);

    expect(data).toMatchObject({
      botId: 10,
      bioMaxLength: 255,
      user,
      botInfo,
      joinedCommunities: communities
    });
    expect(managers.appUsersManager.getUser).toHaveBeenCalledWith(10);
    expect(managers.appProfileManager.getBotInfo).toHaveBeenCalledWith(10);
    expect(managers.appCommunitiesManager.getJoinedCommunities).toHaveBeenCalledOnce();
  });

  it('marks profile, username, and avatar changes as saveable independently', () => {
    const data = makeData();
    const original = {firstName: 'Test Bot', about: 'About'};

    expect(isEditBotDirty(original, data, false, false)).toBe(false);
    expect(isEditBotDirty({...original, firstName: 'Renamed Bot'}, data, false, false)).toBe(true);
    expect(isEditBotDirty(original, data, true, false)).toBe(true);
    expect(isEditBotDirty(original, data, false, true)).toBe(true);
  });

  it('saves bot profile, avatar, and username through managers before closing', async() => {
    const data = makeData();
    const managers = makeManagers();
    const close = vi.fn();
    const file = {_: 'inputFile', id: 1, parts: 1, name: 'avatar.jpg', md5_checksum: ''} as InputFile;
    const uploadAvatar = {
      file: vi.fn(async() => file),
      video: vi.fn(async() => undefined),
      videoStartTs: 1
    } as unknown as AvatarEditPayload;
    const controller = createEditBotController({data, managers, close});

    await expect(controller.save({
      draft: {firstName: 'Renamed Bot', about: 'New about'},
      username: 'renamedbot',
      usernameChanged: true,
      uploadAvatar
    })).resolves.toBe(true);

    expect(managers.appProfileManager.setBotInfo).toHaveBeenCalledWith(10, 'Renamed Bot', 'New about');
    expect(managers.appProfileManager.uploadProfilePhoto).toHaveBeenCalledWith({
      file,
      video: undefined,
      videoStartTs: 1,
      botId: 10
    });
    expect(managers.appUsersManager.updateUsername).toHaveBeenCalledWith('renamedbot');
    expect(close).toHaveBeenCalledOnce();
    expect(controller.isSaving()).toBe(false);
  });

  it('does not start a save after cleanup', async() => {
    const data = makeData();
    const managers = makeManagers();
    const controller = createEditBotController({data, managers, close: vi.fn()});

    controller.dispose();

    await expect(controller.save({
      draft: {firstName: 'Renamed Bot', about: 'About'},
      username: 'testbot',
      usernameChanged: false
    })).resolves.toBe(false);
    expect(managers.appProfileManager.setBotInfo).not.toHaveBeenCalled();
  });
});
