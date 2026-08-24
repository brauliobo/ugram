# Upstream Sync Strategy

## Rule

Ugram code should be delegated, not scattered. Upstream files may call small Ugram hooks, but feature logic lives under `src/ugram/`.

## Allowed Upstream Patches

- Register Ugram managers.
- Add Ugram settings entry points.
- Call Ugram policy helpers before outbound side-effect APIs.
- Call Ugram history/filter hooks near existing message update handlers.
- Apply Ugram CSS classes at stable root/rendering points.

## Avoid

- Rewriting Web K managers.
- Forking large UI components just to add one action.
- Putting feature state in random component files.
- Blocking chat-open paths with new network or storage requests.

## Delegation Pattern

- UI settings write to `settings.ugram`.
- Existing managers ask `appUgramManager` for sync policy decisions.
- Feature modules expose policies through `src/ugram/features/registry.ts`.
- Storage goes through `src/ugram/storage/localVault.ts`.
- Later PGlite support must stay behind the same vault interface.

## Sync Workflow

- Fetch `upstream/master` frequently.
- Rebase or merge with conflicts isolated to narrow integration points.
- Keep `src/ugram/` mostly conflict-free.
- When a conflict appears in upstream files, prefer restoring upstream code and re-adding a tiny delegation call.
