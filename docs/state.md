# Current State

## Repository

- Fork: `https://github.com/brauliobo/ugram`
- Origin: `https://github.com/brauliobo/ugram.git`
- Upstream: `https://github.com/TelegramOrg/Telegram-web-k.git`
- Base: Telegram Web K master

## Completed

- Repository forked and cloned locally.
- Upstream remote configured.
- Concise project docs started.
- Ugram settings, manager, vault, branding, and feature registry.
- Ghost-mode gates for read receipts, views, typing, stories, and online status.
- Local edit/delete history, in-session ghost bubbles, badges, history popup, retention, and clear.
- Local folder filters routed through Web K folder APIs when enabled.
- Shadow-hide regex rules with import/export and notification skip.
- Forward-mode defaults, local translation skip, and message shots.
- Streamer redaction CSS, Electron content protection, and PWA persist prompt.
- Electron wrapper (`pnpm electron`) and GitHub Pages workflow.
- Unit tests in `src/tests/ugramFeatures.test.ts` and Playwright specs for the shell, QR, control plane, and helpers.

## Out of scope (documented later)

- PGlite vault backend.
- Electron installer / tray packaging.
