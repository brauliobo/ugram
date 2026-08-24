# Switchable UX/UI Architecture

Ugram should not hard-fork Telegram Web K into one fixed visual redesign. The safer target is a small UX architecture layer that can switch between Web K-compatible behavior, TelegramSwift-inspired desktop behavior, and tdesktop-inspired dense/power-user behavior.

The priority reference is TelegramSwift because it has the most coherent desktop UX architecture: adaptive split navigation, transition-based lists, item/view separation, explicit composer state, capability-aware menus, route objects, and centralized theme/motion systems.

## Sources Inspected

- Ugram / Telegram Web K: `src/lib/appImManager.ts`, `src/lib/appDialogsManager.ts`, `src/components/chat/chat.ts`, `src/components/chat/bubbles.ts`, `src/components/chat/input.ts`, `src/components/chat/contextMenu.ts`, `src/components/sidebarLeft/tabs/settings.tsx`, `src/components/sidebarRight/index.ts`, `src/components/appMediaViewer.ts`, `src/components/stories/viewer.tsx`, `src/scss/partials/pages/_chats.scss`, `src/helpers/updateColumnWidths.ts`.
- TelegramSwift: `/tmp/opencode/telegramswift/Telegram-Mac/MainViewController.swift`, `/tmp/opencode/telegramswift/Telegram-Mac/ApplicationContext.swift`, `/tmp/opencode/telegramswift/packages/TGUIKit/Sources/TGSplitView.swift`, `/tmp/opencode/telegramswift/packages/TGUIKit/Sources/NavigationViewController.swift`, chat/list/input/menu/settings/story/theme files under `Telegram-Mac/`.
- tdesktop: `/tmp/opencode/tdesktop/Telegram/SourceFiles/mainwidget.*`, `window/window_session_controller.*`, `history/view/*`, `dialogs/*`, `settings/*`, `media/stories/*`, `ui/chat/*`, and `.style` files.

## Current Web K UX Shape

### Strengths

- The app already has clear domain managers for messages, peers, folders, stories, media, settings, translations, and state.
- The main shell is modular enough to hook through `appImManager`, `appDialogsManager`, `Chat`, `ChatBubbles`, `ChatInput`, and `ChatContextMenu`.
- The renderer already supports web, PWA, and Electron from one codebase.
- Ugram already has a fork-specific manager and feature registry under `src/ugram/`, which is the right place for fork behavior.

### Weaknesses

- The UI is mostly a web-responsive column layout, not a desktop interaction model.
- Many UX decisions are embedded directly in large components instead of projected from declarative view models.
- Chat list, message timeline, context menus, and composer behavior are heavily imperative and hard to swap independently.
- The app mixes Solid components, direct DOM mutation, CSS state classes, and manager calls in ways that make alternate UX modes expensive.
- Context menus are action arrays inside `ChatContextMenu`, not a reusable capability/action registry.
- Settings are screens and rows, not a searchable settings schema that can drive several presentations.
- Visual density, motion, split mode, row chrome, bubble style, menu behavior, and composer behavior are not expressed as explicit props.

## TelegramSwift UX/UI Patterns To Emulate

### Adaptive Split Shell

TelegramSwift uses `MainViewController`, `MajorNavigationController`, `TGSplitView`, and `SplitViewState` to treat layout as an application mode. It supports single, dual, triple, and minimized states.

Ugram should copy the concept, not the native implementation:

- Make the shell an explicit UX layer with `single`, `dual`, `triple`, and `floating-detail` modes.
- Keep route state independent from presentation so the same route can render as full page, right panel, modal, or overlay.
- Persist column widths and split mode as user preferences.
- Let Electron default to a desktop split mode and mobile web default to single-column navigation.

### Transition-Based Lists

TelegramSwift maps chat entries to row items and applies `TableUpdateTransition` updates rather than full reloads. It separates row state/layout from row view rendering.

Ugram should use this for:

- Chat list rows.
- Forum topic rows.
- Search result rows.
- Message timeline rows.
- Settings rows.
- Shared media grids/lists.

