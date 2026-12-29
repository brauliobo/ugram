import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, test, vi} from 'vitest';
import {createFoldersSidebarSource, shouldShowFoldersSidebar} from '@stores/foldersSidebar';

function createFixture(width = 1440) {
  const rootElement = document.createElement('html');
  const body = document.createElement('body');
  const viewportListeners = new Set();
  let viewportWidth = width;
  let mutationListener;
  const setFoldersSidebarShown = vi.fn();
  const source = createFoldersSidebarSource({
    body,
    createMutationObserver(listener) {
      mutationListener = listener;
      return {
        disconnect: vi.fn(),
        observe: vi.fn()
      };
    },
    getViewportWidth: () => viewportWidth,
    rootElement,
    setFoldersSidebarShown,
    subscribeViewport(listener) {
      viewportListeners.add(listener);
      return () => viewportListeners.delete(listener);
    }
  });

  return {
    body,
    resize(width) {
      viewportWidth = width;
      viewportListeners.forEach((listener) => listener());
    },
    rootElement,
    setFoldersSidebarShown,
    source,
    syncRootClass() {
      mutationListener();
    },
    viewportListeners
  };
}

describe('folders sidebar presentation', () => {
  test('honors the user folders-view preference even on Swift desktop', () => {
    expect(shouldShowFoldersSidebar(false, true, false, false)).toBe(false);
    expect(shouldShowFoldersSidebar(true, true, false, false)).toBe(true);
  });

  test('does not force the rail on mobile', () => {
    expect(shouldShowFoldersSidebar(false, true, true, true)).toBe(false);
  });

  test('keeps the stored preference as the source outside Swift desktop', () => {
    expect(shouldShowFoldersSidebar(false, false, false, false)).toBe(false);
    expect(shouldShowFoldersSidebar(true, false, false, false)).toBe(true);
  });

  test('preserves preference across responsive visibility changes', () => {
    const fixture = createFixture();
    fixture.source.setHasFoldersSidebar(true);
    expect(fixture.source.getSnapshot()).toMatchObject({
      foldersSidebarShown: true,
      hasFoldersSidebar: true
    });
    expect(fixture.body.classList.contains('has-folders-sidebar')).toBe(true);

    fixture.resize(640);
    expect(fixture.source.getSnapshot()).toMatchObject({
      foldersSidebarShown: false,
      hasFoldersSidebar: true,
      responsiveScreen: 'tablet'
    });

    fixture.resize(1440);
    expect(fixture.source.getSnapshot().foldersSidebarShown).toBe(true);
    fixture.source.destroy();
    expect(fixture.viewportListeners.size).toBe(0);
  });

  test('publishes ordered state events once and supports callable updater setters', () => {
    const fixture = createFixture();
    const snapshots = [];
    const unsubscribe = fixture.source.subscribe((snapshot) => snapshots.push(snapshot));

    fixture.source.setHasFoldersSidebar(true);
    fixture.source.setHasFoldersSidebar(true);
    fixture.source.setIsSidebarCollapsed((collapsed) => !collapsed);
    fixture.source.setHasFolders(true);

    expect(snapshots).toHaveLength(3);
    expect(snapshots.map(({hasFolders, hasFoldersSidebar, isSidebarCollapsed}) => ({
      hasFolders,
      hasFoldersSidebar,
      isSidebarCollapsed
    }))).toEqual([
      {hasFolders: false, hasFoldersSidebar: true, isSidebarCollapsed: false},
      {hasFolders: false, hasFoldersSidebar: true, isSidebarCollapsed: true},
      {hasFolders: true, hasFoldersSidebar: true, isSidebarCollapsed: true}
    ]);
    expect(fixture.body.classList.contains('has-vertical-folders')).toBe(true);

    unsubscribe();
    fixture.source.setHasFolders(false);
    expect(snapshots).toHaveLength(3);
    fixture.source.destroy();
  });

  test('keeps horizontal folders active on Swift desktop when user selects Folders above chats', () => {
    const fixture = createFixture();
    fixture.rootElement.classList.add('is-ugram-ux-swift');
    fixture.syncRootClass();
    fixture.source.setHasFolders(true);
    expect(fixture.source.getSnapshot().foldersSidebarShown).toBe(false);
    expect(fixture.body.classList.contains('has-horizontal-folders')).toBe(true);
    expect(fixture.body.classList.contains('has-folders-sidebar')).toBe(false);

    fixture.source.setHasFoldersSidebar(true);
    expect(fixture.source.getSnapshot().foldersSidebarShown).toBe(true);
    expect(fixture.body.classList.contains('has-folders-sidebar')).toBe(true);
    expect(fixture.body.classList.contains('has-vertical-folders')).toBe(true);

    fixture.resize(600);
    expect(fixture.source.getSnapshot().foldersSidebarShown).toBe(false);
    expect(fixture.setFoldersSidebarShown).toHaveBeenLastCalledWith(false);
    fixture.source.destroy();
  });

  test('keeps neutral and Vue boundaries free of Solid and blocking manager work', () => {
    const files = [
      'src/stores/foldersSidebar.js',
      'src/vue/adapters/foldersSidebar.js',
      'src/vue/composables/useFoldersSidebar.js'
    ];
    const boundary = files.map((file) => readFileSync(resolve(file), 'utf8')).join('\n');

    expect(boundary).not.toMatch(/solid-js|createSignal|createRoot|useMediaSizes/);
    expect(boundary).not.toMatch(/rootScope\.managers|invokeApi|getState\s*\(/);
  });
});
