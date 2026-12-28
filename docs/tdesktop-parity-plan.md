# Ugram ↔ Telegram Desktop (`tdesktop`) Parity Audit & Implementation Plan

> Generated: 2026-12-28
> Reference `tdesktop`: branch `dev`, commit `ee5819bf` (**Version 7.5.4+**, MTProto **Layer 237**, 913 schema methods)
> Target `ugram`: branch `master`, commit `55e81ac77` (MTProto **Layer 228**, 807 schema methods: **776 used / 0 unused / 31 excluded**)

## 1. Executive Summary

1. **MTProto Layer & Manager Coverage**
   - **Ugram (`Layer 228`)** already achieves **100% manager-level coverage** of its current schema via `pnpm api-registry:check` (776 used, 0 unused, 31 bounded exclusions in `scripts/api-registry-exclusions.json`).
   - **`tdesktop` (`Layer 237`)** is **9 layers ahead** with **106 new MTProto methods** (`913 - 807`), of which **`tdesktop` actively invokes 80 methods** across 6 major domains:
     - **TON Wallet / Money / On-Chain Star Gifts & Staking**: 45 methods (`wallet.*`, `toncenter.*`, `payments.*Onchain*`, `payments.getCurrencyRates`, `payments.*Onramp*`, `payments.withdrawStarsRevenueToWallet`, `payments.withdraw/deposit/display/deleteStarGift`)
     - **News / "For You" Feed**: 17 methods (`feed.*`, `channels.editChannelNews`, `messages.reportFeedEvents`)
     - **HTML Bot Widgets & Bot Profile Pages**: 4 methods (`messages.getBotWidgetQueryAnswer`, `messages.getWidgetPublicData`, `bots.getProfileWidgetQueryAnswer`, `bots.getProfileWidgetPublicData`)
     - **Ephemeral Welcome Messages**: 3 methods (`ephemeral.getWelcomeMessages`, `ephemeral.deleteWelcomeMessage`, `ephemeral.deleteAllWelcomeMessages`)
     - **Social / Appearance / AI / VoIP & Speech**: 11 methods (`contacts.exportNoPaidMessagesToken`, `contacts.importNoPaidMessagesToken`, `messages.setShareTheme`, `messages.getShareThemeBackdrops`, `aicompose.setChatStyle`, `messages.getTranscriptionModels`, `messages.getVoipModels`, `messages.inviteUsersToBot`, `messages.reportNotSpam`)
   - The remaining **26** Layer 229–237 methods are not invoked by `tdesktop` (primarily mobile SIM-bind / Firebase PNV auth, bot-server widget mutation endpoints, and server-side transcription helpers) and should be evaluated for `scripts/api-registry-exclusions.json` during the Layer 237 upgrade.

2. **Layer-228 Desktop UI & Management Gaps (Zero Schema Bump Required)**
   - Even at Layer 228, several high-impact desktop features are either **implemented in Ugram's managers with zero UI** or **missing desktop interaction layers** that `tdesktop` 7.5.x provides:
     - **Multi-chat selection, bulk actions & drag-to-folder** (`tdesktop` 7.5.4) — missing in `appDialogsManager.js`
     - **Folder icon / emoticon picker** — sidebar renders `filter.emoticon`, but `EditFolderTab.vue` has no picker
     - **Chat / Forum / Topic & Full Data Export UI with Date Ranges** (`tdesktop` 7.5.4) — `AppExportManager` exists with **0 UI callers**
     - **Custom Notification Sounds (Ringtones) UI** — `AppAccountManager.{getSavedRingtones,saveRingtone,uploadRingtone}` exist with **0 UI callers**
     - **Desktop Quick Switcher (`Ctrl+K`), Folder Hotkeys (`Ctrl+1..9`), & Shortcuts Legend (`?`)** — missing global desktop navigation layer
     - **Downloads Manager Panel** — `AppDownloadManager` has no dedicated queue/history UI
     - **Power Saving Animated Avatars Toggle (`7.5.4`) + Call Audio Volume Slider (`7.5.1`)** — missing granular controls

