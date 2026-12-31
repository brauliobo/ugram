import {describe, expect, it} from 'vitest';
import '@helpers/peerIdPolyfill';
import {createGroupPermissionsController} from '@components/vueTabs/groupPermissionsModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createChannel(id = 10) {
  return {
    _: 'channel',
    id,
    access_hash: 1,
    title: 'Preview group',
    photo: {_: 'chatPhotoEmpty'},
    date: 1,
    version: 1,
    participants_count: 10,
    pFlags: {creator: true, megagroup: true},
    default_banned_rights: {
      _: 'chatBannedRights',
      until_date: 0,
      pFlags: {send_plain: true}
    },
    send_paid_messages_stars: 0
  };
}

function createFull(id = 10) {
  return {
    _: 'channelFull',
    id,
    about: '',
    slowmode_seconds: 0,
    boosts_unrestrict: 1,
    participants_count: 10,
    pFlags: {}
  };
}

function createParticipant(userId = 21, kickedBy = 7) {
  return {
    _: 'channelParticipantBanned',
    peer: {_: 'peerUser', user_id: userId},
    kicked_by: kickedBy,
    date: 1,
    banned_rights: {
      _: 'chatBannedRights',
      until_date: 0,
      pFlags: {send_photos: true}
    },
    pFlags: {}
  };
}

function createHarness(overrides = {}) {
  const calls = {
    rights: [],
    paid: [],
    slowMode: [],
    boosters: [],
    participantLoads: [],
    opened: [],
    close: 0
  };
  let onMigration;
  let onParticipant;
  const participant = createParticipant();
  const managers = {
    appChatsManager: {
      getChat: async(id) => createChannel(id),
      editChatDefaultBannedRights: async(...args) => calls.rights.push(args),
      updateChannelPaidMessagesPrice: async(_chatId, stars) => calls.paid.push(stars),
      toggleSlowMode: async(_chatId, seconds) => calls.slowMode.push(seconds),
      setBoostsToUnblockRestrictions: async(_chatId, boosts) => calls.boosters.push(boosts)
    },
    appProfileManager: {
      getChatFull: async(id) => createFull(id),
      getParticipant: async() => participant,
      getChannelParticipants: async(options) => {
        calls.participantLoads.push(options);
        return {
          _: 'channels.channelParticipants',
          participants: [participant],
          count: 1,
          chats: [],
          users: [
            {_: 'user', id: 21, first_name: 'Ada', pFlags: {}},
            {_: 'user', id: 7, first_name: 'Grace', pFlags: {}}
          ]
        };
      }
    },
    appUsersManager: {
      getUser: async(id) => ({_: 'user', id, first_name: `User ${id}`, pFlags: {}})
    },
    getConfig: async() => ({megagroup_size_max: 1000}),
    getAppConfig: async() => ({stars_paid_message_commission_permille: 850})
  };
  Object.assign(managers, overrides.managers);
  mockBackend({
    chats: managers.appChatsManager,
    profile: managers.appProfileManager,
    users: managers.appUsersManager
  });
  const controller = createGroupPermissionsController({
    chatId: 10,
    managers,
    actions: {
      limit: (callback) => callback(),
      openPermissions: (...args) => calls.opened.push(args)
    },
    events: {
      subscribeToMigration: (listener) => {
        onMigration = listener;
      },
      subscribeToParticipant: (listener) => {
        onParticipant = listener;
      }
    },
    close: () => calls.close++
  });
  return {
    calls,
    controller,
    participant,
    migrate: (...args) => onMigration(...args),
    participantUpdate: (event) => onParticipant(event)
  };
}