The web version does not need native table code. It needs stable row view models, keyed rendering, transition metadata, and scroll anchoring.

### Chat As A State Machine

TelegramSwift's `ChatControllerView` owns the visible table, input, input helpers, headers, background, floating media, and loading/scroll state. The controller applies transitions from a history view.

Ugram should turn `Chat` into an adapter-driven composition:

- Chat shell: topbar, pinned/header plates, timeline, floating buttons, composer, right panel anchor.
- Timeline model: message rows, service rows, date separators, typing rows, local-history rows.
- Interaction state: selection, hover, quote/reply target, edit target, search hit, scroll anchor, unread boundary.
- Policy state: protected content, slow mode, permissions, ghost mode, local history.

### Composer As A Command Surface

TelegramSwift treats the composer as a subsystem: text input, attachment button, action buttons, bot keyboard area, accessory panels, slow mode, restrictions, recording, suggestions, URL preview, reply/edit/forward state.

Ugram should split current `src/components/chat/input.ts` behavior into an explicit composer model:

- `text`: draft, entities, selection, autocomplete state.
- `accessory`: reply, edit, forward, link preview, suggested post, local note.
- `actions`: send, schedule, silent, record voice, record video, attach, bot keyboard, gift.
- `permission`: can send text, media, stickers, polls, voice, forward, quote.
- `mode`: normal, edit, reply, forward, recording, blocked, slow-mode, selection.

### Message Row Factory

TelegramSwift dispatches message rendering by row type and media type, then uses shared row chrome for avatars, status, metadata, reactions, selection, comments, and reveal actions.

Ugram should introduce a message row factory before replacing visuals:

- Build `UgramMessageRowModel` from `MyMessage` and chat context.
- Select a body renderer by message kind: text, media, album, service, poll, invoice, story, voice, video, file, contact, map, local deletion, local edit history.
- Select chrome by UX preset: Web K bubble, TelegramSwift bubble, tdesktop compact row, bubbleless channel row.
- Keep hit testing/actions separate from body rendering.

### Capability-Aware Menus

TelegramSwift and tdesktop generate menus from rich state: peer, permissions, message kind, selection, saved media, folders, recent peers, protected content, admin capabilities, reactions, and async-loaded data.

Ugram should replace hardcoded action arrays with a menu registry:

- `MessageActionRegistry` returns action groups.
- Each action has `id`, `label`, `icon`, `shortcut`, `tone`, `visible`, `enabled`, `children`, `prepare`, and `run`.
- Ugram features register actions without editing the central context menu repeatedly.
- UX presets choose presentation: Web K popup, TelegramSwift desktop menu, tdesktop dense menu, command palette.

### Typed Routes And Deeplinks

TelegramSwift uses an `inAppLink` enum and centralized execution for internal links. tdesktop uses mementos for section/layer reconstruction.

Ugram should define typed routes:

- `chat(peerId, threadId?, mid?)`
- `profile(peerId)`
- `sharedMedia(peerId, tab)`
- `settings(section, item?)`
- `story(peerId, storyId)`
- `media(peerId, mid, mediaId)`
- `search(scope, query, filters)`
- `folder(filterId)`
- `modal(kind, payload)`

The same route should be renderable in different shells: full page on mobile, side panel on desktop, modal for preview, or popover for quick actions.

### Theme And Motion System

TelegramSwift centralizes theme generation and animation helpers. tdesktop compiles `.style` tokens and uses chat theme objects for bubbles/backgrounds.

Ugram should add a design-token bridge:

- CSS variables for colors, typography, spacing, radii, shadows, borders, motion durations, easing, z-indexes.
- Chat-specific token group for bubbles, wallpaper, service messages, reaction pills, status icons, selection, unread bars.
- Presets for `webk`, `swift`, `tdesktop`, `compact`, and `touch`.
- Motion policy for `reduced`, `web`, `desktop`, and `expressive`.

## tdesktop Patterns To Borrow

