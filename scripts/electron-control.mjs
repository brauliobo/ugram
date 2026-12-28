#!/usr/bin/env node
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  CONTROL_TARGETS,
  DEFAULT_METADATA_PATH,
  INPUT_EVENT_TYPES,
  sendRawControlRequest
} from './lib/electronControlClient.mjs';

const metadataPath = DEFAULT_METADATA_PATH;

const WINDOW_METHODS = [
  'window.getState',
  'window.minimize',
  'window.maximize',
  'window.unmaximize',
  'window.restore',
  'window.focus',
  'window.toggleMaximize',
  'window.close',
  'window.setBounds'
];

const VIEW_METHODS = [
  'view.list',
  'view.switch',
  'view.navigate',
  'view.reload',
  'view.goBack',
  'view.goForward',
  'view.screenshot',
  'view.console',
  'view.injectScript',
  'view.openDevTools'
];

const BRIDGE_METHODS = [
  'bridge.share',
  'bridge.list',
  'bridge.clear'
];

const ACCOUNT_METHODS = [
  'account.list',
  'account.add',
  'account.switch',
  'account.rename',
  'account.remove'
];

const VALID_TARGETS = CONTROL_TARGETS;

function usage() {
  return `Usage:
  pnpm electron:control:send <${WINDOW_METHODS.join('|')}> [JSON]
  pnpm electron:control:send <${VIEW_METHODS.join('|')}> [--target telegram|x|whatsapp|reddit] [--account <id>] [args|JSON]
  pnpm electron:control:send <${ACCOUNT_METHODS.join('|')}> [mode] [accountId] [--label <name>] [JSON]
  pnpm electron:control:send <${BRIDGE_METHODS.join('|')}> [JSON]
  pnpm electron:control:send renderer.evaluate [--target telegram|x|whatsapp|reddit] [--account <id>] <expression>
  pnpm electron:control:send renderer.input [--target telegram|x|whatsapp|reddit] <${INPUT_EVENT_TYPES.join('|')}> [JSON parameters]
  pnpm electron:control:send main.evaluate <expression>
  pnpm electron:control:send control.reloadModules

Examples:
  pnpm electron:control:send window.getState
  pnpm electron:control:send view.list
  pnpm electron:control:send view.switch reddit
  pnpm electron:control:send account.list whatsapp
  pnpm electron:control:send account.add whatsapp --label "Work"
  pnpm electron:control:send account.switch whatsapp acc-2
  pnpm electron:control:send view.screenshot --target whatsapp --account acc-2 --save whatsapp.png --no-base64
  pnpm electron:control:send renderer.evaluate --target x "document.title"
  pnpm electron:control:send renderer.input --target telegram mousePressed '{"x":120,"y":240,"button":"left"}'
  pnpm electron:control:send bridge.share '{"source":"x","target":"telegram","text":"hello"}'
  pnpm electron:control:send control.reloadModules`;
}

