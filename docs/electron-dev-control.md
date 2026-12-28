# Electron Development Control & MCP Server

`pnpm electron:control` starts an unpackaged development Electron instance with a
loopback-only (`127.0.0.1`), bearer-authenticated WebSocket control channel. The
channel is disabled for packaged builds and for `ELECTRON_LOAD_DIST=1`.

The metadata file and random 256-bit bearer token are written to
`tmp/electron-dev-control.json` with mode `0600` and removed automatically on
shutdown. Maximum payload size is 8 MiB (`8 * 1024 * 1024` bytes) to accommodate
screenshots and large state snapshots.

## Architecture & Zero-Restart Hot Reload

`electron/devControl.js` owns the persistent HTTP/WebSocket server, bearer
authentication, metadata file, and attached CDP debugger registry. All command
dispatch lives in `electron/devControlHandlers.js`.

Calling `control.reloadModules` clears `require.cache` for
`electron/multimodalConstants.js` and `electron/devControlHandlers.js`, reloads
the handlers in-place, and automatically invokes `multimodal.refreshConfig()` to
register any newly added multimodal services (updating `consoleBuffers`,
`viewMeta`, allowed hosts, `shareBridge` targets, and emitting
`ugram-multimodal-state-changed` to the renderer) **without** closing the
WebSocket, restarting Electron, or losing logged-in Telegram, X, WhatsApp, or
Reddit sessions.

For live iteration on external X / WhatsApp / Reddit DOM adapters without restarting
Electron, use `view.injectScript` (or MCP `ugram_hot_reload` with
`scope: "inject-service"`).

## CLI Commands

```sh
# Window control
pnpm electron:control:send window.getState
pnpm electron:control:send window.setBounds '{"x":100,"y":80,"width":1400,"height":900}'
pnpm electron:control:send window.focus

# Multi-modal views (telegram | x | whatsapp | reddit)
pnpm electron:control:send view.list
pnpm electron:control:send view.switch reddit
pnpm electron:control:send view.navigate --target x https://x.com/explore
pnpm electron:control:send view.reload --target whatsapp --ignore-cache
pnpm electron:control:send view.goBack --target x
pnpm electron:control:send view.goForward --target x
pnpm electron:control:send view.screenshot --target telegram --save shot.png --no-base64
pnpm electron:control:send view.console --target telegram --limit 50
pnpm electron:control:send view.injectScript --target x "document.title"
pnpm electron:control:send view.openDevTools --target whatsapp

# Renderer CDP evaluation & validated input (defaults to telegram)
pnpm electron:control:send renderer.evaluate "document.title"
pnpm electron:control:send renderer.evaluate --target x "document.title"
pnpm electron:control:send renderer.input mousePressed '{"x":120,"y":240,"button":"left"}'
pnpm electron:control:send renderer.input --target whatsapp char '{"text":"hello"}'

# Main-process cross-platform sharing bridge
pnpm electron:control:send bridge.share '{"source":"x","target":"telegram","text":"hello"}'
pnpm electron:control:send bridge.list '{"limit":10}'
pnpm electron:control:send bridge.clear

# Zero-restart dev eval & handler hot reload
pnpm electron:control:send main.evaluate "multimodal.getState().activeMode"
pnpm electron:control:send control.reloadModules

# Zero-restart live QA & visual-layout audit suite
pnpm audit:live
pnpm audit:live -- --json
pnpm audit:live -- --saved-messages-e2e
```

`renderer.input` accepts only the documented mouse events (`mouseMoved`,
`mousePressed`, `mouseReleased`, `mouseWheel`) and keyboard events (`char`,
`keyDown`, `keyUp`, `rawKeyDown`). It validates coordinates, deltas, modifiers,
buttons, key fields, and text lengths before issuing the corresponding CDP
`Input.dispatchMouseEvent` or `Input.dispatchKeyEvent` command on the selected
target (`telegram`, `x`, `whatsapp`, or `reddit`).

Run `pnpm electron:control:send --help` for the complete command syntax.

## Stdio MCP Server (`scripts/ugram-mcp.mjs`)

`scripts/ugram-mcp.mjs` implements a zero-extra-dependency MCP server over stdio
(newline-delimited JSON-RPC 2.0, `protocolVersion: "2024-11-05"`). It reads
`tmp/electron-dev-control.json` dynamically on every tool/resource call so it
never holds a stale port or bearer token across Electron restarts.

### Client Configuration Example

```json
{
  "mcpServers": {
    "ugram": {
      "command": "node",
      "args": ["scripts/ugram-mcp.mjs"]
    }
  }
}
```

### Exposed MCP Tools

| Tool | Purpose |
| --- | --- |
| `ugram_get_state` | Combined window, view list, bridge history, and `window.__ugram?.state?.()` |
| `ugram_switch_mode` | Switch active shell mode (`telegram` \| `x` \| `whatsapp` \| `reddit`) |
| `ugram_view_action` | `list`, `navigate`, `reload`, `goBack`, `goForward`, `openDevTools`, `injectScript` |
| `ugram_eval_js` | Evaluate JS in `telegram`, `x`, `whatsapp`, `reddit`, or `main` |
| `ugram_input` | Dispatch validated CDP mouse/keyboard input to a view |
| `ugram_screenshot` | Capture PNG screenshot (returns metadata + optional MCP image block) |
| `ugram_bridge_share` | Share text/links/media between Telegram, X, WhatsApp, and Reddit |
| `ugram_bridge_history` | List or clear bridge history |
| `ugram_telegram_action` | Invoke `window.__ugram.telegram.<action>(params)` |
| `ugram_console_logs` | Read buffered console logs for `telegram`, `x`, `whatsapp`, or `reddit` |
| `ugram_hot_reload` | `main-handlers`, `view`, `telegram-hmr`, or `inject-service` |
| `ugram_window` | Inspect or manipulate the native `BrowserWindow` |

### Exposed MCP Resources

- `ugram://state`
- `ugram://views`
- `ugram://bridge/history`
- `ugram://console/telegram`
