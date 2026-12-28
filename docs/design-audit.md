# Ugram Telegram Surfaces — Visual & UX Design Audit

Date: 2026-12-28
Scope: All Telegram surfaces in Ugram (`html.is-ugram-ux-swift` + `html.is-ugram-multimodal`), audited live in the running Electron app (`1473×1129` / `1692×1290`, dark theme + theme-variable compatibility for light theme).

## Audit Findings & Improvements

### 1. Top Multimodal Bar & Window Chrome (`src/ugram/scss/multimodal.scss`, `src/ugram/scss/ugram.scss`)
- **Issues found**:
  - Active service tab used the same `font-weight: 500` as inactive tabs with no subtle inner ring, reducing active-state clarity across themes.
  - Unread count pills lacked `font-variant-numeric: tabular-nums`.
  - The **Bridge** button used `border: 1px solid var(--border-color)` (`#0f0f0f` on `#212121`), making its outline nearly invisible in dark mode.
  - Window control hover lacked smooth transitions.
- **Improvements**:
  - Aligned bar background/divider tokens to `--ugram-shell-sidebar-background` / `--ugram-shell-divider` with balanced `10px` horizontal padding.
  - Refined tab height (`26px`), active tab weight (`600`), and subtle inset ring (`rgba(var(--primary-color-rgb), .22)`, orange-tinted for Reddit).
  - Added `tabular-nums` to `.ugram-multimodal-tab__badge` and `.ugram-multimodal-bridge-btn__badge`.
  - Gave `.ugram-multimodal-bridge-btn` a subtle translucent surface (`rgba(var(--primary-text-color-rgb), .05)`) and crisp hairline border (`rgba(var(--primary-text-color-rgb), .14)`) with hover/active states.
  - Added `120ms` color/background transitions to `.ugram-window-controls__control`.

### 2. Folder Rail (`#folders-sidebar` in `src/ugram/scss/ugram.scss`)
- **Issues found**:
  - **Badge halo surface mismatch**: `#folders-sidebar` inherited `--ugram-shell-pane-background` (`#181818`), while `.folders-sidebar__folder-item-badge` drew its cutout halo with `--folders-sidebar-surface` (`#212121`), creating a visible mismatched ring on every badge.
  - **Sharp edge-to-edge items**: Folder items rendered at full `72px` width with `border-radius: 0` inside a `16px`-rounded rail.
  - **Icon/badge collision & cramped multi-digit pills**: `32px` icons overlapped unread badges by `6px`, and `18px` badges with `0 2px` padding cramped 2-digit counts (`16`, `49`).
- **Improvements**:
  - Unified `#folders-sidebar` background and `--folders-sidebar-surface` to `var(--ugram-shell-sidebar-background)` so badge halos match seamlessly in both themes.
  - Styled folder items as inset rounded pills (`width: calc(100% - 10px)`, `margin: 2px 5px`, `border-radius: 12px`, `height: 58px`) with `6px` vertical rail padding.
  - Scaled folder icons to `26px` (`1.625rem`) with refined `10.5px` labels, and positioned unread badges cleanly at the upper-right corner (`top: 3px`, `inset-inline-end: 2px`, `padding: 0 5px`, `tabular-nums`, `border-radius: 999px`).
  - Rounded and inset the bottom `.folders-sidebar__menu-button` (`border-radius: 12px`, `height: 42px`).

### 3. Left Chat List (`#column-left` in `src/ugram/scss/ugram.scss`)
- **Issues found**:
  - **Invisible search pill**: `#column-left` used `#181818` (`--ugram-shell-pane-background`), identical to `.input-search-input` (`#181818`) with a transparent border — making the search field blend completely into the sidebar background.
  - **Asymmetric search header padding & oversized font**: `.main-search-sidebar-header` had `padding: 0 16px 0 10px` and a `17px` search input font inside a `36px` bar.
  - **Bottom bar button shape & hover suppression**: `.btn-icon` forced `border-radius: 50%` over `--ugram-shell-control-radius`, and `.ugram-sidebar-bottom-bar__button:last-child { background: transparent; }` suppressed hover feedback on the menu button.
