import '@helpers/peerIdPolyfill';
import type {Chat, ChatFull} from '@layer';
import type {AppManagers} from '@lib/managers';
import {getMiddleware} from '@helpers/middleware';
import {mountVue, type VueMountHandle} from '@/vue';
import GroupPermissionsTab from '@components/vueTabs/GroupPermissionsTab.vue';
import type {
  GroupPermissionsBridges,
  GroupPermissionsManagers,
  GroupPermissionsPermissionsBridge,
  GroupPermissionsRangeBridge,
  GroupPermissionsTabBridge
} from '@components/vueTabs/groupPermissionsModel';

type GroupPermissionsE2EState = {
  rightsCalls: number,
  paidCalls: number[],
  slowModeCalls: number[],
  boosterCalls: Array<number | undefined>,
  conversionCalls: number,
  exceptionOpens: number,
  destroy: () => void
};

function createChat(): Chat.channel {
  return {
    _: 'channel',
    id: 10,
    access_hash: 1,
    title: 'Preview group',
    photo: {_:'chatPhotoEmpty'},
    date: 1,
    version: 1,
    participants_count: 10,
    pFlags: {creator: true, megagroup: true},
    default_banned_rights: {_: 'chatBannedRights', until_date: 0, pFlags: {send_plain: true}},
    send_paid_messages_stars: 0
  } as unknown as Chat.channel;
}

function createFull(): ChatFull.channelFull {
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

function createRange(
  options: Parameters<GroupPermissionsBridges['createRange']>[0]
): GroupPermissionsRangeBridge {
  let enabled = options.initialValue !== undefined || !options.allowDisable;
  let value = options.initialValue ?? options.values[0];
  const input = document.createElement('input');
  input.type = 'range';
  input.min = '0';
  input.max = String(options.values.length - 1);
  input.value = String(Math.max(0, options.values.indexOf(value)));
  input.dataset.testid = options.allowDisable ? 'group-permissions-booster-range' : 'group-permissions-slowmode-input';
  input.addEventListener('input', () => {
    value = options.values[Number(input.value)];
    options.onValue(enabled ? value : undefined);
  });
  options.appendTo.append(input);
  return {
    getValue: () => enabled ? value : undefined,
    setEnabled(nextEnabled) {
      enabled = nextEnabled;
      options.onValue(enabled ? value : undefined);
    },
    dispose: () => input.remove()
  };
}

export function mountGroupPermissionsE2E() {
  const host = document.createElement('div');
  host.className = 'group-permissions-e2e-host';
  const target = document.createElement('div');
  const header = document.createElement('div');
  const content = document.createElement('div');
  const middlewareHelper = getMiddleware();
  host.append(target, header, content);
  document.body.append(host);

  let mount: VueMountHandle | undefined;
  const state: GroupPermissionsE2EState = {
    rightsCalls: 0,
    paidCalls: [],
    slowModeCalls: [],
    boosterCalls: [],
    conversionCalls: 0,
    exceptionOpens: 0,
    destroy: () => {
      mount?.unmount();
      mount = undefined;
      middlewareHelper.destroy();
      host.remove();
      delete (window as any).__groupPermissionsVueE2E;
    }
  };
  const managers = {
    appChatsManager: {
      getChat: async() => createChat(),
      isChannel: async() => true,
      editChatDefaultBannedRights: async() => {
        state.rightsCalls++;
      },
      updateChannelPaidMessagesPrice: async(_chatId: ChatId, stars: number) => {
        state.paidCalls.push(stars);
      },
      toggleSlowMode: async(_chatId: ChatId, seconds: number) => {
        state.slowModeCalls.push(seconds);
      },
      setBoostsToUnblockRestrictions: async(_chatId: ChatId, boosts?: number) => {
        state.boosterCalls.push(boosts);
      }
    },
    appProfileManager: {
      getChatFull: async() => createFull(),
      getParticipant: async() => ({}) as never,
      getChannelParticipants: async() => ({participants: [], count: 0}) as never
    },
    getAppConfig: async() => ({
      megagroup_size_max: 1000,
      stars_paid_message_commission_permille: 850,
      stars_usd_withdraw_rate_x1000: 1000
    })
  } as unknown as GroupPermissionsManagers;
  let rights = {_: 'chatBannedRights', until_date: 0, pFlags: {send_plain: true}} as any;
  const bridges: GroupPermissionsBridges = {
    createPermissions: (options) => {
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = true;
      input.dataset.testid = 'group-permissions-send-plain';
      input.addEventListener('change', () => {
        rights = {...rights, pFlags: {...rights.pFlags, send_plain: input.checked}};
        options.onChange();
      });
      options.appendTo.append(input);
      return {
        fields: [{flags: ['send_plain'], exceptionText: 'UserRestrictionsNoSend'}],
        takeOut: () => rights,
        dispose: () => input.remove()
      } as GroupPermissionsPermissionsBridge;
    },
    createRange,
    createExceptions: (options) => {
      const add = document.createElement('button');
      add.type = 'button';
      add.textContent = 'Add exception';
      add.dataset.testid = 'group-permissions-exception-add-button';
      add.addEventListener('click', () => options.onCountChange(1));
      options.addTo.append(add);
      const row = document.createElement('button');
      row.type = 'button';
      row.textContent = 'Exception preview';
      row.dataset.testid = 'group-permissions-exception-row';
      row.addEventListener('click', () => options.onOpen(21 as PeerId));
      options.listTo.append(row);
      options.onCountChange(1);
      return {setChatId: () => {}, dispose: () => {add.remove(); row.remove();}};
    },
    subscribeToMigration: () => () => {},
    handleChannelsTooMuch: (callback) => callback(),
    convertToGigagroup: () => {
      state.conversionCalls++;
    }
  };
  const tab: GroupPermissionsTabBridge = {
    header,
    close: () => true,
    setConfirmationGuard: () => {},
    container: host,
    content,
    scrollable: {container: document.createElement('div')} as any,
    middleware: middlewareHelper.get(),
    listenerSetter: {} as GroupPermissionsTabBridge['listenerSetter'],
    slider: {} as GroupPermissionsTabBridge['slider'],
    managers: {} as AppManagers
  };
  mount = mountVue({
    component: GroupPermissionsTab,
    target,
    props: {
      tab,
      payload: {chatId: 10},
      managers,
      bridges,
      openPermissions: () => {
        state.exceptionOpens++;
      }
    }
  });
  (window as any).__groupPermissionsVueE2E = state;
  return state;
}
