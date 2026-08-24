import type {Chat, ChatFull, MessagesAllStickers, StickerSet} from '@layer';
import getGroupStickerSet from '@appManagers/utils/chats/getGroupStickerSet';
import type {Middleware} from '@helpers/middleware';
import type SidebarSlider from '@components/slider';
import type {AppManagers} from '@lib/managers';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {RootScopeEventSource} from '@/vue/adapters/rootScope';

const SEARCH_DEBOUNCE = 300;

export type GroupStickersPayload = {
  chatId: ChatId,
  isEmoji?: boolean
};

export type GroupStickersTabBridge = VueTabBridge & {
  container: HTMLElement,
  title: HTMLElement,
  middleware: Middleware,
  slider: SidebarSlider,
  managers?: AppManagers
};

export type GroupStickersThumbRenderer = (set: StickerSet.stickerSet, host: HTMLElement) => MaybePromise<void>;

export type GroupStickersManagers = {
  appChatsManager: {
    getChat: (chatId: ChatId) => MaybePromise<Chat>,
    setGroupStickerSet: (chatId: ChatId, stickerSet?: StickerSet.stickerSet, isEmoji?: boolean) => MaybePromise<unknown>
  },
  appProfileManager: {
    getChatFull: (chatId: ChatId) => MaybePromise<ChatFull>
  },
  appStickersManager: {
    getAllStickers: () => MaybePromise<MessagesAllStickers.messagesAllStickers>,
    getEmojiStickers: () => MaybePromise<MessagesAllStickers.messagesAllStickers>,
    getStickerSet: (shortName: string) => MaybePromise<{set?: StickerSet.stickerSet}>
  },
  getAppConfig: () => MaybePromise<Partial<MTAppConfig>>
};

export type GroupStickersSnapshot = {
  status: 'loading' | 'ready' | 'error',
  isLoading: boolean,
  chat?: Chat,
  currentSet?: StickerSet.stickerSet,
  foundSet?: StickerSet.stickerSet,
  sets: StickerSet.stickerSet[],
  appConfig: Partial<MTAppConfig>,
  query: string,
  searching: boolean,
  searchFinished: boolean,
  error?: unknown
};

export type GroupStickersApplyResult = 'applied' | 'level-required' | 'failed' | 'disposed';

export type GroupStickersController = {
  getSnapshot: () => GroupStickersSnapshot,
  subscribe: (listener: (snapshot: GroupStickersSnapshot) => void) => () => void,
  load: () => Promise<boolean>,
  setQuery: (value: string) => void,
  applySet: (set?: StickerSet.stickerSet) => Promise<GroupStickersApplyResult>,
  dispose: () => void
};

export type GroupStickersControllerOptions = {
  payload: GroupStickersPayload,
  managers: GroupStickersManagers,
  eventSource?: RootScopeEventSource,
  onError?: (error: unknown) => void
};

export function extractStickerSetShortName(value: string) {
  const trimmed = value.trim();
  const match = /(?:^|\/)(?:addstickers|addemoji)\/([a-zA-Z0-9_]+)/.exec(trimmed);
  if(match) return match[1];

  return /^@?[a-zA-Z0-9_]+$/.test(trimmed) ? trimmed.replace(/^@/, '') : '';
}

function isCurrentSet(currentSet: StickerSet.stickerSet | undefined, set: StickerSet.stickerSet | undefined) {
  return !!currentSet && !!set && currentSet.id === set.id;
}

