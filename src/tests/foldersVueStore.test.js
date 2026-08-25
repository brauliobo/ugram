import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createApp, defineComponent, h, nextTick} from 'vue';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import {createFoldersAdapter} from '@/vue/adapters/folders';
import useFolders from '@/vue/composables/useFolders';

describe('Vue folders store boundary', () => {
  test('keeps canonical folder ownership framework-neutral', () => {
    const storeSource = readFileSync(resolve(process.cwd(), 'src/stores/folders.js'), 'utf8');
    const mountSource = readFileSync(resolve(process.cwd(), 'src/components/sidebarLeft/foldersSidebarContent/index.js'), 'utf8');
    expect(storeSource).not.toMatch(/from 'solid-js|from 'solid-js\/store|createEffect|createMemo|createRoot|createSignal|createStore|reconcile/);
    expect(mountSource).not.toContain('createEffect');
    expect(mountSource).toContain('foldersSource.getSnapshot()');
  });

  test('observes neutral updates and releases the subscription on unmount', async() => {
    const source = createObservableSnapshot({
      folderItems: [{id: 0, name: 'All Chats'}],
      isPremium: false,
      selectedFolderId: 0
    });
    let subscriptions = 0;
    const trackedSource = {
      getSnapshot: source.getSnapshot,
      subscribe(listener) {
        subscriptions++;
        const unsubscribe = source.subscribe(listener);
        return () => {
          subscriptions--;
          unsubscribe();
        };
      }
    };
    const adapter = createFoldersAdapter(trackedSource);
    const component = defineComponent({
      setup() {
        const {folderItems, selectedFolderId} = useFolders(adapter);
        return () => h('div', `${selectedFolderId.value}:${folderItems.value.map(({id}) => id).join(',')}`);
      }
    });
    const target = document.createElement('div');
    const app = createApp(component);
    app.mount(target);
    expect(subscriptions).toBe(1);
    source.setSnapshot({folderItems: [{id: 0, name: 'All Chats'}, {id: 2, name: 'Work'}], isPremium: false, selectedFolderId: 2});
    await nextTick();
    expect(target.textContent).toBe('2:0,2');
    app.unmount();
    expect(subscriptions).toBe(0);
  });
});
