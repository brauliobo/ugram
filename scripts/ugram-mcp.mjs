#!/usr/bin/env node
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import WebSocket from 'ws';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_METADATA_PATH = process.env.UGRAM_ELECTRON_DEV_CONTROL_METADATA ||
  path.join(ROOT, 'tmp', 'electron-dev-control.json');
const PROTOCOL_VERSION = '2024-11-05';
const DEFAULT_TIMEOUT_MS = 15000;

const TELEGRAM_ACTIONS = new Set([
  'state',
  'listDialogs',
  'openPeer',
  'getActiveChat',
  'setDraft',
  'sendMessage',
  'getMessages',
  'queryDom'
]);

const VIEW_ACTIONS = new Set([
  'list',
  'navigate',
  'reload',
  'goBack',
  'goForward',
  'openDevTools',
  'injectScript'
]);

const WINDOW_ACTIONS = new Set([
  'getState',
  'focus',
  'minimize',
  'maximize',
  'unmaximize',
  'restore',
  'toggleMaximize',
  'setBounds'
]);

const TOOLS = [
  {
    name:        'ugram_get_state',
    description: 'Return combined Ugram window state, multi-modal view list (Telegram, X, WhatsApp), share bridge history, and renderer __ugram state.',
    inputSchema: {
      type:       'object',
      properties: {}
    }
  },
  {
    name:        'ugram_switch_mode',
    description: 'Switch active Ugram multi-modal shell mode between telegram, x, and whatsapp.',
    inputSchema: {
      type:       'object',
      required:   ['mode'],
      properties: {
        mode: {type: 'string', enum: ['telegram', 'x', 'whatsapp']}
      }
    }
  },
  {
    name:        'ugram_view_action',
    description: 'Inspect or control a multi-modal view (list, navigate, reload, goBack, goForward, openDevTools, injectScript).',
    inputSchema: {
      type:       'object',
      required:   ['action'],
      properties: {
        action:      {type: 'string', enum: ['list', 'navigate', 'reload', 'goBack', 'goForward', 'openDevTools', 'injectScript']},
        target:      {type: 'string', enum: ['telegram', 'x', 'whatsapp']},
        url:         {type: 'string'},
        ignoreCache: {type: 'boolean'},
        code:        {type: 'string'},
        mode:        {type: 'string'}
      }
    }
  },
  {
    name:        'ugram_eval_js',
    description: 'Evaluate JavaScript in a renderer target (telegram, x, whatsapp) via CDP or in the Electron main process (target="main").',
    inputSchema: {
      type:       'object',
      required:   ['expression'],
      properties: {
        expression: {type: 'string'},
        target:     {type: 'string', enum: ['telegram', 'x', 'whatsapp', 'main']}
      }
    }
  },
  {
    name:        'ugram_input',
    description: 'Dispatch validated mouse or keyboard CDP input event to telegram, x, or whatsapp.',
    inputSchema: {
      type:       'object',
      required:   ['type'],
      properties: {
        target:                {type: 'string', enum: ['telegram', 'x', 'whatsapp']},
        type:                  {type: 'string', enum: ['mouseMoved', 'mousePressed', 'mouseReleased', 'mouseWheel', 'char', 'keyDown', 'keyUp', 'rawKeyDown']},
        x:                     {type: 'number'},
        y:                     {type: 'number'},
        button:                {type: 'string', enum: ['none', 'left', 'middle', 'right', 'back', 'forward']},
        clickCount:            {type: 'integer'},
        deltaX:                {type: 'number'},
        deltaY:                {type: 'number'},
        modifiers:             {type: 'integer'},
        key:                   {type: 'string'},
        code:                  {type: 'string'},
        text:                  {type: 'string'},
        unmodifiedText:        {type: 'string'},
        location:              {type: 'integer'},
        nativeVirtualKeyCode:  {type: 'integer'},
        windowsVirtualKeyCode: {type: 'integer'},
        autoRepeat:            {type: 'boolean'},
        isKeypad:              {type: 'boolean'},
        isSystemKey:           {type: 'boolean'},
        params:                {type: 'object'}
      }
    }
  },
  {
    name:        'ugram_screenshot',
    description: 'Capture a PNG screenshot of telegram, x, or whatsapp view; returns metadata and optional inline MCP image block.',
    inputSchema: {
      type:       'object',
      properties: {
        target:        {type: 'string', enum: ['telegram', 'x', 'whatsapp']},
        savePath:      {type: 'string'},
        includeBase64: {type: 'boolean'}
      }
    }
  },
  {
    name:        'ugram_bridge_share',
    description: 'Share text, links, or media across Telegram, X, and WhatsApp through the Ugram main-process sharing bridge.',
    inputSchema: {
      type:       'object',
      required:   ['source', 'target'],
      properties: {
        source:          {type: 'string'},
        target:          {type: 'string', enum: ['telegram', 'x', 'whatsapp', 'bridge']},
        text:            {type: 'string'},
        url:             {type: 'string'},
        title:           {type: 'string'},
        author:          {type: 'string'},
        srcURL:          {type: 'string'},
        files:           {type: 'array', items: {type: 'object'}},
        switchTab:       {type: 'boolean'},
        copyToClipboard: {type: 'boolean'}
      }
    }
  },
  {
    name:        'ugram_bridge_history',
    description: 'List or clear the Ugram cross-platform share bridge history.',
    inputSchema: {
      type:       'object',
      properties: {
        action: {type: 'string', enum: ['list', 'clear']},
        limit:  {type: 'integer'}
      }
    }
  },
  {
    name:        'ugram_telegram_action',
    description: 'Invoke a high-level Telegram renderer helper on window.__ugram.telegram.',
    inputSchema: {
      type:       'object',
      required:   ['action'],
      properties: {
        action: {type: 'string', enum: ['state', 'listDialogs', 'openPeer', 'getActiveChat', 'setDraft', 'sendMessage', 'getMessages', 'queryDom']},
        params: {type: 'object'}
      }
    }
  },
  {
    name:        'ugram_console_logs',
    description: 'Read buffered console log entries from telegram, x, or whatsapp views.',
    inputSchema: {
      type:       'object',
      properties: {
        target: {type: 'string', enum: ['telegram', 'x', 'whatsapp']},
        limit:  {type: 'integer'},
        clear:  {type: 'boolean'}
      }
    }
  },
  {
    name:        'ugram_hot_reload',
    description: 'Hot-reload Electron main devControl handlers, reload a view, trigger Telegram HMR, or inject live JS into a service view without restarting Electron.',
    inputSchema: {
      type:       'object',
      required:   ['scope'],
      properties: {
        scope:       {type: 'string', enum: ['main-handlers', 'view', 'telegram-hmr', 'inject-service']},
        target:      {type: 'string', enum: ['telegram', 'x', 'whatsapp']},
        code:        {type: 'string'},
        ignoreCache: {type: 'boolean'}
      }
    }
  },
  {
    name:        'ugram_window',
    description: 'Inspect or manipulate the Electron BrowserWindow.',
    inputSchema: {
      type:       'object',
      required:   ['action'],
      properties: {
        action: {type: 'string', enum: ['getState', 'focus', 'minimize', 'maximize', 'unmaximize', 'restore', 'toggleMaximize', 'setBounds']},
        bounds: {
          type:       'object',
          properties: {
            x:      {type: 'number'},
            y:      {type: 'number'},
            width:  {type: 'number'},
            height: {type: 'number'}
          }
        }
      }
    }
  }
];

