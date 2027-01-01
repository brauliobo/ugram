/**
 * Single source of truth for column widths. JS owns every width-related CSS
 * variable; SCSS only reads them.
 *
 *   --default-column-width        min(vw, DEFAULT_COLUMN_WIDTH) — the standard
 *                                  sidebar size; used as the fallback when
 *                                  no user preference is set.
 *   --left-column-visual-width    the rendered width of #column-left,
 *                                  computed from: viewport, user preference,
 *                                  open-tabs state.
 *   --left-column-width           the width #column-left occupies in layout
 *                                  flow (what neighbors — chat translateX —
 *                                  should respect). Differs from
 *                                  --left-column-visual-width while the
 *                                  sidebar is collapsed-with-tabs-open: the
 *                                  sidebar visually grows to default but
 *                                  layout still reserves only 80 (overlays
 *                                  the chat).
 *   --right-column-width          right column rendered width (user
 *                                  preference, clamped to MIN/MAX); full vw
 *                                  on handhelds.
 *   --middle-column-width         column-center's layout width (vw - 2 × outer
 *                                  padding).
 *   --middle-column-width-value   numeric copy used by SCSS calc().
 *   --chat-width                  the rendered chat-content max width —
 *                                  CHAT_WIDTH_MAX on docked desktop, the
 *                                  middle-column width when it's tighter
 *                                  (narrow desktop / handheld). Consumed by
 *                                  legacy consumers as a max-width.
 *   --message-lane-width          full row used to align incoming and outgoing
 *                                  messages against opposite edges.
 *   --message-*                   responsive bubble and attachment geometry,
 *                                  scaled from the message text-size setting.
 *   --detail-chrome-width         available conversation pane width for
 *                                  connected topbar, pinned surfaces, and
 *                                  composer chrome.
 *   --right-sidebar-fits          viewport threshold (px) at which the right
 *                                  column can dock at default size without
 *                                  overlapping a CHAT_WIDTH_MAX-wide chat.
 *                                  Exposed for any SCSS consumer that needs
 *                                  to react to the same threshold the JS
 *                                  layout decision uses; @media queries
 *                                  can't read it, but JS toggles
 *                                  `body.right-column-floats` from the same
 *                                  math, so style your rules against that
 *                                  class instead of a media query.
 *   --shell-*                     semantic shell geometry consumed by the
 *                                  grid, panes, search, and conversation
 *                                  chrome. These are independent from legacy
 *                                  chat-scroll calculations.
 *   --page-chats-padding          compatibility value for legacy consumers;
 *                                  shell placement does not depend on it.
 *
 * Toggles `body.right-column-floats` when the right column overlays the chat
 * (viewport too narrow to fit left + chat + right + paddings side-by-side).
 */
