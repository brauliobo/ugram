# Platforms

## Electron

This repository has a minimal Electron shell in `electron/main.js`.

- Development: run `pnpm electron`. The wrapper starts Vite on a free port from 18180 and points Electron at it. Override the starting port with `ELECTRON_DEV_PORT`.
- Production preview: run `pnpm electron:prod`. The script builds `dist/`, then loads it through the secure custom `ugram://` protocol.
- Packaged apps also load `dist/` through `ugram://`; packaging configuration is intentionally not included yet.

The Electron renderer runs with `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, and `webSecurity: true`. New windows and off-origin navigations are blocked in-app and handed to the OS browser for common external protocols.

## PWA

The existing app already includes mobile web app metadata, runtime manifest wiring, and service-worker code. Ugram branding is applied to the web manifests; a complete PWA pass should still validate icons, installability, storage persistence, and offline behavior against the deployed build.
