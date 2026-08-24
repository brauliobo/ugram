import type {InputFile} from '@layer';
import type {CancellablePromise} from '@helpers/cancellablePromise';
import {mountVue, type VueMountHandle} from '@/vue';
import NewChannelTab from '@components/vueTabs/NewChannelTab.vue';
import type {
  NewChannelAvatarEditor,
  NewChannelLimitHandler,
  NewChannelManagers,
  NewChannelNavigation,
  NewChannelTabBridge,
  NewChannelTabPayload
} from '@components/vueTabs/newChannelModel';
import type {AvatarEditPayload} from '@components/avatarEdit';

type NewChannelE2EState = {
  createdOptions?: unknown,
  editedPhoto?: {channelId: ChatId, inputFile: Parameters<NewChannelManagers['editPhoto']>[1]},
  callbackChannelId?: ChatId,
  openedPeerId?: PeerId,
  removedHistoryTab?: unknown,
  addMembersPeerId?: PeerId,
  avatarCleared: boolean,
  closed: number,
  destroy: () => void
};

type NewChannelE2EProps = {
  tab: NewChannelTabBridge,
  payload: NewChannelTabPayload,
  managers: NewChannelManagers,
  navigation: NewChannelNavigation,
  handleChannelsTooMuch: NewChannelLimitHandler,
  avatarEditor: NewChannelAvatarEditor
};

export function mountNewChannelE2E() {
  const host = document.createElement('div');
  host.className = 'new-channel-e2e-host';
  document.body.append(host);

  const content = document.createElement('div');
  content.className = 'new-channel-e2e-content';
  host.append(content);

  const mountTarget = document.createElement('div');
  mountTarget.className = 'new-channel-e2e-target';
  host.append(mountTarget);

  const header = document.createElement('div');
  header.className = 'new-channel-e2e-header';
  host.append(header);

  let mount: VueMountHandle | undefined;
  let closed = 0;
  let avatarCleared = false;
  const avatarFile = {_: 'inputFile', id: 7, parts: 1, name: 'avatar.jpg', md5_checksum: ''} as InputFile;
  const uploadAvatar: AvatarEditPayload = {
    file: () => Promise.resolve(avatarFile) as CancellablePromise<InputFile>
  };

  const state: NewChannelE2EState = {
    avatarCleared,
    closed,
    destroy() {
      mount?.unmount();
      mount = undefined;
      host.remove();
      delete (window as any).__newChannelVueE2E;
      state.avatarCleared = avatarCleared;
    }
  };

  const managers: NewChannelManagers = {
    createChannel: async(options) => {
      state.createdOptions = options;
      return 77 as ChatId;
    },
    editPhoto: async(channelId, inputFile) => {
      state.editedPhoto = {channelId, inputFile};
      return true;
    }
  };

  const tab = {
    header,
    container: host,
    content,
    slider: {} as NewChannelTabBridge['slider'],
    close: () => {
      closed++;
      state.closed = closed;
      return true;
    },
    setConfirmationGuard: () => {}
  } as NewChannelTabBridge;

  const navigation: NewChannelNavigation = {
    appImManager: {
      setInnerPeer: ({peerId}) => {
        state.openedPeerId = peerId;
      }
    },
    appSidebarLeft: {
      removeTabFromHistory: (historyTab) => {
        state.removedHistoryTab = historyTab;
      }
    },
    addChatUsers: async({peerId}) => {
      state.addMembersPeerId = peerId;
    }
  };

  const payload: NewChannelTabPayload = {
    openAfter: true,
    onCreate: async(channelId) => {
      state.callbackChannelId = channelId;
    }
  };

  mount = mountVue<NewChannelE2EProps>({
    component: NewChannelTab,
    target: mountTarget,
    props: {
      tab,
      payload,
      managers,
      navigation,
      handleChannelsTooMuch: (getPromise) => getPromise(),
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

  (window as any).__newChannelVueE2E = state;
  return state;
}