import mediaSizes from '@helpers/mediaSizes';
import {RESPONSIVE_BREAKPOINTS} from '@config/responsive';
import throttle from '@helpers/schedulers/throttle';
import { getAppWindow } from '@helpers/appWindow';
import userPreferences from '@lib/userPreferences';
import {SHELL_GEOMETRY, clampShellListWidth, getShellScreen} from '@/ugram/ux/shellGeometry';
import {calculateMessageGeometry, getMessageGeometryCssVariables} from '@/ugram/ux/messageGeometry';
import {INTERFACE_SCALE_CHANGE_EVENT} from '@helpers/interfaceAppearance';
import uiEvents, {UI_EVENTS} from '@/ui/uiEvents';
import host, {HOST_EVENTS} from '@/host';
// Default and resize range for the left & right columns.
export const DEFAULT_COLUMN_WIDTH = SHELL_GEOMETRY.listDefaultWidth;
export const MIN_SIDEBAR_WIDTH = SHELL_GEOMETRY.listMinWidth;
export const MAX_SIDEBAR_WIDTH = SHELL_GEOMETRY.listMaxWidth;
export const SIDEBAR_COLLAPSE_FACTOR = 0.65;
// Width of #column-left when collapsed. Matches --sidebar-collapsed-width in
// scss/partials/_leftSidebar.scss.
export const SIDEBAR_COLLAPSED_WIDTH = SHELL_GEOMETRY.collapsedListWidth;
// Folders sidebar geometry. Owned by JS — written to `--folders-sidebar-width`
// and `--folders-sidebar-offset` so SCSS only consumes the vars. Swift's
// desktop rail token is 72px; the offset adds the shared 8px gutter.
export const FOLDERS_SIDEBAR_WIDTH = SHELL_GEOMETRY.folderRailWidth;
const FOLDERS_SIDEBAR_GAP = SHELL_GEOMETRY.paneGap;
const FOLDERS_SIDEBAR_OFFSET = FOLDERS_SIDEBAR_WIDTH + FOLDERS_SIDEBAR_GAP;
// Outer page padding values, written into `--page-chats-padding` by JS in
// two scopes (see below). The sidebar value collapses to 0 on handheld so
// every primary pane fills the screen on handheld layouts.
const PAGE_CHATS_PADDING_ROOT_DESKTOP = SHELL_GEOMETRY.outerInset;
const PAGE_CHATS_PADDING_ROOT_HANDHELD = 0;
const PAGE_CHATS_PADDING_CHAT_DESKTOP = SHELL_GEOMETRY.outerInset;
const PAGE_CHATS_PADDING_CHAT_HANDHELD = 0;
// Used in right-column-fits math (desktop threshold).
const PAGE_CHATS_PADDING = SHELL_GEOMETRY.outerInset;
// Visual cap on chat-content max width — bubbles / pinned plates / topbar
// inner row don't grow past this even on huge viewports. Exposed via the
// `--chat-width` CSS variable (clamped to the actually-available middle
// column width on narrower viewports).
const CHAT_WIDTH_MAX = 696;
// Extra spacing used inside the right-sidebar-fit equation — historical
// `+ 64px` from $right-sidebar-fits, kept as-is so the threshold doesn't
// shift.
const RIGHT_SIDEBAR_FITS_EXTRA = 64;
export function calculateDetailChromeWidth(chatAvailableWidth, rightWidth, rightColumnDocked, isMobile, viewportWidth) {
    if (isMobile)
        return viewportWidth;
    return Math.max(0, chatAvailableWidth - (rightColumnDocked ? rightWidth + SHELL_GEOMETRY.paneGap : 0));
}
const STORAGE_KEY_LEFT = 'sidebar-left-width';
const STORAGE_KEY_RIGHT = 'sidebar-right-width';
const SIDEBAR_LAYOUT_NAMESPACE = 'sidebarLayout';
// User-preferred widths for the docked sidebars. Persisted via userPreferences
// with backward-compatible migration from legacy localStorage keys.
// `undefined` means "no preference, use DEFAULT_COLUMN_WIDTH". For the left
// column 0 also means "collapsed".
let userPreferredLeftWidth;
let userPreferredLeftCollapsed = false;
let userPreferredRightWidth;
// Transient state: when sidebar is collapsed but a tab is open (Settings
// etc.), it pops out to the full width while the tab remains visible. The
// transition is owned by CSS (transition on width when .is-collapsed),
// so JS only flips the steady-state flag.
let openTabsLeftSidebar = false;
// Whether the folders sidebar is actually visible (preference enabled AND
// viewport wide enough). Mirrors `body.has-folders-sidebar`; pushed in by
// stores/foldersSidebar.ts when the class is toggled.
let foldersSidebarShown = false;
(function loadUserPreferences() {
    const saved = userPreferences.getNamespace(SIDEBAR_LAYOUT_NAMESPACE, {fallback: null});
    let migrated = false;
    if(saved && typeof saved === 'object') {
        if(saved.leftCollapsed) {
            userPreferredLeftCollapsed = true;
        } else if(Number.isFinite(saved.leftWidth) && saved.leftWidth > 0) {
            userPreferredLeftWidth = clampShellListWidth(saved.leftWidth);
        }
        if(Number.isFinite(saved.rightWidth) && saved.rightWidth > 0) {
            userPreferredRightWidth = clampShellListWidth(saved.rightWidth);
        }
        return;
    }
    try {
        const rawLeft = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY_LEFT) : null;
        if(rawLeft != null) {
            const n = parseInt(rawLeft);
            if(!isNaN(n)) {
                migrated = true;
                if(n === 0)
                    userPreferredLeftCollapsed = true;
                else
                    userPreferredLeftWidth = clampShellListWidth(n);
            }
        }
        const rawRight = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY_RIGHT) : null;
        if(rawRight != null) {
            const n = parseInt(rawRight);
            if(!isNaN(n)) {
                migrated = true;
                userPreferredRightWidth = clampShellListWidth(n);
            }
        }
    } catch(_err) {}
    if(migrated) {
        userPreferences.setNamespace(SIDEBAR_LAYOUT_NAMESPACE, {
            leftCollapsed: userPreferredLeftCollapsed,
            leftWidth: userPreferredLeftWidth,
            rightWidth: userPreferredRightWidth
        }, {silent: true});
    }
})();
const persistLeftPreference = throttle(() => {
    userPreferences.patchNamespace(SIDEBAR_LAYOUT_NAMESPACE, {
        leftCollapsed: userPreferredLeftCollapsed,
        leftWidth: userPreferredLeftCollapsed ? 0 : userPreferredLeftWidth
    });
}, 200);
const persistRightPreference = throttle(() => {
    userPreferences.patchNamespace(SIDEBAR_LAYOUT_NAMESPACE, {
        rightWidth: userPreferredRightWidth
    });
}, 200);
/**
 * Called by the left resize handle while the user drags. `width <= 0`
 * records a collapsed preference; any other value is clamped to MIN/MAX
 * before storing.
 */
