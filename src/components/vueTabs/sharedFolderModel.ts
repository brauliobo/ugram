import type {Chat, DialogFilter, ExportedChatlistInvite, User} from '@layer';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import hasRights from '@appManagers/utils/chats/hasRights';
import type {Middleware} from '@helpers/middleware';
import type ListenerSetter from '@helpers/listenerSetter';
import type Scrollable from '@components/scrollable';
import type {AppManagers} from '@lib/managers';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';

export type SharedFolderPayload = {
  filter: DialogFilter.dialogFilterChatlist,
  chatlistInvite?: ExportedChatlistInvite
};

export type SharedFolderTabBridge = VueTabBridge & {
  container: HTMLElement,
  content: HTMLElement,
  title: HTMLElement,
  listenerSetter: ListenerSetter,
  middleware: Middleware,
  managers: AppManagers,
  scrollable: Scrollable
};

export type SharedFolderManagers = {
  appPeersManager: {
    getPeer: (peerId: PeerId) => MaybePromise<Chat | User>
  },
  filtersStorage: {
    deleteExportedInvite: (id: number, slug: string) => MaybePromise<unknown>,
    editExportedInvite: (id: number, slug: string, peerIds: PeerId[], title: string) => MaybePromise<ExportedChatlistInvite>
  }
};

export type SharedFolderSelector = {
  list: HTMLElement,
  scrollable: Pick<Scrollable, 'attachBorderListeners' | 'prepend'>,
  selected: Set<PeerId | string>,
  checkbox: (checked?: boolean) => HTMLInputElement,
  addInitial: (values: PeerId[]) => void,
  add: (options: {key: PeerId | string}) => boolean | void,
  remove: (key: PeerId | string) => boolean | void,
  renderResultsFunc: (peerIds: PeerId[]) => MaybePromise<void>,
  destroy: () => void
};

export type SharedFolderPrimitives = {
  createSelector: (options: {
    appendTo: HTMLElement,
    middleware: Middleware,
    managers: AppManagers,
    onChange: () => void,
    renderResultsFunc: (peerIds: PeerId[]) => Promise<void>,
    sectionName: HTMLElement,
    sectionCaption: 'SharedFolder.Edit.Subtitle'
  }) => SharedFolderSelector,
  renderDialog: (options: {
    peerId: PeerId,
    container: HTMLElement,
    middleware: Middleware,
    selected: boolean,
    checkbox: HTMLInputElement
  }) => Promise<{container: HTMLElement, subtitle: HTMLElement}>,
  createInviteLink: (options: {
    url: string,
    listenerSetter: ListenerSetter,
    onDelete: () => MaybePromise<void>
  }) => HTMLElement,
  renderFolderTitle: (title: DialogFilter.dialogFilterChatlist['title'], middleware: Middleware) => MaybePromise<Node>,
  renderChatMembers: (chat: Chat, managers: AppManagers) => MaybePromise<Node>,
  rejectSelection: (element: HTMLElement, peer: Chat | User) => void
};

export type SharedFolderSnapshot = {
  filter: DialogFilter.dialogFilterChatlist,
  chatlistInvite?: ExportedChatlistInvite,
  selectedPeerIds: PeerId[],
  peerIdsToRender: PeerId[],
  titleText: string,
  selectedCount: number,
  isDirty: boolean,
  isSaving: boolean,
  isDeleting: boolean
};

export type SharedFolderController = {
  getSnapshot: () => SharedFolderSnapshot,
  subscribe: (listener: (snapshot: SharedFolderSnapshot) => void) => () => void,
  getPeer: (peerId: PeerId) => Promise<Chat | User>,
  updateFilter: (filter: DialogFilter.dialogFilterChatlist) => void,
  canSelectPeer: (peer: Chat | User) => boolean,
  setSelection: (peerIds: (PeerId | string)[]) => void,
  save: () => Promise<ExportedChatlistInvite | undefined>,
  deleteInvite: () => Promise<void>,
  isConfirmationNeeded: () => boolean,
  dispose: () => void
};

export type SharedFolderTabProps = {
  tab: SharedFolderTabBridge,
  payload: SharedFolderPayload,
  managers: SharedFolderManagers,
  bridge: SharedFolderPrimitives,
  loadAnimation?: (container: HTMLElement) => MaybePromise<(() => void) | undefined>,
  onDelete: () => void,
  onEdit: (chatlistInvite: ExportedChatlistInvite) => void
};