describe('groupPermissionsModel', () => {
  it('loads native permission and exception state and saves manager-backed changes', async() => {
    const harness = createHarness();
    await harness.controller.start();
    const loaded = harness.controller.getSnapshot();
    expect(loaded.isReady).toBe(true);
    expect(loaded.showConversion).toBe(true);
    expect(loaded.exceptionsError).toBeUndefined();
    expect(loaded.exceptions).toEqual([expect.objectContaining({
      peerId: 21,
      title: 'Ada',
      restrictedByTitle: 'Grace',
      restrictionKeys: ['UserRestrictionsNoSendPhotos']
    })]);

    harness.controller.setField('send_plain', true);
    harness.controller.setPaidMessageStars(5);
    harness.controller.setSlowModeSeconds(5);
    harness.controller.setBoostersUnrestrict(2);
    expect(harness.controller.getSnapshot().hasChanges).toBe(true);

    await harness.controller.save();
    expect(harness.calls.rights).toHaveLength(1);
    expect(harness.calls.rights[0][0]).toBe(10);
    expect(harness.calls.paid).toEqual([5]);
    expect(harness.calls.slowMode).toEqual([5]);
    expect(harness.calls.boosters).toEqual([2]);
    expect(harness.calls.close).toBe(1);
  });

  it('preserves permission dependencies and disables boosters with slow mode', async() => {
    const harness = createHarness();
    await harness.controller.start();
    harness.controller.setField('send_media', false);
    expect(harness.controller.getSnapshot().fields
    .filter((field) => field.parentKey === 'send_media')
    .every((field) => !field.checked)).toBe(true);

    harness.controller.setField('embed_links', true);
    expect(harness.controller.getSnapshot().fields.find((field) => field.key === 'send_plain').checked).toBe(true);
    harness.controller.setSlowModeSeconds(5);
    harness.controller.setBoostersEnabled(true);
    harness.controller.setSlowModeSeconds(0);
    expect(harness.controller.getSnapshot().boostersUnrestrict).toBeUndefined();
  });

  it('switches exception loading to the migrated channel and filters unrelated updates', async() => {
    const harness = createHarness({
      managers: ((__m) => { mockBackend({chats: {...__m.appChatsManager}}); return __m; })({
        appChatsManager: {
          getChat: async() => ({
            _: 'chat',
            id: 10,
            title: 'Basic group',
            photo: {_: 'chatPhotoEmpty'},
            participants_count: 3,
            date: 1,
            version: 1,
            pFlags: {},
            default_banned_rights: {_: 'chatBannedRights', until_date: 0, pFlags: {}}
          }),
          editChatDefaultBannedRights: async() => {},
          updateChannelPaidMessagesPrice: async() => {},
          toggleSlowMode: async() => {},
          setBoostsToUnblockRestrictions: async() => {}
        }
      })
    });
    await harness.controller.start();
    expect(harness.calls.participantLoads).toHaveLength(0);

    harness.migrate(10, 11);
    await Promise.resolve();
    await Promise.resolve();
    expect(harness.controller.getSnapshot().chatId).toBe(11);
    expect(harness.calls.participantLoads[0].id).toBe(11);

    const before = harness.controller.getSnapshot().exceptionCount;
    harness.participantUpdate({
      channel_id: 99,
      user_id: 31,
      prev_participant: undefined,
      new_participant: createParticipant(31)
    });
    await Promise.resolve();
    expect(harness.controller.getSnapshot().exceptionCount).toBe(before);
  });

  it('opens loaded exception permissions without another participant request', async() => {
    const harness = createHarness();
    await harness.controller.start();
    await harness.controller.openException(21);
    expect(harness.calls.opened).toEqual([[10, harness.participant]]);
  });

  it('preserves ready state without flipping isLoading during background reload', async() => {
    let resolveReload;
    let calls = 0;
    const harness = createHarness({
      managers: ((__m) => { mockBackend({chats: {...__m.appChatsManager}}); return __m; })({
        appChatsManager: {
          getChat: async(id) => {
            calls++;
            if(calls === 1) return createChannel(id);
            return new Promise((resolve) => {
              resolveReload = () => resolve(createChannel(id));
            });
          },
          editChatDefaultBannedRights: async() => {},
          updateChannelPaidMessagesPrice: async() => {},
          toggleSlowMode: async() => {},
          setBoostsToUnblockRestrictions: async() => {}
        }
      })
    });
    await harness.controller.start();
    expect(harness.controller.getSnapshot()).toMatchObject({isReady: true, isLoading: false});

    const reloadPromise = harness.controller.retry();
    expect(harness.controller.getSnapshot()).toMatchObject({isReady: true, isLoading: false});

    resolveReload();
    await reloadPromise;
    expect(harness.controller.getSnapshot()).toMatchObject({isReady: true, isLoading: false});
  });
});
