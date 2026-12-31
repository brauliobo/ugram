import SwipeHandler, { getEvent } from '@components/swipeHandler';
import { toastNew } from '@components/toast';
import { getOverlayRoot } from '@helpers/appWindow';
import { appSettings, setAppSettings } from '@stores/appSettings';
import { MIN_SIDEBAR_WIDTH, SIDEBAR_COLLAPSE_FACTOR, setUserPreferredLeft, setUserPreferredRight } from '@helpers/updateColumnWidths';
import {hostEvents, HOST_EVENTS} from '@/host';
/**
 * Attach a `.sidebar-resize-handle` to a column. The handle drives
 * `setUserPreferredLeft` or `setUserPreferredRight` (which own the CSS vars
 * and localStorage). When the user holds Shift during the drag, the OTHER
 * column is resized in lock-step with the dragged one.
 */
export default function installColumnResize(opts) {
    const { columnEl, side, isCollapsed, setCollapsed, onCollapsedChange, preventCollapse, onSwipeTick } = opts;
    const otherBodyClass = side === 'left' ? 'resizing-left-sidebar' : 'resizing-right-sidebar';
    const handle = document.createElement('div');
    handle.classList.add('sidebar-resize-handle', `sidebar-resize-handle-${side}`);
    columnEl.append(handle);
    new SwipeHandler({
        element: handle,
        setCursorTo: getOverlayRoot(),
        onStart: () => {
            handle.classList.add('is-active');
            document.body.classList.add(otherBodyClass);
            if (!appSettings.seenTooltips.sidebarResize) {
                setAppSettings('seenTooltips', 'sidebarResize', true);
                toastNew({ langPackKey: 'Sidebar.Resize.ShiftTip' });
            }
        },
        onSwipe: (_, __, _e) => {
            const e = getEvent(_e);
            const rect = columnEl.getBoundingClientRect();
            // The handle sits on the inner edge of its column; width is the
            // distance from the OUTER edge to the pointer.
            const rawWidth = side === 'left' ?
                Math.round(e.clientX - rect.left) :
                Math.round(rect.right - e.clientX);
            const isShift = e.shiftKey === true;
            if (side === 'left') {
                const wasCollapsed = !!(isCollapsed === null || isCollapsed === void 0 ? void 0 : isCollapsed());
                const collapsed = !(preventCollapse === null || preventCollapse === void 0 ? void 0 : preventCollapse()) && rawWidth < MIN_SIDEBAR_WIDTH * SIDEBAR_COLLAPSE_FACTOR;
                setUserPreferredLeft(collapsed ? 0 : rawWidth);
                setCollapsed === null || setCollapsed === void 0 ? void 0 : setCollapsed(collapsed);
                if (collapsed !== wasCollapsed)
                    onCollapsedChange === null || onCollapsedChange === void 0 ? void 0 : onCollapsedChange();
                if (isShift) {
                    // Mirror to the right column — clamped to its valid range, no
                    // collapse semantics. setUserPreferredRight handles the clamp.
                    setUserPreferredRight(collapsed ? MIN_SIDEBAR_WIDTH : rawWidth);
                }
            }
            else {
                setUserPreferredRight(rawWidth);
                if (isShift)
                    setUserPreferredLeft(rawWidth);
            }
            hostEvents.emit(HOST_EVENTS.RESIZING_LEFT_SIDEBAR);
            onSwipeTick === null || onSwipeTick === void 0 ? void 0 : onSwipeTick();
        },
        onReset: () => {
            handle.classList.remove('is-active');
            document.body.classList.remove(otherBodyClass);
        }
    });
}
