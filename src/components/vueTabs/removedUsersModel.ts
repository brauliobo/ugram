import type AppSelectPeers from '@components/appSelectPeers';
import type {Middleware} from '@helpers/middleware';
import type SidebarSlider from '@components/slider';
import type {LangPackKey} from '@lib/langPack';
import type {AppManagers} from '@lib/managers';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {RemovedUsersSource} from '@components/sidebarRight/tabs/removedUsersSource';

export type RemovedUsersPayload =
  | {chatId: ChatId}
  | {communityId: ChatId};

export type RemovedUsersTabBridge = VueTabBridge & {
  container: HTMLElement,
  content: HTMLElement,
  middleware: Middleware,
  managers: AppManagers,
  slider: SidebarSlider
};

export type RemovedUsersSourceFactories = {
  chat: (options: {tab: RemovedUsersTabBridge, chatId: ChatId, middleware: Middleware}) => Promise<RemovedUsersSource>,
  community: (options: {tab: RemovedUsersTabBridge, communityId: ChatId, middleware: Middleware}) => Promise<RemovedUsersSource>
};

export type RemovedUsersSnapshot = {
  source?: RemovedUsersSource,
  selector?: AppSelectPeers,
  canChangePermissions: boolean,
  caption?: LangPackKey,
  isLoading: boolean,
  isReady: boolean,
  error?: unknown
};

export type RemovedUsersController = {
  start: () => Promise<void>,
  subscribe: (listener: (snapshot: RemovedUsersSnapshot) => void) => () => void,
  getSnapshot: () => RemovedUsersSnapshot,
  openAddParticipant: () => void,
  dispose: () => void
};

async function createDefaultChatSource(options: {
  tab: RemovedUsersTabBridge,
  chatId: ChatId,
  middleware: Middleware
}) {
  const {default: createSource} = await import('@components/sidebarRight/tabs/chatRemovedUsersSource');
  return createSource(options as unknown as Parameters<typeof createSource>[0]);
}

async function createDefaultCommunitySource(options: {
  tab: RemovedUsersTabBridge,
  communityId: ChatId,
  middleware: Middleware
}) {
  const {default: createSource} = await import('@components/sidebarRight/tabs/communityRemovedUsersSource');
  return createSource(options as unknown as Parameters<typeof createSource>[0]);
}

const defaultSourceFactories: RemovedUsersSourceFactories = {
  chat: createDefaultChatSource,
  community: createDefaultCommunitySource
};

export function createRemovedUsersController(options: {
  tab: RemovedUsersTabBridge,
  payload: RemovedUsersPayload,
  sourceFactories?: RemovedUsersSourceFactories,
  getSubtitleForElement?: (peerId: PeerId) => Promise<HTMLElement | DocumentFragment | undefined>,
  onError?: (error: unknown) => void
}): RemovedUsersController {
  const listeners = new Set<(snapshot: RemovedUsersSnapshot) => void>();
  const sourceFactories = options.sourceFactories || defaultSourceFactories;
  let snapshot: RemovedUsersSnapshot = {
    canChangePermissions: false,
    isLoading: true,
    isReady: false
  };
  let source: RemovedUsersSource;
  let selector: AppSelectPeers;
  let disposed = false;
  let started = false;

  const emit = () => listeners.forEach((listener) => listener(snapshot));
  const setSnapshot = (next: Partial<RemovedUsersSnapshot>) => {
    snapshot = {...snapshot, ...next};
    emit();
  };
  const isAlive = () => !disposed && options.tab.middleware();

  const start = async() => {
    if(started || disposed) return;
    started = true;

    try {
      source = 'communityId' in options.payload ?
        await sourceFactories.community({
          tab: options.tab,
          communityId: options.payload.communityId,
          middleware: options.tab.middleware
        }) :
        await sourceFactories.chat({
          tab: options.tab,
          chatId: options.payload.chatId,
          middleware: options.tab.middleware
        });
      if(!isAlive()) return;

      options.tab.container.classList.add('edit-peer-container', 'removed-users-container');
      const result = source.createSelector({
        appendTo: options.tab.content,
        managers: options.tab.managers,
        middleware: options.tab.middleware,
        getSubtitleForElement: options.getSubtitleForElement
      });
      selector = result.selector;
      selector.scrollable.container.querySelector('.gradient-delimiter')?.remove();
      source.attachSelectorBehavior(selector);
      setSnapshot({
        source,
        selector,
        canChangePermissions: source.canChangePermissions,
        caption: source.caption,
        isReady: true
      });
      void result.loadPromise.then(() => {
        if(isAlive()) setSnapshot({isLoading: false});
      });
    } catch(error) {
      if(!disposed) {
        setSnapshot({error, isLoading: false});
        options.onError?.(error);
      }
    }
  };

  return {
    start,
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    openAddParticipant() {
      source?.openAddParticipant();
    },
    dispose() {
      if(disposed) return;
      disposed = true;
      selector?.destroy();
      selector?.container.remove();
      options.tab.container.classList.remove('edit-peer-container', 'removed-users-container');
      listeners.clear();
    }
  };
}
