# Implementation Notes

## Code Organization

- Put fork-specific code under `src/ugram/` when possible.
- Keep patches to upstream files narrow and discoverable.
- Route MTProto calls through app managers, never directly from UI.
- Keep hot chat-open paths free of new blocking requests.
- Delegate fork behavior through `appUgramManager` and `src/ugram/features/registry.ts`.
- Treat upstream files as hook callers, not feature owners.

## Storage

- Use existing IndexedDB-backed storage for the first vault interface.
- Keep the vault API stable so PGlite can replace or augment the backend later.
- Add PGlite as a backend only after the feature API is stable.
- Store deleted/edit-history data locally only.
- Add retention and clear-data controls before enabling history by default.

## Privacy

- Privacy features are opt-in.
- Ghost mode can reduce outgoing activity signals but cannot guarantee full invisibility on the web.
- Anti-recall only preserves content observed by this client before deletion.

## Platforms

- Web and PWA use the same renderer.
- Electron should wrap the same renderer through a secure custom protocol.
- Desktop-only APIs must go through a small platform bridge.
