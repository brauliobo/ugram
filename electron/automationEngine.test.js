// @vitest-environment node

import {mkdtemp, readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {describe, expect, it, vi} from 'vitest';

const {
  AUTOMATION_CHANNELS,
  createAutomationEngine,
  matchesAutomationFilters,
  renderAutomationTemplate
} = require('./automationEngine');
const {
  canonicalizeAutomationUrl,
  extractRedditAutomationPayload,
  extractTweetAutomationPayload,
  SERVICE_INTERNAL_CHANNELS
} = require('./servicePreload');

function createHarness(options = {}) {
  const ipcHandlers = new Map();
  const ipcListeners = new Map();
  const ipcMain = {
    handle:         vi.fn((channel, fn) => ipcHandlers.set(channel, fn)),
    removeHandler:  vi.fn((channel) => ipcHandlers.delete(channel)),
    on:             vi.fn((channel, fn) => ipcListeners.set(channel, fn)),
    removeListener: vi.fn((channel) => ipcListeners.delete(channel))
  };

  let currentTime = options.initialNow ?? 1700000000000;
  const now = () => currentTime;
  const advanceTime = (ms) => {
    currentTime += ms;
  };

  const telegramActions = [];
  let nextSentMid = 500;
  let customTelegramHandler = options.onTelegramAction || null;

  const telegramWc = {
    isDestroyed: vi.fn(() => false),
    send:        vi.fn((channel, payload) => {
      if(channel === AUTOMATION_CHANNELS.telegramRequest) {
        telegramActions.push(payload);
        const respond = async() => {
          try {
            let result;
            if(customTelegramHandler) {
              result = await customTelegramHandler(payload);
            } else if(payload.action === 'listPeers') {
              result = {
                peers: [
                  {peerId: 100, title: 'Saved Messages', kind: 'saved', username: ''},
                  {peerId: 777, title: 'Media Downloader Bot', kind: 'bot', username: 'mediadlbot'},
                  {peerId: -1001, title: 'Clips Channel', kind: 'channel', username: 'clips'},
                  {peerId: -1002, title: 'Archive Channel', kind: 'channel', username: 'archive'}
                ]
              };
            } else if(payload.action === 'send') {
              result = {sent: true, peerId: payload.payload.peerId, sentMid: ++nextSentMid};
            } else if(payload.action === 'forward') {
              result = {
                forwarded:      true,
                forwardedCount: payload.payload.targetPeerIds.length,
                failedCount:    0,
                fromPeerId:     payload.payload.fromPeerId,
                targetPeerIds:  payload.payload.targetPeerIds,
                mids:           payload.payload.mids,
                results:        payload.payload.targetPeerIds.map((peerId) => ({peerId, ok: true}))
              };
            } else if(payload.action === 'openChat') {
              result = {
                opened: true,
                peerId: payload.payload.peerId,
                msgId:  payload.payload.msgId ?? null
              };
            }
            ipcListeners.get(AUTOMATION_CHANNELS.telegramResponse)?.(
              {},
              {requestId: payload.requestId, ok: true, result}
            );
          } catch(err) {
            ipcListeners.get(AUTOMATION_CHANNELS.telegramResponse)?.(
              {},
              {requestId: payload.requestId, ok: false, error: err.message}
            );
          }
        };
        queueMicrotask(() => {
          void respond();
        });
      }
    })
  };

  const mainWebContents = {
    isDestroyed: vi.fn(() => false),
    send:        vi.fn()
  };

  const mainWindow = {
    isDestroyed: vi.fn(() => false),
    webContents: mainWebContents
  };

  const multimodal = {
    getWebContents: vi.fn((target) => (target === 'telegram' ? telegramWc : null)),
    focusWorkspace: vi.fn(async() => ({activeMode: 'telegram'}))
  };

  const shareBridge = {
    share: vi.fn(async(payload) => ({delivered: true, item: payload}))
  };

  let clipboardText = options.initialClipboard ?? '';
  const clipboard = {
    readText:  vi.fn(() => clipboardText),
    writeText: vi.fn((text) => {
      clipboardText = text;
    })
  };

  const notifications = [];
  class MockNotification {
    static isSupported() {
      return true;
    }

    constructor(opts) {
      this.opts = opts;
      this.show = vi.fn(() => notifications.push(opts));
    }
  }

  const engine = createAutomationEngine({
    storePath:       options.storePath ?? null,
    mainWindow,
    multimodal,
    shareBridge,
    ipcMain,
    clipboard,
    Notification:    MockNotification,
    now,
    albumDebounceMs: options.albumDebounceMs ?? 40,
    clipboardPollMs: options.clipboardPollMs ?? 30
  });

  return {
    advanceTime,
    clipboard,
    engine,
    ipcHandlers,
    ipcListeners,
    mainWebContents,
    multimodal,
    notifications,
    setClipboardText: (txt) => {
      clipboardText = txt;
    },
    setTelegramHandler: (fn) => {
      customTelegramHandler = fn;
    },
    shareBridge,
    telegramActions,
    telegramWc
  };
}

describe('Cross-Platform Automation Engine', () => {
  it('interpolates templates and evaluates filters accurately', () => {
    const rendered = renderAutomationTemplate('By {{author}} on {{source}}:\n{{text}}\n{{url}}', {
      author: '@dev',
      source: 'x',
      text:   'Cool clip',
      url:    'https://x.com/dev/status/123'
    });
    expect(rendered).toBe('By @dev on x:\nCool clip\nhttps://x.com/dev/status/123');

    const rule = {
      filters: {
        onlyWithLinks:   true,
        onlyWithMedia:   true,
        domains:         ['x.com', 'twitter.com'],
        keywordIncludes: ['clip', 'video'],
        keywordExcludes: ['spoiler']
      }
    };

    expect(matchesAutomationFilters(rule, {
      url:      'https://x.com/user/status/999',
      text:     'Awesome clip here',
      hasMedia: true
    })).toEqual({matched: true, reason: null});

    expect(matchesAutomationFilters(rule, {
      url:      'https://x.com/user/status/999',
      text:     'Awesome clip spoiler',
      hasMedia: true
    }).matched).toBe(false);

    expect(matchesAutomationFilters(rule, {
      url:      'https://example.org/post',
      text:     'Awesome clip',
      hasMedia: true
    }).matched).toBe(false);

    expect(matchesAutomationFilters(rule, {
      url:      'https://x.com/user/status/999',
      text:     'Awesome clip',
      hasMedia: false
    }).matched).toBe(false);
  });

  it('executes X Like -> Media Downloader Bot -> ignore status text -> forward video & album to multiple channels', async() => {
    const {engine, telegramActions} = createHarness({albumDebounceMs: 35});

    const {rule} = engine.saveRule({
      name:    'X Likes -> Bot -> Channels',
      trigger: {type: 'x.like'},
      filters: {domains: ['x.com', 'twitter.com'], dedupe: true},
      actions: [
        {
          type:          'telegram.waitReplyAndForward',
          botPeerId:     777,
          botPeerTitle:  'Media Downloader Bot',
          template:      '{{url}}',
          targetPeerIds: [-1001, -1002],
          targetPeers:   [
            {peerId: -1001, title: 'Clips Channel'},
            {peerId: -1002, title: 'Archive Channel'}
          ],
          mediaOnly:     true,
          dropAuthor:    true,
          timeoutMs:     300000
        }
      ]
    });

    // 1. User likes a video tweet on X
    const runs = await engine.handleEvent({
      type:     'x.like',
      itemKey:  'https://x.com/creator/status/11111',
      url:      'https://x.com/creator/status/11111',
      text:     'Look at this!',
      author:   '@creator',
      hasMedia: true,
      source:   'x'
    });

    expect(runs).toHaveLength(1);
    expect(runs[0].status).toBe('waiting_reply');
    expect(engine.getState().pendingJobs).toHaveLength(1);
    expect(engine.getState().hasTelegramWatchers).toBe(true);
    expect(telegramActions[0]).toMatchObject({
      action:  'send',
      payload: {peerId: 777, text: 'https://x.com/creator/status/11111'}
    });

    const sentMid = engine.getState().pendingJobs[0].sentMid;

    // 2. Bot first sends a non-media status text ("Downloading...") -> must NOT consume the mediaOnly job!
    const statusRes = await engine.handleTelegramIncoming({
      peerId:       777,
      mid:          sentMid + 1,
      text:         'Downloading media...',
      hasMedia:     false,
      mediaType:    'text',
      replyToMsgId: sentMid
    });
    expect(statusRes.matchedJobs).toBe(0);
    expect(engine.getState().pendingJobs).toHaveLength(1);

    // 3. Bot replies with the downloaded video -> immediately forwards to both target channels!
    const videoRes = await engine.handleTelegramIncoming({
      peerId:       777,
      mid:          sentMid + 2,
      text:         '',
      hasMedia:     true,
      mediaType:    'video',
      replyToMsgId: sentMid
    });
    expect(videoRes.matchedJobs).toBe(1);
    expect(engine.getState().pendingJobs).toHaveLength(0);

    const forwardCall = telegramActions.find((a) => a.action === 'forward');
    expect(forwardCall.payload).toEqual({
      fromPeerId:    777,
      targetPeerIds: [-1001, -1002],
      mids:          [sentMid + 2],
      dropAuthor:    true
    });

    const stateAfterSingle = engine.getState();
    expect(stateAfterSingle.runs[0].status).toBe('succeeded');
    expect(stateAfterSingle.rules.find((r) => r.id === rule.id).stats).toMatchObject({
      triggered: 1,
      succeeded: 1,
      skipped:   0,
      failed:    0
    });

    // 4. Now test a 3-photo album reply from the bot -> collected over debounce & forwarded together
    telegramActions.length = 0;
    await engine.handleEvent({
      type:     'x.like',
      itemKey:  'https://x.com/creator/status/22222',
      url:      'https://x.com/creator/status/22222',
      hasMedia: true,
      source:   'x'
    });
    const albumSentMid = engine.getState().pendingJobs[0].sentMid;

    await engine.handleTelegramIncoming({
      peerId:       777,
      mid:          albumSentMid + 10,
      groupedId:    'grp-99',
      hasMedia:     true,
      mediaType:    'photo',
      replyToMsgId: albumSentMid
    });
    await engine.handleTelegramIncoming({
      peerId:    777,
      mid:       albumSentMid + 11,
      groupedId: 'grp-99',
      hasMedia:  true,
      mediaType: 'photo'
    });
    await engine.handleTelegramIncoming({
      peerId:    777,
      mid:       albumSentMid + 12,
      groupedId: 'grp-99',
      hasMedia:  true,
      mediaType: 'photo'
    });

    // Wait for album debounce to flush
    await vi.waitFor(() => {
      expect(engine.getState().pendingJobs).toHaveLength(0);
    });

    const albumForward = telegramActions.find((a) => a.action === 'forward');
    expect(albumForward.payload).toEqual({
      fromPeerId:    777,
      targetPeerIds: [-1001, -1002],
      mids:          [albumSentMid + 10, albumSentMid + 11, albumSentMid + 12],
      dropAuthor:    true
    });

    engine.destroy();
  });

  it('correlates 5 rapid X likes using replyToMsgId and FIFO ordering', async() => {
    const {engine, telegramActions} = createHarness();

    engine.saveRule({
      name:    'Rapid Likes Queue',
      trigger: {type: 'x.like'},
      actions: [
        {
          type:          'telegram.waitReplyAndForward',
          botPeerId:     777,
          template:      '{{url}}',
          targetPeerIds: [-1001],
          mediaOnly:     true
        }
      ]
    });

    for(let i = 1; i <= 5; i++) {
      await engine.handleEvent({
        type:     'x.like',
        itemKey:  `https://x.com/user/status/${1000 + i}`,
        url:      `https://x.com/user/status/${1000 + i}`,
        hasMedia: true,
        source:   'x'
      });
    }

    const jobs = engine.getState().pendingJobs;
    expect(jobs).toHaveLength(5);
    const mids = jobs.map((j) => j.sentMid);

    // Reply out-of-order to #4 with explicit replyToMsgId
    await engine.handleTelegramIncoming({
      peerId:       777,
      mid:          9004,
      hasMedia:     true,
      mediaType:    'video',
      replyToMsgId: mids[3]
    });
    expect(engine.getState().pendingJobs.map((j) => j.sentMid)).toEqual([mids[0], mids[1], mids[2], mids[4]]);

    // Remaining 4 arrive without replyToMsgId -> matched cleanly in FIFO order!
    for(const replyMid of [9001, 9002, 9003, 9005]) {
      await engine.handleTelegramIncoming({
        peerId:    777,
        mid:       replyMid,
        hasMedia:  true,
        mediaType: 'video'
      });
    }

    expect(engine.getState().pendingJobs).toHaveLength(0);
    const forwards = telegramActions.filter((a) => a.action === 'forward');
    expect(forwards).toHaveLength(5);
    expect(forwards.map((f) => f.payload.mids[0])).toEqual([9004, 9001, 9002, 9003, 9005]);

    engine.destroy();
  });

  it('persists rules, deduplication seenKeys, and pendingJobs across restarts', async() => {
    const dir = await mkdtemp(path.join(tmpdir(), 'ugram-auto-'));
    const storePath = path.join(dir, 'ugram-automations.json');

    const h1 = createHarness({storePath});
    const {rule} = h1.engine.saveRule({
      name:    'Persistent X Likes',
      trigger: {type: 'x.like'},
      filters: {dedupe: true},
      actions: [
        {
          type:          'telegram.waitReplyAndForward',
          botPeerId:     777,
          template:      '{{url}}',
          targetPeerIds: [-1001],
          mediaOnly:     true
        }
      ]
    });

    await h1.engine.handleEvent({
      type:     'x.like',
      itemKey:  'https://x.com/u/status/555',
      url:      'https://x.com/u/status/555',
      hasMedia: true,
      source:   'x'
    });
    expect(h1.engine.getState().seenCount).toBe(1);
    expect(h1.engine.getState().pendingJobs).toHaveLength(1);
    h1.engine.destroy();

    const diskData = JSON.parse(await readFile(storePath, 'utf8'));
    expect(diskData.rules).toHaveLength(1);
    expect(diskData.pendingJobs).toHaveLength(1);

    // Reload brand-new engine from same disk file
    const h2 = createHarness({storePath});
    expect(h2.engine.getState().rules).toHaveLength(1);
    expect(h2.engine.getState().pendingJobs).toHaveLength(1);
    expect(h2.engine.getState().seenCount).toBe(1);

    // Duplicate X like after restart is skipped!
    const dupRuns = await h2.engine.handleEvent({
      type:     'x.like',
      itemKey:  'https://x.com/u/status/555',
      url:      'https://x.com/u/status/555',
      hasMedia: true,
      source:   'x'
    });
    expect(dupRuns).toHaveLength(0);
    expect(h2.engine.getState().rules[0].stats.skipped).toBe(1);

    // Bot reply arriving after restart STILL completes the persisted pending job!
    await h2.engine.handleTelegramIncoming({
      peerId:    777,
      mid:       8888,
      hasMedia:  true,
      mediaType: 'video'
    });
    expect(h2.engine.getState().pendingJobs).toHaveLength(0);
    expect(h2.telegramActions.some((a) => a.action === 'forward' && a.payload.mids[0] === 8888)).toBe(true);

    // Clearing seen keys allows re-running the same URL
    h2.engine.clearSeen(rule.id);
    expect(h2.engine.getState().seenCount).toBe(0);
    const reRuns = await h2.engine.handleEvent({
      type:     'x.like',
      itemKey:  'https://x.com/u/status/555',
      url:      'https://x.com/u/status/555',
      hasMedia: true,
      source:   'x'
    });
    expect(reRuns).toHaveLength(1);

    h2.engine.destroy();
  });

  it('supports Reddit saves, Telegram incoming relay, clipboard URL watcher, master/rule toggles, testRule, and job TTL expiry', async() => {
    const h = createHarness({initialClipboard: 'https://initial.example.com/ignored', clipboardPollMs: 25});

    // 1. Reddit save -> telegram.send + notify
    const {rule: redditRule} = h.engine.saveRule({
      name:    'Reddit Save -> Telegram',
      trigger: {type: 'reddit.save'},
      actions: [
        {type: 'telegram.send', peerId: 100, template: '{{title}}\n{{url}}'},
        {type: 'notify', template: 'Saved {{title}}'}
      ]
    });

    await h.engine.handleEvent({
      type:   'reddit.save',
      url:    'https://www.reddit.com/r/rust/comments/abc/title/',
      title:  'Awesome Rust Post',
      source: 'reddit'
    });
    expect(h.telegramActions.at(-1).payload).toEqual({
      peerId: 100,
      text:   'Awesome Rust Post\nhttps://www.reddit.com/r/rust/comments/abc/title/'
    });
    expect(h.notifications).toHaveLength(1);

    // 2. Telegram incoming video relay -> telegram.forward
    h.engine.saveRule({
      name:    'Channel Video Relay',
      trigger: {type: 'telegram.incoming', sourcePeerId: -2000, mediaFilter: 'video'},
      actions: [{type: 'telegram.forward', targetPeerIds: [-1001, -1002], dropAuthor: false}]
    });

    // Photo does not match mediaFilter='video'
    await h.engine.handleTelegramIncoming({peerId: -2000, mid: 10, hasMedia: true, mediaType: 'photo'});
    expect(h.telegramActions.filter((a) => a.action === 'forward')).toHaveLength(0);

    // Video matches!
    await h.engine.handleTelegramIncoming({peerId: -2000, mid: 11, hasMedia: true, mediaType: 'video'});
    expect(h.telegramActions.filter((a) => a.action === 'forward')).toHaveLength(1);
    expect(h.telegramActions.at(-1).payload).toEqual({
      fromPeerId:    -2000,
      targetPeerIds: [-1001, -1002],
      mids:          [11],
      dropAuthor:    false
    });

    // 3. Clipboard URL rule triggers only when clipboard changes to a new URL
    h.engine.saveRule({
      name:    'Clipboard URL -> Bridge',
      trigger: {type: 'clipboard.url'},
      filters: {domains: ['github.com']},
      actions: [{type: 'bridge.share', target: 'telegram', template: '{{url}}'}]
    });

    h.setClipboardText('https://github.com/ugram/app');
    await vi.waitFor(() => {
      expect(h.shareBridge.share).toHaveBeenCalledWith(expect.objectContaining({
        url:    'https://github.com/ugram/app',
        target: 'telegram'
      }));
    });

    // 4. Master toggle pauses all live triggers; testRule still runs on demand
    h.engine.setMasterEnabled(false);
    const pausedRuns = await h.engine.handleEvent({
      type:   'reddit.save',
      url:    'https://www.reddit.com/r/rust/comments/def/paused/',
      title:  'Paused Post',
      source: 'reddit'
    });
    expect(pausedRuns).toHaveLength(0);

    const {run: testRun} = await h.engine.testRule(redditRule.id);
    expect(testRun.isTest).toBe(true);
    expect(testRun.status).toBe('succeeded');

    // 5. Rule toggle & pending job expiry
    h.engine.setMasterEnabled(true);
    const {rule: expRule} = h.engine.saveRule({
      name:    'Short Timeout Bot',
      trigger: {type: 'x.bookmark'},
      actions: [{type: 'telegram.waitReplyAndForward', botPeerId: 777, targetPeerIds: [-1001], timeoutMs: 2000}]
    });
    await h.engine.handleEvent({
      type:   'x.bookmark',
      url:    'https://x.com/u/status/7777',
      source: 'x'
    });
    expect(h.engine.getState().pendingJobs).toHaveLength(1);
    h.advanceTime(5000);
    h.engine.pruneExpiredPendingJobs();
    expect(h.engine.getState().pendingJobs).toHaveLength(0);
    expect(h.engine.getState().rules.find((r) => r.id === expRule.id).stats.failed).toBe(1);

    // 6. clearRuns & listTelegramPeers IPC
    const peersRes = await h.ipcHandlers.get(AUTOMATION_CHANNELS.listTelegramPeers)();
    expect(peersRes.peers).toHaveLength(4);
    h.engine.clearRuns();
    expect(h.engine.getState().runs).toHaveLength(0);

    // Service preload IPC channel triggers rules cleanly
    h.engine.toggleRule(redditRule.id, true);
    h.ipcListeners.get(SERVICE_INTERNAL_CHANNELS.automationEvent)({}, {
      type:   'reddit.save',
      url:    'https://www.reddit.com/r/js/comments/ipc/live/',
      title:  'IPC Live Event',
      source: 'reddit'
    });
    await vi.waitFor(() => {
      expect(h.engine.getState().runs).toHaveLength(1);
    });

    h.engine.destroy();
  });

  it('extracts canonical X and Reddit automation payloads cleanly in servicePreload helpers', () => {
    expect(canonicalizeAutomationUrl('https://twitter.com/alice/status/123456?s=20&t=xyz'))
      .toBe('https://x.com/alice/status/123456');

    const mockArticle = {
      querySelector: (sel) => {
        if(sel.includes('/status/')) return {getAttribute: () => '/alice/status/98765?s=46'};
        if(sel.includes('User-Name')) return {getAttribute: () => '/alice'};
        if(sel.includes('tweetText')) return {textContent: 'Hello world video!'};
        if(sel.includes('video')) return {};
        return null;
      }
    };
    const tweetPayload = extractTweetAutomationPayload(mockArticle, 'x.like', '', 'https://x.com');
    expect(tweetPayload).toMatchObject({
      type:     'x.like',
      itemKey:  'https://x.com/alice/status/98765',
      url:      'https://x.com/alice/status/98765',
      text:     'Hello world video!',
      author:   '@alice',
      hasMedia: true,
      source:   'x'
    });

    const mockPost = {
      getAttribute: (name) => ({
        permalink:    '/r/programming/comments/xyz/cool_post/?utm_source=share',
        'post-title': 'Cool Post',
        author:       'u/bob'
      })[name] || '',
      querySelector: (sel) => (sel.includes('shreddit-player') ? {} : null)
    };
    const redditPayload = extractRedditAutomationPayload(mockPost, 'reddit.save', '', 'https://www.reddit.com');
    expect(redditPayload).toMatchObject({
      type:     'reddit.save',
      itemKey:  'https://www.reddit.com/r/programming/comments/xyz/cool_post/',
      url:      'https://www.reddit.com/r/programming/comments/xyz/cool_post/',
      title:    'Cool Post',
      author:   'u/bob',
      hasMedia: true,
      source:   'reddit'
    });
  });

  it('tracks live status updates on non-media replies and edits, handles partial per-destination forwards, and supports openChat/cancel/deleteRun/x.unlike', async() => {
    const h = createHarness();

    h.engine.saveRule({
      name:    'X Likes Live Status',
      trigger: {type: 'x.like'},
      filters: {dedupe: true},
      actions: [
        {
          type:          'telegram.waitReplyAndForward',
          botPeerId:     777,
          botPeerTitle:  'Media Downloader',
          template:      '{{url}}',
          targetPeerIds: [-1001, -1002],
          targetPeers:   [
            {peerId: -1001, title: 'Censura Livre 2.0'},
            {peerId: -1002, title: 'Guerra na Ucrânia'}
          ],
          mediaOnly:  true,
          dropAuthor: true
        }
      ]
    });

    // Trigger X Like
    const runs = await h.engine.handleEvent({
      type:     'x.like',
      itemKey:  'https://x.com/demo/status/7001',
      url:      'https://x.com/demo/status/7001',
      hasMedia: true,
      source:   'x'
    });
    expect(runs).toHaveLength(1);
    const job = h.engine.getState().pendingJobs[0];
    expect(job.timeline.map((t) => t.text)).toEqual([
      'Triggered from X Like',
      `Sent link to Media Downloader (msg #${job.sentMid})`
    ]);
    expect(job.deliveries).toEqual([
      {peerId: -1001, title: 'Censura Livre 2.0', status: 'pending', error: null},
      {peerId: -1002, title: 'Guerra na Ucrânia', status: 'pending', error: null}
    ]);

    // 1. Live non-media status text from watched chat updates job + linked run + emits state change
    h.mainWebContents.send.mockClear();
    const statusMid = job.sentMid + 1;
    await h.engine.handleTelegramIncoming({
      peerId:       777,
      mid:          statusMid,
      text:         'Downloading metadata...',
      hasMedia:     false,
      mediaType:    'text',
      replyToMsgId: job.sentMid
    });

    let snap = h.engine.getState();
    expect(snap.pendingJobs).toHaveLength(1);
    expect(snap.pendingJobs[0].lastStatusText).toBe('Downloading metadata...');
    expect(snap.pendingJobs[0].timeline.at(-1)).toMatchObject({
      status: 'live',
      text:   'Downloading metadata...'
    });
    expect(snap.runs[0].lastStatusText).toBe('Downloading metadata...');
    expect(snap.runs[0].timeline.at(-1)).toMatchObject({
      status: 'live',
      text:   'Downloading metadata...'
    });
    expect(h.mainWebContents.send).toHaveBeenCalledWith(AUTOMATION_CHANNELS.stateChanged, expect.any(Object));

    // 2. Edited status message updates the live entry in-place!
    await h.engine.handleTelegramIncoming({
      peerId:       777,
      mid:          statusMid,
      text:         'Uploading 65%...',
      hasMedia:     false,
      mediaType:    'text',
      isEdit:       true,
      replyToMsgId: job.sentMid
    });
    snap = h.engine.getState();
    expect(snap.pendingJobs[0].lastStatusText).toBe('Uploading 65%...');
    expect(snap.pendingJobs[0].timeline.filter((t) => t.status === 'live')).toHaveLength(1);
    expect(snap.pendingJobs[0].timeline.at(-1).text).toBe('Uploading 65%...');

    // 3. Per-destination partial forward resilience: channel 1 fails CHAT_ADMIN_REQUIRED, channel 2 succeeds!
    h.setTelegramHandler(async(req) => {
      if(req.action === 'forward') {
        return {
          forwarded:      true,
          forwardedCount: 1,
          failedCount:    1,
          fromPeerId:     req.payload.fromPeerId,
          targetPeerIds:  req.payload.targetPeerIds,
          mids:           req.payload.mids,
          results:        [
            {peerId: -1001, ok: false, error: 'CODE#400 CHAT_ADMIN_REQUIRED'},
            {peerId: -1002, ok: true}
          ]
        };
      }
      if(req.action === 'openChat') {
        return {opened: true, peerId: req.payload.peerId, msgId: req.payload.msgId};
      }
      return {sent: true, peerId: req.payload.peerId, sentMid: 999};
    });

    await h.engine.handleTelegramIncoming({
      peerId:       777,
      mid:          job.sentMid + 2,
      hasMedia:     true,
      mediaType:    'video',
      replyToMsgId: job.sentMid
    });

    snap = h.engine.getState();
    expect(snap.pendingJobs).toHaveLength(0);
    expect(snap.runs[0].status).toBe('partial');
    expect(snap.runs[0].error).toContain('Censura Livre 2.0: CODE#400 CHAT_ADMIN_REQUIRED');
    expect(snap.runs[0].deliveries).toEqual([
      {peerId: -1001, title: 'Censura Livre 2.0', status: 'failed', error: 'CODE#400 CHAT_ADMIN_REQUIRED'},
      {peerId: -1002, title: 'Guerra na Ucrânia', status: 'sent', error: null}
    ]);

    // 4. openTelegramChat focuses Telegram workspace and relays openChat RPC with peerId + msgId
    const openRes = await h.ipcHandlers.get(AUTOMATION_CHANNELS.openChat)({}, {peerId: 777, msgId: job.sentMid});
    expect(h.multimodal.focusWorkspace).toHaveBeenCalledWith('telegram');
    expect(openRes).toEqual({opened: true, peerId: 777, msgId: job.sentMid});

    // 5. x.unlike clears seenKeys so re-liking the same tweet immediately re-triggers!
    const dupBeforeUnlike = await h.engine.handleEvent({
      type:     'x.like',
      itemKey:  'https://x.com/demo/status/7001',
      url:      'https://x.com/demo/status/7001',
      hasMedia: true,
      source:   'x'
    });
    expect(dupBeforeUnlike).toHaveLength(0);

    await h.engine.handleEvent({
      type:    'x.unlike',
      itemKey: 'https://x.com/demo/status/7001',
      url:     'https://x.com/demo/status/7001',
      source:  'x'
    });
    expect(h.engine.getState().seenCount).toBe(0);

    const reTriggered = await h.engine.handleEvent({
      type:     'x.like',
      itemKey:  'https://x.com/demo/status/7001',
      url:      'https://x.com/demo/status/7001',
      hasMedia: true,
      source:   'x'
    });
    expect(reTriggered).toHaveLength(1);
    const secondJob = h.engine.getState().pendingJobs[0];

    // 6. cancelPendingJob cancels waiting job, updates linked run to 'cancelled', and clears seenKey
    const cancelRes = await h.ipcHandlers.get(AUTOMATION_CHANNELS.cancelPendingJob)({}, secondJob.id);
    expect(cancelRes.cancelledId).toBe(secondJob.id);
    expect(h.engine.getState().pendingJobs).toHaveLength(0);
    expect(h.engine.getState().runs[0].status).toBe('cancelled');
    expect(h.engine.getState().seenCount).toBe(0);

    // 7. deleteRun removes a single run entry cleanly
    const runIdToDelete = h.engine.getState().runs[0].id;
    const delRes = await h.ipcHandlers.get(AUTOMATION_CHANNELS.deleteRun)({}, runIdToDelete);
    expect(delRes.deletedId).toBe(runIdToDelete);
    expect(h.engine.getState().runs.some((r) => r.id === runIdToDelete)).toBe(false);

    // 8. When all forward destinations fail, seenKey is cleared so user isn't blocked by dedupe
    h.setTelegramHandler(async(req) => {
      if(req.action === 'forward') {
        return {
          forwarded:      false,
          forwardedCount: 0,
          failedCount:    2,
          fromPeerId:     req.payload.fromPeerId,
          targetPeerIds:  req.payload.targetPeerIds,
          mids:           req.payload.mids,
          results:        [
            {peerId: -1001, ok: false, error: 'CODE#400 CHAT_ADMIN_REQUIRED'},
            {peerId: -1002, ok: false, error: 'CODE#400 CHAT_WRITE_FORBIDDEN'}
          ]
        };
      }
      return {sent: true, peerId: req.payload.peerId, sentMid: 1200};
    });
    await h.engine.handleEvent({
      type:     'x.like',
      itemKey:  'https://x.com/demo/status/8008',
      url:      'https://x.com/demo/status/8008',
      hasMedia: true,
      source:   'x'
    });
    expect(h.engine.getState().seenCount).toBe(1);
    await h.engine.handleTelegramIncoming({
      peerId:       777,
      mid:          1201,
      hasMedia:     true,
      mediaType:    'video',
      replyToMsgId: 1200
    });
    expect(h.engine.getState().runs[0].status).toBe('failed');
    expect(h.engine.getState().seenCount).toBe(0);

    h.engine.destroy();
  });
});