- Memento-like routes for reconstructing sections, layers, and side panels.
- A reusable composer module with observable events and plugin-like action slots.
- A settings builder that renders rows and indexes settings search at the same time.
- Design tokens compiled or generated from a single source of truth.
- Scroll anchors by message id/position for timeline stability.
- Dense desktop keyboard/right-click/hover affordances.
- Reusable widgets: avatar, unread badge, search field, tabs, virtual list, menu, tooltip, settings row.

## Main User Flows

### Boot And Auth

- Launch app shell.
- Load common/account state.
- If unauthenticated, show auth flow.
- If authenticated, initialize managers and enter the chats shell.
- UX layer decision: auth pages can stay Web K first; switchable shell starts after authorization.

### Main Shell Navigation

- User lands in chat list plus conversation area depending on split mode.
- Mobile: single stack, chat list pushes chat.
- Desktop: left chat list and center chat remain visible; optional right info/media panel.
- Electron: desktop defaults, native titlebar/window affordances later.
- UX layer decision: shell adapter controls columns, route placement, transition direction, and panel persistence.

### Chat List Browse

- User scrolls dialogs.
- User switches folders.
- User opens archive, forum topic list, saved messages, or monoforum thread.
- User right-clicks row for mute/pin/archive/delete/mark/read/open profile.
- User drags/reorders where supported.
- UX layer decision: row model remains domain-driven; row presentation switches density, preview style, badges, stories strip, and hover/reveal actions.

### Search

- User focuses global search.
- Search mode changes chat list into local dialogs, global users, messages, hashtags, or posts.
- User opens result as chat, profile, message jump, media item, or preview.
- In-chat search filters by query, sender, reaction, date, hashtag.
- UX layer decision: search is a route and a panel mode, not only an input inside the left sidebar/topbar.

### Open Chat Or Thread

- User selects dialog, topic, saved subdialog, monoforum child, reply, search result, or deeplink.
- App resolves route to `peerId`, optional `threadId`, optional `mid`.
- Chat shell loads history and preserves scroll anchor.
- UX layer decision: route resolution is shared; presentation chooses push, replace, split focus, or preview.

### Read History And Scrolling

- Timeline loads around bottom, top, or target message.
- User scrolls; app loads older/newer slices.
- Unread boundary and jump buttons update.
- Read receipts, content reads, view metrics, and story views go through policy gates.
- UX layer decision: timeline must expose scroll anchor, unread boundary, and read policy as state, not as component side effects.

### Message Composition

- User types text, inserts emoji/stickers, attaches media/files, records voice/video, uses bot keyboard, chooses send-as, schedules, sends silently, replies, edits, forwards, or quotes.
- Composer state changes accessory panels and buttons.
- Send route goes through message managers.
- UX layer decision: composer should be driven by a `ComposerViewModel` and `ComposerUXProps` so Web K, Swift, and dense desktop modes can use different layouts.

### Message Actions

- User right-clicks, long-presses, selects text, selects messages, hovers reaction area, or opens more menu.
- Capabilities determine actions: reply, quote, edit, copy, save, forward, delete, pin, report, translate, copy link, view history, message shot, react, select.
- UX layer decision: action registry creates groups; presentation layer renders menu, command palette, toolbar, or touch sheet.

### Selection And Bulk Actions

- User enters selection mode from message menu or keyboard.
- Timeline shows selectable rows and bulk action toolbar.
- User forwards/deletes/copies/saves multiple messages.
- UX layer decision: selection state belongs to chat interaction model; rendering can be Web K checkboxes, TelegramSwift selection overlay, or tdesktop compact markers.

### Profile, Info, And Shared Media

- User opens peer info from topbar/avatar/menu.
- Desktop opens right panel; mobile pushes full page; preview opens modal.
- Tabs show media, files, links, music, voice, GIFs, groups/members, gifts/stories where available.
- UX layer decision: profile/info route should be independent from right-sidebar implementation.

### Settings

