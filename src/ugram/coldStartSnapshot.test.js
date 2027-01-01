import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';
import EventListenerBase from '@helpers/eventListenerBase';
import {dialogsStore} from '@stores/dialogs';
import {peersStore} from '@stores/peers';
import {
  buildChatlistSnapshotHtml,
  captureChatlistSnapshot,
  clearColdStartSnapshot,
  COLD_SNAPSHOT_STORAGE_KEY,
  consumePendingColdStartPeerId,
  dismissColdStartSnapshot,
  extractChatlistSnapshotData,
  getColdSnapshotStorageKey
} from '@/ugram/coldStartSnapshot';
import {
  mountColdStartVaporUpdater,
  reconcileColdVaporRows,
  unmountColdStartVaporUpdater
} from '@/ugram/coldStartVaporHost';

function mountFakeChatlist() {
  document.body.className = 'has-auth-pages';
  document.body.innerHTML = `
    <div id="page-chats" style="display: none;">
      <div id="column-left">
        <input class="input-search-input" placeholder="Search" />
      </div>
      <div id="chatlist-container">
        <div id="folders-tabs">
          <div class="menu-horizontal-div-item active" data-filter-id="0">
            <span class="menu-horizontal-div-item-span">All Chats<span class="badge">2</span></span>
          </div>
          <div class="menu-horizontal-div-item" data-filter-id="3">
            <span class="menu-horizontal-div-item-span">Work<span class="badge badge-gray">0</span></span>
          </div>
        </div>
        <div class="folders-scrollable active">
          <li class="chatlist-chat is-muted" data-peer-id="-1001" style="top: 72px;">
            <avatar-element class="dialog-avatar is-forum" data-color="blue">AL</avatar-element>
            <div class="dialog-title"><span class="peer-title">Alpha &lt;Team&gt;\uEA7B</span></div>
            <span class="message-time">07:45</span>
            <div class="dialog-subtitle"><span class="row-subtitle">Hello world</span></div>
            <div class="dialog-subtitle-badge-unread">3</div>
          </li>
          <li class="chatlist-chat" data-peer-id="42" style="top: 0px;">
            <avatar-element class="dialog-avatar" data-color="green"><span class="avatar-icon-saved"></span></avatar-element>
            <div class="dialog-title"><span class="peer-title">Saved Messages</span></div>
            <span class="message-time">08:00</span>
            <div class="dialog-subtitle"><span class="row-subtitle">Pinned note</span></div>
          </li>
        </div>
      </div>
    </div>
  `;
}

