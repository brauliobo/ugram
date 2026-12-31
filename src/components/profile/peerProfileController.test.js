import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';
import {mountVueRegion, VueRegionMode} from '@/vue';

const state = vi.hoisted(() => {
  const listeners = new Map();
  const eventSource = {
    addEventListener(name, listener) {
      const entries = listeners.get(name) || [];
      entries.push(listener);
      listeners.set(name, entries);
    },
    removeEventListener(name, listener) {
      const entries = listeners.get(name) || [];
      listeners.set(name, entries.filter((entry) => entry !== listener));
    },
    emit(name, value) {
      (listeners.get(name) || []).slice().forEach((listener) => listener(value));
    },
    listenerCount() {
      return [...listeners.values()].reduce((count, entries) => count + entries.length, 0);
    },
    managers: undefined,
    myId: {toString: () => 'u99'}
  };
  const peerId = {
    isUser: () => true,
    toString: () => 'u7',
    toUserId: () => 7
  };
  const peer = {
    _: 'user',
    first_name: 'Aline',
    id: 7,
    phone: '5511999990000',
    pFlags: {},
    status: {_: 'userStatusOnline'},
    username: 'aline'
  };
  const fullPeer = {
    _: 'userFull',
    about: 'Profile bio',
    birthday: {day: 12, month: 2, year: 1986},
    common_chats_count: 2,
    pFlags: {phone_calls_available: true},
    stargifts_count: 1
  };
  const managers = {
    appGiftsManager: {getPinnedGifts: vi.fn(async() => [{id: 41, saved: {pFlags: {pinned_to_top: true}}}])},
    appMessagesManager: {togglePeerMute: vi.fn()},
    appNotificationsManager: {isPeerLocalMuted: vi.fn(async() => false)},
    appPeersManager: {isContact: vi.fn(async() => false)},
    appProfileManager: {getProfileByPeerId: vi.fn(async() => fullPeer)},
    appStoriesManager: {getPeerStories: vi.fn(async() => ({max_read_id: 0, stories: [{id: 3, media: {}}]}))},
    appUsersManager: {addContact: vi.fn(), toggleBlock: vi.fn()}
  };
  eventSource.managers = managers;
  return {eventSource, fullPeer, managers, peer, peerId};
});

vi.mock('@backend', () => ({
  default: {
    bots: {},
    chats: {},
    privacy: {getContentSettings: vi.fn(async() => ({pFlags: {}}))},
    payments: state.managers.appGiftsManager,
    messages: state.managers.appMessagesManager,
    account: state.managers.appNotificationsManager,
    peers: state.managers.appPeersManager,
    profile: state.managers.appProfileManager,
    stories: state.managers.appStoriesManager,
    users: state.managers.appUsersManager
  }
}));

const mockOpenEditPeerModal = vi.hoisted(() => vi.fn());
const mockSetInnerPeer = vi.hoisted(() => vi.fn());

vi.mock('@lib/rootScope', () => ({default: state.eventSource}));
vi.mock('@lib/apiManagerProxy', () => ({default: {getPeer: () => state.peer}}));
vi.mock('@lib/appImManager', () => ({default: {setInnerPeer: mockSetInnerPeer}}));
vi.mock('./editPeerModalMount', () => ({openEditPeerModal: mockOpenEditPeerModal}));
vi.mock('@stores/peers', () => ({
  getPeer: () => state.peer,
  getPeerAccessor: () => Object.assign(() => state.peer, {subscribe: () => () => {}})
}));
vi.mock('@stores/fullPeers', () => ({
  getCachedFullPeer: () => state.fullPeer,
  getFullPeerAccessor: () => Object.assign(() => state.fullPeer, {subscribe: () => () => {}})
}));
vi.mock('@stores/communities', () => ({communitiesStore: {getCommunityFulls: () => ({})}}));
vi.mock('@components/popups/myQrCode', () => ({default: vi.fn()}));
vi.mock('@helpers/clipboard', () => ({copyTextToClipboard: vi.fn()}));

