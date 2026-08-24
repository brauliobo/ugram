import type {InputPeer, DialogFilter} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import type {MyDialogFilter} from '@lib/storages/filters';
import copy from '@helpers/object/copy';

export type IncludedChatsType = 'included' | 'excluded';
export type IncludedChatsFilter = Extract<MyDialogFilter, DialogFilter.dialogFilter>;
export type IncludedChatsCategoryKey =
  | 'contacts'
  | 'non_contacts'
  | 'groups'
  | 'broadcasts'
  | 'bots'
  | 'exclude_muted'
  | 'exclude_archived'
  | 'exclude_read';
export type IncludedChatsSelectionKey = PeerId | IncludedChatsCategoryKey | string;

export type IncludedChatsCategory = {
  key: IncludedChatsCategoryKey,
  ico: Icon,
  icoFilled?: Icon,
  text: LangPackKey
};

const INCLUDED_CATEGORIES: IncludedChatsCategory[] = [
  {key: 'contacts', ico: 'newprivate', icoFilled: 'newprivate_filled', text: 'ChatList.Filter.Contacts'},
  {key: 'non_contacts', ico: 'noncontacts', text: 'ChatList.Filter.NonContacts'},
  {key: 'groups', ico: 'group', icoFilled: 'group_filled', text: 'ChatList.Filter.Groups'},
  {key: 'broadcasts', ico: 'newchannel', icoFilled: 'channel_filled', text: 'ChatList.Filter.Channels'},
  {key: 'bots', ico: 'bots', icoFilled: 'bot_filled', text: 'ChatList.Filter.Bots'}
];

const EXCLUDED_CATEGORIES: IncludedChatsCategory[] = [
  {key: 'exclude_muted', ico: 'mute', text: 'ChatList.Filter.MutedChats'},
  {key: 'exclude_archived', ico: 'archive', icoFilled: 'archive_filled', text: 'ChatList.Filter.Archive'},
  {key: 'exclude_read', ico: 'readchats', text: 'ChatList.Filter.ReadChats'}
];

export function getIncludedChatsCategories(type: IncludedChatsType) {
  return (type === 'included' ? INCLUDED_CATEGORIES : EXCLUDED_CATEGORIES).slice();
}

function isNumericPeerKey(key: IncludedChatsSelectionKey): key is PeerId | string {
  return typeof key === 'number' || (typeof key === 'string' && /^-?\d+$/.test(key));
}

function toPeerId(key: PeerId | string) {
  return typeof key === 'number' ? key : Number(key) as PeerId;
}

function normalizeSelectionKey(key: IncludedChatsSelectionKey): IncludedChatsSelectionKey {
  return isNumericPeerKey(key) ? toPeerId(key) : key;
}

function getPeerIds(filter: IncludedChatsFilter, type: IncludedChatsType) {
  const key = type === 'included' ? 'includePeerIds' : 'excludePeerIds';
  return (filter[key] || []).slice();
}

function getInitialSelection(filter: IncludedChatsFilter, type: IncludedChatsType) {
  const selected = new Set<IncludedChatsSelectionKey>(getPeerIds(filter, type));
  const categories = getIncludedChatsCategories(type);
  categories.forEach(({key}) => {
    if(filter.pFlags?.[key]) selected.add(key);
  });
  return selected;
}

export type IncludedChatsSnapshot = {
  selected: IncludedChatsSelectionKey[],
  peerIds: PeerId[],
  categoryKeys: IncludedChatsCategoryKey[]
};

export type IncludedChatsController = {
  getSnapshot: () => IncludedChatsSnapshot,
  subscribe: (listener: (snapshot: IncludedChatsSnapshot) => void) => () => void,
  setLimit: (limit: number) => void,
  canSelect: (key: IncludedChatsSelectionKey) => boolean,
  toggle: (key: IncludedChatsSelectionKey) => boolean,
  setPeerSelection: (peerIds: IncludedChatsSelectionKey[]) => void,
  save: () => Promise<IncludedChatsFilter>,
  dispose: () => void
};

export type IncludedChatsControllerOptions = {
  filter: IncludedChatsFilter,
  type: IncludedChatsType,
  limit?: number,
  getInputPeerById: (peerId: PeerId) => MaybePromise<InputPeer>,
  onSetFilter: (filter: IncludedChatsFilter) => void,
  onLimitReached?: () => void
};

