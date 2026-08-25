import {mountVue} from '@/vue';
import SettingsOverviewProfileHeader from '@components/vueTabs/SettingsOverviewProfileHeader.vue';

export function mountSettingsOverviewProfileE2E() {
  const host = document.createElement('div');
  host.className = 'settings-profile-e2e-host';
  document.body.append(host);
  const actions = [];
  const listeners = new Set();
  let disposed = 0;
  let snapshot = {
    account: {
      about: 'Building thoughtful interfaces',
      phone: '+1 555 0100',
      premium: true,
      username: 'casey'
    },
    actions: [{id: 'qr'}, {id: 'edit'}, {id: 'logout'}],
    avatar: {hasImage: false, initials: 'CR', peerId: 17},
    error: undefined,
    loading: false,
    name: 'Casey River',
    peerId: 17,
    revision: 0,
    status: {kind: 'online'}
  };
  const publish = () => listeners.forEach((listener) => listener(snapshot));
  const controller = {
    dispose() {
      disposed += 1;
      listeners.clear();
    },
    getSnapshot: () => snapshot,
    async refresh() {
      actions.push('refresh');
      return snapshot;
    },
    runAction(id) {
      actions.push(id);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
  const mounted = mountVue({
    component: SettingsOverviewProfileHeader,
    props: {
      controller,
      t: (key) => ({
        Bot: 'bot',
        'Chat.More': 'More',
        Edit: 'Edit',
        'EditAccount.Logout': 'Log out',
        'Error.AnError': 'An error occurred',
        Lately: 'last seen recently',
        Loading: 'Loading…',
        Online: 'online',
        'QRCode.Title': 'QR Code',
        Settings: 'Settings'
      })[key] || key
    },
    target: host
  });
  const api = {
    destroy() {
      mounted.unmount();
      host.remove();
      delete window.__settingsOverviewProfileE2E;
      return disposed;
    },
    getState: () => ({actions: [...actions], disposed, listenerCount: listeners.size}),
    setError(message) {
      snapshot = {...snapshot, error: new Error(message), loading: false, revision: snapshot.revision + 1};
      publish();
    },
    setLoading(loading) {
      snapshot = {...snapshot, loading, revision: snapshot.revision + 1};
      publish();
    }
  };
  window.__settingsOverviewProfileE2E = api;
  return api;
}
