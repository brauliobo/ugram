import type {User} from '@layer';
import ListenerSetter from '@helpers/listenerSetter';
import {getMiddleware} from '@helpers/middleware';
import {mountVue, type VueMountHandle} from '@/vue';
import EditBotTab from '@components/vueTabs/EditBotTab.vue';
import type {
  EditBotAvatarEditor,
  EditBotManagers,
  EditBotPayload,
  EditBotTabBridge
} from '@components/vueTabs/editBotModel';

type EditBotE2EState = {
  checkedUsernames: string[],
  setBotInfo?: {botId: BotId, name: string, about: string},
  updatedUsername?: string,
  closed: number,
  avatarCleared: boolean,
  destroy: () => void
};

type EditBotE2EProps = {
  tab: EditBotTabBridge,
  payload: EditBotPayload,
  managers: EditBotManagers,
  legacyWidgets: {
    avatarEditor: EditBotAvatarEditor,
    mountUsernamesSection: false,
    mountCommunity: false
  }
};

export function mountEditBotE2E() {
  const host = document.createElement('div');
  host.className = 'edit-bot-e2e-host';
  document.body.append(host);

  const target = document.createElement('div');
  host.append(target);
  const content = document.createElement('div');
  content.className = 'edit-bot-e2e-content';
  host.append(content);
  const header = document.createElement('div');
  host.append(header);
  const listenerSetter = new ListenerSetter();
  const middlewareHelper = getMiddleware();
  let mount: VueMountHandle | undefined;
  let closed = 0;
  let avatarCleared = false;
  const checkedUsernames: string[] = [];
  const user = {
    _: 'user',
    id: 10,
    first_name: 'Test Bot',
    username: 'testbot',
    usernames: [],
    pFlags: {bot: true}
  } as unknown as User.user;
  const avatarEditor: EditBotAvatarEditor = {
    container: document.createElement('div'),
    clear: () => {
      avatarCleared = true;
      state.avatarCleared = true;
    },
    getUpload: () => undefined
  };
  avatarEditor.container.dataset.testid = 'edit-bot-avatar-editor';

  const state: EditBotE2EState = {
    checkedUsernames,
    closed,
    avatarCleared,
    destroy() {
      mount?.unmount();
      mount = undefined;
      listenerSetter.removeAll();
      middlewareHelper.destroy();
      host.remove();
      delete (window as any).__editBotVueE2E;
      state.avatarCleared = avatarCleared;
    }
  };

  const managers: EditBotManagers = {
    appUsersManager: {
      getUser: async(): Promise<User.user> => user,
      updateUsername: async(username: string): Promise<void> => {
        state.updatedUsername = username;
      }
    },
    appProfileManager: {
      getBotInfo: async(): Promise<{_: 'bots.botInfo', name: string, about: string, description: string}> => ({
        _: 'bots.botInfo',
        name: 'Test Bot',
        about: 'Initial about',
        description: 'Description'
      }),
      setBotInfo: async(botId: BotId, name?: string, about?: string): Promise<void> => {
        state.setBotInfo = {botId, name: name || '', about: about || ''};
      },
      uploadProfilePhoto: async(): Promise<void> => {}
    },
    appCommunitiesManager: {
      getJoinedCommunities: async(): Promise<[]> => []
    }
  } as unknown as EditBotManagers;

  const tab = {
    header,
    content,
    container: host,
    listenerSetter,
    middlewareHelper,
    managers: {
      appUsersManager: {
        ...managers.appUsersManager,
        checkUsername: async(username: string) => {
          checkedUsernames.push(username);
          return true;
        }
      },
      appProfileManager: managers.appProfileManager,
      appCommunitiesManager: managers.appCommunitiesManager
    },
    slider: {},
    close: () => {
      closed++;
      state.closed = closed;
      return true;
    },
    setConfirmationGuard: () => {}
  } as unknown as EditBotTabBridge;
  const payload: EditBotPayload = {
    peerId: (10 as UserId).toPeerId(false),
    bioMaxLength: 128
  };

  mount = mountVue<EditBotE2EProps>({
    component: EditBotTab,
    target,
    props: {
      tab,
      payload,
      managers,
      legacyWidgets: {
        avatarEditor,
        mountUsernamesSection: false,
        mountCommunity: false
      }
    }
  });
  (window as any).__editBotVueE2E = state;
  return state;
}