import PeerProfile from './PeerProfile.vue';
import {createPeerProfileController} from './peerProfileController';
import {
  buildChatManagementSummary,
  buildProfileHeaderActions,
  buildSharedMediaCounterRows,
  formatProfilePeerDisplayId,
  getProfileBusinessWorkHours,
  getProfilePeerIdPresentation,
  getProfileStatus,
  filterProfileAboutEntities,
  getProfileAboutEntityPolicy,
  getProfileAboutLabelKey,
  getTelegramDcLocation
} from './profilePresentation';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createHost() {
  const classes = new Set();
  return {
    classList: {
      add: (name) => classes.add(name),
      contains: (name) => classes.has(name),
      remove: (name) => classes.delete(name)
    },
    hasClass(name) {
      return classes.has(name);
    }
  };
}

describe('peer profile controller', () => {
  const activeHosts = [];

  function createDomHost() {
    const host = document.createElement('div');
    document.body.append(host);
    activeHosts.push(host);
    return host;
  }

  function createFakeAvatarController() {
    const snap = {
      color: 'blue',
      error: undefined,
      forum: false,
      hasPhoto: false,
      icon: undefined,
      imageError: false,
      imageUrl: undefined,
      initials: 'AL',
      label: 'Aline',
      loading: false,
      monoforum: false,
      peerId: state.peerId,
      size: 136,
      subscribed: false,
      videoError: undefined,
      videoStartTs: 0,
      videoUrl: undefined
    };
    return {
      dispose() {},
      getSnapshot: () => snap,
      imageFailed() {},
      refresh: async() => undefined,
      subscribe(listener) {
        listener(snap);
        return () => {};
      },
      update: async() => undefined,
      videoFailed() {}
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    while(activeHosts.length) {
      activeHosts.pop().remove();
    }
  });

  it('loads profile details, pinned gifts, stories, and actions through neutral managers', async() => {
    const host = createHost();
    const actions = {call: vi.fn(), message: vi.fn(), openSavedMusic: vi.fn()};
    const pinnedGifts = vi.fn();
    const controller = createPeerProfileController({
      actions,
      onPinnedGiftsChange: pinnedGifts,
      peerId: state.peerId,
      setCollapsedOn: host
    }, {
      eventSource: state.eventSource,
      fullPeerAccessor: Object.assign(() => state.fullPeer, {subscribe: () => () => {}}),
      managers: state.managers,
      myId: state.eventSource.myId,
      peerAccessor: Object.assign(() => state.peer, {subscribe: () => () => {}})
    });
    await controller.refresh();
    const snapshot = controller.getSnapshot();

    expect(snapshot.name).toBe('Aline');
    expect(snapshot.username).toBe('@aline');
    expect(snapshot.phone).toContain('+');
    expect(snapshot.about).toBe('Profile bio');
    expect(snapshot.pinnedGifts).toHaveLength(1);
    expect(snapshot.stories).toHaveLength(1);
    expect(snapshot.commonGroupsCount).toBe(2);
    expect(snapshot.capabilities).toMatchObject({call: true, message: true});
    expect(host.hasClass('profile-container')).toBe(true);
    expect(pinnedGifts).toHaveBeenCalledWith(expect.any(Array));

    await controller.runAction('message');
    await controller.runAction('call');
    await controller.runAction('openSavedMusic');
    await controller.runAction('addContact');
    expect(actions.message).toHaveBeenCalledOnce();
    expect(actions.call).toHaveBeenCalledOnce();
    expect(actions.openSavedMusic).toHaveBeenCalledOnce();
    expect(state.managers.appUsersManager.addContact).toHaveBeenCalledWith(7, 'Aline', '', state.peer.phone, false);
    controller.dispose();
  });

  it('makes repeated disposal and stale refreshes harmless', async() => {
    const host = createHost();
    const initialListenerCount = state.eventSource.listenerCount();
    let resolveProfile;
    const managers = ((__m) => { mockBackend({profile: {...__m.appProfileManager}}); return __m; })({
      ...state.managers,
      appProfileManager: {getProfileByPeerId: vi.fn(() => new Promise((resolve) => resolveProfile = resolve))}
    });
    const controller = createPeerProfileController({peerId: state.peerId, setCollapsedOn: host}, {
      eventSource: state.eventSource,
      fullPeerAccessor: Object.assign(() => undefined, {subscribe: () => () => {}}),
      managers,
      myId: state.eventSource.myId,
      peerAccessor: Object.assign(() => state.peer, {subscribe: () => () => {}})
    });
    const values = [];
    const unsubscribe = controller.subscribe((snapshot) => values.push(snapshot));
    const refresh = controller.refresh();
    controller.dispose();
    controller.dispose();
    resolveProfile?.(state.fullPeer);
    await refresh;

    expect(values.at(-1)?.loading).toBe(true);
    expect(host.hasClass('profile-container')).toBe(false);
    expect(state.eventSource.listenerCount()).toBe(initialListenerCount);
    unsubscribe();
  });

  it('loads recommended bots lazily for bot profiles', async() => {
    const botPeer = {...state.peer, pFlags: {bot: true}};
    const recommended = [{_: 'user', first_name: 'Helper', id: 31, pFlags: {bot: true}, username: 'helper'}];
    const managers = ((__m) => { mockBackend({bots: {...__m.appBotsManager}}); return __m; })({
      ...state.managers,
      appBotsManager: {getBotRecommendations: vi.fn(async() => ({count: 1, users: recommended}))}
    });
    const controller = createPeerProfileController({peerId: state.peerId}, {
      eventSource: state.eventSource,
      fullPeer: {...state.fullPeer, stargifts_count: 0},
      fullPeerAccessor: Object.assign(() => ({...state.fullPeer, stargifts_count: 0}), {subscribe: () => () => {}}),
      managers,
      myId: state.eventSource.myId,
      peer: botPeer,
      peerAccessor: Object.assign(() => botPeer, {subscribe: () => () => {}})
    });
    await controller.refresh();

    expect(managers.appBotsManager.getBotRecommendations).toHaveBeenCalledWith(state.peerId);
    expect(controller.getSnapshot().recommendedBots).toEqual(recommended);
    expect(controller.getSnapshot().recommendedBotsCount).toBe(1);
    controller.dispose();
  });

  it('populates shared media counter rows via getSearchCounters and setSharedMediaCounters', async() => {
    const managers = ((__m) => { mockBackend({messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
      ...state.managers,
      appMessagesManager: {
        ...state.managers.appMessagesManager,
        getSearchCounters: vi.fn(async() => [
          {filter: {_: 'inputMessagesFilterPhotos'}, count: 14},
          {filter: {_: 'inputMessagesFilterVideo'}, count: 3},
          {filter: {_: 'inputMessagesFilterDocument'}, count: 0},
          {filter: {_: 'inputMessagesFilterUrl'}, count: 5},
          {filter: {_: 'inputMessagesFilterGif'}, count: 2}
        ])
      }
    });
    const controller = createPeerProfileController({peerId: state.peerId}, {
      eventSource: state.eventSource,
      fullPeerAccessor: Object.assign(() => state.fullPeer, {subscribe: () => () => {}}),
      managers,
      myId: state.eventSource.myId,
      peerAccessor: Object.assign(() => state.peer, {subscribe: () => () => {}}),
      peer: state.peer,
      fullPeer: state.fullPeer
    });
    await controller.refresh();

    expect(controller.getSnapshot().sharedMediaRows.map((r) => [r.id, r.count, r.mediaFilter])).toEqual([
      ['photos', 14, 'inputMessagesFilterPhotos'],
      ['videos', 3, 'inputMessagesFilterVideo'],
      ['links', 5, undefined],
      ['gifs', 2, 'inputMessagesFilterGif']
    ]);

    controller.setSharedMediaCounters({files: 7, voice: 4});
    expect(controller.getSnapshot().sharedMediaRows.map((r) => r.id)).toEqual([
      'photos',
      'videos',
      'files',
      'links',
      'voice',
      'gifs'
    ]);
    controller.dispose();
  });

  it('formats channel/group subtitles, management summary, peer display IDs, and DC resolution accurately', () => {
    const channel = {
      _: 'channel',
      id: 2348018607,
      title: 'Ugram News',
      pFlags: {broadcast: true, creator: true},
      participants_count: 1200,
      photo: {_: 'chatPhotoEmpty'}
    };
    const channelFull = {
      _: 'channelFull',
      participants_count: 1520,
      admins_count: 4,
      chat_photo: {_: 'photo', dc_id: 1}
    };
    const group = {
      _: 'chat',
      id: 98765,
      title: 'Core Team',
      pFlags: {},
      participants_count: 12
    };
    const groupFull = {
      _: 'chatFull',
      participants_count: 12,
      online_count: 5
    };

    expect(getProfileStatus(channel, channelFull)).toContain('subscribers');
    expect(getProfileStatus(group, groupFull)).toContain('12 members');
    expect(getProfileStatus(group, groupFull)).toContain('5 online');

    const management = buildChatManagementSummary(channel, channelFull);
    expect(management).toMatchObject({
      isBroadcast: true,
      participantsCount: 1520,
      adminsCount: 4,
      canInviteUsers: true,
      canViewAdmins: true,
      canLeave: true,
      leaveLangKey: 'LeaveChannelMenu'
    });

    expect(formatProfilePeerDisplayId('2348018607', channel)).toBe('-1002348018607');
    expect(formatProfilePeerDisplayId('98765', group)).toBe('-98765');
    expect(formatProfilePeerDisplayId('7', state.peer)).toBe('7');

    const presentation = getProfilePeerIdPresentation(-2348018607, channel, channelFull, {showPeerIds: true});
    expect(presentation).toEqual({
      id: '2348018607',
      displayId: '-1002348018607',
      dcId: 1,
      dcLocation: 'Miami, FL'
    });
    expect(getTelegramDcLocation(2)).toBe('Amsterdam');
    expect(getTelegramDcLocation(5)).toBe('Singapore');
    expect(getTelegramDcLocation(99)).toBe('');

    const fallbackUser = {_: 'user', id: 10, photo: {_: 'userProfilePhoto', dc_id: 2, pFlags: {personal: true}}};
    const fallbackFull = {fallback_photo: {_: 'photo', dc_id: 5}};
    expect(getProfilePeerIdPresentation(10, fallbackUser, fallbackFull, {showPeerIds: true})).toEqual({
      id: '10',
      displayId: '10',
      dcId: 5,
      dcLocation: 'Singapore'
    });

    expect(buildSharedMediaCounterRows({photos: 0, videos: 2, music: 1}).map((r) => r.id)).toEqual(['videos', 'music']);
  });

  it('builds tdesktop-parity contextual header actions for broadcast channels, groups, users, and bots', () => {
    const broadcastAdmin = buildProfileHeaderActions({
      peer: {_: 'channel', id: 100, pFlags: {broadcast: true, creator: true}},
      fullPeer: {_: 'channelFull', linked_chat_id: 200},
      chatManagement: {isBroadcast: true, canManage: true},
      capabilities: {discuss: true, manage: true, qr: true, report: true},
      link: 't.me/news',
      moreItems: [{action: 'qr', icon: 'qr', label: 'QRCode.Title'}],
      muted: false
    });
    expect(broadcastAdmin.map((item) => item.id)).toEqual(['mute', 'discuss', 'manage', 'more']);
    expect(broadcastAdmin.some((item) => item.id === 'call')).toBe(false);

    const broadcastViewer = buildProfileHeaderActions({
      peer: {_: 'channel', id: 101, pFlags: {broadcast: true}},
      fullPeer: {_: 'channelFull'},
      chatManagement: {isBroadcast: true, canManage: false},
      capabilities: {discuss: false, manage: false, qr: true, report: true},
      link: 't.me/news',
      moreItems: [{action: 'report', icon: 'flag', label: 'ReportChat'}],
      muted: true
    });
    expect(broadcastViewer.map((item) => item.id)).toEqual(['mute', 'share', 'report', 'more']);
    expect(broadcastViewer[0].icon).toBe('unmute');

    const groupAdmin = buildProfileHeaderActions({
      peer: {_: 'channel', id: 102, pFlags: {megagroup: true, creator: true}},
      fullPeer: {_: 'channelFull'},
      chatManagement: {isBroadcast: false, canManage: true},
      capabilities: {manage: true, message: true, qr: true},
      moreItems: [{action: 'qr', icon: 'qr', label: 'QRCode.Title'}],
      muted: false
    });
    expect(groupAdmin.map((item) => item.id)).toEqual(['mute', 'manage', 'message', 'more']);
    expect(groupAdmin.some((item) => item.id === 'call')).toBe(false);

    const groupMember = buildProfileHeaderActions({
      peer: {_: 'chat', id: 103, pFlags: {}},
      fullPeer: {_: 'chatFull'},
      chatManagement: {isBroadcast: false, canManage: false},
      capabilities: {manage: false, message: true, qr: true},
      link: 't.me/team',
      moreItems: [{action: 'qr', icon: 'qr', label: 'QRCode.Title'}],
      muted: false
    });
    expect(groupMember.map((item) => item.id)).toEqual(['mute', 'share', 'message', 'more']);

    const callableUser = buildProfileHeaderActions({
      peer: state.peer,
      fullPeer: state.fullPeer,
      capabilities: {call: true, message: true, qr: true},
      moreItems: [{action: 'qr', icon: 'qr', label: 'QRCode.Title'}],
      muted: false
    });
    expect(callableUser.map((item) => item.id)).toEqual(['message', 'mute', 'call', 'more']);

    const bot = buildProfileHeaderActions({
      peer: {...state.peer, pFlags: {bot: true}},
      fullPeer: {_: 'userFull', pFlags: {}},
      capabilities: {call: false, message: true, qr: true},
      link: 't.me/helperbot',
      moreItems: [{action: 'qr', icon: 'qr', label: 'QRCode.Title'}],
      muted: false
    });
    expect(bot.map((item) => item.id)).toEqual(['message', 'mute', 'share', 'more']);
  });

  it('computes business working hours and wires default manage and openDiscussion actions', async() => {
    const mondayTenAmUtc = new Date('2026-01-05T10:00:00.000Z');
    const hours = getProfileBusinessWorkHours({
      timezone_id: 'UTC',
      weekly_open: [
        {start_minute: 9 * 60, end_minute: 17 * 60},
        {start_minute: 1440 + 9 * 60, end_minute: 1440 + 17 * 60}
      ]
    }, mondayTenAmUtc);
    expect(hours).toMatchObject({
      isOpenNow: true,
      summary: '2/7 days',
      timezoneId: 'UTC'
    });
    expect(hours.days).toHaveLength(7);
    expect(hours.days[0]).toMatchObject({enabled: true, isToday: true, hours: '09:00 – 17:00'});
    expect(getProfileBusinessWorkHours(undefined)).toBeUndefined();

    const channelPeerId = {
      isAnyChat: () => true,
      isUser: () => false,
      toChatId: () => 555,
      toString: () => '-555'
    };
    const channelPeer = {
      _: 'channel',
      id: 555,
      title: 'Broadcast News',
      pFlags: {broadcast: true, creator: true, verified: true}
    };
    const channelFull = {
      _: 'channelFull',
      linked_chat_id: {toPeerId: () => -777},
      participants_count: 42
    };
    const controller = createPeerProfileController({peerId: channelPeerId}, {
      eventSource: state.eventSource,
      fullPeer: channelFull,
      fullPeerAccessor: Object.assign(() => channelFull, {subscribe: () => () => {}}),
      managers: state.managers,
      myId: state.eventSource.myId,
      peer: channelPeer,
      peerAccessor: Object.assign(() => channelPeer, {subscribe: () => () => {}})
    });
    await controller.refresh();
    expect(controller.getSnapshot().headerActions.map((item) => item.id)).toEqual([
      'mute',
      'discuss',
      'manage',
      'more'
    ]);

    await controller.runAction('manage');
    expect(mockOpenEditPeerModal).toHaveBeenCalledWith({chatId: 555});

    await controller.runAction('openDiscussion');
    expect(mockSetInnerPeer).toHaveBeenCalledWith({peerId: -777});

    controller.runAction('toggleMute', true);
    expect(controller.getSnapshot().muted).toBe(true);
    expect(controller.getSnapshot().headerActions[0].icon).toBe('unmute');
    controller.dispose();
  });

  it('mounts PeerProfile with ProfileBadges, contextual channel header actions, and expandable business hours', async() => {
    const businessUser = {
      ...state.peer,
      pFlags: {verified: true, premium: true}
    };
    const businessFull = {
      ...state.fullPeer,
      business_work_hours: {
        timezone_id: 'UTC',
        weekly_open: [{start_minute: 0, end_minute: 1439}]
      }
    };
    const controller = createPeerProfileController({
      actions: {call: vi.fn(), message: vi.fn()},
      peerId: state.peerId
    }, {
      eventSource: state.eventSource,
      fullPeer: businessFull,
      fullPeerAccessor: Object.assign(() => businessFull, {subscribe: () => () => {}}),
      managers: state.managers,
      myId: state.eventSource.myId,
      peer: businessUser,
      peerAccessor: Object.assign(() => businessUser, {subscribe: () => () => {}})
    });

    const host = createDomHost();
    const mount = mountVueRegion({
      component: PeerProfile,
      mode: VueRegionMode.PURE_VAPOR,
      target: host,
      props: {
        avatarControllerFactory: createFakeAvatarController,
        controller,
        middleware: () => true
      }
    });

    await controller.refresh();
    await nextTick();

    expect(host.querySelector('[data-testid="profile-badges"]')).toBeTruthy();
    expect(host.querySelector('[data-badge="verified"]')).toBeTruthy();
    expect(host.querySelector('[data-badge="premium"]')).toBeTruthy();
    expect(host.querySelector('[data-profile-action="message"]')).toBeTruthy();
    expect(host.querySelector('[data-profile-action="mute"]')).toBeTruthy();
    expect(host.querySelector('[data-profile-action="call"]')).toBeTruthy();
    expect(host.querySelector('[data-profile-action="more"]')).toBeTruthy();

    const hoursToggle = host.querySelector('[data-testid="peer-profile-business-hours-toggle"]');
    expect(hoursToggle).toBeTruthy();
    expect(host.querySelector('[data-testid="peer-profile-business-hours-list"]')).toBeNull();
    hoursToggle.click();
    await nextTick();
    expect(host.querySelectorAll('[data-testid="peer-profile-business-hours-list"] li')).toHaveLength(7);

    mount.unmount();
  });

  it('formats channel and user About text with tdesktop entity rules, preserved linebreaks, and clickable links', async() => {
    expect(getProfileAboutLabelKey({_: 'channel', pFlags: {broadcast: true}})).toBe('DescriptionPlaceholder');
    expect(getProfileAboutLabelKey({_: 'user', pFlags: {}})).toBe('UserBio');

    expect(getProfileAboutEntityPolicy({_: 'channel', pFlags: {broadcast: true}})).toMatchObject({
      allowHashtags: true,
      allowBotCommands: false,
      stripExternalLinks: false,
      whitelistedDomains: undefined
    });
    expect(getProfileAboutEntityPolicy({_: 'channel', pFlags: {megagroup: true}})).toMatchObject({
      allowHashtags: true,
      stripExternalLinks: true
    });
    expect(getProfileAboutEntityPolicy({_: 'user', pFlags: {bot: true}})).toMatchObject({
      allowHashtags: true,
      allowBotCommands: true,
      stripExternalLinks: false
    });
    expect(getProfileAboutEntityPolicy({_: 'user', pFlags: {}})).toMatchObject({
      allowHashtags: false,
      allowBotCommands: false,
      stripExternalLinks: true
    });

    const filteredUserEntities = filterProfileAboutEntities([
      {_: 'messageEntityHashtag', offset: 0, length: 4},
      {_: 'messageEntityBotCommand', offset: 5, length: 6},
      {_: 'messageEntityUrl', offset: 12, length: 10}
    ], {_: 'user', pFlags: {}});
    expect(filteredUserEntities).toEqual([{_: 'messageEntityUrl', offset: 12, length: 10}]);

    const aboutText = 'Grupos:\nt.me/CDSNOBRASIL\nt.me/MedicinaIntegrativa\n\nt.me/ScientiaDeiDietaGAPS';
    const copyAction = vi.fn();
    const channelPeer = {
      _: 'channel',
      id: 2348018607,
      title: 'Indústria da Saúde',
      pFlags: {broadcast: true}
    };
    const channelFull = {
      _: 'channelFull',
      about: aboutText
    };
    const controller = createPeerProfileController({
      actions: {copy: copyAction},
      peerId: -2348018607
    }, {
      eventSource: state.eventSource,
      fullPeer: channelFull,
      fullPeerAccessor: Object.assign(() => channelFull, {subscribe: () => () => {}}),
      managers: state.managers,
      myId: state.eventSource.myId,
      peer: channelPeer,
      peerAccessor: Object.assign(() => channelPeer, {subscribe: () => () => {}})
    });

    const host = createDomHost();
    const mount = mountVueRegion({
      component: PeerProfile,
      mode: VueRegionMode.PURE_VAPOR,
      target: host,
      props: {
        avatarControllerFactory: createFakeAvatarController,
        controller,
        middleware: () => true
      }
    });

    await controller.refresh();
    await nextTick();

    const aboutRow = host.querySelector('[data-testid="peer-profile-about"]');
    expect(aboutRow).toBeTruthy();
    const aboutContent = aboutRow.querySelector('.profile-about-text');
    expect(aboutContent).toBeTruthy();
    expect(aboutContent.textContent).toBe(aboutText);

    const links = Array.from(aboutContent.querySelectorAll('a.anchor-url'));
    expect(links.map((a) => a.textContent)).toEqual([
      't.me/CDSNOBRASIL',
      't.me/MedicinaIntegrativa',
      't.me/ScientiaDeiDietaGAPS'
    ]);

    links[0].dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true}));
    expect(copyAction).not.toHaveBeenCalled();

    aboutRow.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    expect(copyAction).toHaveBeenCalledWith(aboutText, expect.any(Object));

    mount.unmount();
  });

  it('filters rootScope events by peerId and avoids pulsing loading on background refreshes', async() => {
    const managers = ((__m) => { mockBackend({account: {...__m.appNotificationsManager}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, profile: {...__m.appProfileManager}}); return __m; })({
      ...state.managers,
      appNotificationsManager: {isPeerLocalMuted: vi.fn(async() => false)},
      appPeersManager: {isContact: vi.fn(async() => false)},
      appProfileManager: {getProfileByPeerId: vi.fn(async() => state.fullPeer)}
    });
    const controller = createPeerProfileController({peerId: state.peerId}, {
      eventSource: state.eventSource,
      fullPeer: state.fullPeer,
      fullPeerAccessor: Object.assign(() => state.fullPeer, {subscribe: () => () => {}}),
      managers,
      myId: state.eventSource.myId,
      peer: state.peer,
      peerAccessor: Object.assign(() => state.peer, {subscribe: () => () => {}})
    });
    await controller.refresh();
    managers.appNotificationsManager.isPeerLocalMuted.mockClear();

    const loadingStates = [];
    const unsubscribe = controller.subscribe((snap) => loadingStates.push(snap.loading));

    // Unrelated events must not trigger refresh
    state.eventSource.emit('user_update', 999);
    state.eventSource.emit('contacts_update', 999);
    state.eventSource.emit('chat_update', 7);
    state.eventSource.emit('peer_full_update', 999);
    state.eventSource.emit('avatar_update', {peerId: 999});
    state.eventSource.emit('peer_stories', {peerId: 999});
    state.eventSource.emit('stories_read', {peerId: 999});
    state.eventSource.emit('dialog_notify_settings', {peerId: 999});
    state.eventSource.emit('privacy_update', {rules: [{users: [999]}]});
    await Promise.resolve();
    await Promise.resolve();
    expect(managers.appNotificationsManager.isPeerLocalMuted).not.toHaveBeenCalled();

    // Matching event refreshes without setting loading: true
    state.eventSource.emit('user_update', 7);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(managers.appNotificationsManager.isPeerLocalMuted).toHaveBeenCalledTimes(1);
    expect(loadingStates).not.toContain(true);

    unsubscribe();
    controller.dispose();
  });

  it('does not trigger a duplicate controller.refresh() when PeerProfile mounts', async() => {
    const refreshSpy = vi.fn(async() => undefined);
    const snap = {
      about: '',
      capabilities: {},
      headerActions: [],
      isDeleted: false,
      isMe: false,
      loading: false,
      moreItems: [],
      name: 'Aline',
      peer: state.peer,
      peerId: state.peerId,
      pinnedGifts: [],
      recommendedBots: [],
      sharedMediaRows: [],
      status: '',
      stories: [],
      unavailable: false,
      usernames: []
    };
    const fakeController = {
      dispose: vi.fn(),
      getSnapshot: () => snap,
      refresh: refreshSpy,
      runAction: vi.fn(),
      subscribe: () => () => {}
    };

    const host = createDomHost();
    const mount = mountVueRegion({
      component: PeerProfile,
      mode: VueRegionMode.PURE_VAPOR,
      target: host,
      props: {
        avatarControllerFactory: createFakeAvatarController,
        controller: fakeController,
        middleware: () => true
      }
    });
    await nextTick();

    expect(refreshSpy).not.toHaveBeenCalled();
    mount.unmount();
  });
});