const RESOURCES = [
  {
    uri:         'ugram://state',
    name:        'Ugram State',
    description: 'Combined window, multi-modal view, bridge, and Telegram renderer state',
    mimeType:    'application/json'
  },
  {
    uri:         'ugram://views',
    name:        'Ugram Multi-Modal Views',
    description: 'Status and bounds of Telegram, X, and WhatsApp views',
    mimeType:    'application/json'
  },
  {
    uri:         'ugram://bridge/history',
    name:        'Ugram Share Bridge History',
    description: 'Recent cross-platform share items',
    mimeType:    'application/json'
  },
  {
    uri:         'ugram://console/telegram',
    name:        'Telegram Console Logs',
    description: 'Buffered console output from the primary Telegram renderer',
    mimeType:    'application/json'
  }
];

export async function sendControlRequest(method, params, options = {}) {
  const metadataPath = options.metadataPath || DEFAULT_METADATA_PATH;
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
  const WebSocketImpl = options.WebSocket || WebSocket;

  let metadata;
  try {
    const raw = await readFile(metadataPath, 'utf8');
    metadata = JSON.parse(raw);
  } catch(error) {
    throw new Error(`Electron dev control is not running (could not read ${metadataPath}). Start Ugram with \`pnpm electron:control\`.`);
  }

  if(!metadata?.host || !metadata?.port || !metadata?.path || !metadata?.token) {
    throw new Error(`Electron dev control metadata at ${metadataPath} is incomplete.`);
  }

  return await new Promise((resolve, reject) => {
    const socket = new WebSocketImpl(`ws://${metadata.host}:${metadata.port}${metadata.path}`, {
      headers: {Authorization: `Bearer ${metadata.token}`}
    });

    let settled = false;
    const finish = (err, value) => {
      if(settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      try {
        socket.close();
      } catch(error) {}
      if(err) {
        reject(err);
      } else {
        resolve(value);
      }
    };

    const timer = setTimeout(() => {
      finish(new Error(`Electron dev control request "${method}" timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    socket.once('open', () => {
      socket.send(JSON.stringify({id: 1, method, ...(params !== undefined ? {params} : {})}));
    });

    socket.once('message', (data) => {
      try {
        const response = JSON.parse(data.toString());
        if(response.error) {
          finish(new Error(response.error.message || response.error.code || 'Control request failed'));
        } else {
          finish(null, response.result);
        }
      } catch(error) {
        finish(new Error(`Invalid JSON response from Electron dev control: ${error.message}`));
      }
    });

    socket.once('error', (error) => {
      finish(new Error(`Failed to connect to Electron dev control (${error.message}). Is \`pnpm electron:control\` running?`));
    });

    socket.once('close', (code) => {
      if(!settled) {
        finish(new Error(`Electron dev control socket closed unexpectedly (code ${code})`));
      }
    });
  });
}

function jsonTextContent(value) {
  return [{
    type: 'text',
    text: JSON.stringify(value, null, 2)
  }];
}

export function createMcpServer({
  sendControl,
  metadataPath = DEFAULT_METADATA_PATH,
  serverInfo = {name: 'ugram-mcp', version: '1.0.0'}
} = {}) {
  const invoke = sendControl || ((method, params) => sendControlRequest(method, params, {metadataPath}));

  async function collectCombinedState() {
    const [windowState, views, bridgeHistory, rendererState] = await Promise.all([
      invoke('window.getState'),
      invoke('view.list'),
      invoke('bridge.list'),
      invoke('renderer.evaluate', {
        target:     'telegram',
        expression: '(async () => (typeof window.__ugram?.state === "function" ? await window.__ugram.state() : null))()'
      }).then((res) => res?.value ?? null).catch(() => null)
    ]);

    return {
      window:   windowState,
      views,
      bridge:   bridgeHistory,
      telegram: rendererState
    };
  }

  async function callTool(name, rawArgs = {}) {
    const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};

    switch(name) {
      case 'ugram_get_state': {
        const state = await collectCombinedState();
        return {content: jsonTextContent(state)};
      }

      case 'ugram_switch_mode': {
        const result = await invoke('view.switch', {mode: args.mode});
        return {content: jsonTextContent(result)};
      }

      case 'ugram_view_action': {
        if(!VIEW_ACTIONS.has(args.action)) {
          throw new Error(`Unsupported view action: ${args.action}`);
        }
        const {action, ...rest} = args;
        const result = await invoke(`view.${action}`, rest);
        return {content: jsonTextContent(result)};
      }

      case 'ugram_eval_js': {
        if(args.target === 'main') {
          const result = await invoke('main.evaluate', {expression: args.expression});
          return {content: jsonTextContent(result)};
        }
        const result = await invoke('renderer.evaluate', {
          expression: args.expression,
          ...(args.target ? {target: args.target} : {})
        });
        return {content: jsonTextContent(result)};
      }

      case 'ugram_input': {
        const {params: nestedParams, ...flatParams} = args;
        const payload = nestedParams && typeof nestedParams === 'object'
          ? {...nestedParams, ...flatParams}
          : flatParams;
        const result = await invoke('renderer.input', payload);
        return {content: jsonTextContent(result)};
      }

      case 'ugram_screenshot': {
        const result = await invoke('view.screenshot', {
          ...(args.target ? {target: args.target} : {}),
          ...(args.savePath !== undefined ? {savePath: args.savePath} : {}),
          ...(args.includeBase64 !== undefined ? {includeBase64: args.includeBase64} : {})
        });

        const {dataUrl, ...metadata} = result || {};
        const content = jsonTextContent(metadata);

        if(args.includeBase64 !== false && typeof dataUrl === 'string' && dataUrl.includes(',')) {
          const commaIndex = dataUrl.indexOf(',');
          content.push({
            type:     'image',
            data:     dataUrl.slice(commaIndex + 1),
            mimeType: 'image/png'
          });
        }

        return {content};
      }

      case 'ugram_bridge_share': {
        const result = await invoke('bridge.share', args);
        return {content: jsonTextContent(result)};
      }

      case 'ugram_bridge_history': {
        const result = args.action === 'clear'
          ? await invoke('bridge.clear')
          : await invoke('bridge.list', args.limit !== undefined ? {limit: args.limit} : {});
        return {content: jsonTextContent(result)};
      }

      case 'ugram_telegram_action': {
        if(!TELEGRAM_ACTIONS.has(args.action)) {
          throw new Error(`Unsupported Telegram action: ${args.action}`);
        }

        const actionLiteral = JSON.stringify(args.action);
        const paramsLiteral = JSON.stringify(args.params ?? {});
        const expression = `(async () => {
          const api = window.__ugram && window.__ugram.telegram;
          if(!api || typeof api[${actionLiteral}] !== 'function') {
            throw new Error('window.__ugram.telegram.' + ${actionLiteral} + ' is not available');
          }
          return await api[${actionLiteral}](${paramsLiteral});
        })()`;

        const result = await invoke('renderer.evaluate', {
          target: 'telegram',
          expression
        });
        return {content: jsonTextContent(result?.value ?? null)};
      }

      case 'ugram_console_logs': {
        const result = await invoke('view.console', {
          ...(args.target ? {target: args.target} : {}),
          ...(args.limit !== undefined ? {limit: args.limit} : {}),
          ...(args.clear !== undefined ? {clear: !!args.clear} : {})
        });
        return {content: jsonTextContent(result)};
      }

      case 'ugram_hot_reload': {
        const scope = args.scope;
        if(scope === 'main-handlers') {
          const result = await invoke('control.reloadModules');
          return {content: jsonTextContent({scope, ...result})};
        }

        if(scope === 'view') {
          const result = await invoke('view.reload', {
            target:      args.target || 'telegram',
            ignoreCache: !!args.ignoreCache
          });
          return {content: jsonTextContent({scope, view: result})};
        }

        if(scope === 'telegram-hmr') {
          const evalResult = await invoke('renderer.evaluate', {
            target:     'telegram',
            expression: '(async () => { if(typeof window.__ugram?.hotReload === "function") { return {handled: true, result: await window.__ugram.hotReload()}; } return {handled: false}; })()'
          }).catch(() => ({value: {handled: false}}));

          if(evalResult?.value?.handled) {
            return {content: jsonTextContent({scope, method: 'hmr', result: evalResult.value.result ?? null})};
          }

          const view = await invoke('view.reload', {
            target:      'telegram',
            ignoreCache: !!args.ignoreCache
          });
          return {content: jsonTextContent({scope, method: 'view.reload', view})};
        }

        if(scope === 'inject-service') {
          if(typeof args.code !== 'string' || !args.code.trim()) {
            throw new Error('ugram_hot_reload with scope="inject-service" requires non-empty code');
          }
          const result = await invoke('view.injectScript', {
            target: args.target || 'x',
            code:   args.code
          });
          return {content: jsonTextContent({scope, ...result})};
        }

        throw new Error(`Unsupported hot reload scope: ${scope}`);
      }

      case 'ugram_window': {
        if(!WINDOW_ACTIONS.has(args.action)) {
          throw new Error(`Unsupported window action: ${args.action}`);
        }
        const params = args.action === 'setBounds' ? args.bounds : undefined;
        const result = await invoke(`window.${args.action}`, params);
        return {content: jsonTextContent(result)};
      }

      default:
        return null;
    }
  }

  async function readResource(uri) {
    let data;

    switch(uri) {
      case 'ugram://state':
        data = await collectCombinedState();
        break;
      case 'ugram://views':
        data = await invoke('view.list');
        break;
      case 'ugram://bridge/history':
        data = await invoke('bridge.list');
        break;
      case 'ugram://console/telegram':
        data = await invoke('view.console', {target: 'telegram'});
        break;
      default:
        throw new Error(`Unknown resource URI: ${uri}`);
    }

    return {
      contents: [{
        uri,
        mimeType: 'application/json',
        text:     JSON.stringify(data, null, 2)
      }]
    };
  }

  async function handleMessage(message) {
    if(!message || typeof message !== 'object' || message.jsonrpc !== '2.0') {
      return {
        jsonrpc: '2.0',
        id:      message?.id ?? null,
        error:   {code: -32600, message: 'Invalid JSON-RPC 2.0 request'}
      };
    }

    const {id, method, params} = message;
    const isNotification = id === undefined;

    if(method === 'notifications/initialized') {
      return null;
    }

    try {
      let result;

      switch(method) {
        case 'initialize':
          result = {
            protocolVersion: PROTOCOL_VERSION,
            capabilities:    {
              tools:     {listChanged: false},
              resources: {subscribe: false, listChanged: false}
            },
            serverInfo
          };
          break;

        case 'ping':
          result = {};
          break;

        case 'tools/list':
          result = {tools: TOOLS};
          break;

        case 'tools/call': {
          const toolName = params?.name;
          if(typeof toolName !== 'string' || !TOOLS.some((tool) => tool.name === toolName)) {
            if(isNotification) return null;
            return {
              jsonrpc: '2.0',
              id,
              error: {code: -32602, message: `Unknown tool: ${String(toolName)}`}
            };
          }

          try {
            result = await callTool(toolName, params?.arguments);
          } catch(toolError) {
            result = {
              isError: true,
              content: [{
                type: 'text',
                text: toolError?.message || String(toolError)
              }]
            };
          }
          break;
        }

        case 'resources/list':
          result = {resources: RESOURCES};
          break;

        case 'resources/read': {
          const uri = params?.uri;
          if(typeof uri !== 'string') {
            if(isNotification) return null;
            return {
              jsonrpc: '2.0',
              id,
              error: {code: -32602, message: 'resources/read requires a string uri'}
            };
          }
          result = await readResource(uri);
          break;
        }

        default:
          if(isNotification) return null;
          return {
            jsonrpc: '2.0',
            id,
            error: {code: -32601, message: `Method not found: ${String(method)}`}
          };
      }

      if(isNotification) {
        return null;
      }

      return {
        jsonrpc: '2.0',
        id,
        result
      };
    } catch(error) {
      if(isNotification) {
        return null;
      }

      return {
        jsonrpc: '2.0',
        id,
        error: {
          code:    -32603,
          message: error?.message || 'Internal error'
        }
      };
    }
  }

  function startStdio(input = process.stdin, output = process.stdout) {
    const rl = createInterface({input, crlfDelay: Infinity});

    rl.on('line', async(line) => {
      const trimmed = line.trim();
      if(!trimmed) {
        return;
      }

      let parsed;
      try {
        parsed = JSON.parse(trimmed);
      } catch(error) {
        output.write(`${JSON.stringify({
          jsonrpc: '2.0',
          id:      null,
          error:   {code: -32700, message: 'Parse error'}
        })}\n`);
        return;
      }

      const response = await handleMessage(parsed);
      if(response) {
        output.write(`${JSON.stringify(response)}\n`);
      }
    });

    return rl;
  }

  return {
    handleMessage,
    resources: RESOURCES,
    startStdio,
    tools:     TOOLS
  };
}

if(process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.stdout.on('error', (error) => {
    if(error?.code === 'EPIPE') {
      process.exit(0);
    }
  });
  const server = createMcpServer();
  server.startStdio(process.stdin, process.stdout);
}