function parseJsonObject(serialized, label) {
  let parsed;
  try {
    parsed = JSON.parse(serialized);
  } catch(error) {
    throw new Error(`${label} must be valid JSON`);
  }

  if(!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${label} must be a JSON object`);
  }

  return parsed;
}

function extractFlags(argv) {
  const positional = [];
  const flags = {};

  for(let i = 0; i < argv.length; ++i) {
    const arg = argv[i];

    if(arg === '--target') {
      const value = argv[++i];
      if(!value || !VALID_TARGETS.includes(value)) {
        throw new Error(`--target must be one of: ${VALID_TARGETS.join(', ')}`);
      }
      flags.target = value;
      continue;
    }

    if(arg.startsWith('--target=')) {
      const value = arg.slice('--target='.length);
      if(!VALID_TARGETS.includes(value)) {
        throw new Error(`--target must be one of: ${VALID_TARGETS.join(', ')}`);
      }
      flags.target = value;
      continue;
    }

    if(arg === '--save') {
      const value = argv[++i];
      if(!value) {
        throw new Error('--save requires a file path');
      }
      flags.savePath = value;
      continue;
    }

    if(arg.startsWith('--save=')) {
      flags.savePath = arg.slice('--save='.length);
      continue;
    }

    if(arg === '--limit') {
      const value = Number.parseInt(argv[++i], 10);
      if(!Number.isInteger(value) || value < 1) {
        throw new Error('--limit requires a positive integer');
      }
      flags.limit = value;
      continue;
    }

    if(arg === '--ignore-cache') {
      flags.ignoreCache = true;
      continue;
    }

    if(arg === '--clear') {
      flags.clear = true;
      continue;
    }

    if(arg === '--no-base64') {
      flags.includeBase64 = false;
      continue;
    }

    if(arg === '--account') {
      const value = argv[++i];
      if(!value) {
        throw new Error('--account requires an account ID');
      }
      flags.accountId = value;
      continue;
    }

    if(arg.startsWith('--account=')) {
      flags.accountId = arg.slice('--account='.length);
      continue;
    }

    if(arg === '--label') {
      const value = argv[++i];
      if(!value) {
        throw new Error('--label requires a non-empty label');
      }
      flags.label = value;
      continue;
    }

    if(arg.startsWith('--label=')) {
      flags.label = arg.slice('--label='.length);
      continue;
    }

    positional.push(arg);
  }

  return {flags, positional};
}

export function createRequest(method, argumentsList) {
  const {flags, positional} = extractFlags(argumentsList);

  if(method === 'renderer.evaluate') {
    const expression = positional.join(' ');
    return {
      method,
      params: {
        expression,
        ...(flags.target ? {target: flags.target} : {}),
        ...(flags.accountId ? {accountId: flags.accountId} : {})
      }
    };
  }

  if(method === 'main.evaluate') {
    return {
      method,
      params: {expression: positional.join(' ')}
    };
  }

  if(method === 'renderer.input') {
    const [type, serializedParams = '{}', ...extraArguments] = positional;

    if(!type || extraArguments.length || !INPUT_EVENT_TYPES.includes(type)) {
      throw new Error(`renderer.input requires one event type from: ${INPUT_EVENT_TYPES.join(', ')}`);
    }

    const params = parseJsonObject(serializedParams, 'renderer.input parameters');
    if(Object.hasOwn(params, 'type')) {
      throw new Error('renderer.input event type belongs in the command argument, not the JSON parameters');
    }

    return {
      method,
      params: {
        type,
        ...params,
        ...(flags.target ? {target: flags.target} : {})
      }
    };
  }

  if(method === 'window.setBounds') {
    if(!positional.length) {
      throw new Error('window.setBounds requires a JSON bounds object');
    }
    return {
      method,
      params: parseJsonObject(positional[0], 'window.setBounds parameters')
    };
  }

  if(method === 'view.switch') {
    if(!positional.length) {
      throw new Error('view.switch requires a mode (telegram, x, whatsapp, reddit)');
    }
    const first = positional[0];
    const params = first.startsWith('{') ? parseJsonObject(first, 'view.switch parameters') : {mode: first};
    return {method, params};
  }

  if(method === 'view.navigate') {
    if(!positional.length) {
      throw new Error('view.navigate requires a URL');
    }
    if(positional[0].startsWith('{')) {
      return {
        method,
        params: {
          ...parseJsonObject(positional[0], 'view.navigate parameters'),
          ...(flags.target ? {target: flags.target} : {}),
          ...(flags.accountId ? {accountId: flags.accountId} : {})
        }
      };
    }
    if(positional.length >= 2 && VALID_TARGETS.includes(positional[0])) {
      return {
        method,
        params: {
          target: positional[0],
          url:    positional[1],
          ...(flags.accountId ? {accountId: flags.accountId} : {})
        }
      };
    }
    return {
      method,
      params: {
        target: flags.target || 'telegram',
        url:    positional[0],
        ...(flags.accountId ? {accountId: flags.accountId} : {})
      }
    };
  }

  if(method === 'view.reload') {
    const base = positional[0]?.startsWith('{')
      ? parseJsonObject(positional[0], 'view.reload parameters')
      : (positional[0] ? {target: positional[0]} : {});
    return {
      method,
      params: {
        ...base,
        ...(flags.target ? {target: flags.target} : {}),
        ...(flags.accountId ? {accountId: flags.accountId} : {}),
        ...(flags.ignoreCache ? {ignoreCache: true} : {})
      }
    };
  }

  if(method === 'view.goBack' || method === 'view.goForward') {
    const target = flags.target || positional[0];
    return {
      method,
      params: target ? {target} : {}
    };
  }

  if(method === 'view.screenshot') {
    const base = positional[0]?.startsWith('{')
      ? parseJsonObject(positional[0], 'view.screenshot parameters')
      : {};
    return {
      method,
      params: {
        ...base,
        ...(flags.target ? {target: flags.target} : {}),
        ...(flags.accountId ? {accountId: flags.accountId} : {}),
        ...(flags.savePath ? {savePath: flags.savePath} : {}),
        ...(flags.includeBase64 === false ? {includeBase64: false} : {})
      }
    };
  }

  if(method === 'view.console') {
    const base = positional[0]?.startsWith('{')
      ? parseJsonObject(positional[0], 'view.console parameters')
      : {};
    return {
      method,
      params: {
        ...base,
        ...(flags.target ? {target: flags.target} : {}),
        ...(flags.limit !== undefined ? {limit: flags.limit} : {}),
        ...(flags.clear ? {clear: true} : {})
      }
    };
  }

  if(method === 'view.injectScript') {
    if(!positional.length) {
      throw new Error('view.injectScript requires JS code');
    }
    if(positional[0].startsWith('{')) {
      return {
        method,
        params: {
          ...parseJsonObject(positional[0], 'view.injectScript parameters'),
          ...(flags.target ? {target: flags.target} : {})
        }
      };
    }
    if(positional.length >= 2 && VALID_TARGETS.includes(positional[0]) && !flags.target) {
      return {
        method,
        params: {target: positional[0], code: positional.slice(1).join(' ')}
      };
    }
    return {
      method,
      params: {
        target: flags.target || 'telegram',
        code:   positional.join(' ')
      }
    };
  }

  if(method === 'view.openDevTools') {
    const base = positional[0]?.startsWith('{')
      ? parseJsonObject(positional[0], 'view.openDevTools parameters')
      : (positional[0] ? {mode: positional[0]} : {});
    return {
      method,
      params: {
        ...base,
        ...(flags.target ? {target: flags.target} : {})
      }
    };
  }

  if(method === 'account.list') {
    const base = positional[0]?.startsWith('{')
      ? parseJsonObject(positional[0], 'account.list parameters')
      : (positional[0] ? {mode: positional[0]} : {});
    return {
      method,
      params: {
        ...base,
        ...(flags.target ? {mode: flags.target} : {})
      }
    };
  }

  if(method === 'account.add') {
    const base = positional[0]?.startsWith('{')
      ? parseJsonObject(positional[0], 'account.add parameters')
      : {
        ...(positional[0] ? {mode: positional[0]} : {}),
        ...(positional[1] ? {label: positional.slice(1).join(' ')} : {})
      };
    return {
      method,
      params: {
        ...base,
        ...(flags.target ? {mode: flags.target} : {}),
        ...(flags.label ? {label: flags.label} : {})
      }
    };
  }

  if(method === 'account.switch' || method === 'account.remove') {
    const base = positional[0]?.startsWith('{')
      ? parseJsonObject(positional[0], `${method} parameters`)
      : {
        ...(positional[0] ? {mode: positional[0]} : {}),
        ...(positional[1] ? {accountId: positional[1]} : {})
      };
    return {
      method,
      params: {
        ...base,
        ...(flags.target ? {mode: flags.target} : {}),
        ...(flags.accountId ? {accountId: flags.accountId} : {})
      }
    };
  }

  if(method === 'account.rename') {
    const base = positional[0]?.startsWith('{')
      ? parseJsonObject(positional[0], 'account.rename parameters')
      : {
        ...(positional[0] ? {mode: positional[0]} : {}),
        ...(positional[1] ? {accountId: positional[1]} : {}),
        ...(positional[2] ? {label: positional.slice(2).join(' ')} : {})
      };
    return {
      method,
      params: {
        ...base,
        ...(flags.target ? {mode: flags.target} : {}),
        ...(flags.accountId ? {accountId: flags.accountId} : {}),
        ...(flags.label ? {label: flags.label} : {})
      }
    };
  }

  if(method === 'bridge.share') {
    if(!positional.length) {
      throw new Error('bridge.share requires a JSON payload');
    }
    return {
      method,
      params: parseJsonObject(positional[0], 'bridge.share payload')
    };
  }

  if(method === 'bridge.list') {
    const base = positional[0]?.startsWith('{')
      ? parseJsonObject(positional[0], 'bridge.list parameters')
      : {};
    return {
      method,
      params: {
        ...base,
        ...(flags.limit !== undefined ? {limit: flags.limit} : {})
      }
    };
  }

  if(positional.length && positional[0].startsWith('{')) {
    return {
      method,
      params: parseJsonObject(positional[0], `${method} parameters`)
    };
  }

  return {method};
}

async function runCli() {
  const method = process.argv[2];

  if(!method || method === '--help' || method === '-h') {
    console.error(usage());
    process.exit(method ? 0 : 2);
  }

  let request;

  try {
    request = createRequest(method, process.argv.slice(3));
  } catch(error) {
    console.error(`${error.message}\n\n${usage()}`);
    process.exit(2);
  }

  const response = await sendRawControlRequest(request, {metadataPath});
  const output = response.error || response.result;

  console.log(JSON.stringify(output, null, 2));
  if(response.error) process.exitCode = 1;
}

if(process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
