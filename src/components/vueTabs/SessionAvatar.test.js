import {nextTick} from 'vue';
import {mountVueRegion} from '@/vue';

vi.mock('@helpers/objectUrl', () => ({pinObjectURL: vi.fn(() => vi.fn())}));
vi.mock('@lib/apiManagerProxy', () => ({default: {}}));
vi.mock('@lib/rootScope', () => ({
  default: {
    addEventListener: vi.fn(),
    managers: {},
    myId: 0,
    removeEventListener: vi.fn()
  }
}));

import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';

function snapshot(overrides = {}) {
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

function mountAvatar(initial = snapshot()) {
  let current = initial;
  let listener;
  const controller = {
    dispose: vi.fn(),
    getSnapshot: () => current,
    imageFailed: vi.fn((error) => {
      current = {...current, error, imageError: true};
      listener?.(current);
    }),
    refresh: vi.fn(),
    subscribe: vi.fn((nextListener) => {
      listener = nextListener;
      return vi.fn(() => listener = undefined);
    }),
    update: vi.fn(),
    videoFailed: vi.fn()
  };
  const host = document.createElement('div');
  const mount = mountVueRegion({
    component: SessionAvatar,
    target: host,
    props: {
      controllerFactory: () => controller,
      middleware: {},
      peerId: 42,
      size: 48
    }
  });
  return {
    controller,
    host,
    mount,
    publish(nextSnapshot) {
      current = nextSnapshot;
      listener(current);
    }
  };
}

describe('SessionAvatar Vue rendering', () => {
  it('switches declaratively from fallback initials to a Telegram image', async() => {
    const mounted = mountAvatar();
    expect(mounted.host.querySelector('.avatar-abbreviation')?.textContent).toBe('AE');
    expect(mounted.host.querySelector('img')).toBeNull();

    mounted.publish(snapshot({hasPhoto: true, imageUrl: 'blob:alice'}));
    await nextTick();

    expect(mounted.host.querySelector('.avatar-abbreviation')).toBeNull();
    expect(mounted.host.querySelector('img')?.getAttribute('src')).toBe('blob:alice');
    expect(mounted.host.querySelector('.session-avatar')?.getAttribute('data-photo-state')).toBe('image');
    mounted.mount.unmount();
  });

  it('centers saved and special icons in the shared identity geometry', async() => {
    const mounted = mountAvatar(snapshot({icon: 'saved', initials: '', label: 'Saved Messages'}));
    await nextTick();

    const root = mounted.host.querySelector('.session-avatar');
    const icon = mounted.host.querySelector('.avatar-icon-saved');
    expect(root?.getAttribute('role')).toBe('img');
    expect(root?.getAttribute('aria-label')).toBe('Saved Messages');
    expect(root?.getAttribute('style')).toContain('--size: 48px');
    expect(icon?.classList.contains('identity-circle__content')).toBe(true);
    mounted.mount.unmount();
  });

  it('reports image errors without revealing fallback initials and cleans up', async() => {
    const mounted = mountAvatar(snapshot({hasPhoto: true, imageUrl: 'blob:broken'}));
    mounted.host.querySelector('img').dispatchEvent(new Event('error'));
    await nextTick();

    expect(mounted.controller.imageFailed).toHaveBeenCalledOnce();
    expect(mounted.host.querySelector('img')).toBeNull();
    expect(mounted.host.querySelector('.avatar-abbreviation')).toBeNull();
    expect(mounted.host.querySelector('.session-avatar')?.getAttribute('data-photo-state')).toBe('error');

    mounted.mount.unmount();
    expect(mounted.controller.dispose).toHaveBeenCalledOnce();
    expect(mounted.controller.subscribe.mock.results[0].value).toHaveBeenCalledOnce();
  });
});
