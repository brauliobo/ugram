import '@helpers/peerIdPolyfill';
import {getMiddleware} from '@helpers/middleware';
import {mountVue} from '@/vue';
import GroupPermissionsTab from '@components/vueTabs/GroupPermissionsTab.vue';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';

function createChat(id = 10) {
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
    default_banned_rights: {_: 'chatBannedRights', until_date: 0, pFlags: {send_plain: true}},
    send_paid_messages_stars: 0
  };
}

function createFull(id = 10) {
  return {
    _: 'channelFull',
    id,
    about: '',
    slowmode_seconds: 0,
    boosts_unrestrict: undefined,
    participants_count: 10,
    pFlags: {}
  };
}

function createParticipant(userId = 21) {
  return {
    _: 'channelParticipantBanned',
    peer: {_: 'peerUser', user_id: userId},
    kicked_by: 7,
    date: 1,
    banned_rights: {_: 'chatBannedRights', until_date: 0, pFlags: {send_photos: true}},
    pFlags: {}
  };
}

function createUsers(userId = 21) {
  return [
    {_: 'user', id: userId, first_name: userId === 21 ? 'Ada' : 'Lin', pFlags: {}},
    {_: 'user', id: 7, first_name: 'Grace', pFlags: {}}
  ];
}

export function mountGroupPermissionsE2E(options = {}) {
  const host = document.createElement('div');
  host.className = 'group-permissions-e2e-host';
  const target = document.createElement('div');
  const header = document.createElement('div');
  const content = document.createElement('div');
  const scrollableContainer = document.createElement('div');
  const middlewareHelper = getMiddleware();
  content.append(scrollableContainer);
  host.append(header, content, target);
  document.body.append(host);
  let mount;
  let onMigration;
  let onParticipant;
  let failLoad = !!options.failLoad;
  const participant = createParticipant();
  const state = {
    rightsCalls: [],
    paidCalls: [],
    slowModeCalls: [],
    boosterCalls: [],
    conversionCalls: [],
    exceptionOpens: [],
    pickerCalls: 0,
    closeCalls: 0,
    migrate(from, to) {
      onMigration(from, to);
    },
    participantUpdate(event) {
      onParticipant(event);
    },
    allowLoad() {
      failLoad = false;
    },
    destroy() {
      restoreBackend();
      mount?.unmount();
      mount = undefined;
      middlewareHelper.destroy();
      host.remove();
      delete window.__groupPermissionsVueE2E;
    }
  };
  const restoreBackend = patchE2eBackend({
    chats: {
      getChat: async(id) => {
        if(failLoad) throw new Error('Group unavailable');
        return createChat(id);
      },
      editChatDefaultBannedRights: async(...args) => state.rightsCalls.push(args),
      updateChannelPaidMessagesPrice: async(_chatId, stars) => state.paidCalls.push(stars),
      toggleSlowMode: async(_chatId, seconds) => state.slowModeCalls.push(seconds),
      setBoostsToUnblockRestrictions: async(_chatId, boosts) => state.boosterCalls.push(boosts)
    },
    profile: {
      getChatFull: async(id) => createFull(id),
      getParticipant: async() => participant,
      getChannelParticipants: async({id}) => ({
        _: 'channels.channelParticipants',
        participants: [createParticipant(id === 11 ? 31 : 21)],
        count: 1,
        chats: [],
        users: createUsers(id === 11 ? 31 : 21)
      })
    },
    users: {
      getUser: async(id) => ({_: 'user', id, first_name: `User ${id}`, pFlags: {}})
    },
    session: {
      getConfig: async() => ({megagroup_size_max: 1000}),
      getAppConfig: async() => ({
        stars_paid_message_commission_permille: 850,
        stars_usd_withdraw_rate_x1000: 1000
      })
    }
  });
  const actions = {
    limit: (callback) => callback(),
    openPermissions: (chatId, openedParticipant) => {
      state.exceptionOpens.push([chatId, openedParticipant.peer.user_id]);
    },
    pickException: (_chatId, onSelect) => {
      state.pickerCalls++;
      onSelect(21);
    },
    convertToGigagroup: (chatId) => state.conversionCalls.push(chatId)
  };
  const tab = {
    header,
    close: () => state.closeCalls++,
    setConfirmationGuard: () => {},
    container: host,
    content,
    scrollable: {container: scrollableContainer},
    middleware: middlewareHelper.get()
  };
  mount = mountVue({
    component: GroupPermissionsTab,
    target,
    props: {
      tab,
      payload: {chatId: 10},
      actions,
      events: {
        subscribeToMigration: (listener) => {
          onMigration = listener;
        },
        subscribeToParticipant: (listener) => {
          onParticipant = listener;
        }
      }
    }
  });
  window.__groupPermissionsVueE2E = state;
  return state;
}
