import apiManagerProxy from '@lib/apiManagerProxy';
import {getProfilePeerName} from '@components/profile/profilePresentation';

export const QUICK_SWITCHER_KINDS = Object.freeze({
  SAVED: 'saved',
  DIALOG: 'dialog',
  FOLDER: 'folder',
  ACTION: 'action'
});

export const DEFAULT_QUICK_ACTIONS = Object.freeze([
  {
    id: 'action:settings',
    actionId: 'settings',
    kind: QUICK_SWITCHER_KINDS.ACTION,
    title: 'Settings',
    subtitle: 'Open application settings',
    keywords: 'preferences options account privacy notifications',
    icon: 'settings'
  },
  {
    id: 'action:downloads',
    actionId: 'downloads',
    kind: QUICK_SWITCHER_KINDS.ACTION,
    title: 'Downloads',
    subtitle: 'View active and completed downloads',
    keywords: 'files transfers queue history',
    icon: 'download'
  },
  {
    id: 'action:new_group',
    actionId: 'new_group',
    kind: QUICK_SWITCHER_KINDS.ACTION,
    title: 'New Group',
    subtitle: 'Create a new group chat',
    keywords: 'create chat members',
    icon: 'newgroup'
  },
  {
    id: 'action:export_data',
    actionId: 'export_data',
    kind: QUICK_SWITCHER_KINDS.ACTION,
    title: 'Export Data',
    subtitle: 'Export chats and account data',
    keywords: 'takeout backup archive history',
    icon: 'forward'
  },
  {
    id: 'action:keyboard_shortcuts',
    actionId: 'keyboard_shortcuts',
    kind: QUICK_SWITCHER_KINDS.ACTION,
    title: 'Keyboard Shortcuts',
    subtitle: 'Show desktop keyboard shortcuts',
    keywords: 'hotkeys keys legend help',
    icon: 'keyboard',
    shortcut: '?'
  }
]);

export function fuzzyScore(rawQuery, rawText) {
  const query = String(rawQuery || '').trim().toLowerCase();
  if(!query) {
    return 1;
  }
  const text = String(rawText || '').trim().toLowerCase();
  if(!text) {
    return 0;
  }
  if(text === query) {
    return 1000;
  }
  if(text.startsWith(query)) {
    return 700 + Math.max(0, 100 - (text.length - query.length));
  }
  const substringIndex = text.indexOf(query);
  if(substringIndex !== -1) {
    const atWordBoundary = substringIndex === 0 || /[\s\-_/@.]/.test(text[substringIndex - 1]);
    return (atWordBoundary ? 500 : 350) + Math.max(0, 80 - substringIndex);
  }

  let qi = 0;
  let score = 0;
  let consecutive = 0;
  for(let ti = 0; ti < text.length && qi < query.length; ti += 1) {
    if(text[ti] === query[qi]) {
      const atBoundary = ti === 0 || /[\s\-_/@.]/.test(text[ti - 1]);
      consecutive += 1;
      score += 12 + consecutive * 6 + (atBoundary ? 18 : 0);
      qi += 1;
    } else {
      consecutive = 0;
    }
  }
  if(qi < query.length) {
    return 0;
  }
  return Math.max(1, score - Math.min(40, text.length - query.length));
}

function extractFolderTitle(folderItem, index) {
  if(!folderItem) {
    return `Folder ${index + 1}`;
  }
  const filterTitle = folderItem.filter?.title;
  if(typeof filterTitle === 'string' && filterTitle.trim()) {
    return filterTitle.trim();
  }
  if(filterTitle && typeof filterTitle.text === 'string' && filterTitle.text.trim()) {
    return filterTitle.text.trim();
  }
  if(typeof folderItem.name === 'string' && folderItem.name.trim()) {
    return folderItem.name.trim();
  }
  return folderItem.id === 0 ? 'All Chats' : `Folder ${index + 1}`;
}

function buildFolderItems(folderItems = []) {
  return folderItems.map((folderItem, index) => {
    const title = extractFolderTitle(folderItem, index);
    const shortcut = index < 8 ? `Alt+${index + 1}` : (index === folderItems.length - 1 ? 'Alt+9' : undefined);
    return {
      id: `folder:${folderItem.id}`,
      kind: QUICK_SWITCHER_KINDS.FOLDER,
      folderId: folderItem.id,
      folderIndex: index,
      title,
      subtitle: folderItem.chatsCount > 0 ? `${folderItem.chatsCount} chats` : 'Chat folder',
      keywords: `folder filter tab ${title}`,
      icon: 'folder',
      shortcut,
      baseRank: 20 - Math.min(15, index)
    };
  });
}

