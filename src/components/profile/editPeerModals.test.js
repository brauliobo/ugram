import {readFileSync} from 'node:fs';
import {nextTick} from 'vue';
import {compileTemplate, parse} from '@vue/compiler-sfc';
import {afterEach, describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import {mountVueRegion, VueRegionMode} from '@/vue';
import I18n from '@lib/langPack';
import {canSaveEditChat, createEditChatController} from '@components/vueTabs/editChatModel';
import {createEditPeerModalController} from '@components/profile/editPeerModalController';
import {createEditContactModalController} from '@components/profile/editContactModalController';
import EditPeerModal from '@components/profile/EditPeerModal.vue';
import EditContactModal from '@components/profile/EditContactModal.vue';
import {mockBackend} from '@/tests/helpers/mockBackend';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

function expectPugCompiles(path, vapor = false) {
  const filename = new URL(path, import.meta.url).pathname;
  const {descriptor, errors} = parse(read(path), {filename});
  expect(errors).toEqual([]);
  const template = descriptor.template;
  expect(template.lang).toBe('pug');
  const compiled = compileTemplate({
    filename,
    id: filename,
    preprocessLang: template.lang,
    source: template.content,
    compilerOptions: vapor ? {mode: 'module', vapor: true} : undefined
  });
  expect(compiled.errors).toEqual([]);
}

function createFakeAvatarController() {
  const snapshot = {
    color: 'blue',
    error: undefined,
    forum: false,
    hasPhoto: false,
    icon: undefined,
    imageError: false,
    imageUrl: undefined,
    initials: 'TC',
    label: 'Test Chat',
    loading: false,
    monoforum: false,
    peerId: -77,
    size: 72,
    subscribed: false,
    videoError: undefined,
    videoStartTs: 0,
    videoUrl: undefined
  };
  return {
    dispose() {},
    getSnapshot: () => snapshot,
    imageFailed() {},
    refresh: async() => undefined,
    subscribe: (listener) => {
      listener(snapshot);
      return () => {};
    },
    update: async() => undefined,
    videoFailed() {}
  };
}

function createEventBus() {
  const map = new Map();
  return {
    addEventListener(name, fn) {
      if(!map.has(name)) {
        map.set(name, new Set());
      }
      map.get(name).add(fn);
    },
    removeEventListener(name, fn) {
      map.get(name)?.delete(fn);
    },
    emit(name, payload) {
      map.get(name)?.forEach((fn) => fn(payload));
    }
  };
}

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
}

const activeHosts = [];

function createHost() {
  const host = document.createElement('div');
  document.body.append(host);
  activeHosts.push(host);
  return host;
}

afterEach(() => {
  while(activeHosts.length) {
    activeHosts.pop().remove();
  }
  vi.restoreAllMocks();
});