export function createSharedFolderTabProps(options: SharedFolderTabProps): SharedFolderTabProps {
  return options;
}

function peerKey(peerId: PeerId | string) {
  return String(peerId);
}

function uniquePeerIds(peerIds: (PeerId | string)[]) {
  const seen = new Set<string>();
  return peerIds.filter((peerId): peerId is PeerId => {
    const key = peerKey(peerId);
    if(seen.has(key)) return false;

    seen.add(key);
    return true;
  });
}

function samePeerIds(left: PeerId[], right: PeerId[]) {
  return left.length === right.length && left.every((peerId) => right.some((otherPeerId) => peerKey(peerId) === peerKey(otherPeerId)));
}

function getIncludedPeerIds(filter: DialogFilter.dialogFilterChatlist) {
  return ((filter as DialogFilter.dialogFilterChatlist & {includePeerIds?: PeerId[]}).includePeerIds || []);
}

export function canSelectSharedFolderPeer(peer: Chat | User | undefined, hasInvite: boolean) {
  if(!peer || !hasInvite || peer._ === 'user') return false;
  return !!getPeerActiveUsernames(peer).length || hasRights(peer as Chat.channel | Chat.chat, 'invite_links');
}

export function createSharedFolderController(options: {
  payload: SharedFolderPayload,
  managers: SharedFolderManagers,
  onDelete?: () => void,
  onEdit?: (chatlistInvite: ExportedChatlistInvite) => void
}): SharedFolderController {
  const listeners = new Set<(snapshot: SharedFolderSnapshot) => void>();
  let disposed = false;
  let filter = options.payload.filter;
  let chatlistInvite = options.payload.chatlistInvite;
  let selectedPeerIds = uniquePeerIds(chatlistInvite?.peers.map(getPeerId) || []);
  let isSaving = false;
  let isDeleting = false;

  const getSnapshot = (): SharedFolderSnapshot => ({
    filter,
    chatlistInvite,
    selectedPeerIds: [...selectedPeerIds],
    peerIdsToRender: uniquePeerIds(selectedPeerIds.concat(getIncludedPeerIds(filter))),
    titleText: filter.title.text,
    selectedCount: selectedPeerIds.length,
    isDirty: !!chatlistInvite && !samePeerIds(selectedPeerIds, chatlistInvite.peers.map(getPeerId)),
    isSaving,
    isDeleting
  });

  const emit = () => {
    if(disposed) return;
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const setBusy = (saving: boolean, deleting: boolean) => {
    isSaving = saving;
    isDeleting = deleting;
    emit();
  };

  return {
    getSnapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async getPeer(peerId) {
      return Promise.resolve(options.managers.appPeersManager.getPeer(peerId));
    },
    updateFilter(nextFilter) {
      if(nextFilter.id !== filter.id) return;
      filter = nextFilter;
      emit();
    },
    canSelectPeer(peer) {
      return canSelectSharedFolderPeer(peer, !!chatlistInvite);
    },
    setSelection(peerIds) {
      const nextPeerIds = uniquePeerIds(peerIds);
      if(samePeerIds(selectedPeerIds, nextPeerIds)) return;
      selectedPeerIds = nextPeerIds;
      emit();
    },
    async save() {
      if(!chatlistInvite || isSaving || !getSnapshot().isDirty) return undefined;
      setBusy(true, false);
      try {
        const nextInvite = await options.managers.filtersStorage.editExportedInvite(
          filter.id,
          chatlistInvite.url,
          [...selectedPeerIds],
          filter.title.text
        ) as ExportedChatlistInvite;
        chatlistInvite = nextInvite;
        options.onEdit?.(nextInvite);
        return nextInvite;
      } finally {
        setBusy(false, false);
      }
    },
    async deleteInvite() {
      if(!chatlistInvite || isDeleting) return;
      setBusy(false, true);
      try {
        await options.managers.filtersStorage.deleteExportedInvite(filter.id, chatlistInvite.url);
        options.onDelete?.();
      } finally {
        setBusy(false, false);
      }
    },
    isConfirmationNeeded() {
      return getSnapshot().isDirty;
    },
    dispose() {
      disposed = true;
      listeners.clear();
    }
  };
}
