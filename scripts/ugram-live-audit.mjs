#!/usr/bin/env node
import {
  DEFAULT_METADATA_PATH,
  evalInRenderer,
  isMainModule,
  readFlagValue,
  sendControlRequest
} from './lib/electronControlClient.mjs';
import {
  DEFAULT_AUDIT_TIMEOUT_MS,
  DEFAULT_CLIP_TOLERANCE_PX,
  DEFAULT_MAX_IDLE_MUTATIONS,
  DEFAULT_MUTATION_WINDOW_MS,
  evaluateConsoleErrors,
  evaluateGeometryClipping,
  evaluateLayoutSanity,
  evaluateMultimodalBridge,
  evaluateMutationLoop,
  evaluateNavigationSweep,
  evaluateSavedMessagesE2E,
  EXPECTED_SETTINGS_SUBTABS,
  formatAuditReport,
  GEOMETRY_CONTROL_SELECTORS
} from './live-audit/evaluators.mjs';
import {
  buildGeometryAuditExpression,
  buildLayoutSanityExpression,
  buildMutationLoopExpression,
  buildNavigationSweepExpression,
  buildSavedMessagesE2EExpression
} from './live-audit/expressions.mjs';

export {
  DEFAULT_AUDIT_TIMEOUT_MS,
  DEFAULT_CLIP_TOLERANCE_PX,
  DEFAULT_MAX_IDLE_MUTATIONS,
  DEFAULT_MUTATION_WINDOW_MS,
  evaluateConsoleErrors,
  evaluateGeometryClipping,
  evaluateLayoutSanity,
  evaluateMultimodalBridge,
  evaluateMutationLoop,
  evaluateNavigationSweep,
  evaluateSavedMessagesE2E,
  EXPECTED_SETTINGS_SUBTABS,
  formatAuditReport,
  GEOMETRY_CONTROL_SELECTORS
};

