import clamp from '@helpers/number/clamp';
import OverlayClickHandler from '@helpers/overlayClickHandler';
import {getOverlayRoot} from '@helpers/appWindow';
import classNames from '@helpers/string/classNames';
import {IconTsx} from '@components/iconTsx';
import SetTransition from '@components/singleTransition';
import {appendContent} from '@helpers/dom/appendContent';

const KEEP_TOOLTIP = true;
const tooltipOverlayClickHandler = new OverlayClickHandler(undefined, true);

export default function showTooltip(options = {}) {
  const {element, class: className, container = element.parentElement, vertical, textElement, subtitleElement, paddingX = 0, offsetY = 0, centerVertically, onClose, icon, auto, mountOn = getOverlayRoot(), relative, absolute, lighter, rightElement, useOverlay = mountOn === getOverlayRoot()} = options;
  const containerRect = !relative && container.getBoundingClientRect();
  const elementRect = !relative && element.getBoundingClientRect();
  const mountRect = absolute && mountOn.getBoundingClientRect();
  const tooltip = document.createElement('div');
  tooltip.className = classNames('tooltip', 'tooltip-' + vertical, icon && 'tooltip-with-icon', className, lighter && 'tooltip-lighter');
  const background = document.createElement('div');
  background.className = 'tooltip-part tooltip-background';
  const notch = document.createElement('span');
  notch.className = 'tooltip-part tooltip-notch';
  const text = document.createElement('div');
  text.className = 'tooltip-part tooltip-text';
  if(icon) text.append(IconTsx({icon, class: 'tooltip-icon'}));
  if(subtitleElement) {
    const main = document.createElement('div');
    appendContent(main, textElement);
    const subtitle = document.createElement('div');
    subtitle.className = 'tooltip-subtitle';
    appendContent(subtitle, subtitleElement);
    text.append(main, subtitle);
  } else appendContent(text, textElement);
  tooltip.append(background, notch, text);
  if(rightElement) {
    const right = document.createElement('div');
    right.className = 'tooltip-part tooltip-right';
    appendContent(right, rightElement);
    tooltip.append(right);
  }
  if(absolute) tooltip.style.position = 'absolute';
  mountOn.append(tooltip);
  if(!relative) {
    const rect = tooltip.getBoundingClientRect();
    const mountLeft = absolute ? mountRect.left : 0;
    const mountTop = absolute ? mountRect.top : 0;
    const minX = Math.min(containerRect.left + paddingX, containerRect.right);
    const maxX = Math.max(containerRect.left, containerRect.right - Math.min(containerRect.width, rect.width) - paddingX);
    const left = clamp(elementRect.left + (elementRect.width - rect.width) / 2, minX, maxX);
    tooltip.style.maxWidth = `${Math.min(containerRect.width - paddingX * 2, 320)}px`;
    tooltip.style.top = `${(vertical === 'top' ? (centerVertically ? elementRect.top + elementRect.height / 2 : elementRect.top) - rect.height - 12 + offsetY : elementRect.bottom + 12) - mountTop}px`;
    tooltip.style.left = `${left - mountLeft}px`;
    tooltip.style.setProperty('--notch-offset', `${elementRect.left + (elementRect.width - 19) / 2 - left}px`);
  }
  tooltip.classList.add('mounted');
  SetTransition({element: tooltip, className: 'is-visible', duration: 200, useRafs: 2, forwards: true});
  let closed = false;
  const close = () => {
    if(closed) return;
    closed = true;
    clearTimeout(timeout);
    if(useOverlay) tooltipOverlayClickHandler.close();
    SetTransition({element: tooltip, className: 'is-visible', duration: 200, forwards: false, onTransitionEnd: () => {
      onClose?.();
      tooltip.remove();
    }});
  };
  const timeout = KEEP_TOOLTIP && !auto ? 0 : window.setTimeout(close, 3000);
  if(useOverlay) {
    Promise.resolve().then(() => {
      tooltipOverlayClickHandler.open(mountOn);
      tooltipOverlayClickHandler.addEventListener('toggle', (open) => !open && close(), {once: true});
    });
  }
  return {close};
}
