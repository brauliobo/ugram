# Multi-Modal Electron Shell & Sharing Bridge

Ugram's Electron desktop shell hosts four persistent workspaces in a single
native window:

| Mode | Backing View | Session Partition | Default URL |
| --- | --- | --- | --- |
| `telegram` | Primary `BrowserWindow.webContents` | Default session | Local Vite dev / `ugram://app/index.html` |
| `x` | Lazy `WebContentsView` | `persist:ugram-x` | `https://x.com/home` |
| `whatsapp` | Lazy `WebContentsView` | `persist:ugram-whatsapp` | `https://web.whatsapp.com/` |
| `reddit` | Lazy `WebContentsView` | `persist:ugram-reddit` | `https://www.reddit.com/` |

## Multi-Account Support (Telegram, X, WhatsApp, Reddit)

All four workspaces share the exact same unified top-bar Account Switcher
(`#ugram-account-switcher-btn` and `#ugram-account-menu`) and
`window.__ugram.accounts` API:

- **Telegram built-in multi-account** (`src/ugram/multimodal/telegramAccounts.js`):
  Reads signed-in slots directly from `AccountController`, `getCurrentAccount`,
  `MAX_ACCOUNTS_FREE` (3) / `MAX_ACCOUNTS_PREMIUM` (4), and resolves display
  names & `@username` handles via `rootScope.managers.appUsersManager` /
  `apiManagerProxy`. Switching and `+ Add Account` delegate to Telegram's native
  `changeAccount(slot)`. Rename/remove buttons are hidden (`renamable: false`,
  `removable: false`) since Telegram profile names and logouts are managed in
  Telegram Settings.
- **100% backward-compatible default partition (X, WhatsApp, Reddit)**: Account 1 (`id: 'default'`,
  label `'Account 1'`) always keeps the exact legacy partition name
  (`persist:ugram-x`, `persist:ugram-whatsapp`, `persist:ugram-reddit`) so
  existing sessions remain intact.
- **Additional isolated accounts**: Adding a new account creates a dedicated
  partition `persist:ugram-<mode>-<accountId>` (e.g. `persist:ugram-whatsapp-acc-2`)
  with its own `WebContentsView`, clean Chrome UA, WebRTC permissions,
  `setDisplayMediaRequestHandler`, `backgroundThrottling: false`, and context
  menu bridge actions.
- **Persistence**: Account metadata and active account selection per platform
  are persisted atomically (`0o600`) to
  `<userData>/ugram-multimodal-accounts.json`.
- **Aggregated unread counts**: `buildViewSummary(mode)` reports per-account
  `unreadCount` inside `accounts[]` and aggregates `unreadCount` across all
  accounts of that platform for the top shell tab badge.
- **Overlay-safe Account Switcher**: Opening `#ugram-account-menu` from the top
  shell bar calls `setOverlayVisible(true)` while on an external tab and
  restores `setOverlayVisible(false)` on close so the popover is never occluded
  by the native `WebContentsView`.
- **Dev Control / CLI / MCP / DevChannel**:
  - Dev Control RPC: `account.list`, `account.add`, `account.switch`,
    `account.rename`, `account.remove` (plus optional `accountId` on
    `renderer.evaluate`, `view.screenshot`, `view.reload`, `view.navigate`).
  - MCP tool: `ugram_account_action` (`{action, mode?, accountId?, label?}`).
  - Renderer Dev Channel: `window.__ugram.accounts` (`list`, `add`, `switch`,
    `rename`, `remove`) and `accounts.*` RPC dispatch.

## View Lifecycle, Bounds & Overlays

- **Lazy creation + persistent sessions**: External `WebContentsView`s are
  created on first switch (or explicit `ensureView(mode)`). Switching back to
  `telegram` or to another external service detaches the inactive
  `WebContentsView` from `mainWindow.contentView` without destroying its
  `webContents`, preserving logins, WebSockets, and active WebRTC calls.
- **Overlay safety**: Calling `electronHelpers.multimodal.setOverlayVisible(true)`
  temporarily detaches the active external `WebContentsView` from
  `mainWindow.contentView` so renderer modals, drawers, and popups are never
  occluded by native views. Calling `setOverlayVisible(false)` reattaches and
  restores the saved bounds.