3. **Already Present in Ugram (Verified — Do Not Duplicate)**
   - Public-to-private channel confirmation (`src/components/vueTabs/ChatTypeTab.vue`)
   - Forward options (`hideSender`, `hideCaption`, `dropAuthor` in `src/components/chat/input.js` and defaults in `UgramSettingsTab.vue`)
   - Layout density & UX presets (`UgramSettingsTab.vue`: `swift`/`tdesktop`/`compact`/`touch`/`webk`, `balanced`/`compact`/`comfortable`)
   - Saved Messages reaction tags & `savedDialogs` (`appReactionsManager.getSavedReactionTags`, `sharedMedia.jsx`)
   - Local passcode lock, active sessions, web sessions, login email, auto-delete TTL, archive settings, business chat automation, community management, and basic story caption/privacy editing (`StoryEditorPopup.vue`).

---

## 2. Wave 1 — Immediate Layer-228 High-Impact Desktop UI & Management Parity

All Wave 1 tasks run on **Layer 228** (no MTProto schema upgrade required) and have **strictly disjoint file ownership** so they can be executed in parallel by independent implementation agents.

### W1-A: Multi-Chat Selection, Bulk Actions & Drag-and-Drop into Folders (`tdesktop` 7.5.4)
- **Layer requirement**: Layer 228 (no upgrade)
- **Gap**: Users cannot select multiple chats in the left chatlist (via context menu "Select", `Ctrl/Cmd+Click`, or drag-select) to bulk archive/unarchive, mute/unmute, mark read/unread, delete, or drag-and-drop selected chats onto a folder in the left folder rail.
- **`tdesktop` references**:
  - `Telegram/SourceFiles/dialogs/dialogs_selection.h` / `dialogs_selection.cpp`
  - `Telegram/SourceFiles/dialogs/dialogs_inner_widget.h` / `dialogs_inner_widget.cpp` (commits `31d76624`, `53ed3321`, `2732282a`, `32187d8c`)
  - `Telegram/SourceFiles/boxes/choose_filter_box.h` / `choose_filter_box.cpp`
- **`ugram` existing managers**:
  - `appMessagesManager` (`toggleDialogMuted`, `toggleDialogUnread`, `editPeerFolders`, `deleteDialog`)
  - `filtersStorage` (`updateDialogFilter`, `getFilter`)
- **`ugram` target files (disjoint ownership)**:
  - New: `src/components/sidebarLeft/chatListSelection.js` (selection state controller + bulk action runner)
  - New: `src/components/sidebarLeft/ChatListSelectionBar.vue` (top selection action bar: count, mute/unmute, archive/unarchive, mark read/unread, add to folder, delete, cancel)
  - New: `src/components/sidebarLeft/chatListSelection.test.js`
  - Edit: `src/lib/appDialogsManager.js` (hook row selection state, context menu "Select", drag payload for selected peers)
  - Edit: `src/components/sidebarLeft/foldersSidebarContent/FolderItem.vue` (folder drop target to add dragged peer(s) into `filter.includePeerIds`)

### W1-B: Folder Icon & Emoticon Picker in Edit Folder
- **Layer requirement**: Layer 228 (no upgrade)
- **Gap**: `foldersSidebarContent/utils.js` maps server `filter.emoticon` to native icons or emoji, but `EditFolderTab.vue` / `editFolderModel.js` provides no UI to pick, change, or clear `filter.emoticon`.
- **`tdesktop` references**:
  - `Telegram/SourceFiles/boxes/filters/edit_filter_box.h` / `edit_filter_box.cpp`
  - `Telegram/SourceFiles/ui/filter_icons.h` / `filter_icons.cpp`
- **`ugram` existing managers**:
  - `filtersStorage` (`createDialogFilter`, `updateDialogFilter`)