function buildSavedItem(myId) {
  if(myId === undefined || myId === null) {
    return null;
  }
  return {
    id: `saved:${myId}`,
    kind: QUICK_SWITCHER_KINDS.SAVED,
    peerId: myId,
    title: 'Saved Messages',
    subtitle: 'Personal cloud notes & bookmarks',
    keywords: 'saved messages notes bookmarks self me',
    icon: 'saved',
    shortcut: 'Ctrl+0',
    baseRank: 45
  };
}

function rankItem(item, query) {
  if(!query) {
    return item.baseRank || 0;
  }
  const titleScore = fuzzyScore(query, item.title);
  const handleScore = item.handle ? Math.round(fuzzyScore(query, item.handle) * 0.9) : 0;
  const keywordScore = item.keywords ? Math.round(fuzzyScore(query, item.keywords) * 0.65) : 0;
  const subtitleScore = item.subtitle ? Math.round(fuzzyScore(query, item.subtitle) * 0.45) : 0;
  const best = Math.max(titleScore, handleScore, keywordScore, subtitleScore);
  if(best <= 0) {
    return 0;
  }
  return best + (item.baseRank || 0) * 0.1;
}

export function createQuickSwitcherController({
  managers,
  foldersSource,
  myId,
  dialogs,
  actions = DEFAULT_QUICK_ACTIONS,
  maxResults = 40,
  getPeer = (peerId) => apiManagerProxy.getPeer(peerId),
  onSelectPeer,
  onSelectFolder,
  onRunAction,
  onClose
} = {}) {
  let query = '';
  let loading = false;
  let selectedIndex = 0;
  let disposed = false;
  let dialogItems = Array.isArray(dialogs) ? dialogs.map(normalizeProvidedDialog) : [];
  let folderItems = buildFolderItems(foldersSource?.getSnapshot?.().folderItems || []);
  const savedItem = buildSavedItem(myId);
  const actionItems = actions.map((action, index) => ({
    ...action,
    kind: QUICK_SWITCHER_KINDS.ACTION,
    baseRank: 15 - Math.min(10, index)
  }));
  const listeners = new Set();

  function normalizeProvidedDialog(dialog, index = 0) {
    return {
      id: `dialog:${dialog.peerId}`,
      kind: QUICK_SWITCHER_KINDS.DIALOG,
      peerId: dialog.peerId,
      title: dialog.title || String(dialog.peerId),
      handle: dialog.username ? `@${dialog.username.replace(/^@/, '')}` : '',
      subtitle: dialog.username ? `@${dialog.username.replace(/^@/, '')}` : (dialog.subtitle || 'Chat'),
      keywords: dialog.keywords || '',
      unreadCount: dialog.unreadCount || 0,
      pinned: !!dialog.pinned,
      icon: 'message',
      baseRank: (dialog.pinned ? 40 : 30) - Math.min(25, index * 0.25)
    };
  }

  function getAllCandidates() {
    const result = [];
    if(savedItem) {
      result.push(savedItem);
    }
    for(const item of dialogItems) {
      if(savedItem && item.peerId === savedItem.peerId) {
        continue;
      }
      result.push(item);
    }
    for(const item of folderItems) {
      result.push(item);
    }
    for(const item of actionItems) {
      result.push(item);
    }
    return result;
  }

  function computeItems() {
    const normalizedQuery = query.trim();
    const candidates = getAllCandidates();
    if(!normalizedQuery) {
      return candidates
        .slice()
        .sort((a, b) => (b.baseRank || 0) - (a.baseRank || 0))
        .slice(0, maxResults);
    }
    const scored = [];
    for(const item of candidates) {
      const score = rankItem(item, normalizedQuery);
      if(score > 0) {
        scored.push({item, score});
      }
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, maxResults).map(({item}) => item);
  }

  let items = computeItems();

  function buildSnapshot() {
    const clampedIndex = items.length ? Math.max(0, Math.min(selectedIndex, items.length - 1)) : -1;
    selectedIndex = clampedIndex === -1 ? 0 : clampedIndex;
    return {
      query,
      loading,
      items,
      selectedIndex: clampedIndex,
      activeItem: clampedIndex >= 0 ? items[clampedIndex] : null
    };
  }

  let snapshot = buildSnapshot();

  function emit() {
    if(disposed) {
      return;
    }
    items = computeItems();
    snapshot = buildSnapshot();
    for(const listener of listeners) {
      listener(snapshot);
    }
  }

  async function load() {
    if(disposed) {
      return;
    }
    if(foldersSource?.getSnapshot) {
      folderItems = buildFolderItems(foldersSource.getSnapshot().folderItems || []);
    }
    if(!managers?.dialogsStorage?.getDialogs) {
      emit();
      return;
    }
    loading = true;
    emit();
    try {
      const result = await managers.dialogsStorage.getDialogs({
        filterId: 0,
        limit: 80,
        forceLocal: true
      });
      if(disposed) {
        return;
      }
      const rawDialogs = result?.dialogs || [];
      const resolved = await Promise.all(rawDialogs.map(async(dialog, index) => {
        const peerId = dialog.peerId;
        let title = '';
        let username = '';
        try {
          let peer = getPeer?.(peerId);
          if(!peer && managers.appPeersManager?.getPeer) {
            peer = await managers.appPeersManager.getPeer(peerId);
          }
          title = getProfilePeerName(peer);
          if(managers.appPeersManager?.getPeerUsername) {
            username = await managers.appPeersManager.getPeerUsername(peerId);
          } else if(peer?.username) {
            username = peer.username;
          }
        } catch{
          // Fall back to peerId label if peer metadata is not loaded yet.
        }
        return normalizeProvidedDialog({
          peerId,
          title: title || String(peerId),
          username,
          unreadCount: dialog.unread_count || 0,
          pinned: !!dialog.pFlags?.pinned
        }, index);
      }));
      if(disposed) {
        return;
      }
      dialogItems = resolved;
    } catch{
      // Keep folders, saved messages, and actions usable even if dialog fetch fails.
    } finally {
      if(!disposed) {
        loading = false;
        emit();
      }
    }
  }

  function setQuery(nextQuery) {
    const value = typeof nextQuery === 'string' ? nextQuery : '';
    if(value === query) {
      return;
    }
    query = value;
    selectedIndex = 0;
    emit();
  }

  function moveSelection(delta) {
    if(!items.length) {
      return;
    }
    selectedIndex = (selectedIndex + delta + items.length) % items.length;
    snapshot = buildSnapshot();
    for(const listener of listeners) {
      listener(snapshot);
    }
  }

  function selectIndex(index) {
    if(!items.length) {
      return;
    }
    const clamped = Math.max(0, Math.min(index, items.length - 1));
    if(clamped === selectedIndex) {
      return;
    }
    selectedIndex = clamped;
    snapshot = buildSnapshot();
    for(const listener of listeners) {
      listener(snapshot);
    }
  }

  function confirmSelection(index = selectedIndex) {
    const item = items[index];
    if(!item) {
      return false;
    }
    if(item.kind === QUICK_SWITCHER_KINDS.SAVED || item.kind === QUICK_SWITCHER_KINDS.DIALOG) {
      onSelectPeer?.(item.peerId, item);
    } else if(item.kind === QUICK_SWITCHER_KINDS.FOLDER) {
      onSelectFolder?.(item.folderId, item.folderIndex, item);
    } else if(item.kind === QUICK_SWITCHER_KINDS.ACTION) {
      onRunAction?.(item.actionId, item);
    }
    onClose?.();
    return true;
  }

  function handleKeyDown(event) {
    if(!event) {
      return false;
    }
    if(event.key === 'ArrowDown') {
      event.preventDefault?.();
      moveSelection(1);
      return true;
    }
    if(event.key === 'ArrowUp') {
      event.preventDefault?.();
      moveSelection(-1);
      return true;
    }
    if(event.key === 'Home') {
      event.preventDefault?.();
      selectIndex(0);
      return true;
    }
    if(event.key === 'End') {
      event.preventDefault?.();
      selectIndex(items.length - 1);
      return true;
    }
    if(event.key === 'Enter') {
      event.preventDefault?.();
      return confirmSelection();
    }
    if(event.key === 'Escape') {
      event.preventDefault?.();
      onClose?.();
      return true;
    }
    return false;
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function getSnapshot() {
    return snapshot;
  }

  function dispose() {
    if(disposed) {
      return;
    }
    disposed = true;
    listeners.clear();
  }

  return {
    load,
    getSnapshot,
    subscribe,
    setQuery,
    moveSelection,
    selectIndex,
    confirmSelection,
    handleKeyDown,
    dispose
  };
}
