import '@helpers/peerIdPolyfill';
import {
  createEditBotCommunityController,
  createEditBotController,
  createEditBotUsernameController,
  createEditBotUsernamesController,
  isEditBotDirty,
  loadEditBotData
} from '@components/vueTabs/editBotModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

function makeData() {
  return {
    botId: 10,
    peerId: 10..toPeerId(false),
    bioMaxLength: 128,
    user: {
      _: 'user',
      id: 10,
      first_name: 'Test Bot',
      linked_community_id: 20,
      pFlags: {bot: true, bot_can_edit: true},
      username: 'testbot'
    },
    botInfo: {_: 'bots.botInfo', name: 'Test Bot', about: 'About', description: 'Description'},
    joinedCommunities: [{_: 'community', id: 20, title: 'Community', pFlags: {}}]
  };
}

function makeManagers(overrides = {}) {
  return ((__m) => { mockBackend({users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {}), ...__m.appUsernamesManager}, profile: {...__m.appProfileManager}, communities: {...__m.appCommunitiesManager}}); return __m; })({
    appUsersManager: {
      getUser: vi.fn(),
      checkUsername: vi.fn().mockResolvedValue(true),
      updateUsername: vi.fn().mockResolvedValue(undefined),
      ...overrides.appUsersManager
    },
    appProfileManager: {
      getBotInfo: vi.fn(),
      getChatFull: vi.fn().mockResolvedValue({_: 'communityFull'}),
      setBotInfo: vi.fn().mockResolvedValue(undefined),
      uploadProfilePhoto: vi.fn().mockResolvedValue(undefined),
      ...overrides.appProfileManager
    },
    appCommunitiesManager: {
      getJoinedCommunities: vi.fn().mockResolvedValue([]),
      togglePeerLink: vi.fn().mockResolvedValue(undefined),
      ...overrides.appCommunitiesManager
    },
    appUsernamesManager: {
      toggleUsername: vi.fn().mockResolvedValue(undefined),
      reorderUsernames: vi.fn().mockResolvedValue(undefined),
      ...overrides.appUsernamesManager
    }
  });
}

describe('editBotModel', () => {
  it('loads bot identity and community data only through owning managers', async() => {
    const source = makeData();
    const managers = makeManagers(((__m) => { mockBackend({users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}, profile: {...__m.appProfileManager}, communities: {...__m.appCommunitiesManager}}); return __m; })({
      appUsersManager: {getUser: vi.fn().mockResolvedValue(source.user)},
      appProfileManager: {getBotInfo: vi.fn().mockResolvedValue(source.botInfo)},
      appCommunitiesManager: {getJoinedCommunities: vi.fn().mockResolvedValue(source.joinedCommunities)}
    }));
    const data = await loadEditBotData({peerId: source.peerId, bioMaxLength: Promise.resolve(255)}, managers);
    expect(data).toMatchObject({botId: 10, bioMaxLength: 255, user: source.user});
    expect(managers.appUsersManager.getUser).toHaveBeenCalledWith(10);
    expect(managers.appProfileManager.getBotInfo).toHaveBeenCalledWith(10);
  });

  it('tracks profile, username, and avatar dirtiness independently', () => {
    const data = makeData();
    const original = {firstName: 'Test Bot', about: 'About'};
    expect(isEditBotDirty(original, data, false, false)).toBe(false);
    expect(isEditBotDirty({...original, firstName: 'Renamed Bot'}, data, false, false)).toBe(true);
    expect(isEditBotDirty(original, data, true, false)).toBe(true);
    expect(isEditBotDirty(original, data, false, true)).toBe(true);
  });

  it('validates usernames asynchronously and ignores stale results after disposal', async() => {
    vi.useFakeTimers();
    const checkUsername = vi.fn().mockResolvedValue(true);
    const controller = createEditBotUsernameController({originalValue: 'testbot', checkUsername, debounceMs: 10});
    const snapshots = [];
    controller.subscribe((snapshot) => snapshots.push(snapshot));
    controller.setValue('renamedbot');
    expect(controller.getSnapshot()).toMatchObject({status: 'checking', canChange: false});
    await vi.advanceTimersByTimeAsync(10);
    expect(controller.getSnapshot()).toMatchObject({status: 'available', canChange: true});
    controller.setValue('bad name');
    expect(controller.getSnapshot()).toMatchObject({status: 'invalid', canChange: false});
    controller.dispose();
    controller.setValue('ignoredbot');
    expect(checkUsername).toHaveBeenCalledTimes(1);
    expect(snapshots.length).toBeGreaterThan(2);
    vi.useRealTimers();
  });

  it('saves bot identity, avatar media, and username before closing', async() => {
    const data = makeData();
    const managers = makeManagers();
    const close = vi.fn();
    const file = {_: 'inputFile', id: 1, parts: 1, name: 'avatar.jpg', md5_checksum: ''};
    const controller = createEditBotController({data, managers, close});
    await expect(controller.save({
      draft: {firstName: 'Renamed Bot', about: 'New about'},
      username: 'renamedbot',
      usernameChanged: true,
      uploadAvatar: {file: async() => file, video: async() => undefined, videoStartTs: 1}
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
  });

  it('routes secondary username toggle and reorder through appUsernamesManager', async() => {
    const managers = makeManagers();
    const controller = createEditBotUsernamesController({
      managers,
      peerId: makeData().peerId,
      confirm: vi.fn().mockResolvedValue(undefined),
      onError: vi.fn()
    });
    await expect(controller.toggle({username: 'secondbot', active: true})).resolves.toBe(true);
    await expect(controller.reorder([
      {username: 'testbot', active: true},
      {username: 'secondbot', active: false},
      {username: 'thirdbot', active: true}
    ])).resolves.toBe(true);
    expect(managers.appUsernamesManager.toggleUsername).toHaveBeenCalledWith({
      peerId: makeData().peerId,
      username: 'secondbot',
      active: false
    });
    expect(managers.appUsernamesManager.reorderUsernames).toHaveBeenCalledWith({
      peerId: makeData().peerId,
      order: ['testbot', 'thirdbot']
    });
  });

  it('loads a missing linked community and removes the bot after confirmation', async() => {
    const data = {...makeData(), joinedCommunities: []};
    const managers = makeManagers(((__m) => { mockBackend({communities: {...__m.appCommunitiesManager}}); return __m; })({
      appCommunitiesManager: {
        getJoinedCommunities: vi.fn().mockResolvedValue(makeData().joinedCommunities),
        togglePeerLink: vi.fn().mockResolvedValue(undefined)
      }
    }));
    const notify = vi.fn();
    const controller = createEditBotCommunityController({
      data,
      managers,
      confirm: vi.fn().mockResolvedValue(undefined),
      notify,
      onError: vi.fn()
    });
    await controller.load();
    expect(managers.appCommunitiesManager.getJoinedCommunities).toHaveBeenCalledWith(true);
    await expect(controller.remove()).resolves.toBe(true);
    expect(managers.appCommunitiesManager.togglePeerLink).toHaveBeenCalledWith({
      communityId: 20,
      peerId: data.peerId,
      action: 'deleted'
    });
    expect(controller.getSnapshot().linkedCommunityId).toBeUndefined();
    expect(notify).toHaveBeenCalledWith('Community.BotRemoved');
  });
});