describe('editChatModel tdesktop parity', () => {
  it('computes broadcast channel badges, counts, appearance, welcome, stats, boosts, affiliates, and community', async() => {
    const channel = {
      _: 'channel',
      id: 101,
      title: 'News Channel',
      username: 'newschannel',
      linked_monoforum_id: 202,
      linked_community_id: 808,
      level: 3,
      color: {_: 'peerColor', color: 4},
      profile_color: {_: 'peerColor', color: 2},
      emoji_status: {_: 'emojiStatus', document_id: '555'},
      photo: {_: 'chatPhoto', photo_id: '999'},
      pFlags: {broadcast: true, creator: true, signatures: true}
    };
    const discussionGroup = {
      _: 'channel',
      id: 303,
      title: 'News Comments',
      pFlags: {megagroup: true}
    };
    const monoforum = {
      _: 'channel',
      id: 202,
      title: 'Direct',
      send_paid_messages_stars: 50,
      pFlags: {monoforum: true}
    };
    const community = {
      _: 'community',
      id: 808,
      title: 'News Hub',
      pFlags: {}
    };
    const channelFull = {
      _: 'channelFull',
      id: 101,
      about: 'Official updates',
      linked_chat_id: 303,
      admins_count: 3,
      participants_count: 1200,
      kicked_count: 4,
      requests_pending: 2,
      welcome_message: {message: 'Welcome to News Channel!'},
      available_reactions: {_: 'chatReactionsAll'},
      pFlags: {can_set_location: true, can_view_stats: true}
    };

    const editPhoto = vi.fn(async() => undefined);
    const updateColor = vi.fn(async() => undefined);
    const controller = createEditChatController({
      payload: {chatId: 101},
      managers: ((__m) => { mockBackend({chats: {...__m.appChatsManager, ...__m.appChatInvitesManager}, profile: {...__m.appProfileManager}}); return __m; })({
        appChatsManager: {
          getChat: vi.fn(async(id) => {
            if(id === 303) return discussionGroup;
            if(id === 202) return monoforum;
            if(id === 808) return community;
            return channel;
          }),
          isBroadcast: vi.fn(async() => true),
          editPhoto,
          updateColor,
          editTitle: vi.fn(async() => undefined),
          editAbout: vi.fn(async() => undefined)
        },
        appProfileManager: {
          getChatFull: vi.fn(async() => channelFull)
        },
        appChatInvitesManager: {
          getExportedChatInvites: vi.fn(async() => ({count: 5, invites: []}))
        }
      })
    });

    await controller.load();
    const snap = controller.getSnapshot();
    expect(snap).toMatchObject({
      isBroadcast: true,
      isPublic: true,
      chatTypeLabel: 'Public',
      linkedChatId: 303,
      linkedChatTitle: 'News Comments',
      linkedCommunityId: 808,
      linkedCommunityTitle: 'News Hub',
      directMessagesState: {enabled: true, stars: 50, label: '★ 50'},
      reactionsLabel: 'All',
      welcomeMessagePreview: 'Welcome to News …',
      permissionsSummary: undefined,
      inviteLinksCount: 5,
      adminsCount: 3,
      membersCount: 1200,
      kickedCount: 4,
      requestsCount: 2,
      boostsLevel: 3,
      canEditPermissions: false,
      canViewOrEditDiscussion: true,
      canEditDirectMessages: true,
      canEditReactions: true,
      canEditWelcomeMessages: true,
      canViewRecentActions: true,
      canViewKicked: true,
      canViewAffiliates: true,
      canViewStats: true,
      canViewBoosts: true,
      canManageCommunity: true,
      canChangeLocation: false,
      showHistoryRow: false,
      hasEmojiStatus: true,
      channelColor: 4,
      profileColor: 2,
      hasPhoto: true
    });

    await controller.updateProfileColor(6);
    expect(updateColor).toHaveBeenCalledWith(101, {color: 6, forProfile: true});
    expect(controller.getSnapshot().profileColor).toBe(6);

    await controller.uploadPhoto({_: 'inputFile', id: 1});
    expect(editPhoto).toHaveBeenCalledWith(101, {_: 'inputFile', id: 1});
    await controller.deletePhoto();
    expect(editPhoto).toHaveBeenCalledWith(101);
    expect(controller.getSnapshot().hasPhoto).toBe(false);
    controller.dispose();
  });

  it('computes group permissions summary, reaction counts, stickers, history visibility gating, and deferred photo save', async() => {
    const group = {
      _: 'channel',
      id: 404,
      title: 'Dev Group',
      participants_count: 50,
      default_banned_rights: {
        _: 'chatBannedRights',
        pFlags: {send_polls: true, change_info: true}
      },
      pFlags: {megagroup: true, creator: true}
    };
    const groupFull = {
      _: 'channelFull',
      id: 404,
      about: 'Group bio',
      admins_count: 2,
      participants_count: 50,
      kicked_count: 1,
      available_reactions: {
        _: 'chatReactionsSome',
        reactions: [{_: 'reactionEmoji', emoticon: '👍'}, {_: 'reactionEmoji', emoticon: '🔥'}]
      },
      stickerset: {title: 'Dev Pack'},
      pFlags: {can_set_stickers: true}
    };

    const editPhoto = vi.fn(async() => undefined);
    const toggleForum = vi.fn(async() => undefined);
    const controller = createEditChatController({
      payload: {chatId: 404},
      managers: ((__m) => { mockBackend({chats: {...__m.appChatsManager}, profile: {...__m.appProfileManager}}); return __m; })({
        appChatsManager: {
          getChat: vi.fn(async() => group),
          isBroadcast: vi.fn(async() => false),
          editPhoto,
          toggleForum,
          editTitle: vi.fn(async() => undefined),
          editAbout: vi.fn(async() => undefined)
        },
        appProfileManager: {
          getChatFull: vi.fn(async() => groupFull)
        }
      })
    });

    await controller.load();
    const snap = controller.getSnapshot();
    expect(snap).toMatchObject({
      isBroadcast: false,
      chatTypeLabel: 'Private',
      reactionsLabel: '2',
      permissionsSummary: '11/13',
      canEditPermissions: true,
      canEditDirectMessages: false,
      canEditWelcomeMessages: true,
      canViewAffiliates: false,
      canViewStats: false,
      canViewBoosts: true,
      canManageCommunity: true,
      canEditStickers: true,
      stickersTitle: 'Dev Pack',
      canChangeLocation: false,
      showHistoryRow: true
    });

    // Enabling forum hides group chat history visibility matching tdesktop
    await controller.toggleTopics(true);
    expect(toggleForum).toHaveBeenCalledWith(404, true);
    expect(controller.getSnapshot().showHistoryRow).toBe(false);

    controller.setPendingPhoto({
      upload: async() => ({_: 'inputFile', id: 9}),
      previewUrl: 'data:image/jpeg;base64,AAA'
    });
    expect(canSaveEditChat(controller.getSnapshot())).toBe(true);
    expect(await controller.save()).toBe(true);
    expect(editPhoto).toHaveBeenCalledWith(404, {_: 'inputFile', id: 9});
    controller.dispose();
  });

  it('hides group chat history when group is public, has location, or has linked channel', async() => {
    const scenarios = [
      {chat: {username: 'publicgroup'}, full: {}},
      {chat: {}, full: {linked_chat_id: 99}},
      {chat: {}, full: {location: {_: 'channelLocation', geo_point: {_: 'geoPoint', lat: 1, long: 2}, address: 'NYC'}}},
      {chat: {pFlags: {megagroup: true, creator: true, forum: true}}, full: {}}
    ];

    for(const scenario of scenarios) {
      const chat = {
        _: 'channel',
        id: 505,
        title: 'Group',
        pFlags: {megagroup: true, creator: true},
        ...scenario.chat
      };
      const full = {_: 'channelFull', id: 505, about: '', pFlags: {}, ...scenario.full};
      const controller = createEditChatController({
        payload: {chatId: 505},
        managers: ((__m) => { mockBackend({chats: {...__m.appChatsManager}, profile: {...__m.appProfileManager}}); return __m; })({
          appChatsManager: {
            getChat: vi.fn(async() => chat),
            isBroadcast: vi.fn(async() => false)
          },
          appProfileManager: {getChatFull: vi.fn(async() => full)}
        })
      });
      await controller.load();
      expect(controller.getSnapshot().showHistoryRow).toBe(false);
      controller.dispose();
    }
  });
});

