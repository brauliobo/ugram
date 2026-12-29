import {isDeletedOrUnavailableError} from '@helpers/isDeletedOrUnavailableError';

export function createUserProfileDialogController({peerId, close, actions}) {
  const invoke = (action, {closeAfter = false} = {}) => async(...args) => {
    const callback = actions[action];
    if(typeof callback !== 'function') return;
    await callback(peerId, ...args);
    if(closeAfter) {
      close();
    }
  };

  return {
    addContact: invoke('addContact', {closeAfter: true}),
    birthday: invoke('birthday'),
    block: invoke('block'),
    call: invoke('call', {closeAfter: true}),
    edit: invoke('edit', {closeAfter: true}),
    message: invoke('message', {closeAfter: true}),
    copy: invoke('copy'),
    location: invoke('location'),
    openAvatar: invoke('openAvatar'),
    openBotApp: invoke('openBotApp', {closeAfter: true}),
    openBotPrivacy: invoke('openBotPrivacy'),
    openCommunity: invoke('openCommunity', {closeAfter: true}),
    openGift: invoke('openGift'),
    openPersonalChannel: invoke('openPersonalChannel', {closeAfter: true}),
    openPosts: invoke('openPosts', {closeAfter: true}),
    openSavedMusic: invoke('openSavedMusic', {closeAfter: true}),
    openSection: invoke('openSection', {closeAfter: true}),
    openStories: invoke('openStories', {closeAfter: true}),
    openStory: invoke('openStory', {closeAfter: true}),
    qr: invoke('qr'),
    rating: invoke('rating'),
    report: invoke('report'),
    share: invoke('share'),
    toggleMute: invoke('toggleMute'),
    unblock: invoke('unblock')
  };
}

export function createUserProfileDialogViewController({
  actionController,
  load,
  peerId,
  subscribe
}) {
  let disposed = false;
  let requestId = 0;
  let snapshot = {
    capabilities: {},
    entries: [],
    error: undefined,
    isDeleted: false,
    loading: true,
    muted: false,
    name: '',
    peerId,
    pinnedGifts: [],
    status: '',
    stories: [],
    unavailable: false
  };
  const listeners = new Set();
  const publish = (nextSnapshot) => {
    snapshot = nextSnapshot;
    listeners.forEach((listener) => listener(snapshot));
  };
  const refresh = async() => {
    if(disposed) return;
    const currentRequestId = ++requestId;
    if(!snapshot.loading && snapshot.error) {
      publish({...snapshot, error: undefined, loading: true});
    }
    try {
      const loaded = await load();
      if(disposed || currentRequestId !== requestId) return;
      const isDeleted = !!loaded?.isDeleted;
      const unavailable = !!(loaded?.unavailable || isDeleted);
      publish({
        ...snapshot,
        ...loaded,
        capabilities: loaded?.capabilities || {},
        entries: loaded?.entries || [],
        error: unavailable ? undefined : loaded?.error,
        isDeleted,
        loading: false,
        pinnedGifts: loaded?.pinnedGifts || [],
        stories: loaded?.stories || [],
        unavailable
      });
    } catch(error) {
      if(disposed || currentRequestId !== requestId) return;
      const deletedOrUnavailable = isDeletedOrUnavailableError(error);
      publish({
        ...snapshot,
        capabilities: deletedOrUnavailable ? {} : snapshot.capabilities,
        entries: deletedOrUnavailable ? [] : snapshot.entries,
        error: deletedOrUnavailable ? undefined : error,
        isDeleted: deletedOrUnavailable,
        loading: false,
        pinnedGifts: deletedOrUnavailable ? [] : snapshot.pinnedGifts,
        stories: deletedOrUnavailable ? [] : snapshot.stories,
        unavailable: deletedOrUnavailable
      });
    }
  };
  const removeSubscription = subscribe?.(() => void refresh());

  return {
    dispose() {
      if(disposed) return;
      disposed = true;
      requestId++;
      removeSubscription?.();
      listeners.clear();
    },
    getSnapshot: () => snapshot,
    refresh,
    async runAction(action, value) {
      const handler = actionController?.[action];
      if(typeof handler !== 'function') return;
      try {
        await handler(value);
        if(disposed) return;
        if(action === 'toggleMute') {
          publish({...snapshot, muted: value});
        }
      } catch(error) {
        if(!disposed && !isDeletedOrUnavailableError(error)) {
          console.error('user profile dialog action error', action, error);
        }
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}

export function getUserProfileDialogMoreActions() {
  return [{
    action: 'edit',
    capability: 'editContact',
    icon: 'edit',
    text: 'Edit'
  }, {
    action: 'share',
    capability: 'shareContact',
    icon: 'forward',
    text: 'ShareContact'
  }, {
    action: 'report',
    capability: 'report',
    icon: 'flag',
    text: 'ReportChat'
  }];
}