export function parseAuditArgs(argv) {
  const options = {
    json:             false,
    savedMessagesE2E: false,
    help:             false,
    metadataPath:     DEFAULT_METADATA_PATH,
    timeoutMs:        DEFAULT_AUDIT_TIMEOUT_MS
  };

  for(let i = 0; i < argv.length; ++i) {
    const arg = argv[i];

    if(arg === '--json') {
      options.json = true;
      continue;
    }

    if(arg === '--saved-messages-e2e') {
      options.savedMessagesE2E = true;
      continue;
    }

    if(arg === '--help' || arg === '-h') {
      options.help = true;
      continue;
    }

    const metadataFlag = readFlagValue(argv, i, '--metadata');
    if(metadataFlag.matched) {
      i = metadataFlag.nextIndex;
      if(!metadataFlag.value) {
        throw new Error('--metadata requires a file path');
      }
      options.metadataPath = metadataFlag.value;
      continue;
    }

    const timeoutFlag = readFlagValue(argv, i, '--timeout');
    if(timeoutFlag.matched) {
      i = timeoutFlag.nextIndex;
      const value = Number.parseInt(timeoutFlag.value, 10);
      if(!Number.isInteger(value) || value < 1000) {
        throw new Error('--timeout requires an integer >= 1000');
      }
      options.timeoutMs = value;
      continue;
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  return options;
}

export function usage() {
  return `Usage:
  node scripts/ugram-live-audit.mjs [options]

Options:
  --json                  Output structured JSON report
  --saved-messages-e2e    Run Check 7 (send/edit/delete in Saved Messages ONLY)
  --metadata <path>       Path to Electron dev control metadata JSON
  --timeout <ms>          Per-request control timeout in ms (default: ${DEFAULT_AUDIT_TIMEOUT_MS})
  -h, --help              Show this help text`;
}

export async function runLiveAudit(options = {}) {
  const auditStart = Date.now();
  const metadataPath = options.metadataPath || DEFAULT_METADATA_PATH;
  const timeoutMs = options.timeoutMs || DEFAULT_AUDIT_TIMEOUT_MS;
  const mutationWindowMs = options.mutationWindowMs ?? DEFAULT_MUTATION_WINDOW_MS;
  const savedMessagesE2E = Boolean(options.savedMessagesE2E);

  const sendControl = options.sendControl || ((method, params) =>
    sendControlRequest(method, params, {metadataPath, timeoutMs}));

  const evalTelegram = (expression) => evalInRenderer(expression, {target: 'telegram', sendControl});

  const checks = [];

  async function runCheck(id, title, fn) {
    const started = Date.now();
    try {
      const outcome = await fn();
      checks.push({
        id,
        title,
        status:     outcome.skipped ? 'skip' : (outcome.passed ? 'pass' : 'fail'),
        durationMs: Date.now() - started,
        summary:    outcome.summary || '',
        issues:     outcome.issues || [],
        details:    outcome.details ?? null
      });
    } catch(error) {
      checks.push({
        id,
        title,
        status:     'fail',
        durationMs: Date.now() - started,
        summary:    error?.message || String(error),
        issues:     [error?.message || String(error)],
        details:    null
      });
    }
  }

  // Ensure we start on Telegram view and capture console baseline timestamp
  const consoleBaseline = await sendControl('view.console', {target: 'telegram', limit: 200}).catch(() => ({entries: []}));
  const baselineEntries = Array.isArray(consoleBaseline?.entries) ? consoleBaseline.entries : [];
  const lastBaselineTs = baselineEntries.length > 0 ? Number(baselineEntries[baselineEntries.length - 1]?.ts || 0) : 0;
  const consoleSinceTs = Math.max(auditStart, lastBaselineTs + 1);

  // Check 2 — Geometry & Clipping Audit
  await runCheck('geometry-clipping', 'Geometry & Clipping Audit', async() => {
    const measurements = await evalTelegram(buildGeometryAuditExpression());
    const evaluated = evaluateGeometryClipping(measurements);
    return {
      passed:  evaluated.passed,
      summary: `Checked ${evaluated.checkedCount} visible controls, ${evaluated.violations.length} clipped`,
      issues:  evaluated.violations.map((v) => `${v.selector} ("${v.label}") clipped: ${v.clips.join(', ')}`),
      details: evaluated
    };
  });

  // Check 3 — Empty-Space / Layout Sanity Audit
  await runCheck('layout-sanity', 'Empty-Space & Layout Sanity Audit', async() => {
    const snapshot = await evalTelegram(buildLayoutSanityExpression());
    const evaluated = evaluateLayoutSanity(snapshot);
    return {
      passed:  evaluated.passed,
      summary: evaluated.passed ? 'Stories collapse, archive stack, and shell chrome verified' : `${evaluated.issues.length} layout issue(s)`,
      issues:  evaluated.issues,
      details: evaluated.details
    };
  });

  // Check 4 — Reload / Mutation Loop Detector
  await runCheck('mutation-loop', 'Reload / Mutation Loop Detector', async() => {
    const raw = await evalTelegram(buildMutationLoopExpression(mutationWindowMs));
    const evaluated = evaluateMutationLoop(raw);
    return {
      passed:  evaluated.passed,
      summary: `${evaluated.totalMutations} idle childList mutations across ${evaluated.observedContainers} container(s) (limit ${evaluated.maxMutations})`,
      issues:  evaluated.issues,
      details: evaluated
    };
  });

  // Check 5 — Full Read-Only Navigation Sweep
  await runCheck('navigation-sweep', 'Full Read-Only Navigation Sweep', async() => {
    const raw = await evalTelegram(buildNavigationSweepExpression());
    const evaluated = evaluateNavigationSweep(raw);
    const s = evaluated.summary;
    return {
      passed:  evaluated.passed,
      summary: `Bottom tabs ${s.bottomTabsPassed}/${s.bottomTabsTotal}, Settings sub-tabs ${s.settingsTabsPassed}/${s.settingsTabsTotal}, More items ${s.moreMenuItems}`,
      issues:  evaluated.issues,
      details: raw
    };
  });

  // Check 6 — Multimodal & Bridge Audit
  await runCheck('multimodal-bridge', 'Multimodal & Bridge Audit', async() => {
    const viewList = await sendControl('view.list');
    const viewModes = Array.isArray(viewList?.views) ? viewList.views.map((v) => v.mode) : [];

    const mainCheck = await sendControl('main.evaluate', {
      expression: `(() => {
        const autoplayNoGesture = app?.commandLine?.getSwitchValue?.('autoplay-policy') === 'no-user-gesture-required' ||
          Boolean(app?.commandLine?.hasSwitch?.('autoplay-policy'));
        const ua = multimodal?.cleanUserAgent || '';
        const cleanUserAgentOk = typeof ua === 'string' && ua.length > 0 && !/Electron\\//i.test(ua) && !/ugram\\//i.test(ua);
        const permissionsOk = typeof multimodal?.getState === 'function';
        return {autoplayNoGesture, cleanUserAgentOk, permissionsOk};
      })()`
    });

    const bridgeToggleRes = await evalTelegram(`(async() => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const btn = document.querySelector('#ugram-bridge-toggle-btn, .ugram-multimodal-bridge-btn');
      const drawer = document.querySelector('#ugram-bridge-drawer');
      if(!btn || !drawer) {
        return {opened: false, closed: false};
      }
      const initiallyOpen = !drawer.hidden;
      if(!initiallyOpen) {
        btn.click();
        await wait(180);
      }
      const opened = !drawer.hidden;
      if(!initiallyOpen && !drawer.hidden) {
        btn.click();
        await wait(180);
      }
      const closed = drawer.hidden;
      return {opened, closed};
    })()`);

    const overlayToggleRes = await sendControl('main.evaluate', {
      expression: `(() => {
        if(!multimodal?.setOverlayVisible) return {setTrue: false, setFalse: true};
        const prev = multimodal.getState().overlayVisible;
        try {
          const onState = multimodal.setOverlayVisible(true);
          const offState = multimodal.setOverlayVisible(false);
          return {setTrue: onState?.overlayVisible === true, setFalse: offState?.overlayVisible};
        } finally {
          multimodal.setOverlayVisible(prev);
        }
      })()`
    });

    const evaluated = evaluateMultimodalBridge({
      viewModes,
      webrtcConfig:  mainCheck?.value || {},
      bridgeDrawer:  {
        opened: Boolean(bridgeToggleRes?.opened),
        closed: Boolean(bridgeToggleRes?.closed)
      },
      overlayToggle: overlayToggleRes?.value || {}
    });

    return {
      passed:  evaluated.passed,
      summary: `Views: [${viewModes.join(', ')}], Bridge overlay toggle ${evaluated.passed ? 'OK' : 'failed'}`,
      issues:  evaluated.issues,
      details: evaluated.details
    };
  });

  // Check 7 — Optional Saved Messages E2E
  if(savedMessagesE2E) {
    await runCheck('saved-messages-e2e', 'Saved Messages E2E (send / edit / delete)', async() => {
      const raw = await evalTelegram(buildSavedMessagesE2EExpression(Date.now()));
      if(raw?.error) {
        return {
          passed:  false,
          summary: raw.error,
          issues:  [raw.error],
          details: raw
        };
      }
      const evaluated = evaluateSavedMessagesE2E(raw);
      return {
        passed:  evaluated.passed,
        summary: evaluated.passed ? `Verified send/edit/delete in Saved Messages (myId=${raw?.myId}, mid=${raw?.mid})` : `${evaluated.issues.length} E2E issue(s)`,
        issues:  evaluated.issues,
        details: raw
      };
    });
  } else {
    checks.push({
      id:         'saved-messages-e2e',
      title:      'Saved Messages E2E (send / edit / delete)',
      status:     'skip',
      durationMs: 0,
      summary:    'Skipped (pass --saved-messages-e2e to enable)',
      issues:     [],
      details:    null
    });
  }

  // Check 1 — Console & Worker Error Gate (evaluated across the full audit run)
  const consoleCheckStart = Date.now();
  try {
    const consoleAfter = await sendControl('view.console', {target: 'telegram', limit: 200});
    const evaluated = evaluateConsoleErrors(consoleAfter?.entries, {sinceTs: consoleSinceTs});
    checks.unshift({
      id:         'console-worker-errors',
      title:      'Console & Worker Error Gate',
      status:     evaluated.passed ? 'pass' : 'fail',
      durationMs: Date.now() - consoleCheckStart,
      summary:    `${evaluated.totalChecked} new console entry(ies), ${evaluated.errorCount} error(s)`,
      issues:     evaluated.errors.map((e) => `[${e.level}] ${e.message}${e.sourceId ? ` (${e.sourceId}:${e.line})` : ''}`),
      details:    evaluated
    });
  } catch(error) {
    checks.unshift({
      id:         'console-worker-errors',
      title:      'Console & Worker Error Gate',
      status:     'fail',
      durationMs: Date.now() - consoleCheckStart,
      summary:    error?.message || String(error),
      issues:     [error?.message || String(error)],
      details:    null
    });
  }

  const passed = checks.every((c) => c.status !== 'fail');
  return {
    passed,
    timestamp:  new Date().toISOString(),
    durationMs: Date.now() - auditStart,
    checks
  };
}

async function runCli() {
  let options;
  try {
    options = parseAuditArgs(process.argv.slice(2));
  } catch(error) {
    console.error(`${error.message}\n\n${usage()}`);
    process.exit(2);
  }

  if(options.help) {
    console.log(usage());
    process.exit(0);
  }

  const report = await runLiveAudit(options);

  if(options.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatAuditReport(report));
  }

  process.exitCode = report.passed ? 0 : 1;
}

if(isMainModule(import.meta.url)) {
  runCli().catch((error) => {
    console.error(error?.message || String(error));
    process.exit(1);
  });
}
