import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import {mountVue} from '@/vue';

function avatarSnapshot(overrides = {}) {
  return {
    color: 'blue',
    error: undefined,
    forum: false,
    hasPhoto: false,
    icon: undefined,
    imageError: false,
    imageUrl: undefined,
    initials: 'AE',
    label: 'Alice Example',
    loading: false,
    monoforum: false,
    peerId: 42,
    size: 48,
    subscribed: false,
    videoError: undefined,
    videoStartTs: 0,
    videoUrl: undefined,
    ...overrides
  };
}

function createHarnessController(state, initialSnapshot) {
  let current = initialSnapshot;
  let listener;
  return {
    dispose() {
      state.disposeCalls++;
      listener = undefined;
    },
    getSnapshot: () => current,
    imageFailed(error) {
      current = {...current, error, imageError: true};
      listener?.(current);
    },
    publish(nextSnapshot) {
      current = nextSnapshot;
      listener?.(current);
    },
    refresh() {},
    subscribe(nextListener) {
      listener = nextListener;
      return () => listener = undefined;
    },
    update() {},
    videoFailed() {}
  };
}

export function mountSessionAvatarE2e() {
  const state = {disposeCalls: 0};
  const host = document.createElement('div');
  host.className = 'session-avatar-e2e-host';
  document.body.append(host);

  const fallbackController = createHarnessController(state, avatarSnapshot());
  const savedController = createHarnessController(state, avatarSnapshot({
    icon: 'saved',
    initials: '',
    label: 'Saved Messages',
    peerId: 1
  }));
  const fallbackMount = mountVue({
    component: SessionAvatar,
    props: {
      controllerFactory: () => fallbackController,
      middleware: {},
      peerId: 42,
      size: 48
    },
    target: host
  });
  const savedHost = document.createElement('div');
  savedHost.className = 'session-avatar-saved-e2e-host';
  document.body.append(savedHost);
  const savedMount = mountVue({
    component: SessionAvatar,
    props: {
      controllerFactory: () => savedController,
      middleware: {},
      peerId: 1,
      savedMessages: true,
      size: 48
    },
    target: savedHost
  });

  Object.assign(state, {
    destroy() {
      fallbackMount.unmount();
      savedMount.unmount();
      host.remove();
      savedHost.remove();
    },
    failImage() {
      host.querySelector('img')?.dispatchEvent(new Event('error'));
    },
    showImage() {
      fallbackController.publish(avatarSnapshot({hasPhoto: true, imageUrl: 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='}));
    }
  });
  window.__sessionAvatarVueE2E = state;
  return state;
}
