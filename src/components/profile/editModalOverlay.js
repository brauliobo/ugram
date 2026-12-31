import {mountVueRegion, VueRegionMode} from '@/vue';
import {getOverlayRoot} from '@helpers/appWindow';
import {
  animateModalSurface,
  AVATAR_HERO_CLOSE_DURATION_MS,
  AVATAR_HERO_CLOSE_EASING,
  AVATAR_HERO_OPEN_DURATION_MS,
  AVATAR_HERO_OPEN_EASING,
  canRunAvatarHeroTransition,
  hasMeasurableRect,
  isRectVisibleInBounds,
  runAvatarHeroFlight
} from '@helpers/dom/avatarHeroTransition';
import {getMiddleware} from '@helpers/middleware';
import {registerOverlayNavigation} from '@helpers/overlayNavigation';

let activeModalHandle;

export function mountOverlayEditModal({
  component,
  owner,
  createProps,
  sourceAvatarEl,
  targetAvatarSelector
}) {
  activeModalHandle?.close({immediate: true});

  const restoreFocus = document.activeElement;
  const capturedSourceRect = sourceAvatarEl?.isConnected && canRunAvatarHeroTransition()
    ? sourceAvatarEl.getBoundingClientRect()
    : null;
  const canHeroTransition = Boolean(
    sourceAvatarEl &&
    targetAvatarSelector &&
    hasMeasurableRect(capturedSourceRect)
  );

  const host = document.createElement('div');
  host.dataset.vueMountOwner = owner;
  (getOverlayRoot() || document.body).append(host);

  const middlewareHelper = getMiddleware();
  let closing = false;
  let closed = false;
  let releaseNavigation;
  let mountHandle;
  let activeFlight;
  let activeSurfaceAnim;
  let openRaf = 0;

  const cancelActiveAnimations = () => {
    if(openRaf) {
      cancelAnimationFrame(openRaf);
      openRaf = 0;
    }
    activeFlight?.cancel();
    activeFlight = undefined;
    activeSurfaceAnim?.cancel();
    activeSurfaceAnim = undefined;
  };

  const finalizeClose = () => {
    if(closed) {
      return;
    }
    closed = true;
    cancelActiveAnimations();
    if(activeModalHandle?.close === close) {
      activeModalHandle = undefined;
    }
    releaseNavigation?.();
    releaseNavigation = undefined;
    mountHandle?.unmount();
    mountHandle = undefined;
    middlewareHelper.destroy();
    host.remove();
    if(restoreFocus?.isConnected && typeof restoreFocus.focus === 'function') {
      restoreFocus.focus();
    }
  };

  const close = ({immediate = false} = {}) => {
    if(closed) {
      return;
    }
    if(immediate) {
      finalizeClose();
      return;
    }
    if(closing) {
      return;
    }
    closing = true;
    releaseNavigation?.();
    releaseNavigation = undefined;
    cancelActiveAnimations();

    if(canHeroTransition && sourceAvatarEl?.isConnected && canRunAvatarHeroTransition()) {
      const targetAvatarEl = host.querySelector(targetAvatarSelector);
      const fromRect = targetAvatarEl?.getBoundingClientRect?.();
      const toRect = sourceAvatarEl.getBoundingClientRect();
      const backdropEl = host.querySelector('.edit-modal-backdrop');
      const cardEl = host.querySelector('.edit-modal-card');
      const cardBounds = cardEl?.getBoundingClientRect?.();
      const canFlyBack = hasMeasurableRect(fromRect) &&
        hasMeasurableRect(toRect) &&
        (!hasMeasurableRect(cardBounds) || isRectVisibleInBounds(fromRect, cardBounds));
      if(canFlyBack || backdropEl || cardEl) {
        if(backdropEl) {
          backdropEl.style.pointerEvents = 'none';
        }
        if(canFlyBack) {
          activeFlight = runAvatarHeroFlight({
            fromEl: targetAvatarEl,
            toEl: sourceAvatarEl,
            fromRect,
            toRect,
            visualEl: targetAvatarEl,
            duration: AVATAR_HERO_CLOSE_DURATION_MS,
            easing: AVATAR_HERO_CLOSE_EASING,
            hideFrom: true,
            hideTo: true
          });
        }
        activeSurfaceAnim = animateModalSurface({
          backdropEl,
          cardEl,
          direction: 'close',
          duration: AVATAR_HERO_CLOSE_DURATION_MS,
          easing: AVATAR_HERO_CLOSE_EASING
        });
        if(activeFlight || activeSurfaceAnim) {
          void Promise.all([
            activeFlight?.finished,
            activeSurfaceAnim?.finished
          ]).finally(finalizeClose);
          return;
        }
      }
    }

    finalizeClose();
  };

  releaseNavigation = registerOverlayNavigation({
    type: 'popup',
    onClose: () => close()
  });

  mountHandle = mountVueRegion({
    component,
    mode: VueRegionMode.PURE_VAPOR,
    target: host,
    props: createProps({
      close,
      middleware: middlewareHelper.get()
    })
  });

  if(canHeroTransition) {
    const startOpenTransition = () => {
      openRaf = 0;
      if(closed || closing) {
        return;
      }
      const targetAvatarEl = host.querySelector(targetAvatarSelector);
      const backdropEl = host.querySelector('.edit-modal-backdrop');
      const cardEl = host.querySelector('.edit-modal-card');
      const targetRect = targetAvatarEl?.getBoundingClientRect?.();
      if(!hasMeasurableRect(targetRect)) {
        return;
      }
      activeFlight = runAvatarHeroFlight({
        fromEl: sourceAvatarEl,
        toEl: targetAvatarEl,
        fromRect: capturedSourceRect,
        toRect: targetRect,
        visualEl: sourceAvatarEl,
        duration: AVATAR_HERO_OPEN_DURATION_MS,
        easing: AVATAR_HERO_OPEN_EASING,
        hideFrom: true,
        hideTo: true
      });
      activeSurfaceAnim = animateModalSurface({
        backdropEl,
        cardEl,
        direction: 'open',
        duration: AVATAR_HERO_OPEN_DURATION_MS,
        easing: AVATAR_HERO_OPEN_EASING
      });
    };
    // Measure and start synchronously if laid out, otherwise on the very next frame.
    const immediateTarget = host.querySelector(targetAvatarSelector);
    if(hasMeasurableRect(immediateTarget?.getBoundingClientRect?.())) {
      startOpenTransition();
    } else if(typeof requestAnimationFrame === 'function') {
      openRaf = requestAnimationFrame(startOpenTransition);
    }
  }

  activeModalHandle = {close};
  return activeModalHandle;
}
