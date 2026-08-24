import clamp from '@helpers/number/clamp';
import OverlayClickHandler from '@helpers/overlayClickHandler';
import { getOverlayRoot } from '@helpers/appWindow';
import classNames from '@helpers/string/classNames';
import { createRoot, createSignal, onMount } from 'solid-js';
import { Portal } from 'solid-js/web';
import { IconTsx } from '@components/iconTsx';
import SetTransition from '@components/singleTransition';
const KEEP_TOOLTIP = true;
const tooltipOverlayClickHandler = new OverlayClickHandler(undefined, true);
export default function showTooltip({ element, class: className, container = element.parentElement, vertical, textElement, subtitleElement, paddingX = 0, offsetY = 0, centerVertically, onClose, icon, auto, 
// Mount into the active window's body so a tooltip shown while the client is popped out renders in
// the Document PiP window. Falls back to the main body when not popped out — same as before.
mountOn = getOverlayRoot(), relative, absolute, lighter, rightElement, useOverlay = mountOn === getOverlayRoot() }) {
    const containerRect = !relative && container.getBoundingClientRect();
    const elementRect = !relative && element.getBoundingClientRect();
    const mountRect = absolute && mountOn.getBoundingClientRect();
    let close;
    createRoot((dispose) => {
        const [getRect, setRect] = createSignal();
        const getStyle = () => {
            const css = {
                'max-width': Math.min(containerRect.width - paddingX * 2, 320) + 'px'
            };
            // when anchored inside `mountOn`, switch to absolute so the tooltip travels with the scroll
            if (absolute)
                css.position = 'absolute';
            const rect = getRect();
            if (!rect) {
                return css;
            }
            // everything below is computed in viewport space, then shifted into `mountOn`'s frame for absolute mode
            const mountLeft = absolute ? mountRect.left : 0;
            const mountTop = absolute ? mountRect.top : 0;
            const minX = Math.min(containerRect.left + paddingX, containerRect.right);
            const maxX = Math.max(containerRect.left, containerRect.right - Math.min(containerRect.width, rect.width) - paddingX);
            const centerX = elementRect.left + (elementRect.width - rect.width) / 2;
            const left = clamp(centerX, minX, maxX);
            const verticalOffset = 12;
            if (vertical === 'top')
                css.top = (centerVertically ? elementRect.top + elementRect.height / 2 : elementRect.top) - rect.height - verticalOffset + offsetY - mountTop + 'px';
            else
                css.top = elementRect.bottom + verticalOffset - mountTop + 'px';
            css.left = left - mountLeft + 'px';
            const notchCenterX = elementRect.left + (elementRect.width - 19) / 2;
            css['--notch-offset'] = notchCenterX - left + 'px';
            return css;
        };
        let div;
        const tooltip = (<div ref={div} class={classNames('tooltip', 'tooltip-' + vertical, icon && 'tooltip-with-icon', className, lighter && 'tooltip-lighter')} style={!relative && getStyle()}>
        <div class="tooltip-part tooltip-background"></div>
        <span class="tooltip-part tooltip-notch"></span>
        <div class="tooltip-part tooltip-text">
          {icon && <IconTsx icon={icon} class="tooltip-icon"/>}
          {subtitleElement ? (<>
              <div>{textElement}</div>
              <div class="tooltip-subtitle">{subtitleElement}</div>
            </>) : textElement}
        </div>
        {rightElement && <div class="tooltip-part tooltip-right">{rightElement}</div>}
      </div>);
        <Portal mount={mountOn}>
      {tooltip}
    </Portal>;
        onMount(() => {
            !relative && setRect(div.getBoundingClientRect());
            div.classList.add('mounted');
            SetTransition({
                element: div,
                className: 'is-visible',
                duration: 200,
                useRafs: 2,
                forwards: true
            });
        });
        let closed = false;
        const onToggle = (open) => {
            if (open) {
                return;
            }
            closed = true;
            clearTimeout(timeout);
            SetTransition({
                element: div,
                className: 'is-visible',
                duration: 200,
                forwards: false,
                onTransitionEnd: () => {
                    onClose === null || onClose === void 0 ? void 0 : onClose();
                    dispose();
                }
            });
        };
        close = () => {
            if (closed) {
                return;
            }
            if (useOverlay)
                tooltipOverlayClickHandler.close();
            else
                onToggle(false);
        };
        const timeout = KEEP_TOOLTIP && !auto ? 0 : window.setTimeout(close, 3000);
        useOverlay && Promise.resolve().then(() => {
            tooltipOverlayClickHandler.open(mountOn);
            tooltipOverlayClickHandler.addEventListener('toggle', onToggle, { once: true });
        });
    });
    return { close };
}
