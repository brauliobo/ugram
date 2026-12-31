import '@helpers/peerIdPolyfill';
import {getMiddleware} from '@helpers/middleware';
import {mountVue} from '@/vue';
import NewGroupTab from '@components/vueTabs/NewGroupTab.vue';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';

function createUser(id, firstName, username) {
  return {_: 'user', id, first_name: firstName, username, pFlags: {}};
}

export function mountNewGroupE2E(options = {}) {
  const middleware = getMiddleware();
  const host = document.createElement('div');
  host.className = 'new-group-e2e-host';
  document.body.append(host);
  const target = document.createElement('div');
  const header = document.createElement('div');
  const content = document.createElement('div');
  host.append(target, header, content);
  let mount;
  let avatarCleared = false;
  const avatarFile = {_: 'inputFile', id: 8, parts: 1, name: 'group.jpg', md5_checksum: ''};
  const users = [createUser(11, 'Alice', 'alice'), createUser(12, 'Bob', 'bob')];
  const state = {
    avatarCleared,
    closed: 0,
    failNext: false,
    destroy() {
      restoreBackend();
      mount?.unmount();
      mount = undefined;
      middleware.destroy();
      host.remove();
      delete window.__newGroupVueE2E;
      state.avatarCleared = avatarCleared;
    }
  };
  const restoreBackend = patchE2eBackend({
    chats: {
      async createChat(title, userIds) {
        if(state.failNext) {
          state.failNext = false;
          throw new Error('fixture create failure');
        }
        state.createdTitle = title;
        state.createdUserIds = userIds;
        return {chatId: 88, missingInvitees: []};
      },
      async createChannel() {
        return 88;
      },
      async inviteToChannel() {
        return [];
      },
      async editPhoto(chatId, inputFile) {
        state.editedPhoto = {chatId, inputFile};
        return true;
      }
    },
    users: {
      async getUser(userId) {
        return users.find((user) => user.id === userId) || users[0];
      },
      async getSelf() {
        return createUser(1, 'Me', 'me');
      }
    }
  });
  const tab = {
    header,
    title: document.createElement('div'),
    container: host,
    content,
    slider: {},
    middleware: middleware.get(),
    close: () => state.closed++,
    setConfirmationGuard: () => {}
  };
  mount = mountVue({
    component: NewGroupTab,
    target,
    props: {
      tab,
      payload: {
        peerIds: [11, 12],
        openAfter: true,
        onCreate: async(chatId) => state.callbackChatId = chatId
      },
      navigation: {
        openChat: async(chatId) => state.openedChatId = chatId
      },
      handleMissingInvitees: (_chatId, missingInvitees) => state.missingInvitees = missingInvitees,
      reportError: () => {},
      avatarEditor: {
        container: document.createElement('div'),
        clear: () => {
          avatarCleared = true;
          state.avatarCleared = true;
        },
        getUpload: () => ({file: () => Promise.resolve(avatarFile)})
      },
      ...options
    }
  });
  window.__newGroupVueE2E = state;
  return state;
}
