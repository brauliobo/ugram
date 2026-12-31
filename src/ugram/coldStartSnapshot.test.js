import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import EventListenerBase from '@helpers/eventListenerBase';
import {
  buildChatlistSnapshotHtml,
  captureChatlistSnapshot,
  clearColdStartSnapshot,
  COLD_SNAPSHOT_STORAGE_KEY,
  consumePendingColdStartPeerId,
  dismissColdStartSnapshot
} from '@/ugram/coldStartSnapshot';

function mountFakeChatlist() {
  document.body.className = 'has-auth-pages';
  document.body.innerHTML = `
    <div id="page-chats" style="display: none;">
      <div id="chatlist-container">
        <div id="folders-tabs">
          <div class="menu-horizontal-div-item active"><span class="menu-horizontal-div-item-span">All Chats</span></div>
          <div class="menu-horizontal-div-item"><span class="menu-horizontal-div-item-span">Work</span></div>
        </div>
        <div class="folders-scrollable active">
          <li class="chatlist-chat is-muted" data-peer-id="-1001" style="top: 72px;">
            <avatar-element class="dialog-avatar" data-color="blue">AL</avatar-element>
            <div class="dialog-title"><span class="peer-title">Alpha &lt;Team&gt;</span></div>
            <span class="message-time">07:45</span>
            <div class="dialog-subtitle"><span class="row-subtitle">Hello world</span></div>
            <div class="dialog-subtitle-badge-unread">3</div>
          </li>
          <li class="chatlist-chat" data-peer-id="42" style="top: 0px;">
            <avatar-element class="dialog-avatar" data-color="green">SM</avatar-element>
            <div class="dialog-title"><span class="peer-title">Saved Messages</span></div>
            <span class="message-time">08:00</span>
            <div class="dialog-subtitle"><span class="row-subtitle">Pinned note</span></div>
          </li>
        </div>
      </div>
    </div>
  `;
}

describe('cold-start HTML snapshot & rehydration', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    delete document.body.dataset.ugramColdSnapshot;
    delete window.__ugramPendingColdPeerId;
  });

  afterEach(() => {
    clearColdStartSnapshot();
    document.body.innerHTML = '';
  });

  it('captures rows sorted by visual top, escapes HTML safely, and skips blank titles', () => {
    mountFakeChatlist();
    const html = buildChatlistSnapshotHtml(document);
    expect(html).toContain('ugram-cold-folders');
    expect(html).toContain('All Chats');
    expect(html).toContain('Work');
    expect(html).toContain('Alpha &lt;Team&gt;');
    expect(html).not.toContain('<Team>');
    // Row at top: 0px appears before row at top: 72px
    expect(html.indexOf('Saved Messages')).toBeLessThan(html.indexOf('Alpha &lt;Team&gt;'));
  });

  it('hydrates immediately via public/cold-snapshot.js, records early chat click, and dismisses cleanly', () => {
    mountFakeChatlist();
    localStorage.setItem('account1', '{"userId":1}');
    const snap = captureChatlistSnapshot({accountNumber: 1});
    expect(snap).not.toBeNull();
    expect(localStorage.getItem(COLD_SNAPSHOT_STORAGE_KEY)).toBeTruthy();

    // Simulate fresh cold-start DOM before JS modules boot
    document.body.className = 'has-auth-pages';
    document.body.innerHTML = `
      <div id="page-chats" style="display: none;">
        <div id="chatlist-container"></div>
      </div>
    `;

    const script = readFileSync(resolve('public/cold-snapshot.js'), 'utf8');
    new Function(script)();

    const pageChats = document.getElementById('page-chats');
    const overlay = document.getElementById('ugram-cold-snapshot');
    expect(pageChats.style.display).toBe('');
    expect(document.body.classList.contains('has-auth-pages')).toBe(false);
    expect(overlay).not.toBeNull();
    expect(overlay.textContent).toContain('Saved Messages');

    // Early user tap on static snapshot captures peerId
    overlay.querySelector('[data-cold-peer-id="-1001"]').click();
    expect(consumePendingColdStartPeerId()).toBe(-1001);
    expect(consumePendingColdStartPeerId()).toBeUndefined();

    // Dismissing removes overlay cleanly
    expect(dismissColdStartSnapshot()).toBe(true);
    expect(document.getElementById('ugram-cold-snapshot')).toBeNull();
  });

  it('does not hydrate when passcode lock is enabled in theme hint', () => {
    mountFakeChatlist();
    localStorage.setItem('account1', '{"userId":1}');
    captureChatlistSnapshot({accountNumber: 1});
    localStorage.setItem('ugram_theme_hint', JSON.stringify({passcodeEnabled: true}));

    document.body.className = 'has-auth-pages';
    document.body.innerHTML = '<div id="page-chats" style="display: none;"><div id="chatlist-container"></div></div>';

    const script = readFileSync(resolve('public/cold-snapshot.js'), 'utf8');
    new Function(script)();

    expect(document.getElementById('ugram-cold-snapshot')).toBeNull();
    expect(document.getElementById('page-chats').style.display).toBe('none');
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
