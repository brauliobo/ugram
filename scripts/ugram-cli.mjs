#!/usr/bin/env node
import path from 'node:path';
import {createRequire} from 'node:module';
import {isMainModule, MULTIMODAL_MODES, VIEW_TARGETS} from './lib/electronControlClient.mjs';
import {runBrowserCommand, runEvalCommand} from './ugram-cli/browser.mjs';
import {formatTable, parseArgs, parsePositiveInt, writeOutput} from './ugram-cli/format.mjs';
import {ensureRunning, resolveLaunchSpec, runForegroundUgram} from './ugram-cli/launcher.mjs';
import {runAutoCommand, runBridgeCommand, runRedditCommand, runWhatsAppCommand, runXCommand} from './ugram-cli/services.mjs';
import {runTelegramCommand} from './ugram-cli/telegram.mjs';

const require = createRequire(import.meta.url);
const {isViewportFlag} = require('../electron/windowShell.js');

const CLI_VERSION = '1.0.0';

const FOREGROUND_PASSTHROUGH_FLAGS = new Set([
  '--dev-control',
  '--ugram-dev-control',
  '--foreground'
]);

const TELEGRAM_TOP_LEVEL_ALIASES = new Map([
  ['chats', 'chats'],
  ['list-chats', 'chats'],
  ['send', 'send'],
  ['send-file', 'send-file'],
  ['read', 'read'],
  ['messages', 'messages'],
  ['history', 'messages']
]);

export function getHelpText() {
  return `ugram — Automated CLI for Telegram, X, Reddit, WhatsApp, Browser & Automations

Usage:
  ugram                                         Open/focus Ugram and return to prompt after window load
  ugram --phone | --android | --tablet | --desktop | --viewport=<preset|WxH>
                                                Launch or resize Ugram to a device viewport preset (390x844, 412x915, 820x1180, 1280x860, or WxH)
  ugram open [--no-wait]                        Launch or focus Ugram and return immediately after load
  ugram status                                  Show running PID, mode, accounts, unreads, automations
  ugram switch <telegram|x|whatsapp|reddit>     Switch active workspace tab
  ugram accounts <list|add|switch|rename|remove> <mode> [...]
  ugram screenshot [target] [--out path.png]    Capture PNG screenshot of a view

Quick Telegram shortcuts:
  ugram chats [--limit 30] [--query Q]          List Telegram chats (alias for \`ugram tg chats\`)
  ugram list-chats [--limit 30]                 Alias for \`ugram chats\`
  ugram messages <peer> [--limit 20]            Read messages in a chat (alias for \`ugram tg messages\`)
  ugram send <peer> <text...>                   Send a text message (alias for \`ugram tg send\`)
  ugram send-file <peer> <file> [--caption T]   Send a file/APK via loopback stream
  ugram read <peer>                             Mark a chat as read (alias for \`ugram tg read\`)

Telegram (\`ugram tg ...\` / \`ugram telegram ...\`):
  ugram tg me                                   Show logged-in profile
  ugram tg chats [--limit 30] [--query Q] [--folder 0]
  ugram tg open <peer>                          Open chat in UI (me|saved|peerId|@user|title)
  ugram tg messages <peer> [--limit 20] [--offset-id 0]
  ugram tg send <peer> <text...> [--reply-to MID] [--silent]
  ugram tg send-file <peer> <filepath> [--caption TEXT] [--as-file|--as-media] [--reply-to MID] [--silent]
  ugram tg forward <from-peer> <mids> <to-peers> [--drop-author]
  ugram tg edit <peer> <mid> <text...>
  ugram tg delete <peer> <mids> [--revoke]
  ugram tg react <peer> <mid> <emoji>
  ugram tg read <peer>                          Mark dialog as read
  ugram tg search <query> [--peer PEER] [--limit 20]
  ugram tg resolve <@username|link>
  ugram tg download <peer> <mid> [--out PATH]
  ugram tg folders
  ugram tg call <manager> <method> [json-args...]

X (\`ugram x ...\`):
  ugram x status | open [url|@user] | feed [--limit 20] | likes | bookmarks | search <query>
  ugram x post <text...> [--draft] | like <tweet-url> | bookmark <tweet-url>

Reddit (\`ugram reddit ...\`):
  ugram reddit status | open [url|r/sub] | feed [--limit 20] | saved | search <query>
  ugram reddit upvote <post-url> | save <post-url>

WhatsApp (\`ugram wa ...\` / \`ugram whatsapp ...\`):
  ugram wa status | open | chats [--limit 20] | open-chat <name>
  ugram wa messages [chat] [--limit 20] | read [chat] | send <chat> <text...>

Browser & JS Automation:
  ugram eval <telegram|x|whatsapp|reddit|shell|main> <js-expression>
  ugram browser <goto|click|type|wait|text|html|snapshot> <target> [...]

Bridge & Automations:
  ugram bridge share --from <src> --to <dst> [--text T] [--url U] [--switch]
  ugram bridge list [--limit 20] | clear
  ugram auto list | master <on|off> | enable <id> | disable <id> | runs | test <id> | clear-runs | clear-seen [id]

Global flags:
  --json, -j                                    Machine-readable JSON output
  --help, -h                                    Show help
  --version                                     Show version
  --foreground / --dev-control                  Run Electron attached in foreground (for systemd units)`;
}

