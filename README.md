<p align="center">
  <img src="docs/brand/ugram-logo.svg" alt="Ugram" width="88" height="88" />
</p>

<h1 align="center">Ugram</h1>

<p align="center">
  <a href="https://github.com/brauliobo/ugram/actions/workflows/pages.yml"><img src="https://img.shields.io/github/actions/workflow/status/brauliobo/ugram/pages.yml?branch=master&amp;label=CI" alt="CI" /></a>
  <a href="https://github.com/brauliobo/ugram/releases"><img src="https://img.shields.io/github/v/release/brauliobo/ugram?label=release" alt="Latest Release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPLv3-blue.svg" alt="License: GPL-3.0" /></a>
</p>

<p align="center">
  <strong>Multi-modal Telegram client for desktop, web, Android, and CLI — uniting Telegram, X, WhatsApp, and Reddit with cross-platform automations and local-first privacy.</strong>
</p>

<p align="center">
  <img src="docs/assets/demos/01-workspaces.gif" alt="Ugram multi-modal workspaces and cross-link routing" width="840" />
</p>

---

## Highlights

- **Multi-Modal Workspaces:** Switch instantly between **Telegram**, **X**, **WhatsApp**, and **Reddit** (`Ctrl+1`–`4`) with isolated multi-account sessions, unified desktop notifications that focus the exact workspace and chat, and automatic cross-link routing (`t.me`, `x.com`, `wa.me`, `reddit.com`).
- **Cross-Platform Automations & Share Bridge:** Side-by-side drawer for persistent trigger → filter → action rules (X likes/bookmarks, Reddit saves/upvotes, incoming messages, or clipboard URLs → send to chat, wait for reply & auto-forward, share bridge, or copy) with live timelines, per-destination delivery status, and deduplication.
- **Scriptable CLI (`ugram`):** Reuses the active desktop session (or launches Ugram detached and returns once loaded) for Telegram, X, Reddit, WhatsApp, automation, and generic browser automation — with `--json` output everywhere.
- **Local Privacy & Message History:** Ghost Mode (hide read receipts, typing, online status, and story views), local deleted-message and edit-history vault (`7d` / `30d` / `90d` / `Unlimited` retention), compact collapsed bars for deleted/errored/scheduled messages, shadow-hide filters, per-target forward memory (`Hide sender` / `Hide caption`), and automatic slow-mode queueing with live countdown badges.
- **Desktop Media & Ergonomics:** Always-on-top Picture-in-Picture with full controls, quick playback speed menu, in-app YouTube thumbnail playback, WCAG 2.1 AA theme contrast, and full keyboard navigation.
- **Android App:** Standalone Android client combining Ugram with persistent X, WhatsApp, and Reddit views, native Share Intents, file uploads, and Picture-in-Picture.

---

## Quick Demos

| Automations & Delivery Tracking | Local History, Forward Prefs & Slow-Mode Queue |
| :---: | :---: |
| ![Automations drawer demo](docs/assets/demos/02-automations.gif) | ![Chat features demo](docs/assets/demos/03-chat-features.gif) |

<p align="center">
  <img src="docs/assets/demos/04-cli.gif" alt="Ugram CLI automation demo" width="840" />
</p>

---

## Install & Run

Pre-built packages (macOS DMG, Linux bundle, Android APK) are available on the [Releases](https://github.com/brauliobo/ugram/releases) page.

### From Source (Web & Desktop)

Requires **Node.js >= 22** and **pnpm**.

```bash
git clone https://github.com/brauliobo/ugram.git && cd ugram
pnpm install

# Web dev server (http://localhost:8080)
pnpm start

# Production web build (dist/)
pnpm build

# Desktop app (dev / production)
pnpm electron
pnpm electron:prod
```

### Packaging (Android & macOS)

```bash
# Android APK (requires JDK 21 and Android SDK API 35)
pnpm build && bash scripts/build-android.sh
# Output: android/ugram-android-debug.apk

# macOS DMG (run on macOS)
bash scripts/build-macos-dmg.sh
# Output: release/Ugram-<version>-<arch>.dmg
```

---

## CLI (`ugram`)

Run via `pnpm ugram ...` or link globally with `pnpm link --global` to invoke `ugram` directly.

Running `ugram` with no arguments focuses the active window (or launches Ugram detached and returns to your prompt once loaded). Subcommands reuse the running session; pass `--json` to any command for machine-readable output.

```bash
# Workspaces & status
ugram status --json
ugram switch x
ugram screenshot telegram --out shot.png

# Telegram (smart peer lookup: me/saved, peerId, @username, or chat title)
ugram tg me
ugram chats --limit 10
ugram messages "Saved Messages" --limit 5
ugram send me "Hello from CLI"
ugram send-file me ./build.zip --caption "Latest build"
ugram tg forward "Source Chat" 12345 "Channel A,Channel B" --drop-author
ugram tg react me 12345 👍
ugram read "Design Team"
ugram tg search "release notes"

# X, Reddit, WhatsApp & Automations
ugram x feed --limit 10
ugram x likes --limit 10
ugram reddit saved --limit 10
ugram wa chats --limit 10
ugram auto list
ugram auto runs

# Generic browser & JS automation across any workspace
ugram browser snapshot x --json
ugram eval telegram "document.title" --json
```

---

## Keyboard Shortcuts

### Workspaces & Navigation

| Shortcut | Action |
|---|---|
| `Ctrl+1` / `2` / `3` / `4` | Switch workspace (`Telegram`, `X`, `WhatsApp`, `Reddit`) |
| `Alt+←` / `Alt+→` (macOS `Cmd+[` / `]`) | Back / Forward (also mouse Back/Forward buttons) |
| `Ctrl+R` / `F5` (`Ctrl+Shift+R`) | Reload (Hard reload) active web workspace |
| `Alt+Home` | Return to active workspace home |
| `Ctrl+=` / `Ctrl+-` / `Ctrl+0` | Scale UI (Telegram) or Zoom In / Out / Reset (X, WhatsApp, Reddit) |

### Telegram

| Shortcut | Action |
|---|---|
| `Space` (outside inputs/media) | Open global search |
| `Ctrl+F` | Search in current chat (or global search) |
| `Ctrl+K` / `Ctrl+P` | Quick Switcher |
| `Ctrl+0` (web) | Open Saved Messages |
| `Ctrl+,` / `Ctrl+J` | Open Settings / Contacts |
| `Ctrl+Tab` / `Alt+↑` / `Alt+↓` | Next / Previous chat |
| `Alt+1`–`8` / `Alt+9` / `Ctrl+Shift+↑↓` | Switch chat folders |
| `Ctrl+W` / `Esc` | Close active chat, search, or popup |
| `?` | Show full Keyboard Shortcuts legend |

---

## Development

```bash
pnpm test    # Run test suite
pnpm lint    # Run linter
pnpm build   # Production build
```

---

## License

Licensed under the [GNU General Public License v3.0](LICENSE).
Based on [Telegram Web K (tweb)](https://github.com/morethanwords/tweb).
