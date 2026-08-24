import '@helpers/peerIdPolyfill';
import type {Chat, ChatFull} from '@layer';
import type {AppManagers} from '@lib/managers';
import {getMiddleware} from '@helpers/middleware';
import ListenerSetter from '@helpers/listenerSetter';
import type Scrollable from '@components/scrollable';
import {mountVue, type VueMountHandle} from '@/vue';
import ChatTypeTab from '@components/vueTabs/ChatTypeTab.vue';
import type {
  ChatTypeManagers,
  ChatTypePayload,
  ChatTypeTabBridge
} from '@components/vueTabs/chatTypeModel';

type ChatTypeE2EState = {
  migrateCalls: number,
  privateCalls: number,
  joinRequestCalls: boolean[],
  noForwardsCalls: boolean[],
  closed: number,
  destroy: () => void
};

type ChatTypeE2EProps = {
  tab: ChatTypeTabBridge,
  payload: ChatTypePayload,
  managers: ChatTypeManagers
};

function createChat(): Chat.channel {
  return {
    _: 'channel',
    id: 11,
    access_hash: 1,
    title: 'News',
    photo: {_:'chatPhotoEmpty'},
    date: 1,
    version: 1,
    pFlags: {},
    usernames: []
  } as unknown as Chat.channel;
}

function createFull(): ChatFull.channelFull {
  return {
    _: 'channelFull',
    id: 11,
    about: '',
    read_inbox_max_id: 0,
    read_outbox_max_id: 0,
    unread_count: 0,
    exported_invite: {
      _: 'chatInviteExported',
      link: 'https://t.me/+private'
    },
    pFlags: {}
  } as unknown as ChatFull.channelFull;
}

export function mountChatTypeE2E() {
  const host = document.createElement('div');
  host.className = 'chat-type-e2e-host';
  const target = document.createElement('div');
  const header = document.createElement('div');
  const content = document.createElement('div');
  const title = document.createElement('div');
  const scrollable = {container: document.createElement('div')} as unknown as Scrollable;
  const listenerSetter = new ListenerSetter();
  const middlewareHelper = getMiddleware();
  host.append(target, header, content, title);
  document.body.append(host);
  const state: ChatTypeE2EState = {
    migrateCalls: 0,
    privateCalls: 0,
    joinRequestCalls: [],
    noForwardsCalls: [],
    closed: 0,
    destroy: () => {
      mount?.unmount();
      mount = undefined;
      listenerSetter.removeAll();
      middlewareHelper.destroy();
      host.remove();
      delete (window as any).__chatTypeVueE2E;
    }
  };
  const chatsManager = {
    getChat: async() => createChat(),
    isBroadcast: async() => true,
    migrateChat: async() => {
      state.migrateCalls++;
      return 11 as ChatId;
    },
    makeChannelPrivate: async() => {
      state.privateCalls++;
    },
    updateUsername: async() => {},
    toggleJoinToSend: async() => {},
    toggleJoinRequest: async(_chatId: ChatId, enabled: boolean) => {
      state.joinRequestCalls.push(enabled);
    },
    checkUsername: async() => true
  };
  const profileManager = {
    getChatInviteLink: async() => 'https://t.me/+new',
    getCachedFullChat: async() => createFull(),
    toggleNoForwards: async(_peerId: PeerId, enabled: boolean) => {
      state.noForwardsCalls.push(enabled);
    }
  };
  const managers = {
    appChatsManager: chatsManager,
    appProfileManager: profileManager,
    appUsersManager: {getUser: async(): Promise<undefined> => undefined}
  } as unknown as ChatTypeManagers;
  const tab: ChatTypeTabBridge = {
    header,
    close: () => {
      state.closed++;
      return true;
    },
    setConfirmationGuard: () => {},
    container: host,
    content,
    title,
    scrollable,
    listenerSetter,
    middleware: middlewareHelper.get(),
    slider: {} as ChatTypeTabBridge['slider'],
    managers: {
      ...managers,
      appUsernamesManager: {},
      appPeersManager: {}
    } as AppManagers
  };
  let mount: VueMountHandle | undefined;
  mount = mountVue<ChatTypeE2EProps>({
    component: ChatTypeTab,
    target,
    props: {tab, payload: {chatId: 11, chatFull: createFull()}, managers}
  });
  (window as any).__chatTypeVueE2E = state;
  return state;
}