export function shouldRunForeground(argv = []) {
  if(!argv.length) {
    return false;
  }
  const first = argv[0];
  if(FOREGROUND_PASSTHROUGH_FLAGS.has(first) || isViewportFlag(first)) {
    return true;
  }
  return argv.includes('--foreground');
}

export function extractGlobalFlags(argv = []) {
  let json = false;
  const remaining = [];
  for(const arg of argv) {
    if(arg === '--json' || arg === '-j') {
      json = true;
      continue;
    }
    remaining.push(arg);
  }
  return {json, remaining};
}

async function runAccountsCommand(send, argv) {
  const sub = argv[0] || 'list';
  const rest = argv.slice(1);
  const {flags, positional} = parseArgs(rest, {
    booleanFlags: ['switch'],
    valueFlags:   ['label']
  });

  if(sub === 'list') {
    const mode = positional[0];
    const data = await send('account.list', mode ? {mode} : {});
    return {
      data,
      human: (d) => formatTable(d.accounts || [], [
        {label: 'ID', get: (r) => r.id},
        {label: 'Label', get: (r) => r.label || ''},
        {label: 'Active', get: (r) => r.active ? 'yes' : ''}
      ])
    };
  }

  if(sub === 'add') {
    const mode = positional[0];
    const label = flags.label || positional.slice(1).join(' ');
    if(!mode) throw new Error('Usage: ugram accounts add <mode> [label]');
    const data = await send('account.add', {
      mode,
      ...(label ? {label} : {}),
      ...(flags.switch ? {switchMode: true} : {})
    });
    return {
      data,
      human: (d) => `Added ${mode} account: ${d.account?.id} (${d.account?.label || ''})`
    };
  }

  if(sub === 'switch') {
    const mode = positional[0];
    const accountId = positional[1];
    if(!mode || !accountId) throw new Error('Usage: ugram accounts switch <mode> <accountId>');
    const data = await send('account.switch', {
      mode,
      accountId,
      ...(flags.switch ? {switchMode: true} : {})
    });
    return {
      data,
      human: (d) => `Switched ${mode} account -> ${d.account?.id || accountId}`
    };
  }

  if(sub === 'rename') {
    const mode = positional[0];
    const accountId = positional[1];
    const label = flags.label || positional.slice(2).join(' ');
    if(!mode || !accountId || !label) throw new Error('Usage: ugram accounts rename <mode> <accountId> <label>');
    const data = await send('account.rename', {mode, accountId, label});
    return {
      data,
      human: (d) => `Renamed ${mode} account ${accountId} -> ${d.account?.label || label}`
    };
  }

  if(sub === 'remove') {
    const mode = positional[0];
    const accountId = positional[1];
    if(!mode || !accountId) throw new Error('Usage: ugram accounts remove <mode> <accountId>');
    const data = await send('account.remove', {mode, accountId});
    return {
      data,
      human: (d) => `Removed ${mode} account: ${d.removedAccountId || accountId}`
    };
  }

  throw new Error(`Unknown accounts subcommand: ${sub}. Expected: list, add, switch, rename, remove`);
}