describe('cold-start full static HTML cache & incremental Vue Vapor update', () => {
  beforeEach(() => {
    unmountColdStartVaporUpdater();
    localStorage.clear();
    document.head.querySelector('#ugram-cold-style')?.remove();
    document.body.innerHTML = '';
    delete document.body.dataset.ugramColdSnapshot;
    delete window.__ugramPendingColdPeerId;
    delete window.__ugramPendingColdFolderId;
    delete window.__ugramColdBootMetrics;
    delete window.__ugramAndroidBridge;
    delete window.__ugramMainStylesLoaded;
    delete window.__ugramWaitForMainStyles;
  });

  afterEach(() => {
    unmountColdStartVaporUpdater();
    clearColdStartSnapshot();
    document.head.querySelector('#ugram-cold-style')?.remove();
    document.body.innerHTML = '';
  });

  it('captures sorted rows, separates folder badges cleanly, strips icon glyphs, and syncs to Android native bridge', () => {
    mountFakeChatlist();
    const saveColdStartHtml = vi.fn();
    const clearColdStartHtml = vi.fn();
    window.__ugramAndroidBridge = {saveColdStartHtml, clearColdStartHtml};

    const data = extractChatlistSnapshotData(document);
    expect(data.folders).toHaveLength(2);
    expect(data.folders[0]).toMatchObject({id: 0, label: 'All Chats', unread: '2', isActive: true});
    // Zero-count folder badge is omitted and never concatenated into folder label
    expect(data.folders[1]).toMatchObject({id: 3, label: 'Work', unread: '', isActive: false});
    expect(data.rows[0]).toMatchObject({peerId: '42', title: 'Saved Messages', isSaved: true});
    expect(data.rows[1]).toMatchObject({peerId: '-1001', title: 'Alpha <Team>', isForum: true, unread: '3', isMuted: true});

    const html = buildChatlistSnapshotHtml(document);
    expect(html).toContain('ugram-cold-header');
    expect(html).toContain('ugram-cold-folders');
    expect(html).toContain('All Chats');
    expect(html).not.toContain('Work0');
    expect(html).toContain('Alpha &lt;Team&gt;');
    expect(html).not.toContain('<Team>');
    expect(html.indexOf('Saved Messages')).toBeLessThan(html.indexOf('Alpha &lt;Team&gt;'));

    const snap = captureChatlistSnapshot({accountNumber: 1});
    expect(snap.v).toBe(3);
    expect(snap.css).toContain('#ugram-cold-shell');
    expect(localStorage.getItem(COLD_SNAPSHOT_STORAGE_KEY)).toBeTruthy();
    expect(saveColdStartHtml).toHaveBeenCalledWith(1, snap.css, snap.html);

    // Multi-account isolation: saving account 2 does not clobber account 1
    captureChatlistSnapshot({accountNumber: 2});
    expect(localStorage.getItem(getColdSnapshotStorageKey(1))).toBeTruthy();
    expect(localStorage.getItem(getColdSnapshotStorageKey(2))).toBeTruthy();

    clearColdStartSnapshot(localStorage, 1);
    expect(clearColdStartHtml).toHaveBeenCalledWith(1);
  });

  it('preloads full self-contained static HTML via public/cold-snapshot.js, records early taps, and respects SSR shell', () => {
    mountFakeChatlist();
    localStorage.setItem('account1', '{"userId":1}');
    const snap = captureChatlistSnapshot({accountNumber: 1});
    expect(snap).not.toBeNull();

    // Simulate cold-start DOM before JS modules boot
    document.body.className = 'has-auth-pages';
    document.body.innerHTML = '<div id="page-chats" style="display: none;"><div id="chatlist-container"></div></div>';

    const script = readFileSync(resolve('public/cold-snapshot.js'), 'utf8');
    new Function(script)();

    const shell = document.getElementById('ugram-cold-shell');
    const styleEl = document.getElementById('ugram-cold-style');
    const splashEl = document.getElementById('ugram-cold-splash');
    expect(shell).not.toBeNull();
    expect(styleEl).not.toBeNull();
    expect(splashEl).not.toBeNull();
    expect(document.body.classList.contains('has-auth-pages')).toBe(false);
    expect(document.body.dataset.ugramColdSnapshot).toBe('1');
    expect(shell.textContent).toContain('Saved Messages');
    expect(window.__ugramColdBootMetrics?.source).toBe('localStorage');

    // Early user tap captures peerId and folderId
    shell.querySelector('[data-cold-peer-id="-1001"]').click();
    expect(consumePendingColdStartPeerId()).toBe(-1001);
    expect(consumePendingColdStartPeerId()).toBeUndefined();

    shell.querySelector('[data-cold-folder-id="3"]').click();
    expect(window.__ugramPendingColdFolderId).toBe(3);

    expect(dismissColdStartSnapshot()).toBe(true);
    expect(document.getElementById('ugram-cold-shell')).toBeNull();
    expect(document.getElementById('ugram-cold-splash')).toBeNull();
    expect(document.getElementById('ugram-cold-style')).toBeNull();
  });

  it('delegates splash dismissal to native Android bridge without creating duplicate HTML splash', async() => {
    mountFakeChatlist();
    localStorage.setItem('account1', '{"userId":1}');
    const snap = captureChatlistSnapshot({accountNumber: 1});
    const onColdStaticPainted = vi.fn();
    window.__ugramAndroidBridge = {onColdStaticPainted};

    document.body.className = 'has-auth-pages';
    document.body.innerHTML = `<div id="ugram-cold-shell" data-ugram-ssr="1">${snap.html}</div><div id="page-chats" style="display: none;"></div>`;

    const script = readFileSync(resolve('public/cold-snapshot.js'), 'utf8');
    new Function(script)();

    // Native Android splash is already covering WebView — no duplicate HTML splash created
    expect(document.getElementById('ugram-cold-splash')).toBeNull();
    await new Promise((r) => setTimeout(r, 170));
    expect(onColdStaticPainted).toHaveBeenCalledTimes(1);
    expect(typeof window.__ugramColdBootMetrics?.splashDismissedMs).toBe('number');
  });

  it('hydrates static cached shell with Pure Vue Vapor and incrementally patches only changed rows', async() => {
    mountFakeChatlist();
    localStorage.setItem('account1', '{"userId":1}');
    const snap = captureChatlistSnapshot({accountNumber: 1});

    // Simulate Android SSR-injected static shell
    document.body.className = 'has-auth-pages';
    document.body.innerHTML = `<div id="ugram-cold-shell" data-ugram-ssr="1">${snap.html}</div><div id="page-chats" style="display: none;"></div>`;

    const script = readFileSync(resolve('public/cold-snapshot.js'), 'utf8');
    new Function(script)();
    expect(window.__ugramColdBootMetrics?.source).toBe('android-ssr');

    // Mount Pure Vue Vapor incremental updater over static shell
    const host = mountColdStartVaporUpdater({accountNumber: 1, initialSnapshot: snap});
    expect(host).toBeTruthy();
    const shell = document.getElementById('ugram-cold-shell');
    expect(shell.dataset.ugramColdStage).toBe('vapor');
    expect(shell.querySelector('[data-testid="ugram-cold-vapor-sidebar"]')).not.toBeNull();

    const row42Before = shell.querySelector('[data-cold-peer-id="42"]');
    expect(row42Before).not.toBeNull();

    // Reconcile helper preserves unchanged row reference & avatarDataUrl while updating only changed row
    const initialRows = host.state.rows;
    const rec = reconcileColdVaporRows(
      initialRows,
      [
        {peerId: 42, unread_count: 0, pFlags: {}},
        {peerId: -1001, unread_count: 9, pFlags: {pinned: true}}
      ],
      {
        resolvePeer: (id) => id === -1001 ? {title: 'Alpha Team Live', pFlags: {forum: true}} : {title: 'Saved Messages'},
        myPeerId: 42
      }
    );
    expect(rec.changed).toBe(true);
    expect(rec.changedCount).toBe(1);
    expect(rec.rows[0]).toBe(initialRows[0]); // Unchanged row kept identical reference!
    expect(rec.rows[1].title).toBe('Alpha Team Live');
    expect(rec.rows[1].unread).toBe('9');

    // Push live update through dialogsStore + peersStore and verify DOM updates incrementally
    peersStore.reconcilePeer(-1001, {_: 'channel', id: 1001, title: 'Alpha Updated', pFlags: {forum: true}});
    dialogsStore.reconcileDialog(-1001, {peerId: -1001, unread_count: 7, index_0: 200, pFlags: {}});
    dialogsStore.reconcileDialog(42, {peerId: 42, unread_count: 0, index_0: 300, pFlags: {}});
    await new Promise((r) => setTimeout(r, 0));
    await nextTick();

    expect(shell.querySelector('[data-cold-peer-id="-1001"] .ugram-cold-title')?.textContent).toBe('Alpha Updated');
    expect(shell.querySelector('[data-cold-peer-id="-1001"] .ugram-cold-badge')?.textContent).toBe('7');
    expect(window.__ugramColdBootMetrics?.vaporPatchCount).toBeGreaterThanOrEqual(1);

    // Interactive click inside Vapor sets pending peerId
    shell.querySelector('[data-cold-peer-id="-1001"]').click();
    expect(consumePendingColdStartPeerId()).toBe(-1001);

    // Deferred stylesheet gate delays shell removal until main CSS finishes applying
    let resolveCss;
    window.__ugramMainStylesLoaded = false;
    window.__ugramWaitForMainStyles = () => new Promise((r) => { resolveCss = r; });

    expect(dismissColdStartSnapshot()).toBe(true);
    expect(document.getElementById('ugram-cold-shell')).not.toBeNull();
    resolveCss();
    await new Promise((r) => setTimeout(r, 0));
    expect(document.getElementById('ugram-cold-shell')).toBeNull();
  });

  it('does not preload when passcode lock is enabled in theme hint', () => {
    mountFakeChatlist();
    localStorage.setItem('account1', '{"userId":1}');
    captureChatlistSnapshot({accountNumber: 1});
    localStorage.setItem('ugram_theme_hint', JSON.stringify({passcodeEnabled: true}));

    document.body.className = 'has-auth-pages';
    document.body.innerHTML = '<div id="page-chats" style="display: none;"></div>';

    const script = readFileSync(resolve('public/cold-snapshot.js'), 'utf8');
    new Function(script)();

    expect(document.getElementById('ugram-cold-shell')).toBeNull();
    expect(document.getElementById('page-chats').style.display).toBe('none');
  });

  it('captures pixel-faithful real-DOM #page-chats with #folders-sidebar, tgico icons, and theme CSS without hijacking live IDs', async() => {
    document.documentElement.className = 'night custom-scroll is-window-idle';
    document.documentElement.style.setProperty('--left-column-width', '379px');
    const themeStyle = document.createElement('style');
    themeStyle.textContent = '.night {--primary-color: #29b327;}';
    document.head.appendChild(themeStyle);
    const folderCss = document.createElement('link');
    folderCss.rel = 'stylesheet';
    folderCss.href = './FolderAnimatedIcon-test.css';
    document.head.appendChild(folderCss);

    document.body.className = 'animation-level-2 has-folders-sidebar has-vertical-folders';
    document.body.innerHTML = `
      <div class="whole page-chats" id="page-chats" style="display: flex;">
        <div id="main-columns" class="tabs-container ugram-shell-frame">
          <div id="folders-sidebar" class="folders-sidebar">
            <div class="folders-sidebar__folder-item active" data-filter-id="0">
              <span class="folders-sidebar__folder-item-icon tgico">&#xE901;</span>
              <span class="folders-sidebar__folder-item-name">All Chats</span>
            </div>
            <div class="folders-sidebar__folder-item" data-filter-id="5">
              <span class="folders-sidebar__folder-item-icon tgico">&#xE902;</span>
              <span class="folders-sidebar__folder-item-name">News</span>
              <span class="folders-sidebar__folder-item-badge">12</span>
            </div>
          </div>
          <div id="column-left" class="sidebar sidebar-left">
            <div class="sidebar-slider">
              <div class="sidebar-slider-item item-main active">
                <div id="chatlist-container" class="active">
                  <div class="folders-scrollable active">
                    <li class="chatlist-chat" data-peer-id="-1001" style="top: 0px;">
                      <avatar-element class="dialog-avatar" data-color="green"></avatar-element>
                      <div class="dialog-title"><span class="peer-title">Channel One</span><span class="tgico verified-icon">&#xE910;</span></div>
                      <div class="dialog-subtitle"><span class="row-subtitle">Latest post</span></div>
                      <div class="dialog-subtitle-badge-unread">4</div>
                    </li>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div id="column-center" class="main-column"><div class="chat-background"></div></div>
        </div>
      </div>
    `;

    try {
      localStorage.setItem('account1', '{"userId":1}');
      const snap = captureChatlistSnapshot({accountNumber: 1});
      expect(snap).not.toBeNull();
      expect(snap.realDom).toBe(true);
      expect(snap.html).toContain('id="folders-sidebar"');
      expect(snap.html).toContain('News');
      expect(snap.html).toContain('verified-icon');
      expect(snap.css).toContain('--primary-color: #29b327');
      expect(snap.css).toContain('--left-column-width:379px');
      expect(snap.htmlClass).toContain('night');
      expect(snap.htmlClass).not.toContain('is-window-idle');
      expect(snap.bodyClass).toContain('has-folders-sidebar');
      expect(snap.extraCssHrefs).toContain('./FolderAnimatedIcon-test.css');

      // Simulate cold boot with live #page-chats already present in index.html
      document.documentElement.className = '';
      document.body.className = 'has-auth-pages';
      document.body.innerHTML = '<div id="page-chats" data-live="1" style="display: none;"><div id="column-left" data-live-left="1"></div></div>';
      folderCss.remove();

      const script = readFileSync(resolve('public/cold-snapshot.js'), 'utf8');
      new Function(script)();

      const shell = document.getElementById('ugram-cold-shell');
      expect(shell).not.toBeNull();
      expect(shell.getAttribute('data-ugram-real-dom')).toBe('1');
      expect(document.body.classList.contains('has-folders-sidebar')).toBe(true);
      expect(document.documentElement.classList.contains('night')).toBe(true);
      // Critical: live DOM IDs still resolve to real #page-chats, NOT the cold clone
      expect(document.getElementById('page-chats').getAttribute('data-live')).toBe('1');
      expect(document.getElementById('column-left').getAttribute('data-live-left')).toBe('1');

      // Incremental cold updater patches real-DOM row in place without replacing it with simplified UI
      const host = mountColdStartVaporUpdater({accountNumber: 1, initialSnapshot: snap});
      expect(host).toBeTruthy();
      expect(shell.dataset.ugramColdStage).toBe('real-dom');
      expect(shell.querySelector('#folders-sidebar')).not.toBeNull();

      dialogsStore.reconcileDialog(-1001, {peerId: -1001, unread_count: 9, index_0: 500, pFlags: {}});
      await new Promise((r) => setTimeout(r, 0));
      expect(shell.querySelector('.chatlist-chat[data-peer-id="-1001"] .dialog-subtitle-badge-unread')?.textContent).toBe('9');

      // Clicking folder or chat row inside real-DOM cold shell records pending selection
      shell.querySelector('[data-filter-id="5"]').click();
      expect(window.__ugramPendingColdFolderId).toBe(5);
      shell.querySelector('.chatlist-chat[data-peer-id="-1001"]').click();
      expect(consumePendingColdStartPeerId()).toBe(-1001);
    } finally {
      themeStyle.remove();
      document.head.querySelectorAll('link[data-ugram-cold-css]').forEach((el) => el.remove());
      document.documentElement.className = '';
      document.documentElement.removeAttribute('style');
    }
  });

  it('does not infinitely re-invoke a listener that removes and re-adds itself during EventListenerBase dispatch', () => {
    const emitter = new EventListenerBase(false);
    let calls = 0;
    const handler = () => {
      calls++;
      emitter.removeEventListener('theme_changed', handler);
      emitter.addEventListener('theme_changed', handler);
    };
    emitter.addEventListener('theme_changed', handler);
    emitter.dispatchEvent('theme_changed');
    expect(calls).toBe(1);
  });
});