export function createIncludedChatsController(options: IncludedChatsControllerOptions): IncludedChatsController {
  const listeners = new Set<(snapshot: IncludedChatsSnapshot) => void>();
  const draft = copy(options.filter);
  const initialPeerIds = new Set(getPeerIds(draft, options.type));
  let selected = getInitialSelection(draft, options.type);
  let limit = options.limit ?? Number.MAX_SAFE_INTEGER;

  const getSnapshot = (): IncludedChatsSnapshot => {
    const selectedArray = [...selected];
    return {
      selected: selectedArray,
      peerIds: selectedArray.filter(isNumericPeerKey).map(toPeerId),
      categoryKeys: selectedArray.filter((key) => !isNumericPeerKey(key)) as IncludedChatsCategoryKey[]
    };
  };

  const emit = () => {
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };

  const peerCount = () => [...selected].filter(isNumericPeerKey).length;

  const canSelect = (key: IncludedChatsSelectionKey) => {
    const normalizedKey = normalizeSelectionKey(key);
    if(!isNumericPeerKey(normalizedKey) || selected.has(normalizedKey) || initialPeerIds.has(toPeerId(normalizedKey))) {
      return true;
    }

    return peerCount() < limit;
  };

  const toggle = (key: IncludedChatsSelectionKey) => {
    const normalizedKey = normalizeSelectionKey(key);
    if(selected.has(normalizedKey)) {
      selected.delete(normalizedKey);
      emit();
      return true;
    }

    if(!canSelect(normalizedKey)) {
      options.onLimitReached?.();
      return false;
    }

    selected.add(normalizedKey);
    emit();
    return true;
  };

  const setPeerSelection = (peerIds: IncludedChatsSelectionKey[]) => {
    const categories = [...selected].filter((key) => !isNumericPeerKey(key));
    selected = new Set([...categories, ...peerIds.map(normalizeSelectionKey)]);
    emit();
  };

  const save = async() => {
    const snapshot = getSnapshot();
    const peerIds = snapshot.peerIds;
    const pFlags = draft.pFlags || (draft.pFlags = {});
    const isExcluded = options.type === 'excluded';

    Object.keys(pFlags).forEach((key) => {
      const shouldDelete = isExcluded ? key.startsWith('exclude_') : !key.startsWith('exclude_');
      if(shouldDelete) delete pFlags[key as keyof typeof pFlags];
    });

    snapshot.categoryKeys.forEach((key) => {
      pFlags[key] = true;
    });

    const keepPeer = isExcluded ? (peerId: PeerId) => !peerIds.includes(peerId) : (peerId: PeerId) => peerIds.includes(peerId);
    if(draft.pinnedPeerIds && draft.pinned_peers) {
      for(let i = draft.pinnedPeerIds.length - 1; i >= 0; i--) {
        if(!keepPeer(draft.pinnedPeerIds[i])) {
          draft.pinnedPeerIds.splice(i, 1);
          draft.pinned_peers.splice(i, 1);
        }
      }
    }

    const otherPeerIds = isExcluded ? draft.includePeerIds : draft.excludePeerIds;
    const otherPeers = isExcluded ? draft.include_peers : draft.exclude_peers;
    if(otherPeerIds && otherPeers) {
      for(let i = otherPeerIds.length - 1; i >= 0; i--) {
        if(peerIds.includes(otherPeerIds[i])) {
          otherPeerIds.splice(i, 1);
          otherPeers.splice(i, 1);
        }
      }
    }

    const peerIdsKey = isExcluded ? 'excludePeerIds' : 'includePeerIds';
    const peersKey = isExcluded ? 'exclude_peers' : 'include_peers';
    draft[peerIdsKey] = peerIds;
    draft[peersKey] = await Promise.all(peerIds.map((peerId) => options.getInputPeerById(peerId)));
    options.onSetFilter(draft);
    return draft;
  };

  return {
    getSnapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },
    setLimit(nextLimit) {
      limit = nextLimit;
    },
    canSelect,
    toggle,
    setPeerSelection,
    save,
    dispose() {
      listeners.clear();
    }
  };
}
