import {mountVue} from '@/vue';
import NewChannelTab from '@components/vueTabs/NewChannelTab.vue';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';

export function mountNewChannelE2E() {
  const host = document.createElement('div');
  host.className = 'new-channel-e2e-host';
  document.body.append(host);
  const content = document.createElement('div');
  content.className = 'new-channel-e2e-content';
  const target = document.createElement('div');
  const header = document.createElement('div');
  host.append(content, target, header);
  let mount;
  let avatarCleared = false;
  const avatarFile = {_: 'inputFile', id: 7, parts: 1, name: 'avatar.jpg', md5_checksum: ''};
  const state = {
    avatarCleared,
    closed: 0,
    failNext: false,
    destroy() {
      restoreBackend();
      mount?.unmount();
      mount = undefined;
      host.remove();
      delete window.__newChannelVueE2E;
      state.avatarCleared = avatarCleared;
    }
  };
  const restoreBackend = patchE2eBackend({
    chats: {
      async createChannel(options) {
        if(state.failNext) {
          state.failNext = false;
          throw new Error('fixture create failure');
        }
        state.createdOptions = options;
        return 77;
      },
      async editPhoto(channelId, inputFile) {
        state.editedPhoto = {channelId, inputFile};
        return true;
      }
    }
  });
  const tab = {
    header,
    container: host,
    content,
    slider: {},
    close: () => state.closed++,
    setConfirmationGuard: () => {}
  };
  const navigation = {
    appImManager: {
      setInnerPeer: ({peerId}) => state.openedPeerId = peerId
    },
    appSidebarLeft: {
      removeTabFromHistory: (historyTab) => state.removedHistoryTab = historyTab
    },
    addChatUsers: async({peerId}) => state.addMembersPeerId = peerId
  };
  mount = mountVue({
    component: NewChannelTab,
    target,
    props: {
      tab,
      payload: {
        openAfter: true,
        onCreate: async(channelId) => state.callbackChannelId = channelId
      },
      navigation,
      handleChannelsTooMuch: (getPromise) => getPromise(),
      reportError: () => {},
      avatarEditor: {
        container: document.createElement('div'),
        clear: () => {
          avatarCleared = true;
          state.avatarCleared = true;
        },
        getUpload: () => ({file: () => Promise.resolve(avatarFile)})
      }
    }
  });
  window.__newChannelVueE2E = state;
  return state;
}
