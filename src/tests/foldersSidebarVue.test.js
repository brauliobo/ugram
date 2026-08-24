import {createApp, defineComponent, h, nextTick, watchEffect} from 'vue';
import {describe, expect, test, vi} from 'vitest';
import {createFoldersSidebarAdapter} from '@/vue/adapters/foldersSidebar';
import useFoldersSidebar from '@/vue/composables/useFoldersSidebar';

function createSource(initial) {
  const listeners = new Set();
  let snapshot = initial;
  return {
    emit(next) {
      snapshot = next;
      listeners.forEach((listener) => listener(snapshot));
    },
    get listenerCount() {
      return listeners.size;
    },
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}

describe('Vue folders sidebar lifecycle', () => {
  test('updates while mounted and unsubscribes on unmount', async() => {
    const source = createSource({foldersSidebarShown: false});
    const adapter = createFoldersSidebarAdapter(source);
    const observed = [];
    const component = defineComponent({
      setup() {
        const {foldersSidebarShown} = useFoldersSidebar(adapter);
        watchEffect(() => observed.push(foldersSidebarShown.value));
        return () => h('div', String(foldersSidebarShown.value));
      }
    });
    const target = document.createElement('div');
    const app = createApp(component);
    app.mount(target);

    expect(source.listenerCount).toBe(1);
    expect(target.textContent).toBe('false');
    source.emit({foldersSidebarShown: true});
    await nextTick();
    expect(target.textContent).toBe('true');
    expect(observed).toEqual([false, true]);

    app.unmount();
    expect(source.listenerCount).toBe(0);
    source.emit({foldersSidebarShown: false});
    await nextTick();
    expect(observed).toEqual([false, true]);
  });

  test('does not subscribe an already disposed lifecycle', () => {
    const source = createSource({foldersSidebarShown: false});
    const adapter = createFoldersSidebarAdapter(source);
    const lifecycle = {
      disposed: true,
      onDispose: vi.fn()
    };
    adapter.subscribe(vi.fn(), lifecycle);
    expect(source.listenerCount).toBe(0);
  });
});