- **`ugram` target files (disjoint ownership)**:
  - New: `src/components/vueTabs/FolderIconPicker.vue` (icon/emoticon grid matching `EMOTICON_TO_ICON` + custom emoji option)
  - Edit: `src/components/vueTabs/editFolderModel.js` (add `setEmoticon(emoticon)` + dirty-state tracking)
  - Edit: `src/components/vueTabs/EditFolderTab.vue` (embed icon trigger next to folder name input + popover picker)
  - Edit: `src/components/vueTabs/editFolderModel.test.js` (unit tests for emoticon selection, clearing, and save payload)

### W1-C: Chat, Forum/Topic & Full Data Export UI with Date Ranges (`tdesktop` 7.5.4)
- **Layer requirement**: Layer 228 (no upgrade)
- **Gap**: `src/lib/appManagers/appExportManager.js` already wraps `account.initTakeoutSession`, `account.finishTakeoutSession`, `messages.getSplitRanges`, `invokeWithTakeout`, and `getTakeoutHistory`, but has **zero UI callers** in `src/components/`.
- **`tdesktop` references**:
  - `Telegram/SourceFiles/export/export_controller.h` / `export_controller.cpp`
  - `Telegram/SourceFiles/export/export_api_wrap.h` / `export_api_wrap.cpp` (commits `8b4c4143`, `8e130fa4`, `ee5819bf`)
  - `Telegram/SourceFiles/export/view/export_view_settings.cpp` / `export_view_content.cpp`
- **`ugram` existing managers**:
  - `appExportManager` (`initTakeoutSession`, `finishTakeoutSession`, `getSplitRanges`, `getTakeoutHistory`, `getTakeoutSession`)
  - `appMessagesManager` (`getHistory`, `getForumTopics`)
- **`ugram` target files (disjoint ownership)**:
  - New: `src/components/popups/exportData/exportDataModel.js` (settings state: scope = single chat / forum topic / full account, date range `fromDate`/`toDate`, format = JSON / HTML, media toggles, progress & cancel)
  - New: `src/components/popups/exportData/exportDataRunner.js` (paginated takeout/history fetcher + JSON/HTML serializer + downloadable archive/file output)
  - New: `src/components/popups/exportData/ExportDataPopup.vue` & `src/components/popups/exportData/index.js`
  - New: `src/components/popups/exportData/exportDataModel.test.js`
  - Edit: `src/components/vueTabs/DataStorageTab.vue` (add "Export Telegram Data" entry)
  - Edit: `src/components/chat/topbar.js` & `src/components/forumTab/groupForumTab.js` (add "Export chat history" / "Export topic history" menu actions)

### W1-D: Custom Notification Sounds (Ringtones) & Per-Chat Sound Picker
- **Layer requirement**: Layer 228 (no upgrade)
- **Gap**: `src/lib/appManagers/appAccountManager.js` already implements `getSavedRingtones`, `saveRingtone`, and `uploadRingtone`, yet `NotificationsSettingsTab.vue` only exposes a single global sound toggle/volume slider and no ringtone management or selection.
- **`tdesktop` references**:
  - `Telegram/SourceFiles/boxes/ringtones_box.h` / `ringtones_box.cpp`
  - `Telegram/SourceFiles/settings/settings_notifications.cpp`
- **`ugram` existing managers**:
  - `appAccountManager` (`getSavedRingtones`, `saveRingtone`, `uploadRingtone`)
  - `appNotificationsManager` (`getNotifySettings`, `updateNotifySettings`)
- **`ugram` target files (disjoint ownership)**:
  - New: `src/components/vueTabs/ringtonesModel.js` (load saved ringtones, upload audio file validation <= 300KB / <= 5s, delete/unsave, select `notificationSoundRingtone` / `notificationSoundDefault` / `notificationSoundNone`, audio preview)
  - New: `src/components/vueTabs/NotificationRingtonesSection.vue`
  - New: `src/components/vueTabs/ringtonesModel.test.js`
  - Edit: `src/components/vueTabs/NotificationsSettingsTab.vue` & `src/components/vueTabs/notificationsSettingsModel.js` (wire global/scope ringtone picker)

