import '@helpers/peerIdPolyfill';
import type {ChatInviteImporter, User} from '@layer';
import type {Middleware} from '@helpers/middleware';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import type {UiManagers} from '@/vue/adapters/managers';

export type ChatRequestsManager = {
  appChatInvitesManager: Pick<UiManagers['appChatInvitesManager'], 'getChatInviteImporters'>,
  appChatsManager: Pick<UiManagers['appChatsManager'], 'isBroadcast' | 'hideChatJoinRequest'>
};

export type ChatRequestsTabBridge = VueTabBridge & {
  container: HTMLElement,
  title: HTMLElement,
  middleware: Middleware,
  eventListener: {
    addEventListener: (name: 'close', callback: () => void, options?: boolean | AddEventListenerOptions) => void,
    removeEventListener: (name: 'close', callback: () => void) => void,
    dispatchEvent: (name: 'finish', changedLength: number) => void
  }
};

export type ChatRequestRow = {
  peerId: PeerId,
  title: string,
  username?: string,
  date: number
};

export type ChatRequestsSnapshot = {
  rows: ChatRequestRow[],
  isLoading: boolean,
  isEnd: boolean,
  query: string,
  actionPeerId?: PeerId
};

export type ChatRequestsNavigation = {
  openPeer: (peerId: PeerId) => MaybePromise<unknown>
};

export type ChatRequestsControllerOptions = {
  chatId: ChatId,
  managers: ChatRequestsManager,
  onError?: (error: unknown) => void
};

export type ChatRequestsController = {
  getSnapshot: () => ChatRequestsSnapshot,
  subscribe: (listener: (snapshot: ChatRequestsSnapshot) => void) => () => void,
  load: (query?: string) => Promise<boolean>,
  loadMore: () => Promise<boolean>,
  toggleRequest: (peerId: PeerId, approved: boolean) => Promise<boolean>,
  getChangedLength: () => number,
  dispose: () => void
};

const PAGE_SIZE = 50;

function getUserTitle(user: User | undefined, peerId: PeerId) {
  if(!user || user._ === 'userEmpty') return String(peerId);

  return [user.first_name, user.last_name].filter(Boolean).join(' ') || String(peerId);
}

function getUserUsername(user: User | undefined) {
  return user && user._ !== 'userEmpty' ? user.username : undefined;
}

function createRow(importer: ChatInviteImporter, users: User[]): ChatRequestRow {
  const peerId = (importer.user_id as UserId).toPeerId(false);
  const user = users.find((candidate) => String(candidate.id) === String(importer.user_id));

  return {
    peerId,
    title: getUserTitle(user, peerId),
    username: getUserUsername(user),
    date: importer.date
  };
}

export function createChatRequestsController(
  options: ChatRequestsControllerOptions
): ChatRequestsController {
  const listeners = new Set<(snapshot: ChatRequestsSnapshot) => void>();
  let rows: ChatRequestRow[] = [];
  let isLoading = false;
  let isEnd = false;
  let query = '';
  let actionPeerId: PeerId | undefined;
  let changedLength = 0;
  let disposed = false;
  let generation = 0;
  let queuedLoad = false;

  const getSnapshot = (): ChatRequestsSnapshot => ({
    rows,
    isLoading,
    isEnd,
    query,
    actionPeerId
  });

  const emit = () => {
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const load = async(nextQuery = query): Promise<boolean> => {
    if(disposed) return false;

    if(nextQuery !== query) {
      query = nextQuery;
      rows = [];
      isEnd = false;
      generation++;
      emit();
    }

    if(isLoading) {
      queuedLoad = true;
      return false;
    }

    if(isEnd) return false;

    const requestGeneration = generation;
    const lastRow = rows[rows.length - 1];
    isLoading = true;
    emit();

    try {
      const result = await options.managers.appChatInvitesManager.getChatInviteImporters({
        chatId: options.chatId,
        limit: PAGE_SIZE,
        offsetDate: lastRow?.date,
        offsetUserId: lastRow?.peerId as UserId,
        q: query,
        requested: true
      });

      if(disposed || requestGeneration !== generation) return false;

      rows = rows.concat(result.importers.map((importer) => createRow(importer, result.users)));
      isEnd = result.importers.length < PAGE_SIZE;
      return true;
    } catch(error) {
      options.onError?.(error);
      return false;
    } finally {
      isLoading = false;
      emit();

      if(queuedLoad && !disposed) {
        queuedLoad = false;
        void load(query);
      }
    }
  };

  return {
    getSnapshot,

    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },

    load,

    loadMore() {
      return load(query);
    },

    async toggleRequest(peerId, approved) {
      if(disposed || actionPeerId !== undefined || !rows.some((row) => row.peerId === peerId)) {
        return false;
      }

      actionPeerId = peerId;
      emit();

      try {
        await options.managers.appChatsManager.hideChatJoinRequest(
          options.chatId,
          peerId as UserId,
          approved
        );
        rows = rows.filter((row) => row.peerId !== peerId);
        changedLength++;
        return true;
      } catch(error) {
        options.onError?.(error);
        return false;
      } finally {
        actionPeerId = undefined;
        emit();
      }
    },

    getChangedLength: () => changedLength,

    dispose() {
      if(disposed) return;

      disposed = true;
      listeners.clear();
    }
  };
}