async function runStatusCommand(session) {
  const {send, metadata, windowState, reused, metadataPath} = session;
  const [views, automation, accountsByMode] = await Promise.all([
    send('view.list').catch(() => null),
    send('automation.getState').catch(() => null),
    Promise.all(['x', 'whatsapp', 'reddit'].map(async(mode) => {
      const acc = await send('account.list', {mode}).catch(() => null);
      return [mode, acc];
    }))
  ]);

  const accounts = {};
  for(const [mode, acc] of accountsByMode) {
    if(acc) accounts[mode] = acc;
  }

  const data = {
    pid:          metadata?.pid ?? null,
    reused,
    metadataPath,
    window:       windowState,
    activeMode:   views?.activeMode || 'telegram',
    views:        views?.views || [],
    accounts,
    automation:   automation
      ? {
        masterEnabled: automation.masterEnabled,
        rulesCount:    (automation.rules || []).length,
        enabledRules:  (automation.rules || []).filter((r) => r.enabled).length,
        pendingJobs:   (automation.pendingJobs || []).length,
        seenCount:     automation.seenCount || 0
      }
      : null
  };

  return {
    data,
    human: (d) => {
      const lines = [
        `Ugram PID ${d.pid ?? '?'} | active: ${d.activeMode} | visible: ${Boolean(d.window?.visible)} | focused: ${Boolean(d.window?.focused)}`
      ];
      if(d.views.length) {
        lines.push(formatTable(d.views, [
          {label: 'View', get: (v) => `${v.active ? '* ' : '  '}${v.mode || v.target}`},
          {label: 'Created', get: (v) => v.created ? 'yes' : 'no'},
          {label: 'Unread', get: (v) => v.unreadCount || 0},
          {label: 'URL', get: (v) => v.url || '', maxWidth: 50}
        ]));
      }
      if(d.automation) {
        lines.push(`Automations: ${d.automation.masterEnabled ? 'ON' : 'OFF'} (${d.automation.enabledRules}/${d.automation.rulesCount} rules enabled, ${d.automation.pendingJobs} pending)`);
      }
      return lines.join('\n');
    }
  };
}