### W1-E: Desktop Quick Switcher (`Ctrl+K`), Folder Hotkeys (`Ctrl+1..9`) & Shortcuts Legend (`?`)
- **Layer requirement**: Layer 228 (no upgrade)
- **Gap**: `KeyboardShortcutsTab.vue` is a static reference table; there is no desktop Quick Switcher modal (`Ctrl+K` outside text-selection link formatting, or `Ctrl+P`), no `Ctrl+1..9` instant folder switching, and no `?` keyboard shortcuts overlay.
- **`tdesktop` references**:
  - `Telegram/SourceFiles/core/shortcuts.h` / `shortcuts.cpp`
  - `Telegram/SourceFiles/dialogs/dialogs_widget.cpp` (commits `2904b8a5`, `a7257957`)
- **`ugram` existing managers**:
  - `appDialogsManager` / `dialogsStorage` (local dialog list + search), `filtersStorage` (folder order), `appImManager` (`setInnerPeer`)
- **`ugram` target files (disjoint ownership)**:
  - New: `src/components/popups/quickSwitcher/quickSwitcherModel.js` (fuzzy filter over recent/pinned dialogs, folders, saved messages, and settings actions; keyboard arrow/enter navigation)
  - New: `src/components/popups/quickSwitcher/QuickSwitcherPopup.vue` & `src/components/popups/quickSwitcher/index.js`
  - New: `src/components/popups/quickSwitcher/quickSwitcherModel.test.js`
  - New: `src/lib/desktopShortcuts.js` & `src/lib/desktopShortcuts.test.js` (global `Ctrl+K` Quick Switcher, `Ctrl+1..8` folder switch, `Ctrl+9` last folder, `Alt+Up/Down` chat navigation, `?` legend when not in an input)
  - Edit: `src/components/vueTabs/keyboardShortcutsModel.js` (document new desktop shortcuts)
  - Edit: `src/lib/appImManager.js` (register `desktopShortcuts` lifecycle once)

### W1-F: Downloads Manager Panel
- **Layer requirement**: Layer 228 (no upgrade)
- **Gap**: `src/lib/appDownloadManager.js` tracks active file transfers internally, but Ugram has no Downloads Manager UI to inspect active/completed downloads, cancel/retry, jump to source message, or clear history.
- **`tdesktop` references**:
  - `Telegram/SourceFiles/info/downloads/info_downloads_widget.h` / `info_downloads_widget.cpp`
  - `Telegram/SourceFiles/info/downloads/info_downloads_provider.h` / `info_downloads_provider.cpp`
- **`ugram` existing managers**:
  - `src/lib/appDownloadManager.js`
- **`ugram` target files (disjoint ownership)**:
  - New: `src/lib/downloadsRegistry.js` (reactive in-memory + persisted recent downloads store: id, fileName, size, loaded, status, peerId, mid, timestamp; cancel/retry/remove/clear)
  - New: `src/components/vueTabs/downloadsModel.js` & `src/components/vueTabs/downloadsModel.test.js`
  - New: `src/components/vueTabs/DownloadsTab.vue`
  - Edit: `src/lib/appDownloadManager.js` (emit start/progress/done/error/cancel events into `downloadsRegistry`)
  - Edit: `src/components/solidJsTabs/tabs.js` (register `AppDownloadsTab` and opener)

### W1-G: Power Saving Animated Profile Pictures Toggle (`7.5.4`) + Call Audio Volume Slider (`7.5.1`)
- **Layer requirement**: Layer 228 (no upgrade)
- **Gap**:
  1. `powerSavingModel.js` lacks a dedicated toggle to pause animated profile pictures in chats (`tdesktop` 7.5.4).
  2. Call audio settings (`src/components/call/callSettingsController.js`, `settingsPopup.js`, `SpeakersAndCameraTab.vue`) lack a live output volume slider (`tdesktop` 7.5.1).
- **`tdesktop` references**:
  - `Telegram/SourceFiles/settings/settings_power_saving.h` / `settings_power_saving.cpp`
  - `Telegram/SourceFiles/calls/calls_panel.cpp` / `Telegram/SourceFiles/calls/group/calls_group_menu.cpp`
