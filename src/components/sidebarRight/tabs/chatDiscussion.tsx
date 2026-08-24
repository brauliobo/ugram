import {onCleanup, onMount, type Component} from 'solid-js';
import {mountVue, type VueMountHandle} from '@/vue';
import {useSuperTab} from '@components/solidJsTabs/superTabProvider';
import type {AppChatDiscussionTab} from '@components/solidJsTabs/tabs';
import type {
  ChatDiscussionCreateGroup,
  ChatDiscussionManagers,
  ChatDiscussionPayload,
  ChatDiscussionTabBridge
} from '@components/vueTabs/chatDiscussionModel';

type ChatDiscussionVueProps = {
  tab: ChatDiscussionTabBridge,
  payload: ChatDiscussionPayload,
  managers: ChatDiscussionManagers,
  navigation: {openPeer: (peerId: PeerId) => MaybePromise<void>},
  handleChannelsTooMuch: (getPromise: () => Promise<unknown>) => Promise<unknown>,
  createGroup: ChatDiscussionCreateGroup,
  removeFromHistory: () => unknown
};

const ChatDiscussion: Component = () => {
  const [tab] = useSuperTab<typeof AppChatDiscussionTab>();
  let mountHandle: VueMountHandle | undefined;
  let host!: HTMLDivElement;
  let isAlive = true;

  onMount(() => {
    void import('@components/vueTabs/ChatDiscussionTab.vue').then(({default: component}) => {
      if(!isAlive) return;

      const vueTab: ChatDiscussionTabBridge = {
        header: tab.header,
        title: tab.title,
        container: tab.container,
        content: tab.content,
        middleware: tab.middlewareHelper.get(),
        close: () => tab.close(),
        setConfirmationGuard: (guard) => {
          tab.isConfirmationNeededOnClose = guard as typeof tab.isConfirmationNeededOnClose;
        }
      };

      const managers: ChatDiscussionManagers = {
        appChatsManager: tab.managers.appChatsManager as ChatDiscussionManagers['appChatsManager'],
        appProfileManager: tab.managers.appProfileManager as ChatDiscussionManagers['appProfileManager']
      };

      mountHandle = mountVue<ChatDiscussionVueProps>({
        component,
        target: host,
        props: {
          tab: vueTab,
          payload: tab.payload as ChatDiscussionPayload,
          managers,
          navigation: {
            openPeer: (peerId) => import('@lib/appImManager').then(({default: appImManager}) =>
              appImManager.setInnerPeer({peerId}))
          },
          handleChannelsTooMuch: (getPromise) => import('@components/popups/channelsTooMuch').then(({handleChannelsTooMuch}) =>
            handleChannelsTooMuch(getPromise as () => Promise<ChatId>)),
          createGroup: async({title, onCreated}) => {
            const {AppNewGroupTab} = await import('@components/solidJsTabs/tabs');
            const subTab = tab.slider.createTab(AppNewGroupTab);
            await subTab.open({
              peerIds: [],
              onCreate: onCreated,
              openAfter: false,
              title,
              asChannel: true
            });
          },
          removeFromHistory: () => tab.slider.removeTabFromHistory(tab)
        }
      });
    }).catch((error) => {
      if(isAlive) console.error('chat discussion Vue boundary error', error);
    });
  });

  onCleanup(() => {
    isAlive = false;
    mountHandle?.unmount();
    mountHandle = undefined;
  });

  return <div ref={host} class="chat-discussion-vue-boundary" />;
};

export default ChatDiscussion;
