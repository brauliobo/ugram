import type {StickerSet, StickerSetCovered} from '@layer';
import type {MyDocument} from '@appManagers/appDocsManager';
import {mountVue, type VueMountHandle} from '@/vue';
import StickersTab from '@components/vueTabs/StickersTab.vue';
import type Scrollable from '@components/scrollable';
import type ListenerSetter from '@helpers/listenerSetter';
import type {StickersManagers, StickersNavigation, StickersTabBridge} from '@components/vueTabs/stickersModel';

type StickersE2EState = {
  installed: boolean,
  sentDocumentIds: string[],
  sidebarOpenCalls: number,
  sidebarCloseCalls: number,
  destroy: () => void
};

type StickersE2EProps = {
  tab: StickersTabBridge,
  managers: StickersManagers,
  navigation: StickersNavigation,
  renderSticker: (document: MyDocument, element: HTMLElement) => MaybePromise<void>
};

function createSet(installed_date?: number): StickerSet.stickerSet {
  return {
    _: 'stickerSet',
    id: 31,
    access_hash: 1,
    title: 'Animals',
    short_name: 'animals',
    count: 1,
    hash: 1,
    installed_date
  } as StickerSet.stickerSet;
}

function createScrollable() {
  const container = document.createElement('div');
  document.body.append(container);
  return {
    container,
    append: (element: HTMLElement) => container.append(element),
    onScroll: () => {}
  } as unknown as Scrollable;
}

export function mountStickersE2E() {
  const host = document.createElement('div');
  host.className = 'stickers-e2e-host';
  document.body.append(host);
  const target = document.createElement('div');
  host.append(target);
  const scrollable = createScrollable();
  const sentDocumentIds: string[] = [];
  let installed = false;
  let sidebarOpenCalls = 0;
  let sidebarCloseCalls = 0;
  let mount: VueMountHandle | undefined;
  const state: StickersE2EState = {
    get installed() {
      return installed;
    },
    sentDocumentIds,
    get sidebarOpenCalls() {
      return sidebarOpenCalls;
    },
    get sidebarCloseCalls() {
      return sidebarCloseCalls;
    },
    destroy() {
      mount?.unmount();
      mount = undefined;
      scrollable.container.remove();
      host.remove();
      delete (window as any).__stickersVueE2E;
    }
  };
  const set = createSet();
  const fullSet = () => ({
    _: 'messages.stickerSet',
    set,
    documents: [{
      _: 'document',
      id: 601,
      access_hash: 1,
      file_reference: [],
      date: 1700000000,
      mime_type: 'image/webp',
      size: 1,
      dc_id: 1,
      attributes: []
    }]
  } as any);
  const covered: StickerSetCovered = {
    _: 'stickerSetCovered',
    set,
    pFlags: {}
  } as unknown as StickerSetCovered;
  const managers = {
    getFeaturedStickers: async() => [covered],
    searchStickerSets: async() => [covered],
    getStickerSet: async() => fullSet(),
    toggleStickerSet: async() => {
      installed = true;
      set.installed_date = 1700000000;
      return true;
    }
  };

  mount = mountVue<StickersE2EProps>({
    component: StickersTab,
    target,
    props: {
      tab: {
        container: host,
        title: document.createElement('div'),
        listenerSetter: {} as ListenerSetter,
        scrollable
      },
      managers,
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
      renderSticker: (stickerDocument, element) => {
        const rendered = window.document.createElement('span');
        rendered.className = 'sticker-rendered';
        rendered.dataset.docId = String(stickerDocument.id);
        element.append(rendered);
      }
    }
  });

  (window as any).__stickersVueE2E = state;
  return state;
}