- **`ugram` target files (disjoint ownership)**:
  - Edit: `src/components/sidebarLeft/tabs/powerSavingModel.js` & `src/components/sidebarLeft/tabs/powerSavingModel.test.js` (add `chat_animated_avatars` / `avatars` nested power-saving option)
  - Edit: `src/components/vueTabs/PowerSavingTab.vue` & `src/config/state.js` (default flag)
  - Edit: `src/components/call/callSettingsController.js`, `src/components/call/callSettingsController.test.js`, `src/components/call/settingsPopup.js`, `src/components/vueTabs/SpeakersAndCameraTab.vue` (add output volume slider wired to call audio element/gain node)

---

## 3. Wave 2 — MTProto Layer 228 → 237 Upgrade & Core New Protocol Features

Wave 2 upgrades Ugram's MTProto schema to match `tdesktop` **Layer 237** and wires the new lightweight-to-medium server features cleanly through domain managers (preserving 100% `pnpm api-registry:check` compliance).

### W2-A: MTProto Schema Upgrade (Layer 228 → Layer 237)
- **Layer requirement**: **Upgrade 228 → 237** (blocking prerequisite for W2-B, W2-C, W3-C, W3-D)
- **`tdesktop` references**:
  - `Telegram/SourceFiles/mtproto/scheme/api.tl` (Layer 237, 913 methods)
- **`ugram` target files**:
  - `src/scripts/in/schema.json`
  - Generated: `src/lib/mtproto/schema.js`, `src/layer.d.ts`
  - `scripts/api-registry-exclusions.json` (add justified exclusions for mobile-only `account.*SimBind*`, `auth.*FirebasePnv*`, and bot-server-only `messages.setBotWidgetQueryAnswer`, `messages.edit*WidgetData`, `bots.editProfileWidget*`, `bots.addUsername`, `bots.removeUsername`, `bots.setBotSettings`)
- **Verification**: `pnpm api-registry:check`, `pnpm test`, `pnpm build`.

### W2-B: News / Channels & "For You" Feed (`tdesktop` 7.5 – 7.5.2)
- **Layer requirement**: Layer 237 (17 methods)
- **Methods**:
  - `feed.getFeed`, `feed.readFeed`, `feed.getForYou`, `feed.getInterestCategories`, `feed.setInterestCategories`, `feed.likePost`, `feed.dislikePost`, `feed.getSponsoredMessages`, `feed.getSettings`, `feed.setSelectedTab`, `feed.setExpandedView`, `feed.setForYouSettings`, `feed.translatePosts`, `feed.getHiddenChannels`, `feed.setChannelHidden`, `channels.editChannelNews`, `messages.reportFeedEvents`
- **`tdesktop` references**:
  - `Telegram/SourceFiles/api/api_news_feed.{h,cpp}`, `api_news_settings.{h,cpp}`, `api_news_interests.{h,cpp}`, `api_news_hidden_channels.{h,cpp}`, `api_feed_events.{h,cpp}`
  - `Telegram/SourceFiles/dialogs/dialogs_news_section.{h,cpp}`, `dialogs_news_list.{h,cpp}`, `dialogs_news_sources.cpp`, `dialogs_news_translate.{h,cpp}`
- **`ugram` target files**:
  - New manager: `src/lib/appManagers/appFeedManager.js` (registered in `createManagers.js`)
  - New UI: `src/components/news/` (`NewsFeedView.vue`, `NewsSettingsPopup.vue`, `newsFeedModel.js`, tests)