describe('extracted modal controllers', () => {
  it('orchestrates EditPeerModal rows, emoji insertion, photo cleanup, and all new sub-navigations', async() => {
    const channel = {
      _: 'channel',
      id: 88,
      title: 'Release',
      username: 'releasechannel',
      level: 2,
      pFlags: {broadcast: true, creator: true}
    };
    const channelFull = {
      _: 'channelFull',
      id: 88,
      about: 'Updates',
      admins_count: 2,
      participants_count: 500,
      guard_bot_id: 999,
      available_reactions: {_: 'chatReactionsAll'},
      pFlags: {can_view_stats: true}
    };
    const navigation = {
      openWelcomeMessage: vi.fn(),
      openStatistics: vi.fn(),
      openBoosts: vi.fn(),
      openAffiliates: vi.fn(),
      openAddToCommunity: vi.fn(),
      openEditCommunity: vi.fn()
    };
    const onClose = vi.fn();
    const notify = vi.fn();
    const revoke = vi.fn();

    const controller = createEditPeerModalController({
      chatId: 88,
      communitiesStore: null,
      managers: ((__m) => { mockBackend({chats: {...__m.appChatsManager}, profile: {...__m.appProfileManager}, users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}}); return __m; })({
        appChatsManager: {
          getChat: vi.fn(async() => channel),
          isBroadcast: vi.fn(async() => true),
          editTitle: vi.fn(async() => undefined),
          editAbout: vi.fn(async() => undefined),
          editPhoto: vi.fn(async() => undefined)
        },
        appProfileManager: {getChatFull: vi.fn(async() => channelFull)},
        appUsersManager: {
          getUser: vi.fn(async() => ({_: 'user', id: 999, username: 'welcome_guard_bot'}))
        }
      }),
      navigation,
      pickPhoto: ({onSelected}) => onSelected({
        upload: async() => ({_: 'inputFile', id: 1}),
        previewUrl: 'blob:test-preview',
        revoke
      }),
      notify,
      onClose
    });

    await controller.load();
    const snap = controller.getSnapshot();
    expect(snap.managementRows.map((row) => row.id)).toEqual(expect.arrayContaining([
      'reactions',
      'welcomeMessage',
      'administrators',
      'members',
      'removedUsers',
      'recentActions',
      'statistics',
      'boosts',
      'affiliates'
    ]));
    const welcomeRow = snap.managementRows.find((row) => row.id === 'welcomeMessage');
    expect(welcomeRow.value).toBe('@welcome_guard_bot');
    expect(snap.communityRow).toMatchObject({
      linked: false,
      label: I18n.format('Community.AddChannel', true),
      caption: I18n.format('Community.ChannelDescription', true)
    });

    // Title emoji insertion at cursor position
    controller.insertTitleEmoji('🚀', 7, 7);
    expect(controller.getSnapshot().title).toBe('Release🚀');

    // Photo preview cleanup on remove + dispose
    controller.pickPhoto();
    expect(controller.getSnapshot().pendingPhotoPreviewUrl).toBe('blob:test-preview');
    controller.removePhoto();
    expect(revoke).toHaveBeenCalledOnce();

    // Navigation dispatch
    controller.runRowAction('welcomeMessage');
    expect(navigation.openWelcomeMessage).toHaveBeenCalledWith(88, expect.objectContaining({isBroadcast: true}));
    controller.runRowAction('statistics');
    expect(navigation.openStatistics).toHaveBeenCalledWith(88);
    controller.runRowAction('boosts');
    expect(navigation.openBoosts).toHaveBeenCalledWith(88);
    controller.runRowAction('affiliates');
    expect(navigation.openAffiliates).toHaveBeenCalledWith(88);
    controller.runRowAction('community');
    expect(navigation.openAddToCommunity).toHaveBeenCalledWith(88);
    expect(onClose).toHaveBeenCalledTimes(5);

    // Escape closes modal
    const preventDefault = vi.fn();
    const stopPropagation = vi.fn();
    controller.handleKeydown({key: 'Escape', preventDefault, stopPropagation});
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(stopPropagation).toHaveBeenCalledOnce();

    controller.dispose();
  });

  it('orchestrates EditContactModal state, rootScope events, optimistic mute rollback, and save', async() => {
    const peerId = 55..toPeerId(false);
    const eventSource = createEventBus();
    const togglePeerMute = vi.fn(async() => {
      throw new Error('mute failed');
    });
    const notify = vi.fn();
    const onClose = vi.fn();
    let userFirstName = 'Bob';

    const controller = createEditContactModalController({
      peerId,
      eventSource,
      managers: {
        usersManager: {
          isContact: vi.fn(async() => true),
          getUser: vi.fn(async() => ({
            _: 'user',
            id: 55,
            first_name: userFirstName,
            last_name: 'Lee',
            phone: '15550001111',
            pFlags: {contact: true}
          })),
          addContact: vi.fn(async() => undefined),
          deleteContacts: vi.fn(async() => undefined)
        },
        privacyManager: {getPrivacy: vi.fn(async() => [])},
        profileManager: {
          getProfile: vi.fn(async() => ({_: 'userFull', id: 55, pFlags: {}})),
          refreshFullPeer: vi.fn(async() => undefined),
          updateUserNote: vi.fn(async() => undefined),
          uploadContactProfilePhoto: vi.fn(async() => undefined)
        },
        notificationsManager: {
          isPeerLocalMuted: vi.fn(async() => false),
          isMuted: vi.fn(async(settings) => !!settings.muted)
        },
        messagesManager: {togglePeerMute}
      },
      actions: {
        confirmDelete: vi.fn(async() => true),
        confirmResetPhoto: vi.fn(async() => true),
        notify,
        pickPhoto: vi.fn(),
        suggestBirthday: vi.fn(async() => undefined)
      },
      onClose
    });

    await controller.start();
    expect(controller.getSnapshot()).toMatchObject({
      ready: true,
      firstName: 'Bob',
      lastName: 'Lee',
      notificationsEnabled: true,
      showSuggestBirthday: true
    });

    // Failed mute toggle rolls back optimistic state and notifies
    expect(await controller.toggleNotifications(false)).toBe(false);
    expect(controller.getSnapshot().notificationsEnabled).toBe(true);
    expect(notify).toHaveBeenCalledWith('Error.AnError');

    // External notify_settings + peer_title_edit events keep snapshot synced
    eventSource.emit('notify_settings', {
      peer: {_: 'notifyPeer', peer: {_: 'peerUser', user_id: 55}},
      notify_settings: {muted: true}
    });
    userFirstName = 'Robert';
    eventSource.emit('peer_title_edit', {peerId});
    await flush();
    expect(controller.getSnapshot().notificationsEnabled).toBe(false);
    expect(controller.getSnapshot().profileName).toBe('Robert Lee');

    // Unchanged save closes immediately
    expect(await controller.save()).toBe(true);
    expect(onClose).toHaveBeenCalledOnce();

    controller.dispose();
  });
});

