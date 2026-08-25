export function createUserProfileDialogController({peerId, close, actions}) {
  const invoke = (action, {closeAfter = false} = {}) => async(...args) => {
    await actions[action](peerId, ...args);
    if(closeAfter) {
      close();
    }
  };

  return {
    addContact: invoke('addContact', {closeAfter: true}),
    block: invoke('block'),
    call: invoke('call', {closeAfter: true}),
    edit: invoke('edit', {closeAfter: true}),
    message: invoke('message', {closeAfter: true}),
    openSection: invoke('openSection', {closeAfter: true}),
    qr: invoke('qr'),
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
    loading: true,
    muted: false,
    peerId
  };
  const listeners = new Set();
  const publish = (nextSnapshot) => {
    snapshot = nextSnapshot;
    listeners.forEach((listener) => listener(snapshot));
  };
  const refresh = async() => {
    if(disposed) return;
    const currentRequestId = ++requestId;
    const loaded = await load();
    if(disposed || currentRequestId !== requestId) return;
    publish({...loaded, loading: false});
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
      await actionController[action](value);
      if(disposed) return;
      if(action === 'toggleMute') {
        publish({...snapshot, muted: value});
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
