// @vitest-environment node

import {describe, expect, it, vi} from 'vitest';
import {
  evaluateConsoleErrors,
  evaluateGeometryClipping,
  evaluateLayoutSanity,
  evaluateMultimodalBridge,
  evaluateMutationLoop,
  evaluateNavigationSweep,
  evaluateSavedMessagesE2E,
  EXPECTED_SETTINGS_SUBTABS,
  formatAuditReport,
  parseAuditArgs,
  runLiveAudit
} from './ugram-live-audit.mjs';

describe('Ugram live audit suite', () => {
  it('parses CLI flags and rejects unknown arguments', () => {
    expect(parseAuditArgs([])).toMatchObject({
      json:             false,
      savedMessagesE2E: false,
      help:             false
    });

    expect(parseAuditArgs(['--json', '--saved-messages-e2e', '--metadata', '/tmp/ctrl.json', '--timeout=30000'])).toMatchObject({
      json:             true,
      savedMessagesE2E: true,
      metadataPath:     '/tmp/ctrl.json',
      timeoutMs:        30000
    });

    expect(() => parseAuditArgs(['--unknown'])).toThrow('Unknown argument');
    expect(() => parseAuditArgs(['--timeout', '500'])).toThrow('--timeout requires an integer >= 1000');
  });

  it('evaluates console and worker errors accurately with baseline timestamps', () => {
    const entries = [
      {ts: 100, level: 'error', message: 'Old error before audit'},
      {ts: 200, level: 'info', message: 'Navigation completed'},
      {ts: 250, level: 'warning', message: 'Worker task error: timeout'},
      {ts: 300, level: 'error', message: 'Uncaught TypeError: boom', sourceId: 'app.js', line: 42}
    ];

    const clean = evaluateConsoleErrors([entries[0], entries[1]], {sinceTs: 150});
    expect(clean.passed).toBe(true);
    expect(clean.totalChecked).toBe(1);
    expect(clean.errorCount).toBe(0);

    const failing = evaluateConsoleErrors(entries, {sinceTs: 150});
    expect(failing.passed).toBe(false);
    expect(failing.errorCount).toBe(2);
    expect(failing.errors[0].message).toContain('Worker task error');
    expect(failing.errors[1].sourceId).toBe('app.js');
  });

  it('detects clipped controls against viewport and overflow:hidden|clip ancestors beyond 1px tolerance', () => {
    const ok = evaluateGeometryClipping([
      {
        selector:     '#ugram-multimodal-bar button',
        label:        'Close',
        rect:         {left: 1430, top: -0.5, right: 1473, bottom: 37.5, width: 43, height: 38},
        viewport:     {width: 1473, height: 900},
        clipAncestor: {clipX: true, clipY: true, rect: {left: 0, top: 0, right: 1473, bottom: 38}}
      }
    ]);
    expect(ok.passed).toBe(true);
    expect(ok.checkedCount).toBe(1);

    const clipped = evaluateGeometryClipping([
      {
        selector:     '#column-center .bubbles-go-down',
        label:        'Go down',
        rect:         {left: 900, top: 840, right: 944, bottom: 896, width: 44, height: 56},
        viewport:     {width: 1200, height: 900},
        clipAncestor: {clipX: false, clipY: true, rect: {left: 400, top: 38, right: 1200, bottom: 880}}
      }
    ]);
    expect(clipped.passed).toBe(false);
    expect(clipped.violations).toHaveLength(1);
    expect(clipped.violations[0].clips).toContain('ancestor-bottom(16px)');
  });

  it('validates stories collapse, archive dialog vertical stack, and multimodal shell bar geometry', () => {
    const healthy = evaluateLayoutSanity({
      viewport:              {width: 1440, height: 900},
      storiesRailCount:      0,
      storiesList:           {left: 0, top: 96, right: 400, bottom: 96, width: 400, height: 0},
      archiveDialogVisible:  true,
      archiveTitle:          {left: 72, top: 100, right: 380, bottom: 120, width: 308, height: 20},
      archiveSubtitle:       {left: 72, top: 122, right: 380, bottom: 140, width: 308, height: 18},
      showArchiveInChatList: true,
      archivedDialogCount:   3,
      multimodalBar:         {left: 0, top: 0, right: 1440, bottom: 38, width: 1440, height: 38},
      windowControls:        {left: 1326, top: -0.5, right: 1440, bottom: 37.5, width: 114, height: 38},
      pageChats:             {left: 0, top: 38, right: 1440, bottom: 900, width: 1440, height: 862}
    });
    expect(healthy.passed).toBe(true);

    const broken = evaluateLayoutSanity({
      viewport:              {width: 1440, height: 900},
      storiesRailCount:      0,
      storiesList:           {left: 0, top: 96, right: 400, bottom: 180, width: 400, height: 84},
      archiveDialogVisible:  true,
      archiveTitle:          {left: 72, top: 100, right: 200, bottom: 120, width: 128, height: 20},
      archiveSubtitle:       {left: 210, top: 100, right: 380, bottom: 120, width: 170, height: 20},
      showArchiveInChatList: false,
      archivedDialogCount:   3,
      multimodalBar:         {left: 0, top: 0, right: 1440, bottom: 44, width: 1440, height: 44},
      windowControls:        {left: 1326, top: 0, right: 1450, bottom: 44, width: 124, height: 44},
      pageChats:             {left: 0, top: 44, right: 1440, bottom: 910, width: 1440, height: 866}
    });
    expect(broken.passed).toBe(false);
    expect(broken.issues.length).toBeGreaterThanOrEqual(5);
  });

  it('detects idle mutation loops above threshold', () => {
    expect(evaluateMutationLoop({observedContainers: 2, chatlistMutations: 2, bubblesMutations: 1}).passed).toBe(true);

    const churning = evaluateMutationLoop({observedContainers: 2, chatlistMutations: 15, bubblesMutations: 12, windowMs: 2000});
    expect(churning.passed).toBe(false);
    expect(churning.totalMutations).toBe(27);
  });

  it('evaluates navigation sweep, multimodal bridge, and Saved Messages E2E results', () => {
    const navOk = evaluateNavigationSweep({
      bottomTabs: [
        {name: 'Contacts', found: true, selected: true, hasContent: true},
        {name: 'Calls', found: true, selected: true, hasContent: true},
        {name: 'Settings', found: true, selected: true, hasContent: true},
        {name: 'Chats', found: true, selected: true, hasContent: true}
      ],
      moreMenu:        {opened: true, itemCount: 5, closedCleanly: true},
      settingsSubtabs: EXPECTED_SETTINGS_SUBTABS.map((name) => ({name, found: true, hasContent: true})),
      folders:         {ok: true, count: 4, switched: true},
      search:          {ok: true},
      profileSidebar:  {ok: true, skipped: false}
    });
    expect(navOk.passed).toBe(true);
    expect(navOk.summary.settingsTabsPassed).toBe(EXPECTED_SETTINGS_SUBTABS.length);

    const multimodalFail = evaluateMultimodalBridge({
      viewModes:     ['telegram', 'x', 'whatsapp'],
      webrtcConfig:  {autoplayNoGesture: true, permissionsOk: true, cleanUserAgentOk: true},
      bridgeDrawer:  {opened: true, closed: true},
      overlayToggle: {setTrue: true, setFalse: false}
    });
    expect(multimodalFail.passed).toBe(false);
    expect(multimodalFail.issues[0]).toContain('reddit');

    const e2eFail = evaluateSavedMessagesE2E({myId: null});
    expect(e2eFail.passed).toBe(false);
    expect(e2eFail.issues[0]).toContain('myId');
  });

  it('orchestrates runLiveAudit end-to-end with mocked control transport and formats a readable report', async() => {
    let viewListCalls = 0;
    const sendControl = vi.fn(async(method, params) => {
      if(method === 'view.console') {
        return {target: 'telegram', entries: [{ts: Date.now() - 5000, level: 'info', message: 'booted'}]};
      }
      if(method === 'view.list') {
        viewListCalls++;
        return {
          activeMode:     'telegram',
          overlayVisible: viewListCalls === 2,
          views:          [
            {mode: 'telegram'},
            {mode: 'x'},
            {mode: 'whatsapp'},
            {mode: 'reddit'}
          ]
        };
      }
      if(method === 'main.evaluate') {
        const expr = params?.expression || '';
        if(expr.includes('setOverlayVisible')) {
          return {type: 'object', value: {setTrue: true, setFalse: false}};
        }
        return {type: 'object', value: {autoplayNoGesture: true, cleanUserAgentOk: true, permissionsOk: true}};
      }
      if(method === 'renderer.evaluate') {
        const expr = params?.expression || '';
        if(expr.includes('findClipAncestor')) {
          return {
            type:  'object',
            value: [{
              selector:     '#ugram-multimodal-bar button',
              label:        'Telegram',
              rect:         {left: 8, top: 4, right: 80, bottom: 34, width: 72, height: 30},
              viewport:     {width: 1440, height: 900},
              clipAncestor: {clipX: true, clipY: true, rect: {left: 0, top: 0, right: 1440, bottom: 38}}
            }]
          };
        }
        if(expr.includes('storiesRailCount')) {
          return {
            type:  'object',
            value: {
              viewport:              {width: 1440, height: 900},
              storiesRailCount:      0,
              storiesList:           {left: 0, top: 96, right: 400, bottom: 96, width: 400, height: 0},
              archiveDialogVisible:  false,
              showArchiveInChatList: false,
              archivedDialogCount:   0,
              multimodalBar:         {left: 0, top: 0, right: 1440, bottom: 38, width: 1440, height: 38},
              windowControls:        {left: 1326, top: 0, right: 1440, bottom: 38, width: 114, height: 38},
              pageChats:             {left: 0, top: 38, right: 1440, bottom: 900, width: 1440, height: 862}
            }
          };
        }
        if(expr.includes('MutationObserver')) {
          return {type: 'object', value: {windowMs: 10, observedContainers: 2, chatlistMutations: 0, bubblesMutations: 0}};
        }
        if(expr.includes('findBottomButton')) {
          return {
            type:  'object',
            value: {
              bottomTabs: [
                {name: 'Contacts', found: true, selected: true, hasContent: true},
                {name: 'Calls', found: true, selected: true, hasContent: true},
                {name: 'Settings', found: true, selected: true, hasContent: true},
                {name: 'Chats', found: true, selected: true, hasContent: true}
              ],
              moreMenu:        {opened: true, itemCount: 4, closedCleanly: true},
              settingsSubtabs: EXPECTED_SETTINGS_SUBTABS.map((name) => ({name, found: true, hasContent: true})),
              folders:         {ok: true, count: 3, switched: true},
              search:          {ok: true},
              profileSidebar:  {ok: true, skipped: false}
            }
          };
        }
        if(expr.includes('initiallyOpen')) {
          return {type: 'object', value: {opened: true, closed: true}};
        }
      }
      return null;
    });

    const report = await runLiveAudit({sendControl, mutationWindowMs: 10});
    expect(report.passed).toBe(true);
    expect(report.checks).toHaveLength(7);
    expect(report.checks[0].id).toBe('console-worker-errors');
    expect(report.checks[6].id).toBe('saved-messages-e2e');
    expect(report.checks[6].status).toBe('skip');

    const formatted = formatAuditReport(report);
    expect(formatted).toContain('Ugram Live Audit (PASS)');
    expect(formatted).toContain('[PASS] geometry-clipping');
    expect(formatted).toContain('[SKIP] saved-messages-e2e');
    expect(formatted).toContain('Summary: 6 passed, 0 failed, 1 skipped');
  });
});