- **Bounds**: `electronHelpers.multimodal.setBounds({x, y, width, height})`
  clamps values to non-negative integers and applies them to the mounted
  external view.

## User-Agent, Navigation & WebRTC Calling

- **Clean Chrome Desktop User-Agent**: `computeCleanUserAgent` strips
  `Electron/<ver>` and `ugram/<ver>` tokens from the default Chromium UA so
  WhatsApp Web and X do not block the embedded views.
- **Navigation allowlist**:
  - `x`: `x.com`, `twitter.com`, `accounts.google.com`, `appleid.apple.com`
    (plus subdomains).
  - `whatsapp`: `web.whatsapp.com`, `whatsapp.com` (plus subdomains).
  - `reddit`: `reddit.com`, `www.reddit.com`, `old.reddit.com`, `sh.reddit.com`,
    `redd.it`, `i.redd.it`, `v.redd.it`, `accounts.google.com`,
    `appleid.apple.com` (plus subdomains).
  - Unrelated external links are opened in the system browser via
    `shell.openExternal`.
- **WebRTC enabled by default**:
  - `electron/main.js` sets `autoplay-policy=no-user-gesture-required` so
    incoming ringtones and remote WebRTC audio/video tracks are never blocked.
  - `electron/displayBackend.js` enables `WebRTCPipeWireCapturer` on Linux
    Wayland for screen sharing.
  - `persist:ugram-whatsapp`, `persist:ugram-x`, and `persist:ugram-reddit` grant `media`,
    `mediaKeySystem`, `audioCapture`, `videoCapture`, `display-capture`,
    `speaker-selection`, `notifications`, `clipboard-read`,
    `clipboard-sanitized-write`, `clipboard-write`, `fullscreen`,
    `pointerLock`, and `hid` for trusted origins via both
    `setPermissionRequestHandler` and `setPermissionCheckHandler`.
  - `setDisplayMediaRequestHandler` wires Electron's `desktopCapturer` so
    WebRTC screen sharing works out of the box.
  - External views run with `backgroundThrottling: false` and unmuted audio so
    ongoing WhatsApp calls keep media and ICE alive when switching tabs.

## Sandboxed Service Preload (`electron/servicePreload.js`)

Runs inside X, WhatsApp, and Reddit `WebContentsView`s with `contextIsolation: true`,
`sandbox: true`, `nodeIntegration: false`, exposing nothing onto `window`:

- **Unread badge tracking**: Observes `document.title` for leading unread
  counters (e.g. `(3) WhatsApp`, `(12) Home / X`, `(3) Reddit`) and notifies main via
  `ugram-service-badge`.
- **Quick share shortcut**: `Ctrl+Shift+S` / `Cmd+Shift+S` captures current
  text selection and page/post/tweet permalink and sends `ugram-service-share` to
  main.
- **Share delivery**: Handles `ugram-service-receive-share` from main:
  - **X**: Inserts text and/or attaches files via `paste`/`drop` into the active
    composer, or falls back to `https://x.com/intent/post?text=...` for text
    shares when no composer is open.
  - **WhatsApp**: Focuses the active chat composer, attaches files via
    `DataTransfer` `paste`/`drop`, inserts text, and returns a structured
    `{delivered, method, reason}` status so the UI can notify the user if no
    chat is selected.
  - **Reddit**: Inserts text and/or attaches files into an active Reddit post or
    comment composer, or navigates to `https://www.reddit.com/submit?url=...&title=...`
    / `?text=...` for link/text shares (with clipboard fallback for files when no
    composer is open).

## Native Context Menu & Sharing Bridge (`electron/shareBridge.js`)

Right-clicking inside X, WhatsApp, or Reddit presents standard edit actions plus:

- `Share to Telegram`
- `Share to <Other Service>` for each sibling external workspace (e.g. X, WhatsApp, Reddit)
- `Save to Ugram Bridge`
- `Inspect Element` (in dev mode)

`electron/shareBridge.js` normalizes every share item to:

