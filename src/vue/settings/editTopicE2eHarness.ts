import {mountVue, type VueMountHandle} from '@/vue';
import EditTopicTab from '@components/vueTabs/EditTopicTab.vue';
import type {
  EditTopicManagers,
  EditTopicNavigation,
  EditTopicPayload
} from '@components/vueTabs/editTopicModel';

type EditTopicE2EState = {
  created?: unknown,
  opened?: {peerId: PeerId, threadId: number},
  closed: number,
  destroy: () => void
};

type EditTopicE2EProps = {
  tab: {
    header: HTMLElement,
    close: () => boolean,
    setConfirmationGuard: () => void,
    container: HTMLElement
  },
  payload: EditTopicPayload,
  managers: EditTopicManagers,
  navigation: EditTopicNavigation
};

export function mountEditTopicE2E() {
  const host = document.createElement('div');
  host.className = 'edit-topic-e2e-host';
  document.body.append(host);
  const target = document.createElement('div');
  host.append(target);
  const header = document.createElement('div');
  host.append(header);
  let mount: VueMountHandle | undefined;
  let closed = 0;
  const state: EditTopicE2EState = {
    closed,
    destroy() {
      mount?.unmount();
      mount = undefined;
      host.remove();
      delete (window as any).__editTopicVueE2E;
    }
  };
  const managers: EditTopicManagers = {
    messagesManager: {
      createForumTopic: async(options) => {
        state.created = options;
        return 19;
      },
      editForumTopic: async() => {}
    },
    dialogsStorage: {
      getForumTopic: async() => undefined
    }
  };
  const payload: EditTopicPayload = {peerId: 11};
  const navigation: EditTopicNavigation = {
    openTopic: async(peerId, threadId) => {
      state.opened = {peerId, threadId};
    }
  };
  const tab = {
    header,
    close: () => {
      closed++;
      state.closed = closed;
      return true;
    },
    setConfirmationGuard: () => {},
    container: host
  };

  mount = mountVue<EditTopicE2EProps>({
    component: EditTopicTab,
    target,
    props: {tab, payload, managers, navigation}
  });
  (window as any).__editTopicVueE2E = state;
  return state;
}
