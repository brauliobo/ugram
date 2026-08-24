import type {LangPackKey} from '@lib/langPack';
import type ListenerSetter from '@helpers/listenerSetter';
import type Scrollable from '@components/scrollable';
import type {Middleware} from '@helpers/middleware';
import type SidebarSlider from '@components/slider';
import type {StoriesContextActions, StoriesContextState} from '@components/stories/store';
import type {StoriesSelection} from '@components/stories/selection';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {LegacyAnimationData} from '@components/vueTabs/legacyAnimation';

export type MyStoriesPayload = {
  animationData?: LegacyAnimationData,
  isArchive?: boolean,
  chatId?: ChatId,
  initialAlbumId?: number
};

export type MyStoriesTabBridge = VueTabBridge & {
  container: HTMLElement,
  header: HTMLElement,
  middleware: Middleware,
  listenerSetter: ListenerSetter,
  scrollable: Scrollable
};

export type MyStoriesListHandle = {
  element: HTMLElement,
  actions: Pick<StoriesContextActions, 'load'>,
  selection?: StoriesSelection,
  state: Pick<StoriesContextState, 'canEdit'>,
  setAlbum: (albumId: number | undefined, skipAnimation?: boolean) => void,
  destroy: () => void
};

export type MyStoriesMenuHandle = {
  element: HTMLElement,
  destroy?: () => void
};

export type MyStoriesBridge = {
  createProfileList: (options: {
    payload: MyStoriesPayload,
    tab: MyStoriesTabBridge,
    onCountChange: (count: number) => void,
    onReady: () => void
  }) => MaybePromise<MyStoriesListHandle>,
  createMenu?: (options: {
    payload: MyStoriesPayload,
    tab: MyStoriesTabBridge,
    list: MyStoriesListHandle,
    onOpenArchive: () => void
  }) => MaybePromise<MyStoriesMenuHandle | undefined>,
  loadAnimation?: (container: HTMLElement, payload: MyStoriesPayload) => MaybePromise<(() => void) | undefined>
};

export type MyStoriesNavigation = {
  openArchive: (payload: MyStoriesPayload) => MaybePromise<void>,
  getArchiveCaption?: (chatId: ChatId) => MaybePromise<LangPackKey | undefined>
};

export type MyStoriesSnapshot = {
  isArchive: boolean,
  chatId?: ChatId,
  initialAlbumId?: number,
  showPlaceholder: boolean,
  placeholderVisible: boolean,
  archiveCaption?: LangPackKey,
  storyCount: number,
  isReady: boolean
};

export type MyStoriesController = {
  getSnapshot: () => MyStoriesSnapshot,
  subscribe: (listener: (snapshot: MyStoriesSnapshot) => void) => () => void,
  setReady: () => void,
  setStoryCount: (count: number) => void,
  setArchiveCaption: (caption?: LangPackKey) => void,
  dispose: () => void
};

export function createMyStoriesController(payload: MyStoriesPayload): MyStoriesController {
  const listeners = new Set<(snapshot: MyStoriesSnapshot) => void>();
  let disposed = false;
  let isReady = false;
  let storyCount = 0;
  let archiveCaption: LangPackKey | undefined = payload.isArchive && !payload.chatId ? 'ProfileStoriesArchiveHint' : undefined;

  const getSnapshot = (): MyStoriesSnapshot => ({
    isArchive: !!payload.isArchive,
    chatId: payload.chatId,
    initialAlbumId: payload.initialAlbumId,
    showPlaceholder: !(payload.isArchive && !payload.chatId),
    placeholderVisible: !(payload.isArchive && !payload.chatId) && storyCount === 0,
    archiveCaption,
    storyCount,
    isReady
  });

  const emit = () => {
    if(disposed) return;
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  return {
    getSnapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },
    setReady() {
      isReady = true;
      emit();
    },
    setStoryCount(count) {
      storyCount = count;
      emit();
    },
    setArchiveCaption(caption) {
      archiveCaption = caption;
      emit();
    },
    dispose() {
      disposed = true;
      listeners.clear();
    }
  };
}

export type MyStoriesLegacyBridgeOptions = {
  slider: SidebarSlider
};
