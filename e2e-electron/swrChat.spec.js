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

test('paints mocked SWR chrome, dialogs and history without manager hops', async() => {
  const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-swr-chat-'));
  const electronApp = await launchElectron({
    args: ['.', `--user-data-dir=${userDataDirectory}`],
    env: getElectronEnvironment()
  });
  const page = await electronApp.firstWindow();
  const runtimeErrors = [];
  page.on('pageerror', (error) => runtimeErrors.push(error.stack || error.message));

  try {
    await page.waitForLoadState('domcontentloaded');
    const painted = await page.evaluate(async() => {
      const {createSwrChatHarness, seedSwrChatFixture} = await import('/src/components/chat/swrChatE2eHarness.js');
      const {default: SlicedArray, SliceEnd} = await import('/src/helpers/slicedArray.js');
      const harness = createSwrChatHarness(seedSwrChatFixture());
      const history = new SlicedArray();
      history.insertSlice([12, 11, 10]);
      history.first.setEnd(SliceEnd.Bottom);
      const chrome = harness.paintChrome(101);
      const dialogs = harness.paintDialogs(0);
      const paintedHistory = harness.paintHistory({count: 3, history, maxId: 12}, {limit: 2});
      return {
        canSend: chrome.canSend,
        customFolderIds: harness.paintDialogs(5).map((dialog) => dialog.peerId),
        dialogIds: dialogs.map((dialog) => dialog.peerId),
        history: paintedHistory.slice.history,
        muted: chrome.peerMuted,
        topicIds: harness.paintTopics(102).map((topic) => topic.id),
        unread: harness.paintUnread(101, {maxId: 12}).readMaxId
      };
    });
    expect(painted).toEqual({
      canSend: true,
      customFolderIds: [102],
      dialogIds: [101, 102],
      history: [12, 11],
      muted: true,
      topicIds: [3],
      unread: 8
    });
    expect(runtimeErrors).toEqual([]);
  } finally {
    await electronApp.close();
    await rm(userDataDirectory, {force: true, recursive: true});
  }
});