- User opens settings from main menu.
- Settings rows navigate to sub-sections or toggle values.
- Appearance/privacy/Ugram settings should be searchable and route-addressable.
- UX layer decision: settings schema should drive both UI and search/deeplink index.

### Media Viewer

- User opens photo/video/document/story media from timeline, profile, shared media, or search.
- Viewer supports keyboard navigation, zoom, save/copy, forward/share, info, reactions/comments where applicable.
- UX layer decision: media viewer is a route/layer with mode props: modal, full-window, split, compact.

### Stories

- User opens stories strip, chat story avatar, profile story, or deeplink.
- Viewer manages progress, playback, pause, reply, reaction, share, next/previous, privacy/stealth gates.
- UX layer decision: story viewer should be a controller with playback state and slots for header, media, replies, reactions, and action menu.

### Notifications And System UX

- App receives updates, unread counts, mentions, reactions, calls, story updates.
- UI reflects badges, toasts, sounds, focus, and read policy.
- Electron can later add tray, native notifications, content protection, and global shortcuts.
- UX layer decision: system integrations should be platform adapters, not component conditionals.

## Switchable Layer Model

### UX Preset

```ts
type UgramUXPresetId = 'webk' | 'swift' | 'tdesktop' | 'compact' | 'touch';

type UgramUXPreset = {
  id:              UgramUXPresetId,
  shell:           UgramShellPolicy,
  density:         UgramDensityPolicy,
  motion:          UgramMotionPolicy,
  menu:            UgramMenuPolicy,
  composer:        UgramComposerPolicy,
  messageChrome:   UgramMessageChromePolicy,
  chatList:        UgramChatListPolicy,
  profile:         UgramProfilePolicy,
  media:           UgramMediaPolicy,
  keyboard:        UgramKeyboardPolicy,
  touch:           UgramTouchPolicy
};
```

### Shell Props

```ts
type UgramShellPolicy = {
  mode:                 'single' | 'dual' | 'triple' | 'auto',
  rightPanelBehavior:   'overlay' | 'docked' | 'route' | 'hidden',
  preservePanels:       boolean,
  routeTransition:      'none' | 'slide' | 'fade' | 'desktop-snap',
  columnResize:         boolean,
  rememberColumnWidths: boolean
};
```

### Chat List Props

```ts
type UgramChatListPolicy = {
  rowDensity:       'comfortable' | 'balanced' | 'compact',
  previewLines:     1 | 2 | 3,
  avatars:          'round' | 'rounded-square' | 'hidden',
  storiesPlacement: 'top-strip' | 'inline-ring' | 'hidden',
  hoverActions:     boolean,
  revealActions:    boolean,
  keyboardNav:      boolean,
  groupedFolders:   boolean
};
```

### Timeline Props

```ts
type UgramTimelinePolicy = {
  virtualization:       'current' | 'anchored-window' | 'transitioned-window',
  scrollAnchor:         'dom' | 'message-position',
  dateSeparators:       'floating' | 'inline' | 'compact',
  unreadBoundary:       'bar' | 'pill' | 'minimal',
  hoverToolbar:         boolean,
  selectionAffordance:  'checkbox' | 'side-marker' | 'overlay',
  localHistorySurface:  'badge' | 'inline-revision' | 'side-sheet'
};
```

### Composer Props

```ts
type UgramComposerPolicy = {
  layout:              'webk' | 'swift' | 'dense' | 'touch',
  accessoryPlacement:  'above-input' | 'inside-card' | 'collapsible',
  actionPlacement:     'inline' | 'split-left-right' | 'toolbar',
  attachMenu:          'popup' | 'native-like-menu' | 'bottom-sheet',
  sendMenu:            'hold-menu' | 'split-button' | 'context-menu',
  recordingSurface:    'inline' | 'detached-panel',
  autocompleteSurface: 'popup' | 'command-list'
};
```

### Message Chrome Props

