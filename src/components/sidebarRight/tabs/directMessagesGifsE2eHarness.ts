import type {BotInlineResult, Chat, User} from '@layer';
import type Scrollable from '@components/scrollable';
import type ListenerSetter from '@helpers/listenerSetter';
import {mountVue, type VueMountHandle} from '@/vue';
import DirectMessagesTab from '@components/vueTabs/DirectMessagesTab.vue';
import GifsTab from '@components/vueTabs/GifsTab.vue';

type DirectMessagesGifsE2EState = {
  directSaveCalls: Array<{chatId: ChatId, stars: number, enabled: boolean}>,
  sentDocumentIds: string[],
  sidebarOpenCalls: number,
  sidebarCloseCalls: number,
  loadNextGifPage: () => void,
  destroy: () => void
};

function createScrollable(): Scrollable {
  const container = document.createElement('div');
  document.body.append(container);
  return {
    container,
    append: (element: HTMLElement) => container.append(element),
    onScroll: () => {},
    onScrolledBottom: null
  } as unknown as Scrollable;
}

function createTabHost(className: string) {
  const host = document.createElement('div');
  host.className = className;
  document.body.append(host);
  return host;
}

function createChannel(id: number, linkedMonoforumId?: number, stars?: number) {
  return {
    _: 'channel',
    id,
    title: `Preview ${id}`,
    pFlags: {},
    linked_monoforum_id: linkedMonoforumId,
    send_paid_messages_stars: stars
  } as Chat.channel;
}

function createGifDocument(id: number) {
  return {
    _: 'document',
    id,
    access_hash: 1,
    file_reference: [],
    date: 1700000000,
    mime_type: 'video/mp4',
    size: 1,
    dc_id: 1,
    attributes: [{_: 'documentAttributeAnimated'}]
  } as any;
}

export function mountDirectMessagesGifsE2E() {
  const directHost = createTabHost('direct-messages-e2e-host');
  const gifsHost = createTabHost('gifs-e2e-host');
  const directScrollable = createScrollable();
  const gifsScrollable = createScrollable();
  const directHeader = document.createElement('div');
  document.body.append(directHeader);
  const directTitle = document.createElement('div');
  const gifsTitle = document.createElement('div');
  document.body.append(gifsTitle);
  const directSaveCalls: DirectMessagesGifsE2EState['directSaveCalls'] = [];
  const sentDocumentIds: string[] = [];
  let sidebarOpenCalls = 0;
  let sidebarCloseCalls = 0;
  let destroyed = false;

  const linkedChat = createChannel(200, undefined, 25);
  const directManagers = {
    appChatsManager: {
      getChat: () => linkedChat,
      updateChannelPaidMessagesPrice: (chatId: ChatId, stars: number, enabled: boolean) => {
        directSaveCalls.push({chatId, stars, enabled});
      }
    }
  };

  const gifsManagers = {
    appUsersManager: {
      resolveUsername: async() => ({_: 'user', id: 42} as User.user)
    },
    appInlineBotsManager: {
      getInlineResults: async(_peerId: PeerId, _botId: PeerId, _query: string, nextOffset: string) => ({
        results: [{
          _: 'botInlineMediaResult',
          id: nextOffset ? 'gif-2' : 'gif-1',
          document: createGifDocument(nextOffset ? 502 : 501)
        } as BotInlineResult.botInlineMediaResult],
        next_offset: nextOffset ? '' : 'page-2'
      })
    }
  };

  const masonryFactory = (element: HTMLElement) => ({
    add(doc: any) {
      const gif = window.document.createElement('div');
      gif.className = 'gif';
      gif.dataset.docId = String(doc.id);
      element.append(gif);
    },
    clear() {
      element.replaceChildren();
    },
    detach() {}
  });

  const directMount: VueMountHandle = mountVue({
    component: DirectMessagesTab,
    target: directHost,
    props: {
      tab: {
        header: directHeader,
        close: () => true,
        setConfirmationGuard: () => {},
        container: directHost,
        content: directHost,
        title: directTitle,
        listenerSetter: {} as ListenerSetter,
        scrollable: directScrollable
      },
      payload: {chat: createChannel(100, 200)},
      managers: directManagers,
      appConfig: {}
    }
  });

  const gifsMount: VueMountHandle = mountVue({
    component: GifsTab,
    target: gifsHost,
    props: {
      tab: {
        container: gifsHost,
        title: gifsTitle,
        listenerSetter: {} as ListenerSetter,
        scrollable: gifsScrollable
      },
      managers: gifsManagers,
      navigation: {
        ensureSidebarOpen: () => {
          sidebarOpenCalls++;
        },
        sendDocument: async(document: DocId) => {
          sentDocumentIds.push(String(document));
          return true;
        },
        closeSidebar: () => {
          sidebarCloseCalls++;
        },
        closeAfterSend: true
      },
      masonryFactory
    }
  });

  const state: DirectMessagesGifsE2EState = {
    directSaveCalls,
    sentDocumentIds,
    get sidebarOpenCalls() {
      return sidebarOpenCalls;
    },
    get sidebarCloseCalls() {
      return sidebarCloseCalls;
    },
    loadNextGifPage: () => {
      void gifsScrollable.onScrolledBottom?.();
    },
    destroy: () => {
      if(destroyed) return;
      destroyed = true;
      directMount?.unmount();
      gifsMount?.unmount();
      directScrollable.container.remove();
      gifsScrollable.container.remove();
      directHeader.remove();
      gifsTitle.remove();
      directHost.remove();
      gifsHost.remove();
    }
  };

  (window as any).__directMessagesGifsVueE2E = state;
  return state;
}