```ts
{
  id: string;
  source: string;
  target: 'telegram' | 'x' | 'whatsapp' | 'reddit' | 'bridge';
  kind: 'text' | 'link' | 'media';
  text: string;
  url: string;
  title: string;
  author: string;
  files: Array<{name: string; mime: string; dataUrl: string}>;
  createdAt: number;
  status: 'queued' | 'delivered' | 'clipboard' | 'saved' | 'failed';
  delivery?: {delivered: boolean; method: string; reason: string | null; copiedToClipboard?: boolean};
}
```

- Keeps a ring buffer of the last 50 share items in memory.
- If `srcURL` is provided without `files`, fetches `http:`/`https:` images via
  Electron `net.fetch` (capped at 10 MiB) and converts them into
  `{name, mime, dataUrl}`.
- Copies text/image to the Electron clipboard as a fallback whenever direct
  delivery to X or WhatsApp is unavailable (e.g., no WhatsApp chat selected).

## Preload API (`window.electronHelpers`)

### `electronHelpers.multimodal`

- `getState()` -> `ugram-multimodal-get-state`
- `switchMode(mode)` -> `ugram-multimodal-switch-mode`
- `setBounds(rect)` -> `ugram-multimodal-set-bounds`
- `setOverlayVisible(visible)` -> `ugram-multimodal-set-overlay-visible`
- `navigate(target, url)` -> `ugram-multimodal-navigate`
- `reload(target, options)` -> `ugram-multimodal-reload`
- `goBack(target)` -> `ugram-multimodal-go-back`
- `goForward(target)` -> `ugram-multimodal-go-forward`
- `openExternalView(target)` -> `ugram-multimodal-open-external-view`
- `addAccount(mode, options)` -> `ugram-multimodal-add-account`
- `switchAccount(mode, accountId)` -> `ugram-multimodal-switch-account`
- `renameAccount(mode, accountId, label)` -> `ugram-multimodal-rename-account`
- `removeAccount(mode, accountId)` -> `ugram-multimodal-remove-account`
- `onStateChange(listener)` -> subscribes to `ugram-multimodal-state-changed` (returns unsubscribe fn)

### `electronHelpers.bridge`

- `share(payload)` -> `ugram-bridge-share`
- `getHistory(options)` -> `ugram-bridge-get-history`
- `clearHistory()` -> `ugram-bridge-clear-history`
- `deliver(payload)` -> `ugram-bridge-deliver`
- `onIncoming(listener)` -> subscribes to `ugram-bridge-incoming` (returns unsubscribe fn)
- `onUpdate(listener)` -> subscribes to `ugram-bridge-updated` (returns unsubscribe fn)

## System Tray & Close-to-Tray (`electron/trayManager.js`)

Ugram runs a native desktop system tray icon so Telegram, X, WhatsApp, and
Reddit stay connected in the background when the window is closed:

- **Icon resolution**: Resolves `dist/assets/img/favicon-32x32.png` (with
  `android-chrome-192x192.png` and `public/assets/img/*` fallbacks), resized to
  `22×22` (`16×16` on macOS). On Linux, `createMainWindow()` also sets the
  window icon so taskbars and Alt+Tab show Ugram's logo. Gracefully no-ops in
  headless environments where `Tray` or icon files are unavailable.
- **Left-click toggle**: Clicking the tray icon hides the window when visible
  and focused, or restores, shows, and focuses it otherwise.
- **Dynamic context menu & tooltip**:
  - `Show Ugram` / `Hide Ugram`
  - Platform quick-switch radio items (`Telegram`, `X`, `WhatsApp`, `Reddit`)
    with live unread counts (e.g. `WhatsApp (13)`) that reveal the window and
    switch workspaces
  - `Close to Tray` checkbox persisted atomically (`0o600`) to
    `<userData>/ugram-desktop-prefs.json` (defaults to `{closeToTray: true}`)
  - `Quit Ugram` (`markQuitting()` + `app.quit()`)
  - Tooltip displays `Ugram` when 0 unread, or
    `Ugram — N unread (Telegram: X, WhatsApp: Y)` when unread > 0.
- **Dev Control RPC**: `tray.getState` and `tray.setCloseToTray`
  (`{enabled: boolean}`).
