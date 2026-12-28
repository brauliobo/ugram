// @vitest-environment node

import {mkdtemp} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {PassThrough} from 'node:stream';
import {describe, expect, it, vi} from 'vitest';
import {createMcpServer, sendControlRequest} from './ugram-mcp.mjs';

const nodeRequire = createRequire(import.meta.url);
const webSocketRoot = path.dirname(nodeRequire.resolve('ws/package.json'));
const WebSocket = nodeRequire(path.join(webSocketRoot, 'lib', 'websocket.js'));
const WebSocketServer = nodeRequire(path.join(webSocketRoot, 'lib', 'websocket-server.js'));
const {startDevControl} = nodeRequire('../electron/devControl.js');

describe('Ugram stdio MCP server', () => {
  it('implements MCP JSON-RPC 2.0 handshake, ping, tools/list, resources/list, and resources/read', async() => {
    const calls = [];
    const sendControl = vi.fn(async(method, params) => {
      calls.push([method, params]);
      if(method === 'window.getState') return {visible: true, focused: true};
      if(method === 'view.list') return {activeMode: 'telegram', views: []};
      if(method === 'bridge.list') return {items: []};
      if(method === 'view.console') return {target: 'telegram', entries: [{level: 'info', message: 'ready'}]};
      if(method === 'renderer.evaluate') return {type: 'object', value: {authenticated: true}};
      return null;
    });

    const server = createMcpServer({sendControl});

    const init = await server.handleMessage({
      jsonrpc: '2.0',
      id:      1,
      method:  'initialize',
      params:  {protocolVersion: '2024-11-05', clientInfo: {name: 'test', version: '1.0'}}
    });
    expect(init).toMatchObject({
      jsonrpc: '2.0',
      id:      1,
      result:  {
        protocolVersion: '2024-11-05',
        capabilities:    {tools: {listChanged: false}, resources: {subscribe: false, listChanged: false}},
        serverInfo:      {name: 'ugram-mcp'}
      }
    });

    const initializedNotification = await server.handleMessage({
      jsonrpc: '2.0',
      method:  'notifications/initialized'
    });
    expect(initializedNotification).toBeNull();

    expect(await server.handleMessage({jsonrpc: '2.0', id: 2, method: 'ping'})).toEqual({
      jsonrpc: '2.0',
      id:      2,
      result:  {}
    });

    const toolsList = await server.handleMessage({jsonrpc: '2.0', id: 3, method: 'tools/list'});
    const toolNames = toolsList.result.tools.map((t) => t.name);
    expect(toolNames).toEqual([
      'ugram_get_state',
      'ugram_switch_mode',
      'ugram_view_action',
      'ugram_eval_js',
      'ugram_input',
      'ugram_screenshot',
      'ugram_bridge_share',
      'ugram_bridge_history',
      'ugram_telegram_action',
      'ugram_console_logs',
      'ugram_hot_reload',
      'ugram_window',
      'ugram_account_action'
    ]);

    const switchModeTool = toolsList.result.tools.find((t) => t.name === 'ugram_switch_mode');
    expect(switchModeTool.inputSchema.properties.mode.enum).toEqual(['telegram', 'x', 'whatsapp', 'reddit']);
    const evalTool = toolsList.result.tools.find((t) => t.name === 'ugram_eval_js');
    expect(evalTool.inputSchema.properties.target.enum).toEqual(['telegram', 'x', 'whatsapp', 'reddit', 'shell', 'main']);
    const shareTool = toolsList.result.tools.find((t) => t.name === 'ugram_bridge_share');
    expect(shareTool.inputSchema.properties.target.enum).toEqual(['telegram', 'x', 'whatsapp', 'reddit', 'bridge']);

    const resourcesList = await server.handleMessage({jsonrpc: '2.0', id: 4, method: 'resources/list'});
    expect(resourcesList.result.resources.map((r) => r.uri)).toEqual([
      'ugram://state',
      'ugram://views',
      'ugram://bridge/history',
      'ugram://console/telegram'
    ]);

    const consoleResource = await server.handleMessage({
      jsonrpc: '2.0',
      id:      5,
      method:  'resources/read',
      params:  {uri: 'ugram://console/telegram'}
    });
    expect(JSON.parse(consoleResource.result.contents[0].text)).toEqual({
      target:  'telegram',
      entries: [{level: 'info', message: 'ready'}]
    });
  });

  it('dispatches screenshots with MCP image blocks, Telegram actions, eval, hot reload, and stdio framing', async() => {
    const sendControl = vi.fn(async(method, params) => {
      if(method === 'view.screenshot') {
        return {
          target:  params.target || 'telegram',
          path:    '/tmp/shot.png',
          width:   1280,
          height:  860,
          bytes:   8,
          dataUrl: 'data:image/png;base64,iVBORw0KGgo='
        };
      }
      if(method === 'renderer.evaluate') {
        return {type: 'object', value: {dialogs: [{id: 1, title: 'Saved Messages'}]}};
      }
      if(method === 'control.reloadModules') {
        return {reloaded: ['devControlHandlers.js'], reloadedAt: 1234};
      }
      if(method === 'main.evaluate') {
        return {type: 'string', value: 'ok-main'};
      }
      if(method === 'view.switch') {
        return {activeMode: params.mode};
      }
      return {ok: true, method, params};
    });

    const server = createMcpServer({sendControl});

    const shot = await server.handleMessage({
      jsonrpc: '2.0',
      id:      10,
      method:  'tools/call',
      params:  {name: 'ugram_screenshot', arguments: {target: 'whatsapp', includeBase64: true}}
    });
    expect(shot.result.content).toHaveLength(2);
    expect(shot.result.content[0].type).toBe('text');
    expect(JSON.parse(shot.result.content[0].text)).toEqual({
      target: 'whatsapp',
      path:   '/tmp/shot.png',
      width:  1280,
      height: 860,
      bytes:  8
    });
    expect(shot.result.content[1]).toEqual({
      type:     'image',
      data:     'iVBORw0KGgo=',
      mimeType: 'image/png'
    });

    const tgRes = await server.handleMessage({
      jsonrpc: '2.0',
      id:      11,
      method:  'tools/call',
      params:  {name: 'ugram_telegram_action', arguments: {action: 'listDialogs', params: {limit: 5}}}
    });
    expect(JSON.parse(tgRes.result.content[0].text)).toEqual({dialogs: [{id: 1, title: 'Saved Messages'}]});

    const mainEval = await server.handleMessage({
      jsonrpc: '2.0',
      id:      12,
      method:  'tools/call',
      params:  {name: 'ugram_eval_js', arguments: {target: 'main', expression: '"ok-main"'}}
    });
    expect(JSON.parse(mainEval.result.content[0].text)).toEqual({type: 'string', value: 'ok-main'});

    const shellEval = await server.handleMessage({
      jsonrpc: '2.0',
      id:      121,
      method:  'tools/call',
      params:  {name: 'ugram_eval_js', arguments: {target: 'shell', expression: 'document.title'}}
    });
    expect(sendControl).toHaveBeenCalledWith('renderer.evaluate', {target: 'shell', expression: 'document.title'});
    expect(JSON.parse(shellEval.result.content[0].text)).toEqual({type: 'object', value: {dialogs: [{id: 1, title: 'Saved Messages'}]}});

    const hotReload = await server.handleMessage({
      jsonrpc: '2.0',
      id:      13,
      method:  'tools/call',
      params:  {name: 'ugram_hot_reload', arguments: {scope: 'main-handlers'}}
    });
    expect(JSON.parse(hotReload.result.content[0].text)).toMatchObject({
      scope:    'main-handlers',
      reloaded: ['devControlHandlers.js']
    });

    // Verify stdio newline-delimited JSON-RPC framing
    const input = new PassThrough();
    const output = new PassThrough();
    const chunks = [];
    output.on('data', (chunk) => chunks.push(chunk.toString()));

    const rl = server.startStdio(input, output);
    input.write(`${JSON.stringify({jsonrpc: '2.0', id: 20, method: 'tools/call', params: {name: 'ugram_switch_mode', arguments: {mode: 'x'}}})}\n`);
    await new Promise((resolve) => setTimeout(resolve, 30));
    rl.close();

    const line = chunks.join('').trim();
    const parsed = JSON.parse(line);
    expect(parsed.id).toBe(20);
    expect(JSON.parse(parsed.result.content[0].text)).toEqual({activeMode: 'x'});

    const redditSwitch = await server.handleMessage({
      jsonrpc: '2.0',
      id:      21,
      method:  'tools/call',
      params:  {name: 'ugram_switch_mode', arguments: {mode: 'reddit'}}
    });
    expect(JSON.parse(redditSwitch.result.content[0].text)).toEqual({activeMode: 'reddit'});

    const accAdd = await server.handleMessage({
      jsonrpc: '2.0',
      id:      22,
      method:  'tools/call',
      params:  {name: 'ugram_account_action', arguments: {action: 'add', mode: 'whatsapp', label: 'Work'}}
    });
    expect(JSON.parse(accAdd.result.content[0].text)).toEqual({
      ok:     true,
      method: 'account.add',
      params: {mode: 'whatsapp', label: 'Work'}
    });
  });

  it('dynamically reads tmp/electron-dev-control.json and connects to a live devControl WebSocket server', async() => {
    const directory = await mkdtemp(path.join(tmpdir(), 'ugram-mcp-live-'));
    const metadataPath = path.join(directory, 'electron-dev-control.json');

    await expect(sendControlRequest('window.getState', undefined, {metadataPath, WebSocket}))
      .rejects.toThrow(/Electron dev control is not running/);

    const window = {
      isDestroyed: () => false,
      getBounds:   () => ({x: 0, y: 0, width: 1280, height: 860}),
      isFocused:   () => true,
      isMaximized: () => false,
      isMinimized: () => false,
      isVisible:   () => true,
      webContents: {}
    };

    const control = await startDevControl({
      isPackaged:      false,
      loadFromDist:    false,
      explicitEnabled: true,
      metadataPath,
      WebSocketServer,
      getWindow:       () => window
    });

    try {
      const state = await sendControlRequest('window.getState', undefined, {metadataPath, WebSocket});
      expect(state).toEqual({
        bounds:    {x: 0, y: 0, width: 1280, height: 860},
        focused:   true,
        maximized: false,
        minimized: false,
        visible:   true
      });
    } finally {
      await control.close();
    }
  });
});
