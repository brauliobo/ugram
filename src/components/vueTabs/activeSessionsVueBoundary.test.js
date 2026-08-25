import fs from 'node:fs';
import path from 'node:path';

const vueTabs = path.join(process.cwd(), 'src/components/vueTabs');
const read = (name) => fs.readFileSync(path.join(vueTabs, name), 'utf8');

describe('active sessions Vue ownership boundary', () => {
  it('keeps all rendered session leaves native to Vue', () => {
    const sources = [
      './ActiveSessionsTab.vue',
      './ActiveWebSessionsTab.vue',
      './ConnectedBotSessionTab.vue',
      './ActiveSessionRow.vue',
      './SessionPeerTitle.vue',
      './ActiveSessionsConfirmDialog.vue',
      './ActiveSessionsContextMenu.vue'
    ].map(read).join('\n');

    expect(sources).not.toMatch(/solid-js|confirmationPopup|ButtonMenuSync|PopupElement|PopupPeer|new\s+PeerTitle|from ['"].*peerTitle|wrapPeerTitle|replaceChildren|\.append\s*\(/);
    expect(sources).not.toContain('__awaiter');
    expect(sources).toContain('role="dialog"');
    expect(sources).toContain('role="menu"');
    expect(sources).toContain('SessionAvatar');
  });

  it('keeps session mutations in framework-neutral controllers and manager adapters', () => {
    const sources = [
      './activeSessionsController.js',
      './activeWebSessionsController.js',
      './connectedBotSessionModel.js'
    ].map(read).join('\n');

    expect(sources).not.toMatch(/from ['"]vue['"]|solid-js|invokeApi|confirmationPopup|PopupElement|ButtonMenuSync|__awaiter/);
    expect(sources).toContain('resetAuthorization');
    expect(sources).toContain('resetWebAuthorization');
    expect(sources).toContain('updateConnectedBot');
  });

  it('registers only Vue session leaves with explicit managers and events', () => {
    const registry = read('../solidJsTabs/tabs.js');
    const start = registry.indexOf('export const AppActiveSessionsTab');
    const end = registry.indexOf('export const AppAutoDownloadPhotoTab', start);
    const sessions = registry.slice(start, end);

    expect(sessions).toContain("import('../vueTabs/ActiveSessionsTab.vue')");
    expect(sessions).toContain("import('../vueTabs/ActiveWebSessionsTab.vue')");
    expect(sessions).toContain("import('../vueTabs/ConnectedBotSessionTab.vue')");
    expect(sessions).toContain('appAccountManager');
    expect(sessions).toContain('appBusinessManager');
    expect(sessions).toContain('appSeamlessLoginManager');
    expect(sessions.match(/eventSource: rootScope/g)).toHaveLength(2);
    expect(sessions).not.toMatch(/sidebarLeft\/tabs\/(activeSessions|activeWebSessions|connectedBotSession)/);
  });

  it('has no consumers of the deleted Solid owners', () => {
    const registry = read('../solidJsTabs/tabs.js');
    expect(registry).not.toMatch(/sidebarLeft\/tabs\/(activeSessions|activeWebSessions|connectedBotSession)/);
    for(const file of ['activeSessions.jsx', 'activeWebSessions.jsx', 'connectedBotSession.jsx']) {
      expect(fs.existsSync(path.join(vueTabs, '../sidebarLeft/tabs', file))).toBe(false);
    }
  });
});