- **Improvements**:
  - Unified `#column-left` onto `var(--ugram-shell-sidebar-background)` so it shares the elevated sidebar material with `#folders-sidebar` and `.ugram-sidebar-bottom-bar`, contrasting cleanly with `#column-center`.
  - Balanced `.main-search-sidebar-header` padding (`0 12px`), gave `.input-search-input` a crisp pill surface (`rgba(var(--primary-text-color-rgb), .06)`), subtle border, `14.5px` typography, and primary focus ring.
  - Refined `.chatlist-chat` corner radius to `12px` with `120ms` hover transitions and `12px` `tabular-nums` timestamps.
  - Polished `.ugram-sidebar-bottom-bar` buttons to `44×36px` rounded rectangles (`var(--ugram-shell-control-radius)` = `10px`) with consistent hover/selected highlights across all 5 buttons.

### 4. Center Chat Column (`#column-center` in `src/ugram/scss/ugram.scss`)
- **Issues found**:
  - Scroll-to-bottom corner button (`.bubbles-go-down`) inherited `line-height: 54px` inside a `48px` circle (shifting the icon off-center) and had no hairline border.
  - Floating `.topbar` and `.chat-input-wrapper` lacked a subtle inner hairline highlight and composer focus state.
- **Improvements**:
  - Harmonized `.topbar` and `.chat-input-wrapper` with cohesive elevation shadows + subtle inner hairline (`inset 0 0 0 1px rgba(var(--primary-text-color-rgb), .06)`), crisp `36px` topbar icon buttons, and a `:focus-within` primary accent ring on the composer.
  - Fixed `.bubbles-go-down` and `.bubbles-go-mention` icon centering (`line-height: 1`), added a subtle `1px solid var(--ugram-shell-divider)` border, and refined elevation shadow.
  - Refined `.bubbles-date-group .is-date .bubble-content` typography (`13px`, weight `500`).

### 5. Settings Split View (`html.is-ugram-ux-swift.is-ugram-settings-open`, `src/ugram/scss/ugram.scss`, `src/components/vueTabs/SettingsOverviewProfileHeader.vue`)
- **Issues found**:
  - **Empty dead void**: Opening Settings with no sub-tab selected left `400px..100%` (`977px+`) completely blank.
  - **Misaligned split headers**: `.settings-container .sidebar-header` was `50px` tall while right detail sub-tab `.sidebar-header` was `56px` tall.
  - **Over-stretched detail rows**: Settings sub-tab rows stretched `928px+` across wide windows.
  - **Double-inset overview cards**: Nested padding on `.settings-overview .sidebar-left-section-container` and `.sidebar-left-section` pushed rows `24px` inward on each side.
- **Improvements**:
  - Added a centered empty-detail placeholder (`#column-left > .sidebar-slider::before` at `z-index: 0`, hidden on handhelds) in the right detail pane (`left: var(--ugram-shell-settings-width)`) that is seamlessly covered whenever any sub-tab (`z-index: 1`) opens — zero navigation/test side effects.
  - Aligned both left and right Settings headers to `var(--ugram-shell-toolbar-height)` (`50px`) with a continuous bottom hairline divider.
  - Capped right detail pane section cards to a comfortable `42rem` (`672px`) readable max-width, centered with grouped card borders and surface hierarchy.
  - Removed redundant horizontal padding inside `.settings-overview .sidebar-left-section-container` / `.sidebar-left-section`, added hairline card borders (including `.settings-profile-card` in `SettingsOverviewProfileHeader.vue`), and refined `.settings-search-shell` with a focus ring.

### 6. Right Profile Sidebar (`#column-right`) & Context Menus / Popups (`src/ugram/scss/ugram.scss`)
- **Issues found**:
  - Floating `#column-right` had `header` height `56px` (vs `50px` topbar/left header) and lacked a floating elevation shadow when overlaid on `#column-center`.
  - Context menus and popups lacked consistent subtle border definition on dark surfaces.
- **Improvements**:
  - Unified `#column-right` onto `var(--ugram-shell-sidebar-background)`, aligned `#column-right .sidebar-header` to `var(--ugram-shell-toolbar-height)` (`50px`) with a bottom hairline, set `grid-area: auto` for clean vertical alignment, and added a soft macOS floating shadow (`-6px 0 24px rgba(0, 0, 0, .24)`).
  - Refined `.btn-menu`, `.btn-menu-items`, `.btn-menu-item`, and `.popup-container` with `12px` / pane-radius chrome, crisp subtle hairline borders, and clean shadows.

## Verification
- Live Electron geometry & computed styles verified across Chats, Folders, Multimodal Bar, Settings Split View (root + General Settings), and Right Profile Sidebar.
- Vitest regression & Vapor boundary suites + `oxlint` verified with 0 errors/warnings.