```ts
type UgramMessageChromePolicy = {
  bubbleStyle:       'webk' | 'swift' | 'tdesktop' | 'minimal',
  metadataPlacement: 'inside-bubble' | 'outside-right' | 'compact-line',
  avatarPlacement:   'group-start' | 'every-row' | 'hidden',
  reactionsStyle:    'pill' | 'inline' | 'compact',
  statusStyle:       'web' | 'desktop',
  protectedContent:  'hide-actions' | 'disabled-actions-with-reason'
};
```

### Menu Props

```ts
type UgramMenuPolicy = {
  presentation:       'web-popup' | 'desktop-menu' | 'touch-sheet' | 'command-palette',
  groupSeparators:    boolean,
  icons:              boolean,
  shortcuts:          boolean,
  nestedMenus:        boolean,
  asyncPreparation:   boolean,
  destructiveStyling: boolean
};
```

## Proposed Code Seams

### New Ugram UX Module

- `src/ugram/ux/presets.ts`: preset definitions.
- `src/ugram/ux/context.ts`: current preset, media/device state, platform flags.
- `src/ugram/ux/routes.ts`: typed route definitions and route placement helpers.
- `src/ugram/ux/actions.ts`: generic action/menu schema.
- `src/ugram/ux/tokens.ts`: design token schema and CSS variable bridge.
- `src/ugram/ux/flow.ts`: flow event names for instrumentation and debugging.

### Existing Integration Points

- `src/lib/appImManager.ts`: shell route placement and split-mode policy.
- `src/lib/appDialogsManager.ts`: chat-list row policy, folder/search presentation, preview behavior.
- `src/components/chat/chat.ts`: conversation shell adapter.
- `src/components/chat/bubbles.ts`: timeline/message-row factory hook.
- `src/components/chat/contextMenu.ts`: message action registry adapter.
- `src/components/chat/input.ts`: composer model adapter.
- `src/components/sidebarRight/index.ts`: route-driven right panel.
- `src/components/sidebarLeft/tabs/settings.tsx`: settings entry for UX preset selection.
- `src/components/popups/index.ts`: layer presentation policy.
- `src/components/appMediaViewer.ts`: media route/layer policy.

## Recommended Implementation Order

### Phase 1: Model UX Presets Without Visual Changes

- Add `src/ugram/ux/` preset definitions.
- Add `settings.ugram.ux.preset` and density/motion overrides.
- Add a hook/helper that exposes the current preset.
- Apply only CSS root classes and data attributes first.

### Phase 2: Action Registry

- Introduce a menu/action schema.
- Migrate Ugram message actions first.
- Then migrate existing message context menu actions group by group.
- This gives immediate value with low layout risk.

### Phase 3: Shell Adapter

- Wrap current shell decisions behind a `UgramShellPolicy`.
- Keep Web K as the default preset.
- Add Swift-like desktop split behavior behind opt-in setting.

### Phase 4: Composer Model

- Extract composer state into a view model while preserving existing DOM implementation.
- Add policy-driven accessory/action placement.
- Only then redesign visuals.

### Phase 5: Message Row Factory

- Create row models from existing message data.
- Keep Web K renderer first.
- Add Swift-style and compact chrome incrementally.

### Phase 6: Chat List Row Models

- Introduce row models for dialogs/folders/search.
- Add density, preview-line, story placement, and hover-action policies.

### Phase 7: Settings And Route Schema

- Make settings route-addressable.
- Add settings search registry.
- Use the same schema for Ugram settings and future UX controls.

### Phase 8: Media And Stories Controllers

- Model media and story viewer states explicitly.
- Add presentation policies for overlay/full-window/right-panel.

## Main Design Rules

- Do not start by rewriting visuals.
- First make UX choices explicit as data.
- Preserve Web K as a preset so upstream sync remains possible.
- Favor adapters and registries over forks of large components.
- Keep domain behavior in managers; keep UX behavior in `src/ugram/ux/`.
- Treat desktop affordances as first-class: hover, keyboard, right-click, drag, split panes, shortcuts, tooltips.
- Treat mobile/touch as a preset, not a set of scattered media queries.
- Any new Ugram UX feature should state which flow it changes and which preset props control it.
