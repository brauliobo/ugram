import fs from 'node:fs';
import path from 'node:path';
import {createStoriesStore} from '@components/stories/store';
import rootScope from '@lib/rootScope';

function read(file) {
  return fs.readFileSync(path.resolve(process.cwd(), 'src/components/stories', file), 'utf8');
}

describe('native story ownership', () => {
  it('keeps the five production owners free of Solid and JSX renderer ownership', () => {
    const source = ['list.js', 'profileList.js', 'selection.js', 'store.js', 'viewer.js'].map(read).join('\n');
    expect(source).not.toMatch(/solid-js|solidJs\/|solid-js\/web|createSignal|createEffect|render\(|\.jsx/);
  });

  it('loads and reconciles a peer story collection through the neutral store', async() => {
    const listeners = new Set();
    const oldManagers = rootScope.managers;
    rootScope.managers = {
      appStoriesManager: {
        getPeerStories: vi.fn(async() => ({stories: [{id: 2}], max_read_id: 1}))
      }
    };
    const store = createStoriesStore({peerId: 10});
    store.subscribe(vi.fn(snapshot => listeners.add(snapshot)));
    await store.actions.load();
    expect(store.state.peers[0].stories).toHaveLength(1);
    store.dispose();
    rootScope.managers = oldManagers;
    expect(listeners.size).toBeGreaterThan(0);
  });
});
