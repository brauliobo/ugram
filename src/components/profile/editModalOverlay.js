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
import appNavigationController from '@components/appNavigationController';

let activeModalHandle;

export function mountOverlayEditModal({
  component,
  owner,
  createProps,
  route,
  sourceAvatarEl,
  targetAvatarSelector
}) {
  activeModalHandle?.close({immediate: true});

  const restoreFocus = document.activeElement;
  const previousRoute = route ? appNavigationController.getBaseChatRoute?.() : null;
  if(route) {
    appNavigationController.syncRoute?.(route);
  }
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
      if(route && previousRoute) {
        appNavigationController.syncRoute?.(previousRoute, {replace: true});
      }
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

    if(canRunAvatarHeroTransition()) {
      const targetAvatarEl = canHeroTransition && sourceAvatarEl?.isConnected ?
        host.querySelector(targetAvatarSelector) :
        null;
      const fromRect = targetAvatarEl?.getBoundingClientRect?.();
      const toRect = targetAvatarEl ? sourceAvatarEl.getBoundingClientRect() : null;
      const backdropEl = host.querySelector('.edit-modal-backdrop');
      const cardEl = host.querySelector('.edit-modal-card');
      const cardBounds = cardEl?.getBoundingClientRect?.();
      const canFlyBack = Boolean(
        targetAvatarEl &&
        hasMeasurableRect(fromRect) &&
        hasMeasurableRect(toRect) &&
        (!hasMeasurableRect(cardBounds) || isRectVisibleInBounds(fromRect, cardBounds))
      );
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

  if(canRunAvatarHeroTransition()) {
    const startOpenTransition = () => {
      openRaf = 0;
      if(closed || closing) {
        return;
      }
      if(host.style.visibility === 'hidden') {
        host.style.visibility = '';
      }
      const backdropEl = host.querySelector('.edit-modal-backdrop');
      const cardEl = host.querySelector('.edit-modal-card');
      if(canHeroTransition) {
        const targetAvatarEl = host.querySelector(targetAvatarSelector);
        const targetRect = targetAvatarEl?.getBoundingClientRect?.();
        if(hasMeasurableRect(targetRect)) {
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
        }
      }
      activeSurfaceAnim = animateModalSurface({
        backdropEl,
        cardEl,
        direction: 'open',
        duration: AVATAR_HERO_OPEN_DURATION_MS,
        easing: AVATAR_HERO_OPEN_EASING
      });
    };
    const immediateTarget = canHeroTransition ? host.querySelector(targetAvatarSelector) : host.querySelector('.edit-modal-card');
    if(!canHeroTransition || hasMeasurableRect(immediateTarget?.getBoundingClientRect?.())) {
      startOpenTransition();
    } else if(typeof requestAnimationFrame === 'function') {
      host.style.visibility = 'hidden';
      openRaf = requestAnimationFrame(startOpenTransition);
    }
  }

  activeModalHandle = {close};
  return activeModalHandle;
}
