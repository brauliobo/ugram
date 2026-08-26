import {expect, test} from '@playwright/test';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {launchElectron} from './launch.js';

const APP_URL = 'http://127.0.0.1:8102/?test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1';

function getElectronEnvironment() {
  const environment = {...process.env, ELECTRON_DEV_SERVER_URL: APP_URL, UGRAM_ELECTRON_DEV_CONTROL: '0'};
  delete environment.ELECTRON_RUN_AS_NODE;
  return environment;
}

test('keeps unread count anchored to the chat title row', async() => {
  const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-badge-probe-'));
  const electronApp = await launchElectron({args: ['.', `--user-data-dir=${userDataDirectory}`], env: getElectronEnvironment()});
  try {
    const page = await electronApp.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    const result = await page.evaluate(async() => {
      const {default: appDialogsManager} = await import('/src/lib/appDialogsManager.js');
      const chatlist = document.createElement('ul');
      chatlist.className = 'chatlist';
      document.body.append(chatlist);
      const avatar = document.createElement('div');
      avatar.style.cssText = 'width: 54px; height: 54px;';
      const dialog = appDialogsManager.addDialogNew({
        peerId: 1,
        fromName: 'Badge probe',
        avatarElement: avatar,
        controlled: true,
        dontSetActive: true,
        noIcons: true,
        container: chatlist
      });
      dialog.dom.lastMessageSpan.textContent = 'Last message';
      dialog.setBadgeState({
        muted: false,
        pinned: false,
        unread: true,
        unreadText: '15',
        unreadMention: false,
        unreadAvatar: false,
        mentions: false,
        reactions: false,
        pollVotes: false,
        transitionDuration: 0
      });
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const row = dialog.dom.listEl;
      const titleRow = dialog.titleRow;
      const subtitleRow = dialog.subtitleRow;
      const badge = dialog.dom.unreadBadge;
      const getMetrics = (node) => {
        const rect = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        return {top: rect.top, height: rect.height, bottom: rect.bottom, display: style.display, lineHeight: style.lineHeight, alignSelf: style.alignSelf};
      };
      const result = {
        row: getMetrics(row),
        title: getMetrics(titleRow),
        subtitle: getMetrics(subtitleRow),
        badge: getMetrics(badge),
        badgeAlignSelf: getComputedStyle(badge).alignSelf,
        badgeParentClass: badge.parentElement.className,
        subtitleUnreadBadges: subtitleRow.querySelectorAll('.dialog-subtitle-badge-unread').length
      };
      dialog.remove();
      chatlist.remove();
      return result;
    });
    console.log(JSON.stringify(result));
    expect(result.badge.height).toBeGreaterThan(0);
    expect(result.badge.top).toBeCloseTo(result.title.top, 1);
    expect(result.badgeAlignSelf).toBe('flex-start');
    expect(result.badgeParentClass).toContain('dialog-title');
    expect(result.subtitleUnreadBadges).toBe(0);
  } finally {
    await electronApp.close();
    await rm(userDataDirectory, {recursive: true, force: true});
  }
});