export async function runUgramCli(rawArgv = process.argv.slice(2), deps = {}) {
  const stdout = deps.stdout || process.stdout;
  const ensureRunningImpl = deps.ensureRunning || ensureRunning;
  const resolveLaunchSpecImpl = deps.resolveLaunchSpec || resolveLaunchSpec;
  const runForegroundImpl = deps.runForegroundUgram || runForegroundUgram;

  if(shouldRunForeground(rawArgv)) {
    const passthrough = rawArgv.filter((arg) => arg !== '--foreground');
    const launchSpec = resolveLaunchSpecImpl();
    const res = await runForegroundImpl(launchSpec, passthrough);
    return {exitCode: res.code ?? 0, data: res};
  }

  const {json, remaining} = extractGlobalFlags(rawArgv);
  const cmd = remaining[0];
  const rest = remaining.slice(1);

  if(cmd === '--help' || cmd === '-h' || cmd === 'help') {
    stdout.write(`${getHelpText()}\n`);
    return {exitCode: 0, data: null};
  }

  if(cmd === '--version' || cmd === '-v') {
    writeOutput({version: CLI_VERSION}, {json, human: () => `ugram ${CLI_VERSION}`, stdout});
    return {exitCode: 0, data: {version: CLI_VERSION}};
  }

  // `ugram` (no args) or `ugram open [--no-wait]`
  if(!cmd || cmd === 'open') {
    const {flags} = parseArgs(rest, {
      booleanFlags: ['no-wait'],
      valueFlags:   ['timeout']
    });
    const waitForWindow = !flags['no-wait'];
    const timeoutMs = parsePositiveInt(flags.timeout, '--timeout', 25000);
    const session = await ensureRunningImpl({
      focus:         true,
      waitForWindow,
      timeoutMs
    });
    const payload = {
      ok:          true,
      reused:      session.reused,
      pid:         session.metadata?.pid ?? session.pid ?? null,
      windowState: session.windowState || null
    };
    writeOutput(payload, {
      json,
      human: () => '',
      stdout
    });
    return {exitCode: 0, data: payload};
  }

  // Determine whether this command requires Telegram runtime to be initialized
  const isTelegramCmd = cmd === 'tg' || cmd === 'telegram' || TELEGRAM_TOP_LEVEL_ALIASES.has(cmd);
  const session = await ensureRunningImpl({
    focus:           false,
    waitForWindow:   true,
    waitForTelegram: isTelegramCmd
  });
  const {send} = session;

  let outcome;

  if(cmd === 'status') {
    outcome = await runStatusCommand(session);
  } else if(cmd === 'switch') {
    const rawMode = rest[0];
    const mode = rawMode === 'wa' ? 'whatsapp' : (rawMode === 'tg' ? 'telegram' : rawMode);
    if(!mode || !MULTIMODAL_MODES.includes(mode)) {
      throw new Error(`Usage: ugram switch <${MULTIMODAL_MODES.join('|')}>`);
    }
    const data = await send('view.switch', {mode});
    outcome = {data, human: (d) => `Switched workspace -> ${d.activeMode || mode}`};
  } else if(cmd === 'accounts' || cmd === 'account') {
    outcome = await runAccountsCommand(send, rest);
  } else if(cmd === 'screenshot') {
    const {flags, positional} = parseArgs(rest, {
      valueFlags: ['out', 'account']
    });
    const rawTarget = positional[0] || 'telegram';
    const target = rawTarget === 'wa' ? 'whatsapp' : (rawTarget === 'tg' ? 'telegram' : rawTarget);
    if(!VIEW_TARGETS.includes(target)) {
      throw new Error(`Invalid screenshot target "${rawTarget}". Expected one of: ${VIEW_TARGETS.join(', ')}`);
    }
    const savePath = flags.out ? path.resolve(flags.out) : true;
    const data = await send('view.screenshot', {
      target,
      savePath,
      includeBase64: false,
      ...(flags.account ? {accountId: flags.account} : {})
    });
    outcome = {
      data,
      human: (d) => `Saved ${d.target} screenshot (${d.width}x${d.height}): ${d.path}`
    };
  } else if(cmd === 'tg' || cmd === 'telegram') {
    outcome = await runTelegramCommand(send, rest);
  } else if(TELEGRAM_TOP_LEVEL_ALIASES.has(cmd)) {
    outcome = await runTelegramCommand(send, [TELEGRAM_TOP_LEVEL_ALIASES.get(cmd), ...rest]);
  } else if(cmd === 'x') {
    outcome = await runXCommand(send, rest);
  } else if(cmd === 'reddit') {
    outcome = await runRedditCommand(send, rest);
  } else if(cmd === 'wa' || cmd === 'whatsapp') {
    outcome = await runWhatsAppCommand(send, rest);
  } else if(cmd === 'eval') {
    outcome = await runEvalCommand(send, rest);
  } else if(cmd === 'browser') {
    outcome = await runBrowserCommand(send, rest);
  } else if(cmd === 'bridge') {
    outcome = await runBridgeCommand(send, rest);
  } else if(cmd === 'auto' || cmd === 'automation') {
    outcome = await runAutoCommand(send, rest);
  } else {
    throw new Error(`Unknown command: ${cmd}. Run \`ugram --help\` for usage.`);
  }

  writeOutput(outcome.data, {json, human: outcome.human, stdout});
  return {exitCode: 0, data: outcome.data};
}

if(isMainModule(import.meta.url)) {
  runUgramCli(process.argv.slice(2)).then((res) => {
    process.exit(res?.exitCode ?? 0);
  }).catch((error) => {
    console.error(`ugram: ${error?.message || error}`);
    process.exit(1);
  });
}
