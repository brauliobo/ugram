import '@helpers/peerIdPolyfill';
import type {InputFile, MissingInvitee, User} from '@layer';
import type {CancellablePromise} from '@helpers/cancellablePromise';
import {getMiddleware} from '@helpers/middleware';
import {mountVue, type VueMountHandle} from '@/vue';
import NewGroupTab from '@components/vueTabs/NewGroupTab.vue';
import type {
  NewGroupAvatarEditor,
  NewGroupManagers,
  NewGroupNavigation,
  NewGroupTabBridge,
  NewGroupTabPayload,
  NewGroupUsersManager
} from '@components/vueTabs/newGroupModel';
import type {AvatarEditPayload} from '@components/avatarEdit';

type NewGroupE2EState = {
  createdTitle?: string,
  createdUserIds?: UserId[],
  editedPhoto?: {chatId: ChatId, inputFile: InputFile},
  openedChatId?: ChatId,
  callbackChatId?: ChatId,
  missingInvitees?: MissingInvitee[],
  avatarCleared: boolean,
  closed: number,
  destroy: () => void
};

type NewGroupE2EProps = {
  tab: NewGroupTabBridge,
  payload: NewGroupTabPayload,
  managers: {
    chats: NewGroupManagers,
    users: NewGroupUsersManager
  },
  navigation: NewGroupNavigation,
  avatarEditor: NewGroupAvatarEditor,
  handleMissingInvitees: (chatId: ChatId, missingInvitees: MissingInvitee[]) => void
};

function createUser(id: UserId, firstName: string, username: string): User.user {
  return {
    _: 'user',
    id,
    first_name: firstName,
    username,
    pFlags: {}
  } as User.user;
}

export function mountNewGroupE2E() {
  const middleware = getMiddleware();
  const host = document.createElement('div');
  host.className = 'new-group-e2e-host';
  document.body.append(host);
  const target = document.createElement('div');
  host.append(target);
  const header = document.createElement('div');
  host.append(header);
  const content = document.createElement('div');
  host.append(content);

  let mount: VueMountHandle | undefined;
  let avatarCleared = false;
  let closed = 0;
  const avatarFile = {_: 'inputFile', id: 8, parts: 1, name: 'group.jpg', md5_checksum: ''} as InputFile;
  const uploadAvatar: AvatarEditPayload = {
    file: () => Promise.resolve(avatarFile) as CancellablePromise<InputFile>
  };
  const users = [createUser(11, 'Alice', 'alice'), createUser(12, 'Bob', 'bob')];
  const state: NewGroupE2EState = {
    avatarCleared,
    closed,
    destroy() {
      mount?.unmount();
      mount = undefined;
      middleware.destroy();
      host.remove();
      delete (window as any).__newGroupVueE2E;
      state.avatarCleared = avatarCleared;
    }
  };

  const managers = {
    chats: {
      createChat: async(title: string, userIds: UserId[]) => {
        state.createdTitle = title;
        state.createdUserIds = userIds;
        return {chatId: 88 as ChatId, missingInvitees: [] as MissingInvitee[]};
      },
      createChannel: async() => 88 as ChatId,
      inviteToChannel: async() => [] as MissingInvitee[],
      editPhoto: async(chatId: ChatId, inputFile: InputFile) => {
        state.editedPhoto = {chatId, inputFile};
        return true;
      }
    },
    users: {
      getUser: async(userId: UserId) => users.find((user) => user.id === userId) || users[0],
      getSelf: async() => createUser(1, 'Me', 'me')
    }
  } as {
    chats: NewGroupManagers,
    users: NewGroupUsersManager
  };

  const tab = {
    header,
    title: document.createElement('div'),
    container: host,
    content,
    slider: {} as NewGroupTabBridge['slider'],
    middleware: middleware.get(),
    close: () => {
      closed++;
      state.closed = closed;
      return true;
    },
    setConfirmationGuard: () => {}
  } as NewGroupTabBridge;

  const payload: NewGroupTabPayload = {
    peerIds: [11, 12],
    openAfter: true,
    onCreate: async(chatId) => {
      state.callbackChatId = chatId;
    }
  };

  mount = mountVue<NewGroupE2EProps>({
    component: NewGroupTab,
    target,
    props: {
      tab,
      payload,
      managers,
      navigation: {
        openChat: async(chatId) => {
          state.openedChatId = chatId;
        }
      },
      handleMissingInvitees: (chatId, missingInvitees) => {
        state.missingInvitees = missingInvitees;
      },
      avatarEditor: {
        container: document.createElement('div'),
        clear: () => {
          avatarCleared = true;
          state.avatarCleared = true;
        },
        getUpload: () => uploadAvatar
      }
    }
  });

  (window as any).__newGroupVueE2E = state;
  return state;
}