export function setUserPreferredLeft(width) {
    if (width <= 0) {
        userPreferredLeftCollapsed = true;
        userPreferredLeftWidth = undefined;
    }
    else {
        userPreferredLeftCollapsed = false;
        userPreferredLeftWidth = clampShellListWidth(width);
    }
    persistLeftPreference();
    updateColumnWidths();
}
/**
 * Called by the right resize handle while the user drags. The width is
 * clamped to MIN/MAX — the right column has no collapsed state.
 */
export function setUserPreferredRight(width) {
    userPreferredRightWidth = clampShellListWidth(width);
    persistRightPreference();
    updateColumnWidths();
}
export function isUserCollapsedLeft() {
    return userPreferredLeftCollapsed;
}
/**
 * Toggle the "open tabs" override. When the sidebar is collapsed and a tab
 * (settings, archive, etc.) opens, the rendered width should be
 * DEFAULT_COLUMN_WIDTH instead of SIDEBAR_COLLAPSED_WIDTH. The actual width
 * change is animated by CSS (transition on #column-left.is-collapsed width).
 */
export function setOpenTabsLeftSidebar(value) {
    if (openTabsLeftSidebar === value)
        return;
    openTabsLeftSidebar = value;
    updateColumnWidths();
}
/**
 * Mirror the folders sidebar visibility into the width math. Adds
 * FOLDERS_SIDEBAR_OFFSET to the docked-layout threshold so the right column
 * starts to float a bit sooner when the folders panel reserves space.
 */