export function createGroupStickersController(
  options: GroupStickersControllerOptions
): GroupStickersController {
  const isEmoji = !!options.payload.isEmoji;
  const listeners = new Set<(snapshot: GroupStickersSnapshot) => void>();
  const eventSource = options.eventSource;
  let disposed = false;
  let loaded = false;
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  let searchRequestId = 0;
  let snapshot: GroupStickersSnapshot = {
    status: 'loading',
    isLoading: true,
    sets: [],
    appConfig: {},
    query: '',
    searching: false,
    searchFinished: false
  };

  const emit = () => {
    if(disposed) return;

    snapshot = {
      ...snapshot,
      sets: [...snapshot.sets]
    };
    listeners.forEach((listener) => listener(snapshot));
  };

  const reportError = (error: unknown) => {
    if(disposed) return;

    snapshot = {
      ...snapshot,
      status: 'error',
      isLoading: false,
      error
    };
    options.onError?.(error);
    emit();
  };

  const updateCurrentSet = async() => {
    const chatFull = await options.managers.appProfileManager.getChatFull(options.payload.chatId);
    if(disposed) return;

    snapshot = {
      ...snapshot,
      currentSet: getGroupStickerSet(chatFull, isEmoji)
    };
    emit();
  };

  const updateChat = async() => {
    const chat = await options.managers.appChatsManager.getChat(options.payload.chatId);
    if(disposed) return;

    snapshot = {...snapshot, chat};
    emit();
  };

  const onChatFullUpdate = (chatId: ChatId) => {
    if(!loaded || chatId !== options.payload.chatId) return;
    void updateCurrentSet().catch((error) => reportError(error));
  };

  const onChatUpdate = (chatId: ChatId) => {
    if(!loaded || chatId !== options.payload.chatId) return;
    void updateChat().catch((error) => reportError(error));
  };

  eventSource?.addEventListener('chat_full_update', onChatFullUpdate);
  eventSource?.addEventListener('chat_update', onChatUpdate);

  const load = async() => {
    if(disposed) return false;

    snapshot = {
      ...snapshot,
      status: 'loading',
      isLoading: true,
      error: undefined
    };
    emit();

    try {
      const [chatFull, chat, appConfig, allStickers] = await Promise.all([
        options.managers.appProfileManager.getChatFull(options.payload.chatId),
        options.managers.appChatsManager.getChat(options.payload.chatId),
        options.managers.getAppConfig(),
        isEmoji ?
          options.managers.appStickersManager.getEmojiStickers() :
          options.managers.appStickersManager.getAllStickers()
      ]);
      if(disposed) return false;

      loaded = true;
      snapshot = {
        ...snapshot,
        status: 'ready',
        isLoading: false,
        chat,
        currentSet: getGroupStickerSet(chatFull, isEmoji),
        sets: allStickers.sets,
        appConfig,
        query: getGroupStickerSet(chatFull, isEmoji)?.short_name || '',
        error: undefined
      };
      emit();
      return true;
    } catch(error) {
      reportError(error);
      return false;
    }
  };

  const setQuery = (value: string) => {
    if(disposed) return;

    searchRequestId++;
    if(searchTimer) clearTimeout(searchTimer);
    snapshot = {
      ...snapshot,
      query: value,
      foundSet: undefined,
      searchFinished: false
    };

    const shortName = extractStickerSetShortName(value);
    if(!shortName) {
      snapshot = {...snapshot, searching: false};
      emit();
      return;
    }

    const requestId = searchRequestId;
    snapshot = {...snapshot, searching: true};
    emit();
    searchTimer = setTimeout(async() => {
      try {
        const stickerSet = await options.managers.appStickersManager.getStickerSet(shortName);
        if(disposed || requestId !== searchRequestId) return;

        const set = stickerSet?.set;
        snapshot = {
          ...snapshot,
          foundSet: set && !!set.pFlags?.emojis === isEmoji ? set : undefined,
          searching: false,
          searchFinished: true
        };
        emit();
      } catch(error) {
        if(disposed || requestId !== searchRequestId) return;

        snapshot = {...snapshot, searching: false, searchFinished: true};
        options.onError?.(error);
        emit();
      }
    }, SEARCH_DEBOUNCE);
  };

  const applySet = async(set?: StickerSet.stickerSet): Promise<GroupStickersApplyResult> => {
    if(disposed) return 'disposed';

    const requiredLevel = snapshot.appConfig.group_emoji_stickers_level_min ?? 0;
    const chatLevel = snapshot.chat && 'level' in snapshot.chat ? snapshot.chat.level || 0 : 0;
    if(set && isEmoji && chatLevel < requiredLevel) return 'level-required';

    try {
      await options.managers.appChatsManager.setGroupStickerSet(options.payload.chatId, set, isEmoji);
      if(disposed) return 'disposed';

      const nextQuery = set?.short_name || '';
      snapshot = {
        ...snapshot,
        currentSet: set,
        query: snapshot.query
      };
      emit();
      if(extractStickerSetShortName(snapshot.query) !== nextQuery) setQuery(nextQuery);
      return 'applied';
    } catch(error) {
      options.onError?.(error);
      return 'failed';
    }
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load,
    setQuery,
    applySet,
    dispose() {
      if(disposed) return;

      disposed = true;
      searchRequestId++;
      if(searchTimer) clearTimeout(searchTimer);
      eventSource?.removeEventListener('chat_full_update', onChatFullUpdate);
      eventSource?.removeEventListener('chat_update', onChatUpdate);
      listeners.clear();
    }
  };
}

export function isGroupStickerSetCurrent(
  currentSet: StickerSet.stickerSet | undefined,
  set: StickerSet.stickerSet | undefined
) {
  return isCurrentSet(currentSet, set);
}