### W2-C: Layer 229–237 Social, AI Compose, Themes, Welcome & Moderation Methods
- **Layer requirement**: Layer 237 (11 methods)
- **Methods & Manager Ownership**:
  - `contacts.exportNoPaidMessagesToken`, `contacts.importNoPaidMessagesToken` → `appPrivacyManager.js` (ref: `tdesktop/Telegram/SourceFiles/api/api_premium.cpp`)
  - `messages.setShareTheme`, `messages.getShareThemeBackdrops` → `appThemesManager.js` (ref: `api/api_share_themes.cpp`)
  - `aicompose.setChatStyle` → `aiTonesManager.js` (ref: `api/api_ai_compose_styles.cpp`)
  - `ephemeral.getWelcomeMessages`, `ephemeral.deleteWelcomeMessage`, `ephemeral.deleteAllWelcomeMessages` → `appMessagesManager.js` (ref: `data/components/welcome_messages.cpp`)
  - `messages.inviteUsersToBot` → `appBotsManager.js` (ref: `boxes/peers/invite_to_bot_box.cpp`)
  - `messages.reportNotSpam` → `appMessagesManager.js` (ref: `history/view/history_view_contact_status.cpp`)
  - `messages.getTranscriptionModels`, `messages.getVoipModels` → `appMessagesManager.js` / `appCallsManager.js` (ref: `speech/speech_catalog.cpp`, `calls/calls_instance.cpp`)

---

## 4. Wave 3 — Advanced & Heavy Desktop Parity Features

Wave 3 covers multi-window Electron architecture, full media authoring, sandboxed bot widgets, and the TON Wallet / Money subsystem.

### W3-A: Multi-Window / Separate Chat & News Popout Windows (Electron)
- **Layer requirement**: Layer 228 (News popout requires W2-B)
- **`tdesktop` references**:
  - `Telegram/SourceFiles/window/window_separate_id.{h,cpp}`
  - `Telegram/SourceFiles/window/window_controller.{h,cpp}`
- **`ugram` target files**:
  - `electron/windowShell.js`, `electron/main.js`, `electron/preload.js` (popout `BrowserWindow` sharing session partition + deep-link peer/news route)
  - `src/components/chat/topbar.js` & `src/lib/appDialogsManager.js` ("Open in New Window" menu action)

### W3-B: Full Story Authoring, Drafting & Story Music (`tdesktop` 7.4.5–7.4.7)
- **Layer requirement**: Layer 228 (`stories.sendStory`, `stories.editStory` already in Layer 228; `tdesktop` adds full desktop composer, local drafts, music attachment, upload cancellation)
- **`tdesktop` references**:
  - `Telegram/SourceFiles/stories/` & `Telegram/SourceFiles/media/stories/`
- **`ugram` target files**:
  - Expand `src/components/stories/StoryEditorPopup.vue`, `storyAuthoring.js`, `StoriesRail.vue` (media picker, music track attachment, draft persistence, upload progress + cancel)

### W3-C: Sandboxed HTML Bot Widgets & Bot HTML Profile Pages (`tdesktop` 7.4 / 7.5)
- **Layer requirement**: Layer 237 (depends on W2-A)
- **Methods**: `messages.getBotWidgetQueryAnswer`, `messages.getWidgetPublicData`, `bots.getProfileWidgetQueryAnswer`, `bots.getProfileWidgetPublicData`
- **`tdesktop` references**: `Telegram/SourceFiles/tgw/tgw_bridge.{h,cpp}`, `tgw_state.{h,cpp}`, `tgw_runtime.{h,cpp}`
- **`ugram` target files**:
  - Extend `src/lib/appManagers/appBotsManager.js`
  - New `src/components/bots/htmlWidget/` (process-isolated Electron webview / sandboxed iframe bridge)