export function setFoldersSidebarShown(value) {
    if (foldersSidebarShown === value)
        return;
    foldersSidebarShown = value;
    updateColumnWidths();
}
function computeVisualLeftWidth() {
    const vw = getAppWindow().innerWidth;
    const isMobile = getShellScreen(vw) === 'mobile';
    const isFloatingLeft = vw <= RESPONSIVE_BREAKPOINTS.floatingSidebarMax && !isMobile;
    const defaultColumnWidth = Math.min(vw, DEFAULT_COLUMN_WIDTH);
    // mobile — SCSS handhelds rule fills the parent grid cell regardless
    // (width: auto; max-width: none). The variable is still consistent.
    if (isMobile)
        return vw;
    // 601-925px — drawer over the chat, fixed at default.
    if (isFloatingLeft)
        return defaultColumnWidth;
    // Collapsed AND no tabs open → narrow strip. Tabs-open swaps this to the
    // full width; the CSS transition on .is-collapsed animates the change.
    if (userPreferredLeftCollapsed && !openTabsLeftSidebar)
        return SIDEBAR_COLLAPSED_WIDTH;
    // Steady state: user preference, or default if none.
    return userPreferredLeftWidth !== null && userPreferredLeftWidth !== void 0 ? userPreferredLeftWidth : defaultColumnWidth;
}
// Width the left column reserves in the layout flow. Equals the visual width
// in most states, but when the sidebar is collapsed and pops out for open
// tabs, it stays at the collapsed width — the expanded sidebar overlays the
// chat instead of pushing it.
function computeLayoutLeftWidth() {
    const vw = getAppWindow().innerWidth;
    const isMobile = getShellScreen(vw) === 'mobile';
    const isFloatingLeft = vw <= RESPONSIVE_BREAKPOINTS.floatingSidebarMax && !isMobile;
    const defaultColumnWidth = Math.min(vw, DEFAULT_COLUMN_WIDTH);
    if (isMobile)
        return vw;
    if (isFloatingLeft)
        return defaultColumnWidth;
    if (userPreferredLeftCollapsed)
        return SIDEBAR_COLLAPSED_WIDTH;
    return userPreferredLeftWidth !== null && userPreferredLeftWidth !== void 0 ? userPreferredLeftWidth : defaultColumnWidth;
}
function computeRightWidth() {
    const vw = getAppWindow().innerWidth;
    if (getShellScreen(vw) === 'mobile')
        return vw;
    return userPreferredRightWidth !== null && userPreferredRightWidth !== void 0 ? userPreferredRightWidth : Math.min(vw, DEFAULT_COLUMN_WIDTH);
}
export function shouldRightColumnFloat({
    availableWidth,
    foldersOffset = 0,
    isFloatingLeft = false,
    isMobile = false,
    layoutLeftWidth = DEFAULT_COLUMN_WIDTH,
    rightWidth = DEFAULT_COLUMN_WIDTH
}) {
    if(isMobile || isFloatingLeft) {
        return true;
    }
    const rightColumnFits = foldersOffset + layoutLeftWidth + rightWidth + SHELL_GEOMETRY.conversationMinWidth + PAGE_CHATS_PADDING * 4;
    return availableWidth < rightColumnFits;
}
const last = {
    visual: -1,
    layout: -1,
    right: -1,
    middle: -1,
    defaultColumn: -1,
    foldersWidth: -1,
    foldersOffset: -1,
    chatWidth: -1,
    messageGeometryKey: '',
    detailChromeWidth: -1,
    rightSidebarFits: -1,
    pageChatsPaddingRoot: -1,
    pageChatsPaddingChat: -1,
    floats: undefined,
    shellScreen: '',
    shellStaticKey: ''
};
let installed = false;
export default function updateColumnWidths() {
    const root = document.documentElement;
    const vw = getAppWindow().innerWidth;
    const screen = getShellScreen(vw);
    const isMobile = screen === 'mobile';
    // `html` carries the iOS safe-area inset as horizontal padding
    // (`min(16px, env(safe-area-inset-*))` per side — see base.scss). `vw`
    // counts the full viewport including that padding, but every column lays
    // out inside html's content box, which is narrower by up to 32px in
    // landscape (both insets). Use this content-box width (not `vw`) for the
    // horizontal space math below so the chat is sized for the box it actually
    // renders in — otherwise the symmetric gap JS centres the chat into is
    // computed against a wider viewport than exists and collapses against the
    // left bar on landscape iPhones (the inset is 0 on desktop, so this is a
    // no-op there). Read with the other reads at the top to avoid interleaving
    // a style read between the setProperty writes below (layout thrash).
    const rootStyle = getComputedStyle(root);
    const safeAreaPaddingX = (parseFloat(rootStyle.paddingLeft) || 0) + (parseFloat(rootStyle.paddingRight) || 0);
    const availableWidth = vw - safeAreaPaddingX;
    const defaultColumnWidth = Math.min(vw, DEFAULT_COLUMN_WIDTH);
    const visualLeftWidth = computeVisualLeftWidth();
    const layoutLeftWidth = computeLayoutLeftWidth();
    const rightWidth = computeRightWidth();
    // Whether the right column can dock side-by-side and shrink the chat pane
    // (like tdesktop) instead of floating over the chat. Dock whenever left +
    // right + minimum usable conversation width fit inside the viewport.
    const foldersOffset = foldersSidebarShown ? FOLDERS_SIDEBAR_OFFSET : 0;
    const isFloatingLeft = vw <= RESPONSIVE_BREAKPOINTS.floatingSidebarMax && !isMobile;
    const floats = shouldRightColumnFloat({
        availableWidth,
        foldersOffset,
        isFloatingLeft,
        isMobile,
        layoutLeftWidth,
        rightWidth
    });
    const middleWidth = isMobile ? vw : availableWidth - PAGE_CHATS_PADDING * 2;
    const chatAvailableWidth = (isMobile || isFloatingLeft) ?
        middleWidth :
        availableWidth - foldersOffset - layoutLeftWidth - PAGE_CHATS_PADDING * 3;
    const rightColumnShown = !floats && document.body.classList.contains('is-right-column-shown');
    const detailChromeWidth = calculateDetailChromeWidth(chatAvailableWidth, rightWidth, rightColumnShown, isMobile, vw);
    const chatWidth = isMobile ? vw : Math.min(detailChromeWidth, CHAT_WIDTH_MAX);
    const rawMessageTextSize = rootStyle.getPropertyValue('--messages-text-size').trim();
    const rootFontSize = parseFloat(rootStyle.fontSize) || 16;
    const parsedMessageTextSize = parseFloat(rawMessageTextSize);
    const messageTextSize = Number.isFinite(parsedMessageTextSize) && parsedMessageTextSize > 0 ?
        (rawMessageTextSize.endsWith('rem') ? parsedMessageTextSize * rootFontSize : parsedMessageTextSize) :
        16;
    const messageGeometry = calculateMessageGeometry({
        paneWidth: detailChromeWidth,
        safeAreaInline: isMobile ? safeAreaPaddingX : 0,
        screen,
        messageTextSize
    });
    const messageGeometryVariables = getMessageGeometryCssVariables(messageGeometry);
    // Viewport threshold at which the right column can dock at default size
    // without overlapping a CHAT_WIDTH_MAX chat. Exposed for any caller that
    // wants to read the same number JS uses for `body.right-column-floats`.
    const rightSidebarFits = DEFAULT_COLUMN_WIDTH * 2 + SHELL_GEOMETRY.conversationMinWidth + RIGHT_SIDEBAR_FITS_EXTRA;
    // Compatibility chrome mirrors the semantic shell inset. Handheld layouts
    // collapse both to zero for a true single-pane viewport.
    const pageChatsPaddingRoot = isMobile ? PAGE_CHATS_PADDING_ROOT_HANDHELD : PAGE_CHATS_PADDING_ROOT_DESKTOP;
    const pageChatsPaddingChat = isMobile ? PAGE_CHATS_PADDING_CHAT_HANDHELD : PAGE_CHATS_PADDING_CHAT_DESKTOP;
    if(last.shellScreen !== screen) {
        root.dataset.ugramShellScreen = screen;
        last.shellScreen = screen;
    }
    const shellStaticKey = `${isMobile ? 1 : 0}:${pageChatsPaddingRoot}:${visualLeftWidth}`;
    if(last.shellStaticKey !== shellStaticKey) {
        root.style.setProperty('--shell-outer-inset', pageChatsPaddingRoot + 'px');
        root.style.setProperty('--shell-pane-gap', (isMobile ? 0 : SHELL_GEOMETRY.paneGap) + 'px');
        root.style.setProperty('--shell-pane-radius', (isMobile ? 0 : SHELL_GEOMETRY.paneRadius) + 'px');
        root.style.setProperty('--shell-folder-rail-width', FOLDERS_SIDEBAR_WIDTH + 'px');
        root.style.setProperty('--shell-list-width', visualLeftWidth + 'px');
        root.style.setProperty('--shell-toolbar-height', SHELL_GEOMETRY.toolbarHeight + 'px');
        root.style.setProperty('--shell-search-height', (isMobile ? SHELL_GEOMETRY.touchSearchHeight : SHELL_GEOMETRY.searchHeight) + 'px');
        root.style.setProperty('--shell-bottom-bar-height', SHELL_GEOMETRY.bottomBarHeight + 'px');
        root.style.setProperty('--shell-composer-height', (isMobile ? SHELL_GEOMETRY.touchComposerHeight : SHELL_GEOMETRY.composerHeight) + 'px');
        root.style.setProperty('--shell-control-inset', SHELL_GEOMETRY.controlInset + 'px');
        root.style.setProperty('--shell-conversation-min-width', SHELL_GEOMETRY.conversationMinWidth + 'px');
        root.style.setProperty('--chat-chrome-inset', (isMobile ? 0 : SHELL_GEOMETRY.outerInset) + 'px');
        last.shellStaticKey = shellStaticKey;
    }
    if (last.defaultColumn !== defaultColumnWidth) {
        root.style.setProperty('--default-column-width', defaultColumnWidth + 'px');
        last.defaultColumn = defaultColumnWidth;
    }
    if (last.visual !== visualLeftWidth) {
        root.style.setProperty('--left-column-visual-width', visualLeftWidth + 'px');
        last.visual = visualLeftWidth;
    }
    if (last.layout !== layoutLeftWidth) {
        root.style.setProperty('--left-column-width', layoutLeftWidth + 'px');
        last.layout = layoutLeftWidth;
    }
    if (last.right !== rightWidth) {
        root.style.setProperty('--right-column-width', rightWidth + 'px');
        last.right = rightWidth;
    }
    if (last.middle !== middleWidth) {
        root.style.setProperty('--middle-column-width', middleWidth + 'px');
        root.style.setProperty('--middle-column-width-value', '' + middleWidth);
        last.middle = middleWidth;
    }
    if (last.foldersWidth !== FOLDERS_SIDEBAR_WIDTH) {
        root.style.setProperty('--folders-sidebar-width', FOLDERS_SIDEBAR_WIDTH + 'px');
        last.foldersWidth = FOLDERS_SIDEBAR_WIDTH;
    }
    if (last.foldersOffset !== foldersOffset) {
        root.style.setProperty('--folders-sidebar-offset', foldersOffset + 'px');
        last.foldersOffset = foldersOffset;
    }
    if (last.chatWidth !== chatWidth) {
        root.style.setProperty('--chat-width', chatWidth + 'px');
        last.chatWidth = chatWidth;
    }
    const messageGeometryKey = JSON.stringify(messageGeometryVariables);
    if (last.messageGeometryKey !== messageGeometryKey) {
        Object.entries(messageGeometryVariables).forEach(([name, value]) => root.style.setProperty(name, value));
        last.messageGeometryKey = messageGeometryKey;
    }
    if (last.detailChromeWidth !== detailChromeWidth) {
        root.style.setProperty('--detail-chrome-width', detailChromeWidth + 'px');
        last.detailChromeWidth = detailChromeWidth;
    }
    if (last.rightSidebarFits !== rightSidebarFits) {
        root.style.setProperty('--right-sidebar-fits', rightSidebarFits + 'px');
        last.rightSidebarFits = rightSidebarFits;
    }
    if (last.pageChatsPaddingRoot !== pageChatsPaddingRoot) {
        root.style.setProperty('--page-chats-padding', pageChatsPaddingRoot + 'px');
        last.pageChatsPaddingRoot = pageChatsPaddingRoot;
    }
    if (last.pageChatsPaddingChat !== pageChatsPaddingChat) {
        const center = document.getElementById('column-center');
        // Skip the cache update if #column-center isn't in the DOM yet (initial
        // module-import run before HTML parse reaches the chat container) so
        // the next call retries.
        if (center) {
            center.style.setProperty('--page-chats-padding', pageChatsPaddingChat + 'px');
            last.pageChatsPaddingChat = pageChatsPaddingChat;
        }
    }
    if (last.floats !== floats) {
        document.body.classList.toggle('right-column-floats', floats);
        last.floats = floats;
    }
}
export function installColumnWidthsUpdater() {
    if (installed)
        return;
    installed = true;
    mediaSizes.addEventListener('resize', updateColumnWidths);
    host.events.on(HOST_EVENTS.RESIZING_LEFT_SIDEBAR, updateColumnWidths);
    uiEvents.addEventListener(UI_EVENTS.RIGHT_SIDEBAR_TOGGLE, updateColumnWidths);
    if(typeof window !== 'undefined') {
        window.addEventListener(INTERFACE_SCALE_CHANGE_EVENT, updateColumnWidths);
    }
    updateColumnWidths();
}
// Initial paint — set CSS vars as early as the module is imported so the
// sidebars render at the correct width before installColumnWidthsUpdater()
// runs. Subsequent resizes are driven by the mediaSizes listener installed
// in installColumnWidthsUpdater().
updateColumnWidths();
