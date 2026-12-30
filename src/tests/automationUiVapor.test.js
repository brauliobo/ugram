import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {compileTemplate, parse} from '@vue/compiler-sfc';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';
import {mountVueRegion, VueRegionMode} from '@/vue';
import multimodalController from '@/ugram/multimodal/controller';
import {applyAutomationState} from '@/ugram/multimodal/controller/state';
import BridgeDrawer from '@/ugram/multimodal/BridgeDrawer.vue';
import ShellBar from '@/ugram/multimodal/ShellBar.vue';
import TelegramPeerPicker from '@/ugram/multimodal/TelegramPeerPicker.vue';
import AutomationRuleEditor from '@/ugram/multimodal/AutomationRuleEditor.vue';

const MOCK_PEERS = [
  {peerId: 1001, title: 'Saved Messages', kind: 'saved', username: ''},
  {peerId: 777001, title: 'Media Downloader Bot', kind: 'bot', username: 'mediadownloaderbot'},
  {peerId: -100111111, title: 'Memes Channel', kind: 'channel', username: 'memes_ch'},
  {peerId: -100222222, title: 'Saved Videos', kind: 'channel', username: 'saved_vids'},
  {peerId: -200333, title: 'Friends Group', kind: 'group', username: ''}
];

function createBridgeHost(initialSnap) {
  const host = document.createElement('div');
  document.body.appendChild(host);

  const handle = mountVueRegion({
    component: BridgeDrawer,
    target: host,
    mode: VueRegionMode.PURE_VAPOR,
    props: {
      snap: initialSnap
    }
  });

  return {host, handle};
}