### W3-D: TON Wallet ("Money" Section), Gram Staking & On-Chain Star Gifts (`tdesktop` 7.3.2 – 7.5.3)
- **Layer requirement**: Layer 237 (depends on W2-A; 45 methods)
- **Methods**: `wallet.*` (28), `toncenter.*` (2), `payments.getCurrencyRates`, `payments.getOnrampProviders`, `payments.getOnrampBaseCurrencies`, `payments.createOnrampSession`, `payments.withdrawStarGift`, `payments.depositStarGift`, `payments.displayStarGift`, `payments.deleteStarGift`, `payments.withdrawStarsRevenueToWallet`, `payments.buyStarGiftOnchain`, `payments.updateStarGiftOnchainPrice`, `payments.cancelStarGiftOnchainSale`, `payments.sendStarGiftOnchainOffer`, `payments.acceptStarGiftOnchainOffer`, `payments.declineStarGiftOnchainOffer`, `payments.cancelStarGiftOnchainOffer`
- **`tdesktop` references**:
  - `Telegram/SourceFiles/wallet/wallet_session.{h,cpp}`, `wallet_api.{h,cpp}`, `wallet_ton_connect.{h,cpp}`, `wallet_session_staking.{h,cpp}`, `wallet_collectibles.{h,cpp}`, `wallet_own_card.{h,cpp}`, `wallet_onramp.{h,cpp}`
  - `Telegram/SourceFiles/boxes/star_gift_onchain_*_box.cpp`
- **`ugram` target files**:
  - New manager: `src/lib/appManagers/appWalletManager.js` (plus extensions to `appGiftsManager.js` and `appPaymentsManager.js`)
  - New UI: `src/components/wallet/` (Money tab, staking, TON Connect, card stickers, on-chain gift offers/sales/crafting)

### W3-E: Voice Dictation (`tdesktop` 7.5) & 1-to-1 Screen Share App Audio
- **Layer requirement**: Layer 237 (`messages.getTranscriptionModels`) for Telegram speech models, or Web Speech / Electron audio capture for local dictation & app audio sharing
- **`tdesktop` references**: `Telegram/SourceFiles/speech/speech_catalog.cpp`, `Telegram/SourceFiles/calls/calls_panel.cpp`
- **`ugram` target files**: `src/components/chat/voiceRecording/`, `electron/main.js` (desktopCapturer loopback audio), `src/lib/calls/`

---

## 5. Ownership & Parallelism Matrix (Wave 1)

| Agent | Workstream | Owned New Files | Owned Modified Files | Dependencies |
| --- | --- | --- | --- | --- |
| **W1-A** | Multi-chat selection & drag-to-folder | `sidebarLeft/chatListSelection.js`, `ChatListSelectionBar.vue`, `chatListSelection.test.js` | `lib/appDialogsManager.js`, `foldersSidebarContent/FolderItem.vue` | None |
| **W1-B** | Folder icon/emoticon picker | `vueTabs/FolderIconPicker.vue` | `vueTabs/editFolderModel.js`, `EditFolderTab.vue`, `editFolderModel.test.js` | None |
| **W1-C** | Export chat/forum/full data UI | `popups/exportData/*` | `vueTabs/DataStorageTab.vue`, `chat/topbar.js`, `forumTab/groupForumTab.js` | None |
| **W1-D** | Custom notification ringtones UI | `vueTabs/ringtonesModel.js`, `NotificationRingtonesSection.vue`, `ringtonesModel.test.js` | `vueTabs/NotificationsSettingsTab.vue`, `notificationsSettingsModel.js` | None |
| **W1-E** | Quick Switcher (`Ctrl+K`) & folder hotkeys | `popups/quickSwitcher/*`, `lib/desktopShortcuts.js`, `desktopShortcuts.test.js` | `vueTabs/keyboardShortcutsModel.js`, `lib/appImManager.js` | None |
| **W1-F** | Downloads Manager panel | `lib/downloadsRegistry.js`, `vueTabs/downloadsModel.js`, `DownloadsTab.vue`, `downloadsModel.test.js` | `lib/appDownloadManager.js`, `solidJsTabs/tabs.js` | None |
| **W1-G** | Power saving avatars + call volume slider | — | `sidebarLeft/tabs/powerSavingModel.js`, `vueTabs/PowerSavingTab.vue`, `config/state.js`, `call/callSettingsController.js`, `call/settingsPopup.js`, `vueTabs/SpeakersAndCameraTab.vue` | None |

> Zero file overlap across W1-A through W1-G (note: only W1-C touches `DataStorageTab.vue`; W1-F registers `AppDownloadsTab` in `solidJsTabs/tabs.js` and exposes it from the main sidebar menu/settings overview or command palette, avoiding any conflict with W1-C).
