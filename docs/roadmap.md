# Roadmap

## Phase 1: Fork Foundation

- Fork and clone `brauliobo/ugram`.
- Add concise docs.
- Add Ugram settings state and settings UI.
- Add Ugram manager and local vault scaffolding.
- Add branding metadata.
- Add delegated feature registry for upstream-syncable hooks.

## Phase 2: Storage

- Add durable local vault records for history, filters, translations, and saved media references.
- Add migration and cleanup paths.
- Evaluate PGlite behind the vault interface for query-heavy history/search.

## Phase 3: Ghost Mode

- Gate outbound read receipts.
- Gate typing/upload activity.
- Gate story read/view calls.
- Add local-only read state where needed.
- Keep all ghost behavior routed through Ugram policy helpers.

## Phase 4: History

- Snapshot incoming messages before deletion/edit updates mutate local cache.
- Render locally preserved deleted messages.
- Render edit-history affordances.
- Add retention controls.
- First pass uses local history badges and a context-menu popup; full ghost-bubble preservation remains separate.

## Phase 5: Filters

- Add rule editor.
- Add safe regex validation.
- Apply filters to rendering and notifications.
- Add import/export.

## Phase 6: Message Tools

- Add context-menu actions.
- Add forwarding modes.
- Add message-shot export.
- Extend translation provider settings.
- First pass includes message-shot copy/save actions.

## Phase 7: Appearance And Streamer Mode

- Add font/density controls.
- Add streamer-mode redaction classes.
- Add Electron content protection support.

## Phase 8: Desktop And PWA

- Add Electron shell.
- Add protocol handling and tray.
- Add desktop packaging.
- Improve PWA metadata and storage persistence prompts.