describe('EditPeerModal, PeerAppearancePicker, and EditContactModal SFCs', () => {
  it('compiles all Pug + Vapor templates cleanly as thin views without raw selects, textareas, or checkboxes', () => {
    expectPugCompiles('./PeerAppearancePicker.vue', true);
    expectPugCompiles('./EditPeerModal.vue', true);
    expectPugCompiles('./EditContactModal.vue', true);
    expectPugCompiles('../vueTabs/EditChatTab.vue', true);

    for(const path of ['./PeerAppearancePicker.vue', './EditPeerModal.vue', './EditContactModal.vue']) {
      const source = read(path);
      expect(source).toContain('<script setup>');
      expect(source).toContain('<template lang="pug">');
      expect(source).not.toMatch(/<select\b|select\(/);
      expect(source).not.toMatch(/<textarea\b|^\s*textarea(?=[(.#\s]|$)/m);
      expect(source).not.toMatch(/type="checkbox"/);
      expect(source).not.toContain('solid-js');
    }

    expect(read('./EditPeerModal.vue').split('\n').length).toBeLessThanOrEqual(350);
    expect(read('./EditContactModal.vue').split('\n').length).toBeLessThanOrEqual(350);
  });

  it('mounts EditPeerModal for a broadcast channel with emoji button, all new rows, community section, and appearance picker', async() => {
    const channel = {
      _: 'channel',
      id: 77,
      title: 'Ugram Updates',
      username: 'ugramupdates',
      level: 4,
      color: {_: 'peerColor', color: 2},
      pFlags: {broadcast: true, creator: true, signatures: false}
    };
    const channelFull = {
      _: 'channelFull',
      id: 77,
      about: 'Release notes',
      admins_count: 2,
      participants_count: 900,
      kicked_count: 1,
      requests_pending: 3,
      available_reactions: {_: 'chatReactionsAll'},
      pFlags: {can_view_stats: true}
    };
    const updateColor = vi.fn(async() => undefined);
    const editTitle = vi.fn(async() => undefined);
    const openChatType = vi.fn();
    const openReactions = vi.fn();
    const openWelcomeMessage = vi.fn();
    const openStatistics = vi.fn();
    const openBoosts = vi.fn();
    const openAffiliates = vi.fn();
    const openAddToCommunity = vi.fn();
    const onClose = vi.fn();

    const host = createHost();
    const handle = mountVueRegion({
      component: EditPeerModal,
      mode: VueRegionMode.PURE_VAPOR,
      target: host,
      props: {
        chatId: 77,
        middleware: () => true,
        avatarControllerFactory: createFakeAvatarController,
        managers: ((__m) => { mockBackend({chats: {...__m.appChatsManager, ...__m.appChatInvitesManager}, profile: {...__m.appProfileManager}}); return __m; })({
          appChatsManager: {
            getChat: vi.fn(async() => channel),
            isBroadcast: vi.fn(async() => true),
            updateColor,
            editTitle,
            editAbout: vi.fn(async() => undefined),
            toggleAutotranslation: vi.fn(async() => undefined),
            toggleSignatures: vi.fn(async() => undefined)
          },
          appProfileManager: {
            getChatFull: vi.fn(async() => channelFull)
          },
          appChatInvitesManager: {
            getExportedChatInvites: vi.fn(async() => ({count: 4, invites: []}))
          }
        }),
        openTitleEmoji: ({onSelect}) => onSelect('🔥'),
        navigation: {
          openChatType,
          openReactions,
          openWelcomeMessage,
          openStatistics,
          openBoosts,
          openAffiliates,
          openAddToCommunity
        },
        onClose
      }
    });

    await flush();
    expect(host.querySelector('[data-testid="edit-peer-modal"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="edit-peer-location"]')).toBeNull();
    expect(host.querySelector('[data-testid="edit-peer-type-value"]')?.textContent).toBe(I18n.format('TypePublic', true));
    expect(host.querySelector('[data-testid="edit-peer-welcome-message-value"]')?.textContent).toBe(I18n.format('Off', true));
    expect(host.querySelector('[data-testid="edit-peer-admins-value"]')?.textContent).toBe('2');
    expect(host.querySelector('[data-testid="edit-peer-members-value"]')?.textContent).toBe('900');
    expect(host.querySelector('[data-testid="edit-peer-requests-value"]')?.textContent).toBe('3');
    expect(host.querySelector('[data-testid="edit-peer-invite-links-value"]')?.textContent).toBe('4');
    expect(host.querySelector('[data-testid="edit-peer-statistics"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="edit-peer-boosts-value"]')?.textContent).toBe(I18n.format('BoostsLevel', true, [4]));
    expect(host.querySelector('[data-testid="edit-peer-affiliates"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="edit-peer-community"]')?.textContent).toContain(I18n.format('Community.AddChannel', true));
    expect(host.querySelector('[data-testid="edit-peer-community-caption"]')?.textContent).toBe(I18n.format('Community.ChannelDescription', true));

    // Clicking title emoji button appends emoji to title input
    host.querySelector('[data-testid="edit-peer-title-emoji"]').click();
    await nextTick();
    expect(host.querySelector('[data-testid="edit-peer-title"]')?.value).toBe('Ugram Updates🔥');

    // Open inline PeerAppearancePicker drawer, check boost level + live message preview + select swatch 5
    host.querySelector('[data-testid="edit-peer-appearance"]').click();
    await nextTick();
    expect(host.querySelector('[data-testid="peer-appearance-picker"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="peer-appearance-boost-level"]')?.textContent).toContain(I18n.format('BoostsLevel', true, [4]));
    expect(host.querySelector('[data-testid="peer-appearance-message-preview"]')).toBeTruthy();
    host.querySelector('[data-testid="peer-color-swatch-5"]').click();
    await flush();
    expect(updateColor).toHaveBeenCalledWith(77, {color: 5});

    // Switch to Profile Color tab, verify live profile preview, and select swatch 3
    host.querySelector('[data-testid="peer-appearance-tab-profile"]').click();
    await nextTick();
    expect(host.querySelector('[data-testid="peer-appearance-profile-preview"]')).toBeTruthy();
    host.querySelector('[data-testid="peer-color-swatch-3"]').click();
    await flush();
    expect(updateColor).toHaveBeenCalledWith(77, {color: 3, forProfile: true});

    // Clicking management + community rows delegates cleanly
    host.querySelector('[data-testid="edit-peer-reactions"]').click();
    expect(openReactions).toHaveBeenCalledWith(77);
    host.querySelector('[data-testid="edit-peer-welcome-message"]').click();
    expect(openWelcomeMessage).toHaveBeenCalledWith(77, expect.objectContaining({isBroadcast: true}));
    host.querySelector('[data-testid="edit-peer-statistics"]').click();
    expect(openStatistics).toHaveBeenCalledWith(77);
    host.querySelector('[data-testid="edit-peer-boosts"]').click();
    expect(openBoosts).toHaveBeenCalledWith(77);
    host.querySelector('[data-testid="edit-peer-affiliates"]').click();
    expect(openAffiliates).toHaveBeenCalledWith(77);
    host.querySelector('[data-testid="edit-peer-community"]').click();
    expect(openAddToCommunity).toHaveBeenCalledWith(77);
    expect(onClose).toHaveBeenCalledTimes(6);

    // Edit title and click Save
    const titleInput = host.querySelector('[data-testid="edit-peer-title"]');
    titleInput.value = 'Ugram News';
    titleInput.dispatchEvent(new Event('input'));
    await nextTick();
    host.querySelector('[data-testid="edit-peer-save"]').click();
    await flush();
    expect(editTitle).toHaveBeenCalledWith(77, 'Ugram News');

    handle.unmount();
  });

  it('renders linked community name and opens EditCommunityTab when chat belongs to a community', async() => {
    const group = {
      _: 'channel',
      id: 91,
      title: 'Core Devs',
      linked_community_id: 700,
      pFlags: {megagroup: true, creator: true}
    };
    const community = {_: 'community', id: 700, title: 'Ugram Builders', pFlags: {}};
    const openEditCommunity = vi.fn();
    const onClose = vi.fn();

    const host = createHost();
    const handle = mountVueRegion({
      component: EditPeerModal,
      mode: VueRegionMode.PURE_VAPOR,
      target: host,
      props: {
        chatId: 91,
        middleware: () => true,
        avatarControllerFactory: createFakeAvatarController,
        managers: ((__m) => { mockBackend({chats: {...__m.appChatsManager}, profile: {...__m.appProfileManager}}); return __m; })({
          appChatsManager: {
            getChat: vi.fn(async(id) => id === 700 ? community : group),
            isBroadcast: vi.fn(async() => false)
          },
          appProfileManager: {
            getChatFull: vi.fn(async() => ({_: 'channelFull', id: 91, about: '', pFlags: {}}))
          }
        }),
        navigation: {openEditCommunity},
        onClose
      }
    });

    await flush();
    expect(host.querySelector('[data-testid="edit-peer-community"]')?.textContent).toContain('Ugram Builders');
    expect(host.querySelector('[data-testid="edit-peer-community-value"]')?.textContent).toBe(I18n.format('Community.Title', true));
    expect(host.querySelector('[data-testid="edit-peer-community-caption"]')).toBeNull();
    expect(host.querySelector('[data-testid="edit-peer-affiliates"]')).toBeNull();

    host.querySelector('[data-testid="edit-peer-community"]').click();
    expect(openEditCommunity).toHaveBeenCalledWith(700);
    expect(onClose).toHaveBeenCalledOnce();

    handle.unmount();
  });

  it('mounts EditContactModal for an existing contact with Switch and Textarea', async() => {
    const peerId = 42..toPeerId(false);
    const addContact = vi.fn(async() => undefined);
    const updateUserNote = vi.fn(async() => undefined);
    const togglePeerMute = vi.fn(async() => undefined);
    const onClose = vi.fn();

    const host = createHost();
    const handle = mountVueRegion({
      component: EditContactModal,
      mode: VueRegionMode.PURE_VAPOR,
      target: host,
      props: {
        peerId,
        middleware: () => true,
        avatarControllerFactory: createFakeAvatarController,
        eventSource: createEventBus(),
        managers: {
          usersManager: {
            isContact: vi.fn(async() => true),
            getUser: vi.fn(async() => ({
              _: 'user',
              id: 42,
              first_name: 'Alice',
              last_name: 'Smith',
              phone: '15551234567',
              pFlags: {contact: true}
            })),
            addContact,
            deleteContacts: vi.fn(async() => undefined)
          },
          privacyManager: {getPrivacy: vi.fn(async() => [])},
          profileManager: {
            getProfile: vi.fn(async() => ({
              _: 'userFull',
              id: 42,
              about: '',
              settings: {_: 'peerSettings'},
              pFlags: {},
              note: {_: 'textWithEntities', text: 'Met at conf', entities: []}
            })),
            refreshFullPeer: vi.fn(async() => undefined),
            updateUserNote,
            uploadContactProfilePhoto: vi.fn(async() => undefined)
          },
          notificationsManager: {
            isPeerLocalMuted: vi.fn(async() => false),
            isMuted: vi.fn(async() => false)
          },
          messagesManager: {togglePeerMute}
        },
        actions: {
          confirmDelete: vi.fn(async() => true),
          confirmResetPhoto: vi.fn(async() => true),
          notify: vi.fn(),
          pickPhoto: vi.fn(),
          suggestBirthday: vi.fn(async() => undefined)
        },
        onClose
      }
    });

    await flush();
    expect(host.querySelector('[data-testid="edit-contact-modal"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="edit-contact-cover-name"]')?.textContent).toBe('Alice Smith');
    expect(host.querySelector('[data-testid="edit-contact-note"]')?.value).toBe('Met at conf');
    expect(host.querySelector('[data-testid="edit-contact-notifications-switch"]')?.getAttribute('role')).toBe('switch');

    // Toggle notifications switch
    host.querySelector('[data-testid="edit-contact-notifications-switch"]').click();
    await flush();
    expect(togglePeerMute).toHaveBeenCalledWith({peerId});

    // Update note and click Save
    const noteEl = host.querySelector('[data-testid="edit-contact-note"]');
    noteEl.value = 'Updated note';
    noteEl.dispatchEvent(new Event('input'));
    await nextTick();
    host.querySelector('[data-testid="edit-contact-save"]').click();
    await flush();
    expect(addContact).toHaveBeenCalledWith(42, 'Alice', 'Smith', '15551234567', undefined);
    expect(updateUserNote).toHaveBeenCalledWith(42, {_: 'textWithEntities', text: 'Updated note', entities: []});
    expect(onClose).toHaveBeenCalledOnce();

    handle.unmount();
  });
});
