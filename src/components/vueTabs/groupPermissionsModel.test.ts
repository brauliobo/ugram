import {describe, expect, it, vi} from 'vitest';
import type {Chat, ChatFull} from '@layer';
import type {AppManagers} from '@lib/managers';
import type {
  GroupPermissionsBridges,
  GroupPermissionsManagers,
  GroupPermissionsPermissionsBridge,
  GroupPermissionsTabBridge
} from '@components/vueTabs/groupPermissionsModel';
import {createGroupPermissionsController} from '@components/vueTabs/groupPermissionsModel';

function createChannel() {
  return {
    _: 'channel',
    id: 10,
    access_hash: 1,
    title: 'Preview channel',
    photo: {_:'chatPhotoEmpty'},
    date: 1,
    version: 1,
    participants_count: 10,
    pFlags: {creator: true, megagroup: true},
    default_banned_rights: {_: 'chatBannedRights', until_date: 0, pFlags: {send_plain: true}},
    send_paid_messages_stars: 0
  } as unknown as Chat.channel;
}

function createFull() {
  return {
    _: 'channelFull',
    id: 10,
    about: '',
    slowmode_seconds: 0,
    boosts_unrestrict: 1,
    participants_count: 10,
    pFlags: {}
  } as unknown as ChatFull.channelFull;
}

function createHarness() {
  const calls = {
    rights: [] as unknown[],
    paid: [] as number[],
    slowMode: [] as number[],
    boosters: [] as Array<number | undefined>,
    close: 0
  };
  let permissionChanged = () => {};
  const rights = {_: 'chatBannedRights', until_date: 0, pFlags: {send_plain: true}} as any;
  const permissions: GroupPermissionsPermissionsBridge = {
    fields: [{flags: ['send_plain'], exceptionText: 'UserRestrictionsNoSend'}],
    takeOut: () => rights,
    dispose: () => undefined
  };
  const makeRange = (initialValue: number | undefined, onValue: (value: number | undefined) => void) => {
    let enabled = initialValue !== undefined;
    const value = initialValue;
    return {
      getValue: () => enabled ? value : undefined,
      setEnabled: (next: boolean) => {
        enabled = next;
        onValue(enabled ? value : undefined);
      },
      dispose: () => {}
    };
  };
  const bridges: GroupPermissionsBridges = {
    createPermissions: (options) => {
      permissionChanged = options.onChange;
      return permissions;
    },
    createRange: (options) => makeRange(options.initialValue, options.onValue),
    createExceptions: (options) => {
      options.onCountChange(2);
      return {setChatId: () => {}, dispose: () => undefined};
    },
    subscribeToMigration: () => () => {},
    handleChannelsTooMuch: (callback) => callback(),
    convertToGigagroup: () => {}
  };
  const managers = {
    appChatsManager: {
      getChat: async() => createChannel(),
      isChannel: async() => true,
      editChatDefaultBannedRights: async(...args: unknown[]) => calls.rights.push(args),
      updateChannelPaidMessagesPrice: async(_chatId: ChatId, stars: number) => calls.paid.push(stars),
      toggleSlowMode: async(_chatId: ChatId, seconds: number) => calls.slowMode.push(seconds),
      setBoostsToUnblockRestrictions: async(_chatId: ChatId, boosts?: number) => calls.boosters.push(boosts)
    },
    appProfileManager: {
      getChatFull: async() => createFull(),
      getParticipant: async() => ({}) as never,
      getChannelParticipants: async() => ({participants: [], count: 0}) as never
    },
    getAppConfig: async() => ({megagroup_size_max: 1000})
  } as unknown as GroupPermissionsManagers;
  const tab = {
    middleware: () => true,
    slider: {},
    managers: {} as AppManagers
  } as unknown as GroupPermissionsTabBridge;
  const controller = createGroupPermissionsController({
    tab,
    payload: {chatId: 10},
    managers,
    bridges,
    openPermissions: () => {},
    close: () => {
      calls.close++;
      return true;
    }
  });
  return {controller, calls, permissionChanged};
}

describe('groupPermissionsModel', () => {
  it('loads the bounded state and saves manager-backed changes in order', async() => {
    const harness = createHarness();
    const snapshots: boolean[] = [];
    harness.controller.subscribe((snapshot) => snapshots.push(snapshot.isReady));
    await harness.controller.start({
      permissions: document.createElement('div'),
      slowMode: document.createElement('div'),
      boosters: document.createElement('div'),
      exceptionsAdd: document.createElement('div'),
      exceptionsList: document.createElement('div')
    });

    expect(snapshots).toContain(true);
    harness.controller.setPaidMessageStars(5);
    expect(harness.controller.getSnapshot().hasChanges).toBe(true);
    await harness.controller.save();
    expect(harness.calls.paid).toEqual([5]);
    expect(harness.calls.close).toBe(1);
    expect(harness.controller.getSnapshot().hasChanges).toBe(false);
  });

  it('keeps booster exceptions disabled until explicitly enabled', async() => {
    const harness = createHarness();
    await harness.controller.start({
      permissions: document.createElement('div'),
      slowMode: document.createElement('div'),
      boosters: document.createElement('div'),
      exceptionsAdd: document.createElement('div'),
      exceptionsList: document.createElement('div')
    });
    expect(harness.controller.getSnapshot().exceptionCount).toBe(2);
    harness.controller.setBoostersEnabled(false);
    expect(harness.controller.getSnapshot().boostersUnrestrict).toBeUndefined();
  });
});
