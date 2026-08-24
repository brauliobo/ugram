# UX/UI Control Plane First Iteration Plan

This first iteration creates a small UX control plane for Ugram. It is not a full visual rewrite, not a TelegramSwift skin, and not a tdesktop clone. The goal is to make shell mode, density, menu behavior, settings presentation, composer affordances, and scroll anchoring explicit inputs that existing Web K components can read.

TelegramSwift is the primary UX reference. Its value for Ugram is the coherent desktop model: adaptive split navigation, controller-level state, item/view separation, explicit composer state, route-aware panels, and centralized theme/motion decisions.

tdesktop complements TelegramSwift only where it is strongest for power users: dense menus, dense settings surfaces, keyboard-driven flows, and reliable scroll anchors. These complements should be exposed as options in the control plane, not baked in as the default visual direction.

## Scope

In scope for iteration 1:

- Add a typed UX control-plane model under `src/ugram/`.
- Persist a small set of UX preferences in `UgramSettings`.
- Publish the active UX state from `AppUgramManager`.
- Publish root DOM attributes/classes and CSS variables that existing Web K components can adopt incrementally.
- Keep the existing Web K DOM, SCSS, message rendering, and navigation behavior as the first output even when the default reference is TelegramSwift.

Out of scope for iteration 1:

- Rebuilding chat rows, bubbles, sidebars, media viewer, or settings screens visually.
- Replacing `ChatBubbles`, `ChatInput`, `ChatContextMenu`, `SidebarSlider`, or `updateColumnWidths`.
- Importing code from TelegramSwift or tdesktop.
- Changing protocol, storage, message send/read semantics, or default behavior for existing users.

## UX Model

Add a compact model that describes behavior knobs rather than visuals:

- `reference`: `webk`, `swift`, or `tdesktop`.
- `shell`: `auto`, `single`, `dual`, or `triple`.
- `density`: `comfortable`, `compact`, or `dense`.
- `menuPresentation`: `webk-popup`, `swift-desktop`, or `tdesktop-dense`.
- `settingsPresentation`: `current`, `indexed`, or `dense-indexed`.
- `keyboardMode`: `web`, `desktop`, or `power-user`.
- `scrollAnchorPolicy`: `current`, `message-id`, or `message-id-and-offset`.
- `motion`: `current`, `desktop`, or `reduced`.

Default policy:

- Ugram defaults to the `swift` reference because TelegramSwift is the target UX architecture.
- The first iteration exposes Swift-led root props without performing a broad visual rewrite.
- tdesktop-inspired options are opt-in complements for density, menus, settings, keyboard, and scroll anchors.

## Exact Code Touchpoints

Create new files:

- `src/ugram/ux/types.ts`: define `UgramUXReference`, `UgramUXState`, `UgramUXPreset`, and the fields listed above.
- `src/ugram/ux/presets.ts`: map Web K, TelegramSwift, tdesktop, compact, and touch presets to normalized policies.
- `src/ugram/ux/applyDom.ts`: apply the active preset to root DOM data attributes, classes, and CSS variables.
- `src/ugram/ux/index.ts`: export the public UX control-plane helpers and types.

Extend existing Ugram settings and manager state:

- `src/config/state.ts`: extend `UgramSettings` with a top-level `ux` object and add defaults under `SETTINGS_INIT.ugram.ux`.
- `src/ugram/appManagers/appUgramManager.ts`: compute and cache the active `UgramUXState` beside the existing policy; add `getUXState()` and narrow helper methods for callers.
- `src/ugram/features/types.ts`: keep privacy/history policy separate; do not overload `UgramPolicy` with UX fields.
- `src/ugram/features/registry.ts`: leave feature policy aggregation focused on feature behavior, not shell presentation.

Wire low-risk readers into existing UI:

- `src/components/sidebarLeft/tabs/ugramSettings.tsx`: add first UX controls under Ugram settings: reference preset, density, and motion.
- `src/components/sidebarLeft/tabs/settings.tsx`: no structural change beyond continuing to route through `AppUgramSettingsTab`.
- `src/lib/appImManager.ts`: read `appUgramManager.getUXState()` in `construct()`, `selectTab()`, `setPeer()`, and `setInnerPeer()` only to choose shell intent and transition policy; preserve current `APP_TABS` behavior.
- `src/components/sidebarRight/index.ts`: read shell intent when deciding whether the right column docks or floats; keep `RIGHT_COLUMN_ACTIVE_CLASSNAME` and `toggleSidebar()` semantics.
- `src/helpers/updateColumnWidths.ts`: add optional inputs for `shell` and `density`; keep current CSS variables and existing width math as the fallback.
- `src/components/chat/chat.ts`: pass the active UX state to child adapters during `init()` without changing the component composition.
- `src/components/chat/bubbles.ts`: add a scroll-anchor adapter boundary around existing saved-position and jump logic; do not alter message rendering in this iteration.
- `src/components/chat/input.ts`: expose composer mode and keyboard mode as derived state; keep current send, attach, reply, edit, bot keyboard, and recording behavior.
- `src/components/chat/contextMenu.ts`: wrap current button construction with a menu presentation adapter; keep current action visibility and execution rules.
- `src/scss/partials/_leftSidebar.scss`, `src/scss/partials/_sidebar.scss`, and `src/scss/partials/pages/_chats.scss`: add only class/variable hooks needed by the control plane; do not replace visual styling.

## Implementation Steps

1. Add the UX model files under `src/ugram/ux/` with TelegramSwift as the default reference and Web K as a compatibility preset.
2. Extend `UgramSettings` and `SETTINGS_INIT` with persisted UX preferences.
3. Add `AppUgramManager.getUXState()` and helper methods that update on `settings_updated`.
4. Add the minimal UX settings rows in `ugramSettings.tsx`.
5. Thread the UX state into shell, right sidebar, chat, bubbles, input, and context menu through read-only calls.
6. Add class/CSS-variable hooks only after a component reads the state.
7. Verify that default settings produce no visible behavior change.

## Acceptance Criteria

- A fresh profile exposes the Swift-led UX root attributes/classes while rendering with the current Web K UI until deeper adapters are implemented.
- Settings exposes first-iteration UX controls under Ugram appearance, and changing them persists through `UgramSettings`.
- `AppUgramManager.getUXState()` returns one normalized object with no component-specific DOM references.
- TelegramSwift is documented and represented as the primary desktop UX reference in the control-plane defaults.
- tdesktop options are limited to dense menus, dense settings, keyboard/power-user behavior, and scroll-anchor policy.
- `APP_TABS`, `SidebarSlider`, `Chat`, `ChatBubbles`, `ChatInput`, and `ChatContextMenu` continue to own their current responsibilities.
- Right sidebar open/close, chat open/close, mobile back navigation, and profile/shared-media panels keep their current behavior when UX defaults are unchanged.
- Context menu actions remain identical by default; only presentation grouping/density can vary when explicitly enabled.
- Composer send, schedule, silent send, attach, bot keyboard, reply, edit, recording, and autocomplete flows remain unchanged by default.
- Scroll position restoration keeps current behavior by default and uses message-id anchors only when the new policy is enabled.
- No imported TelegramSwift or tdesktop source code is added to the project.
- No broad SCSS rewrite lands in this iteration; new styles are limited to control-plane hooks.

## Non-Goals And Guardrails

- Do not rename large components or move existing chat/sidebar files during this iteration.
- Do not create a parallel chat renderer.
- Do not make Swift or dense desktop presets the default for all users.
- Do not mix privacy/history feature policy into UX presentation state.
- Do not add compatibility branches unless persisted settings or shipped behavior require them.

## Verification

- Run the normal TypeScript/build check for the project after implementation.
- Manually test desktop wide, desktop narrow, mobile width, and Electron if available.
- Manually test chat open, back navigation, right sidebar open/close, settings open, context menu open, message compose/send, and scroll restore.
- Confirm default settings produce no visible diff from current behavior before enabling UX options.