describe('Pure Vue 3.6 Vapor Automations & Bridge Drawer UI', () => {
  const mountedHandles = [];

  beforeEach(() => {
    document.body.replaceChildren();
    localStorage.clear();
    delete window.electronHelpers;
    multimodalController.resetForTests();
  });

  afterEach(() => {
    while(mountedHandles.length) {
      const h = mountedHandles.pop();
      try {
        h.unmount();
      } catch(err) {}
    }
    vi.restoreAllMocks();
    localStorage.clear();
    delete window.electronHelpers;
    multimodalController.resetForTests();
    document.body.replaceChildren();
  });

  it('mounts BridgeDrawer in Pure Vapor, defaults to Automations tab, syncs drawer width, and switches to Quick Share', async() => {
    const setDrawerWidthSpy = vi.spyOn(multimodalController, 'setDrawerWidth');
    const snap = {
      ...multimodalController.getState(),
      bridgeOpen: true
    };

    const {host, handle} = createBridgeHost(snap);
    mountedHandles.push(handle);
    await nextTick();

    const drawer = host.querySelector('#ugram-bridge-drawer');
    expect(drawer).not.toBeNull();
    expect(drawer.hidden).toBe(false);
    expect(setDrawerWidthSpy).toHaveBeenCalledWith(390);

    const autoTab = drawer.querySelector('[data-drawer-tab="automations"]');
    const shareTab = drawer.querySelector('[data-drawer-tab="bridge"]');
    const autoPanel = drawer.querySelector('[data-drawer-panel="automations"]');
    const sharePanel = drawer.querySelector('[data-drawer-panel="bridge"]');

    expect(autoTab.getAttribute('aria-selected')).toBe('true');
    expect(shareTab.getAttribute('aria-selected')).toBe('false');
    expect(autoPanel.hidden).toBe(false);
    expect(sharePanel.hidden).toBe(true);

    // Switch to Quick Share
    shareTab.click();
    await nextTick();
    expect(autoTab.getAttribute('aria-selected')).toBe('false');
    expect(shareTab.getAttribute('aria-selected')).toBe('true');
    expect(autoPanel.hidden).toBe(true);
    expect(sharePanel.hidden).toBe(false);
    expect(drawer.querySelector('[data-bridge-field="text"]')).not.toBeNull();

    // Switch back to Automations
    autoTab.click();
    await nextTick();
    expect(autoPanel.hidden).toBe(false);
    expect(sharePanel.hidden).toBe(true);
  });

  it('creates an X Like -> Send -> Forward Reply rule from the compact options builder using TelegramPeerPicker', async() => {
    const listPeersSpy = vi.spyOn(multimodalController, 'listTelegramPeers').mockResolvedValue({
      peers: MOCK_PEERS,
      error: null
    });
    const saveRuleSpy = vi.spyOn(multimodalController, 'saveAutomationRule');

    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = mountVueRegion({
      component: ShellBar,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props: {isShellHost: false}
    });
    mountedHandles.push(handle);
    await multimodalController.init();
    multimodalController.openBridge();
    await nextTick();

    const drawer = host.querySelector('#ugram-bridge-drawer');
    expect(drawer).not.toBeNull();

    // Compact options-first builder is shown immediately when 0 rules exist (no verbose template cards)
    const builder = drawer.querySelector('[data-automation-section="builder"]');
    expect(builder).not.toBeNull();
    expect(drawer.querySelectorAll('[data-quick-trigger]').length).toBe(5);
    expect(drawer.querySelectorAll('[data-quick-action]').length).toBe(3);
    expect(builder.querySelector('[data-quick-trigger="x.like"]').getAttribute('aria-pressed')).toBe('true');
    expect(builder.querySelector('[data-quick-action="telegram.waitReplyAndForward"]').getAttribute('aria-pressed')).toBe('true');

    // Submitting without picking target chat / channels shows validation errors and does not save
    builder.querySelector('[data-automation-action="quick-save"]').click();
    await nextTick();
    expect(builder.querySelector('[data-quick-errors]')).not.toBeNull();
    expect(saveRuleSpy).not.toHaveBeenCalled();

    // Pick target chat in single-select TelegramPeerPicker
    const targetChatPicker = builder.querySelector('[data-testid="quick-bot-peer"]');
    expect(targetChatPicker).not.toBeNull();
    targetChatPicker.querySelector('[data-peer-picker-toggle]').click();
    await vi.waitFor(() => {
      expect(listPeersSpy).toHaveBeenCalled();
      expect(targetChatPicker.querySelector('[data-peer-option="777001"]')).not.toBeNull();
    });

    // Filter by search
    const peerSearch = targetChatPicker.querySelector('[data-peer-picker-search]');
    peerSearch.value = 'Media Downloader';
    peerSearch.dispatchEvent(new Event('input', {bubbles: true}));
    await nextTick();
    expect(targetChatPicker.querySelectorAll('[data-peer-option]').length).toBe(1);

    targetChatPicker.querySelector('[data-peer-option="777001"]').click();
    await nextTick();
    expect(targetChatPicker.querySelector('[data-selected-peer="777001"]')?.textContent).toContain('Media Downloader Bot');

    // Pick 2 destination channels in multi-select TelegramPeerPicker
    const forwardPicker = builder.querySelector('[data-testid="quick-target-peers"]');
    expect(forwardPicker).not.toBeNull();
    forwardPicker.querySelector('[data-peer-picker-toggle]').click();
    await vi.waitFor(() => {
      expect(forwardPicker.querySelector('[data-peer-option="-100111111"]')).not.toBeNull();
    });

    forwardPicker.querySelector('[data-peer-option="-100111111"]').click();
    await nextTick();
    forwardPicker.querySelector('[data-peer-option="-100222222"]').click();
    await nextTick();
    expect(forwardPicker.querySelectorAll('[data-selected-peer]').length).toBe(2);

    // Save the rule directly from the options builder
    builder.querySelector('[data-automation-action="quick-save"]').click();
    await vi.waitFor(() => {
      expect(saveRuleSpy).toHaveBeenCalledTimes(1);
    });
    await nextTick();

    const savedArg = saveRuleSpy.mock.calls[0][0];
    expect(savedArg.enabled).toBe(true);
    expect(savedArg.trigger.type).toBe('x.like');
    expect(savedArg.actions).toEqual([
      {
        type: 'telegram.waitReplyAndForward',
        botPeerId: 777001,
        botPeerTitle: 'Media Downloader Bot',
        template: '{{url}}',
        targetPeerIds: [-100111111, -100222222],
        targetPeers: [
          {peerId: -100111111, title: 'Memes Channel'},
          {peerId: -100222222, title: 'Saved Videos'}
        ],
        mediaOnly: true,
        dropAuthor: false,
        timeoutMs: 300000
      }
    ]);

    // Saved rule appears in list + top bar shows active rule count pill & live dot
    const ruleCards = drawer.querySelectorAll('.ugram-auto-rule-card');
    expect(ruleCards.length).toBe(1);
    expect(ruleCards[0].textContent).toContain('Media Downloader Bot → 2 channels');

    const topBtn = host.querySelector('#ugram-bridge-toggle-btn');
    expect(topBtn.hasAttribute('data-ugram-bridge-toggle')).toBe(true);
    expect(topBtn.textContent).toContain('Automations');
    expect(topBtn.querySelector('.ugram-multimodal-bridge-btn__dot')).not.toBeNull();
    const activeBadge = topBtn.querySelector('[data-automation-active-count]');
    expect(activeBadge.hidden).toBe(false);
    expect(activeBadge.textContent).toBe('1');

    // Clicking Edit opens AutomationRuleEditor with DsSwitch controls and zero raw checkboxes
    ruleCards[0].querySelector('[data-rule-action="edit"]').click();
    await nextTick();
    const editor = drawer.querySelector('[data-testid="automation-rule-editor"]');
    expect(editor).not.toBeNull();
    expect(editor.querySelectorAll('input[type="checkbox"]').length).toBe(0);
    expect(editor.querySelectorAll('[role="switch"]').length).toBeGreaterThanOrEqual(3);
  });

  it('toggles Master Switch, toggles a rule ON/OFF, runs Test Run, and renders pending jobs + run log entries', async() => {
    let automationStateCb = null;
    const sampleRule = {
      id: 'rule_x_1',
      name: 'X Likes Bot Relay',
      description: 'Relay liked X videos',
      enabled: true,
      trigger: {type: 'x.like', scanLikesPage: false},
      filters: {onlyWithLinks: false, onlyWithMedia: false, domains: ['x.com'], keywordIncludes: [], keywordExcludes: [], dedupe: true},
      actions: [{
        type: 'telegram.waitReplyAndForward',
        botPeerId: 777001,
        botPeerTitle: 'Media Downloader Bot',
        template: '{{url}}',
        targetPeerIds: [-100111111, -100222222],
        targetPeers: [
          {peerId: -100111111, title: 'Memes Channel'},
          {peerId: -100222222, title: 'Saved Videos'}
        ],
        mediaOnly: true,
        dropAuthor: false,
        timeoutMs: 300000
      }],
      stats: {triggered: 3, succeeded: 2, skipped: 0, failed: 0, lastRunAt: Date.now()}
    };

    const currentState = {
      version: 1,
      masterEnabled: true,
      rules: [sampleRule],
      pendingJobs: [{
        id: 'job_pending_1',
        ruleId: 'rule_x_1',
        ruleName: 'X Likes Bot Relay',
        botPeerId: 777001,
        botPeerTitle: 'Media Downloader Bot',
        targetPeerIds: [-100111111, -100222222],
        targetPeers: [
          {peerId: -100111111, title: 'Memes Channel'},
          {peerId: -100222222, title: 'Saved Videos'}
        ],
        sourceEvent: {url: 'https://x.com/demo/status/999'},
        createdAt: Date.now()
      }],
      runs: [
        {
          id: 'run_1',
          ruleId: 'rule_x_1',
          ruleName: 'X Likes Bot Relay',
          status: 'waiting_reply',
          url: 'https://x.com/demo/status/999',
          startedAt: Date.now()
        },
        {
          id: 'run_2',
          ruleId: 'rule_x_1',
          ruleName: 'X Likes Bot Relay',
          status: 'succeeded',
          url: 'https://x.com/demo/status/998',
          startedAt: Date.now() - 120000
        }
      ],
      seenCount: 4,
      hasTelegramWatchers: true
    };

    const automationApi = {
      getState: vi.fn().mockResolvedValue(currentState),
      saveRule: vi.fn(async(rule) => ({rule, state: currentState})),
      deleteRule: vi.fn(async(id) => ({deletedId: id, state: {...currentState, rules: []}})),
      toggleRule: vi.fn(async(id, enabled) => {
        currentState.rules = currentState.rules.map((r) => (r.id === id ? {...r, enabled} : r));
        return {rule: currentState.rules[0], state: {...currentState}};
      }),
      setMasterEnabled: vi.fn(async(enabled) => {
        currentState.masterEnabled = enabled;
        return {...currentState};
      }),
      testRule: vi.fn(async(id) => {
        const testRun = {
          id: 'run_test_3',
          ruleId: id,
          ruleName: 'X Likes Bot Relay',
          status: 'succeeded',
          isTest: true,
          url: 'https://x.com/ugram_demo/status/1',
          startedAt: Date.now()
        };
        currentState.runs = [testRun, ...currentState.runs];
        return {run: testRun, state: {...currentState}};
      }),
      clearRuns: vi.fn(async() => {
        currentState.runs = [];
        return {...currentState};
      }),
      clearSeen: vi.fn(async() => {
        currentState.seenCount = 0;
        return {...currentState};
      }),
      listTelegramPeers: vi.fn().mockResolvedValue({peers: MOCK_PEERS}),
      onStateChange: vi.fn((cb) => {
        automationStateCb = cb;
        return vi.fn();
      })
    };

    window.electronHelpers = {automation: automationApi};

    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = mountVueRegion({
      component: ShellBar,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props: {isShellHost: true}
    });
    mountedHandles.push(handle);
    await multimodalController.init({shellHost: true});
    multimodalController.openBridge();
    await nextTick();

    // Top bar shows active rule count (1) AND pending jobs count (1)
    const topBtn = host.querySelector('#ugram-bridge-toggle-btn');
    expect(topBtn.querySelector('[data-automation-active-count]').textContent).toBe('1');
    expect(topBtn.querySelector('[data-automation-pending-count]').textContent).toBe('1');

    // Pending job card & run log entries rendered
    const drawer = host.querySelector('#ugram-bridge-drawer');
    const pendingCard = drawer.querySelector('[data-pending-job-id="job_pending_1"]');
    expect(pendingCard).not.toBeNull();
    expect(pendingCard.textContent).toContain('Waiting for reply from Media Downloader Bot');

    const runItems = drawer.querySelectorAll('.ugram-auto-run-item');
    expect(runItems.length).toBe(2);
    expect(runItems[0].textContent).toContain('Waiting reply');
    expect(runItems[1].textContent).toContain('Succeeded');

    // Toggle Master Switch OFF
    const masterBtn = drawer.querySelector('[data-automation-action="master-toggle"]');
    expect(masterBtn.getAttribute('aria-checked')).toBe('true');
    masterBtn.click();
    await vi.waitFor(() => {
      expect(automationApi.setMasterEnabled).toHaveBeenCalledWith(false);
    });
    await nextTick();
    expect(masterBtn.getAttribute('aria-checked')).toBe('false');
    expect(masterBtn.textContent).toContain('Automations Paused');
    expect(topBtn.querySelector('.ugram-multimodal-bridge-btn__dot')).toBeNull();

    // Toggle rule OFF
    const ruleToggle = drawer.querySelector('[data-rule-id="rule_x_1"] [data-rule-toggle]');
    expect(ruleToggle.getAttribute('aria-checked')).toBe('true');
    ruleToggle.click();
    await vi.waitFor(() => {
      expect(automationApi.toggleRule).toHaveBeenCalledWith('rule_x_1', false);
    });
    await nextTick();
    expect(ruleToggle.getAttribute('aria-checked')).toBe('false');

    // Run Test Run
    drawer.querySelector('[data-rule-id="rule_x_1"] [data-rule-action="test"]').click();
    await vi.waitFor(() => {
      expect(automationApi.testRule).toHaveBeenCalledWith('rule_x_1', undefined);
    });
    await nextTick();
    expect(drawer.querySelectorAll('.ugram-auto-run-item').length).toBe(3);
    expect(drawer.querySelector('[data-run-id="run_test_3"]').textContent).toContain('Test');

    // Clear history and reset dedupe memory
    drawer.querySelector('[data-automation-action="clear-seen"]').click();
    await vi.waitFor(() => {
      expect(automationApi.clearSeen).toHaveBeenCalled();
    });
    drawer.querySelector('[data-automation-action="clear-runs"]').click();
    await vi.waitFor(() => {
      expect(automationApi.clearRuns).toHaveBeenCalled();
    });
    await nextTick();
    expect(drawer.querySelectorAll('.ugram-auto-run-item').length).toBe(0);
    expect(typeof automationStateCb).toBe('function');
  });

  it('expands live status timeline on pending & activity cards, shows per-destination deliveries, triggers openAutomationChat/cancel/delete, and live-saves edits in editor', async() => {
    const nowTs = Date.now();
    const sampleRule = {
      id: 'rule_live_1',
      name: 'X Likes Relay',
      description: '',
      enabled: true,
      trigger: {type: 'x.like', scanLikesPage: false},
      filters: {onlyWithLinks: false, onlyWithMedia: false, domains: ['x.com'], keywordIncludes: [], keywordExcludes: [], dedupe: true},
      actions: [{
        type: 'telegram.waitReplyAndForward',
        botPeerId: 777001,
        botPeerTitle: 'Media Downloader',
        template: '{{url}}',
        targetPeerIds: [-100111111, -100222222],
        targetPeers: [
          {peerId: -100111111, title: 'Censura Livre 2.0'},
          {peerId: -100222222, title: 'Guerra na Ucrânia'}
        ],
        mediaOnly: true,
        dropAuthor: false,
        timeoutMs: 300000
      }],
      stats: {triggered: 2, succeeded: 1, skipped: 0, failed: 1, lastRunAt: nowTs}
    };

    const currentState = {
      version: 1,
      masterEnabled: true,
      rules: [sampleRule],
      pendingJobs: [{
        id: 'job_live_1',
        ruleId: 'rule_live_1',
        ruleName: 'X Likes Relay',
        runId: 'run_live_wait',
        botPeerId: 777001,
        botPeerTitle: 'Media Downloader',
        sentMid: 190172,
        targetPeerIds: [-100111111, -100222222],
        targetPeers: [
          {peerId: -100111111, title: 'Censura Livre 2.0'},
          {peerId: -100222222, title: 'Guerra na Ucrânia'}
        ],
        sourceEvent: {url: 'https://x.com/demo/status/12345'},
        status: 'waiting',
        lastStatusText: 'Downloading metadata...',
        lastStatusAt: nowTs,
        timeline: [
          {at: nowTs - 2000, status: 'done', text: 'Triggered from X Like'},
          {at: nowTs - 1500, status: 'done', text: 'Sent link to Media Downloader (msg #190172)'},
          {at: nowTs, status: 'live', text: 'Downloading metadata...'}
        ],
        deliveries: [
          {peerId: -100111111, title: 'Censura Livre 2.0', status: 'pending', error: null},
          {peerId: -100222222, title: 'Guerra na Ucrânia', status: 'pending', error: null}
        ],
        createdAt: nowTs - 2000
      }],
      runs: [
        {
          id: 'run_partial_1',
          ruleId: 'rule_live_1',
          ruleName: 'X Likes Relay',
          status: 'partial',
          url: 'https://x.com/demo/status/999',
          botPeerId: 777001,
          botPeerTitle: 'Media Downloader',
          sentMid: 190150,
          error: 'Censura Livre 2.0: CODE#400 CHAT_ADMIN_REQUIRED',
          timeline: [
            {at: nowTs - 8000, status: 'done', text: 'Triggered from X Like'},
            {at: nowTs - 7000, status: 'done', text: 'Sent link to Media Downloader (msg #190150)'},
            {at: nowTs - 5000, status: 'warn', text: 'Forwarded to 1/2 destinations (1 failed)'}
          ],
          deliveries: [
            {peerId: -100111111, title: 'Censura Livre 2.0', status: 'failed', error: 'CODE#400 CHAT_ADMIN_REQUIRED'},
            {peerId: -100222222, title: 'Guerra na Ucrânia', status: 'sent', error: null}
          ],
          startedAt: nowTs - 8000,
          finishedAt: nowTs - 5000
        }
      ],
      seenCount: 2,
      hasTelegramWatchers: true
    };

    const automationApi = {
      getState: vi.fn().mockResolvedValue(currentState),
      saveRule: vi.fn(async(rule) => {
        currentState.rules = currentState.rules.map((r) => (r.id === rule.id ? {...r, ...rule} : r));
        return {rule, state: {...currentState}};
      }),
      deleteRule: vi.fn(async(id) => ({deletedId: id, state: currentState})),
      toggleRule: vi.fn(async(id, enabled) => ({rule: sampleRule, state: currentState})),
      setMasterEnabled: vi.fn(async() => currentState),
      testRule: vi.fn(async() => ({run: currentState.runs[0], state: currentState})),
      clearRuns: vi.fn(async() => currentState),
      deleteRun: vi.fn(async(runId) => {
        currentState.runs = currentState.runs.filter((r) => r.id !== runId);
        return {deletedId: runId, state: {...currentState}};
      }),
      pruneRuns: vi.fn(async() => ({removedCount: 0, state: currentState})),
      cancelPendingJob: vi.fn(async(jobId) => {
        currentState.pendingJobs = currentState.pendingJobs.filter((j) => j.id !== jobId);
        return {cancelledId: jobId, state: {...currentState}};
      }),
      openChat: vi.fn(async(peerId, msgId) => ({opened: true, peerId, msgId})),
      clearSeen: vi.fn(async() => currentState),
      listTelegramPeers: vi.fn().mockResolvedValue({peers: MOCK_PEERS}),
      onStateChange: vi.fn(() => vi.fn())
    };

    window.electronHelpers = {automation: automationApi};

    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = mountVueRegion({
      component: ShellBar,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props: {isShellHost: true}
    });
    mountedHandles.push(handle);
    await multimodalController.init({shellHost: true});
    multimodalController.openBridge();
    await nextTick();

    const drawer = host.querySelector('#ugram-bridge-drawer');

    // 1. Collapsed pending card immediately shows live status text
    const pendingCard = drawer.querySelector('[data-pending-job-id="job_live_1"]');
    expect(pendingCard).not.toBeNull();
    expect(pendingCard.querySelector('[data-live-status]')?.textContent).toContain('Downloading metadata...');
    expect(pendingCard.querySelector('[data-live-detail="pending"]')).toBeNull();

    // Click pending card -> expands live timeline & actions
    pendingCard.click();
    await nextTick();
    const pendingDetail = pendingCard.querySelector('[data-live-detail="pending"]');
    expect(pendingDetail).not.toBeNull();
    expect(pendingDetail.textContent).toContain('Sent link to Media Downloader (msg #190172)');
    expect(pendingDetail.textContent).toContain('Downloading metadata...');
    expect(pendingDetail.textContent).toContain('Waiting for media reply');

    // Click Open Chat -> invokes openAutomationChat(777001, 190172)
    pendingDetail.querySelector('[data-detail-action="open-chat"]').click();
    await vi.waitFor(() => {
      expect(automationApi.openChat).toHaveBeenCalledWith(777001, 190172);
    });

    // Click Cancel Wait -> invokes cancelPendingJob('job_live_1')
    pendingDetail.querySelector('[data-detail-action="cancel-job"]').click();
    await vi.waitFor(() => {
      expect(automationApi.cancelPendingJob).toHaveBeenCalledWith('job_live_1');
    });

    // 2. Click Recent Activity partial run card -> expands timeline + per-destination delivery pills
    const runCard = drawer.querySelector('[data-run-id="run_partial_1"]');
    expect(runCard).not.toBeNull();
    expect(runCard.textContent).toContain('Partial');
    runCard.click();
    await nextTick();

    const runDetail = runCard.querySelector('[data-live-detail="run"]');
    expect(runDetail).not.toBeNull();
    expect(runDetail.textContent).toContain('Forwarded to 1/2 destinations (1 failed)');
    const failedPill = runDetail.querySelector('[data-delivery-peer="-100111111"]');
    const sentPill = runDetail.querySelector('[data-delivery-peer="-100222222"]');
    expect(failedPill?.getAttribute('data-delivery-status')).toBe('failed');
    expect(sentPill?.getAttribute('data-delivery-status')).toBe('sent');
    expect(runDetail.textContent).toContain('CODE#400 CHAT_ADMIN_REQUIRED');

    // Clicking a destination pill opens that channel directly
    sentPill.click();
    await vi.waitFor(() => {
      expect(automationApi.openChat).toHaveBeenCalledWith(-100222222, null);
    });

    // Clicking dismiss × deletes that single activity run
    runCard.querySelector('[data-run-action="delete"]').click();
    await vi.waitFor(() => {
      expect(automationApi.deleteRun).toHaveBeenCalledWith('run_partial_1');
    });

    // 3. Live editing in AutomationRuleEditor auto-saves valid edits without clicking Save
    drawer.querySelector('[data-rule-id="rule_live_1"] [data-rule-action="edit"]').click();
    await nextTick();
    const editor = drawer.querySelector('[data-testid="automation-rule-editor"]');
    expect(editor).not.toBeNull();
    expect(automationApi.saveRule).not.toHaveBeenCalled();

    const nameInput = editor.querySelector('[data-rule-field="name"]');
    nameInput.value = 'X Likes Live Edited';
    nameInput.dispatchEvent(new Event('input', {bubbles: true}));
    await vi.waitFor(() => {
      expect(automationApi.saveRule).toHaveBeenCalledWith(expect.objectContaining({
        id: 'rule_live_1',
        name: 'X Likes Live Edited'
      }));
    }, {timeout: 1500});
    await nextTick();
    expect(editor.querySelector('[data-rule-live-badge]')?.textContent).toContain('Saved live');
  });

  it('compiles all multimodal Automations Vue SFCs cleanly in Pure Vapor + Pug mode', () => {
    const files = [
      'src/ugram/multimodal/ShellBar.vue',
      'src/ugram/multimodal/BridgeDrawer.vue',
      'src/ugram/multimodal/AutomationPanel.vue',
      'src/ugram/multimodal/AutomationRuleEditor.vue',
      'src/ugram/multimodal/TelegramPeerPicker.vue'
    ];
    for(const rel of files) {
      const abs = resolve(process.cwd(), rel);
      const source = readFileSync(abs, 'utf8');
      const {descriptor, errors} = parse(source, {filename: abs});
      expect(errors, rel).toEqual([]);
      expect(Boolean(descriptor.scriptSetup), rel).toBe(true);
      expect(descriptor.template?.lang, rel).toBe('pug');
      const compiled = compileTemplate({
        filename: abs,
        id: rel,
        preprocessLang: 'pug',
        preprocessOptions: {doctype: 'html'},
        source: descriptor.template.content,
        vapor: true
      });
      expect(compiled.errors, rel).toEqual([]);
    }
  });

  it('coalesces forced refreshes in TelegramPeerPicker while loading instead of silently dropping them', async() => {
    let resolveFirst;
    let resolveSecond;
    let callCount = 0;
    const listPeersSpy = vi.spyOn(multimodalController, 'listTelegramPeers').mockImplementation(() => {
      callCount++;
      if(callCount === 1) {
        return new Promise((resolve) => {
          resolveFirst = () => resolve({peers: [MOCK_PEERS[0]], error: null});
        });
      }
      return new Promise((resolve) => {
        resolveSecond = () => resolve({peers: MOCK_PEERS, error: null});
      });
    });

    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = mountVueRegion({
      component: TelegramPeerPicker,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props: {mode: 'single', modelValue: null}
    });
    mountedHandles.push(handle);
    await nextTick();

    // Opening triggers initial fetch (in flight)
    host.querySelector('[data-peer-picker-toggle]').click();
    await nextTick();
    expect(listPeersSpy).toHaveBeenCalledTimes(1);

    // Triggering refresh while loading must coalesce a follow-up fetch instead of dropping it
    const refreshBtn = host.querySelector('[data-peer-picker-refresh]');
    refreshBtn.disabled = false;
    refreshBtn.click();
    refreshBtn.click();
    await nextTick();
    expect(listPeersSpy).toHaveBeenCalledTimes(1);

    resolveFirst();
    await vi.waitFor(() => {
      expect(listPeersSpy).toHaveBeenCalledTimes(2);
    });
    resolveSecond();
    await vi.waitFor(() => {
      expect(host.querySelector('[data-peer-option="777001"]')).not.toBeNull();
    });
    expect(listPeersSpy).toHaveBeenCalledTimes(2);
  });

  it('preserves stable action step DOM identity in AutomationRuleEditor without leaking internal keys', async() => {
    const saved = [];
    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = mountVueRegion({
      component: AutomationRuleEditor,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        peers: MOCK_PEERS,
        rule: {
          id: 'rule_steps',
          name: 'Multi Step Rule',
          enabled: true,
          trigger: {type: 'x.like'},
          filters: {dedupe: true},
          actions: [
            {type: 'clipboard.copy', template: '{{url}}'},
            {type: 'notify', template: 'Second step'}
          ]
        },
        onSave: (payload) => saved.push(payload)
      }
    });
    mountedHandles.push(handle);
    await nextTick();

    const stepCardsBefore = host.querySelectorAll('.ugram-auto-step');
    expect(stepCardsBefore.length).toBe(2);
    const secondCardBefore = stepCardsBefore[1];

    // Remove the first step; the second step card DOM node should be preserved by its stable key
    stepCardsBefore[0].querySelector('[data-action-remove]').click();
    await nextTick();

    const stepCardsAfter = host.querySelectorAll('.ugram-auto-step');
    expect(stepCardsAfter.length).toBe(1);
    expect(stepCardsAfter[0]).toBe(secondCardBefore);

    // Save and verify internal _key does not leak into payload
    host.querySelector('[data-rule-action="save"]').click();
    await nextTick();
    expect(saved).toHaveLength(1);
    expect(saved[0].actions).toEqual([{type: 'notify', template: 'Second step'}]);
    expect(Object.hasOwn(saved[0].actions[0], '_key')).toBe(false);
  });

  it('preserves structural sharing across unchanged multimodal snapshot subtrees and guards identical automationState', () => {
    const initial = multimodalController.getState();
    multimodalController.showToast('Transient notice', 'info', 0);
    const afterToast = multimodalController.getState();

    expect(afterToast.lastToast?.message).toBe('Transient notice');
    expect(afterToast.views).toBe(initial.views);
    expect(afterToast.automationState).toBe(initial.automationState);
    expect(afterToast.bridgeHistory).toBe(initial.bridgeHistory);
    expect(afterToast.telegramPeers).toBe(initial.telegramPeers);

    const listener = vi.fn();
    const unsub = multimodalController.subscribe(listener);
    expect(applyAutomationState(structuredClone(initial.automationState))).toBe(false);
    expect(listener).not.toHaveBeenCalled();

    const changed = {...structuredClone(initial.automationState), masterEnabled: false};
    expect(applyAutomationState(changed)).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(applyAutomationState(changed)).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    unsub();
  });
});
