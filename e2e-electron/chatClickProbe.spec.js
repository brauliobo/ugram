import {expect, test} from '@playwright/test';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {launchElectron} from './launch.js';

const APP_ORIGIN = (process.env.UGRAM_E2E_APP_URL || 'http://127.0.0.1:8102').replace(/\/$/u, '');
const APP_URL = `${APP_ORIGIN}/?test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1`;

function getElectronEnvironment() {
  const environment = {
    ...process.env,
    ELECTRON_DEV_SERVER_URL: APP_URL,
    UGRAM_ELECTRON_DEV_CONTROL: '0'
  };
  delete environment.ELECTRON_RUN_AS_NODE;
  return environment;
}

test('opens dialog rows through trusted pointer events and keeps folder rows usable', async() => {
  const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-chat-click-'));
  const electronApp = await launchElectron({
    args: ['.', `--user-data-dir=${userDataDirectory}`],
    env: getElectronEnvironment()
  });
  const page = await electronApp.firstWindow();
  const runtimeErrors = [];
  page.on('pageerror', (error) => runtimeErrors.push(error.stack || error.message));
  page.on('console', (message) => {
    if(message.type() === 'error')
      runtimeErrors.push(message.text());
  });

  try {
    await page.waitForLoadState('domcontentloaded');
    await page.waitForLoadState('load');
    await electronApp.evaluate(({BrowserWindow}) => {
      BrowserWindow.getAllWindows()[0].setBounds({x: 0, y: 0, width: 1280, height: 860});
    });
    await page.waitForTimeout(500);
    const fixture = await page.evaluate(async() => {
      await import('/src/pages/bootstrapIm.js');
      const {default: appDialogsManager} = await import('/src/lib/appDialogsManager.js');
      const appImManager = window.appImManager;
      const {mountVueRegion, VueRegionMode} = await import('/src/vue/index.js');
      const FoldersSidebar = (await import('/src/components/sidebarLeft/foldersSidebarContent/FoldersSidebar.vue')).default;
      const {createFoldersAdapter} = await import('/src/vue/adapters/folders.js');
      const {createObservableSnapshot} = await import('/src/helpers/observableSnapshot.js');
      const useHasFoldersSidebar = (await import('/src/stores/foldersSidebar.js')).default;

      const host = document.createElement('section');
      host.dataset.testid = 'chat-click-fixture';
      host.style.cssText = 'position:fixed;z-index:100000;inset:8px auto auto 8px;width:560px;height:560px;display:flex;background:#202020;color:#fff;';
      const rail = document.createElement('aside');
      rail.className = 'folders-sidebar';
      rail.dataset.testid = 'chat-click-folder-rail';
      rail.style.cssText = 'position:relative;inset:0;width:84px;flex:0 0 84px;height:100%;';
      const list = document.createElement('ul');
      list.className = 'chatlist virtual-chatlist';
      list.dataset.testid = 'chat-click-list';
      list.style.cssText = 'position:relative;flex:1;height:100%;margin:0;padding:0;list-style:none;';
      host.append(rail, list);
      document.body.append(host);

      const center = document.createElement('div');
      center.dataset.testid = 'chat-click-center';
      center.style.cssText = 'position:fixed;z-index:100001;inset:8px 8px auto auto;width:360px;height:160px;background:#101010;color:#fff;padding:16px;';
      document.body.append(center);

      const calls = [];
      const eventLog = [];
      const folderEvents = [];
      const folderPointerEvents = [];
      const [, setHasFoldersSidebar] = useHasFoldersSidebar();
      setHasFoldersSidebar(true);

      const renderRows = (folderId) => {
        const ids = folderId === 0 ? [101, 102] : [201, 202];
        list.replaceChildren(...ids.map((id, index) => {
          const row = document.createElement('a');
          row.className = 'chatlist-chat chatlist-chat-bigger';
          row.href = '#' + id;
          row.dataset.peerId = '' + id;
          row.dataset.testid = `dialog-row-${id}`;
          row.style.cssText = `display:block;position:absolute;z-index:1;left:0;right:0;top:${index * 72}px;height:64px;padding:16px;background:#303030;color:#fff;box-sizing:border-box;`;
          const title = document.createElement('span');
          title.textContent = `Dialog ${id}`;
          row.append(title);
          return row;
        }));
        list.style.height = `${ids.length * 72}px`;
      };

      appDialogsManager.xd = {sortedList: {list}};
      appDialogsManager.xds = {[0]: appDialogsManager.xd};
      // Use the bootstrap singleton: importing the manager directly during the
      // cyclic startup graph can produce a second instance.
      const appImManagerPrototype = Object.getPrototypeOf(appImManager);
      const imManagerPrototypes = [appImManagerPrototype];
      const originalSetPeers = imManagerPrototypes.map((prototype) => prototype.setPeer);
      const setPeer = async function(options, animate) {
        const call = {options: {...options}, animate, outcome: 'pending'};
        calls.push(call);
        const peerId = options.peerId;
        center.replaceChildren();
        const activeChat = document.createElement('article');
        activeChat.className = 'chat active';
        activeChat.dataset.peerId = '' + peerId;
        activeChat.dataset.testid = 'active-chat';
        const title = document.createElement('h1');
        title.textContent = `Dialog ${peerId}`;
        activeChat.append(title);
        center.append(activeChat);
        await Promise.resolve();
        call.outcome = 'resolved';
        return {cached: false};
      };
      imManagerPrototypes.forEach((prototype) => prototype.setPeer = setPeer);

      list.addEventListener('mousedown', (event) => eventLog.push({
        type: 'list-mousedown',
        trusted: event.isTrusted,
        button: event.button,
        target: event.target?.tagName
      }), true);

      rail.addEventListener('click', (event) => {
        const activation = event.target.closest('.folders-sidebar__folder-activation');
        if(!activation)
          return;
        folderPointerEvents.push({
          id: activation.closest('[data-filter-id]')?.dataset.filterId,
          trusted: event.isTrusted
        });
      }, true);

      appDialogsManager.setListClickListener({list});
      // Register after the production capture handler so this observes its
      // cancellation while remaining on the same event target.
      list.addEventListener('click', (event) => eventLog.push({
        type: 'list-click',
        trusted: event.isTrusted,
        defaultPrevented: event.defaultPrevented,
        target: event.target?.tagName
      }), true);
      renderRows(0);

      const source = createObservableSnapshot({
        selectedFolderId: 0,
        selectedFolderIndex: 0,
        isPremium: true,
        folderItems: [
          {id: 0, name: 'All Chats', chatsCount: 2, notifications: {count: 0, muted: false}},
          {id: 1, name: 'Dev', chatsCount: 2, notifications: {count: 1, muted: false}}
        ],
        onClick: async(index) => {
          folderEvents.push(index);
          return true;
        }
      });
      const folderMount = mountVueRegion({
        component: FoldersSidebar,
        target: rail,
        mode: VueRegionMode.PURE_VAPOR,
        props: {
          foldersAdapter: createFoldersAdapter(source),
          onFolderClick: async(folderId) => {
            const snapshot = source.getSnapshot();
            const index = snapshot.folderItems.findIndex(({id}) => id === folderId);
            if(!await snapshot.onClick(index))
              return;
            source.setSnapshot({...snapshot, selectedFolderId: folderId, selectedFolderIndex: index});
            renderRows(folderId);
          },
          onFolderOrderPreview: () => {},
          onFolderOrderCommit: () => {},
          onAddFolders: () => {},
          onOpenFolders: () => {},
          onMounted: () => {},
          onUnmounted: () => {}
        }
      });
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      window.__chatClickProbe = {
        calls,
        eventLog,
        folderEvents,
        folderPointerEvents,
        destroy() {
          imManagerPrototypes.forEach((prototype, index) => prototype.setPeer = originalSetPeers[index]);
          folderMount.unmount();
          setHasFoldersSidebar(false);
          center.remove();
          host.remove();
        }
      };
      return {
        rows: [...list.querySelectorAll('[data-testid^="dialog-row-"]')].map((row) => row.dataset.peerId),
        folders: [...rail.querySelectorAll('[data-filter-id]')].map((item) => item.dataset.filterId),
        listHit: (() => {
          const row = list.querySelector('[data-testid="dialog-row-101"]');
          const rect = row.getBoundingClientRect();
          return document.elementFromPoint(rect.left + 8, rect.top + 8)?.closest('[data-testid]')?.dataset.testid;
        })()
      };
    });

    expect(fixture.rows).toEqual(['101', '102']);
    expect(fixture.folders).toEqual(['0', '1']);
    expect(fixture.listHit).toBe('dialog-row-101');

    await expect(page.getByTestId('dialog-row-101')).toBeVisible();
    await page.getByTestId('dialog-row-101').click();
    await expect.poll(() => page.evaluate(() => window.__chatClickProbe.calls[0]?.outcome)).toBe('resolved');
    await expect(page.getByTestId('active-chat')).toHaveAttribute('data-peer-id', '101');

    await page.getByTestId('dialog-row-102').click();
    await expect.poll(() => page.evaluate(() => window.__chatClickProbe.calls[1]?.outcome)).toBe('resolved');
    await expect(page.getByTestId('active-chat')).toHaveAttribute('data-peer-id', '102');

    const devFolder = page.getByTestId('folder-item-1').locator('.folders-sidebar__folder-activation');
    await expect(devFolder).toBeVisible();
    await devFolder.click({position: {x: 8, y: 30}});
    await expect(page.getByTestId('folder-item-1')).toHaveClass(/--selected/u);
    await expect(page.getByTestId('dialog-row-201')).toBeVisible();
    await expect(page.getByTestId('dialog-row-101')).toHaveCount(0);

    await page.getByTestId('folder-item-0').locator('.folders-sidebar__folder-activation').click({position: {x: 8, y: 30}});
    await expect(page.getByTestId('folder-item-0')).toHaveClass(/--selected/u);
    await expect(page.getByTestId('dialog-row-101')).toBeVisible();
    await expect(page.getByTestId('dialog-row-201')).toHaveCount(0);

    const after = await page.evaluate(() => ({
      calls: window.__chatClickProbe.calls,
      eventLog: window.__chatClickProbe.eventLog,
      folderEvents: window.__chatClickProbe.folderEvents,
      folderPointerEvents: window.__chatClickProbe.folderPointerEvents,
      activePeerId: document.querySelector('[data-testid="active-chat"]')?.dataset.peerId
    }));
    expect(after.calls.map((call) => call.options.peerId)).toEqual([101, 102]);
    expect(after.calls.every((call) => call.outcome === 'resolved')).toBe(true);
    expect(after.eventLog.filter((event) => event.type === 'list-mousedown')).toHaveLength(2);
    expect(after.eventLog.filter((event) => event.type === 'list-mousedown').every((event) => event.trusted && event.button === 0)).toBe(true);
    expect(after.eventLog.filter((event) => event.type === 'list-click')).toHaveLength(2);
    expect(after.eventLog.filter((event) => event.type === 'list-click').every((event) => event.trusted && event.defaultPrevented)).toBe(true);
    expect(after.folderEvents).toEqual([1, 0]);
    expect(after.folderPointerEvents).toEqual([
      {id: '1', trusted: true},
      {id: '0', trusted: true}
    ]);
    expect(after.activePeerId).toBe('102');
    expect(runtimeErrors).toEqual([]);
  } finally {
    await page.evaluate(() => window.__chatClickProbe?.destroy());
    await electronApp.close();
    await rm(userDataDirectory, {recursive: true, force: true});
  }
});
