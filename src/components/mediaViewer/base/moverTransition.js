import {pauseMedia} from '@helpers/dom/safePlay';
import deferredPromise from '@helpers/cancellablePromise';
import findUpClassName from '@helpers/dom/findUpClassName';
import getVisibleRect from '@helpers/dom/getVisibleRect';
import generatePathData from '@helpers/generatePathData';
import {doubleRaf, fastRaf} from '@helpers/schedulers';
import windowSize from '@helpers/windowSize';
import createVideo from '@helpers/dom/createVideo';
import liteMode from '@helpers/liteMode';
import {findUpAvatar} from '@components/avatarNew';
import boxBlurCanvasRGB from '@vendor/fastBlur';
import getMediaViewerClipPath from '@components/mediaViewer/clipPath';
import getMediaViewerSnapshotSize from '@components/mediaViewer/snapshotSize';
import shouldSnapshotImage from '@components/mediaViewer/shouldSnapshotImage';
import cloneDOMRect from '@helpers/dom/cloneDOMRect';
import {
  MEDIA_VIEWER_CLASSNAME,
  MOVE_TRANSITION_TIME,
  NO_MEDIA_VIEWER_CLIP_PATH,
  OPEN_TRANSITION_TIME,
  USE_MEDIA_VIEWER_CLIP_PATH,
  ZOOM_INITIAL_VALUE
} from '@components/mediaViewer/base/constants';

export function waitForMoverTransition(viewer, mover, duration, propertyName) {
  viewer.cancelMoverTransition(mover);
  if(!duration) {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    let settled = false;
    let timeout = 0;
    let running = false;
    const finish = (completed) => {
      if(settled) {
        return;
      }
      settled = true;
      clearTimeout(timeout);
      mover.removeEventListener('transitionrun', onTransitionRun);
      mover.removeEventListener('transitionend', onTransitionEnd);
      mover.removeEventListener('transitioncancel', onTransitionCancel);
      if(viewer.moverTransitionCancels.get(mover) === cancel) {
        viewer.moverTransitionCancels.delete(mover);
      }
      resolve(completed);
    };
    const cancel = () => finish(false);
    const isMoverProperty = (event) => event.target === mover && event.propertyName === propertyName;
    const onTransitionRun = (event) => {
      if(isMoverProperty(event)) running = true;
    };
    const onTransitionEnd = (event) => {
      if(isMoverProperty(event)) finish(true);
    };
    const onTransitionCancel = (event) => {
      if(running && isMoverProperty(event)) finish(false);
    };
    viewer.moverTransitionCancels.set(mover, cancel);
    mover.addEventListener('transitionrun', onTransitionRun);
    mover.addEventListener('transitionend', onTransitionEnd);
    mover.addEventListener('transitioncancel', onTransitionCancel);
    timeout = window.setTimeout(() => finish(true), duration + 100);
  });
}

export function setFullAspect(aspecter, containerRect, rect) {
  const proportion = containerRect.width / containerRect.height;
  let {width, height} = rect;
  if(proportion > 0) {
    width = height * proportion;
  } else {
    height = width * proportion;
  }
  aspecter.style.cssText = `width: ${width}px; height: ${height}px; transform: scale3d(${containerRect.width / width}, ${containerRect.height / height}, 1);`;
}

export function sizeTailPath(path, rect, scaleX, delay, upscale, isOut, borderRadius) {
  const start = Date.now();
  const {width, height} = rect;
  delay = delay / 2;
  const br = borderRadius.split(' ').map((v) => parseInt(v));
  const step = () => {
    const diff = Date.now() - start;
    let progress = delay ? diff / delay : 1;
    if(progress > 1) progress = 1;
    if(upscale) progress = 1 - progress;
    const _br = br.map((v) => v * progress);
    const d = isOut ?
      generatePathData(0, 0, width - (9 / scaleX * progress), height, ..._br) :
      generatePathData(9 / scaleX * progress, 0, width, height, ..._br);
    path.setAttributeNS(null, 'd', d);
    if(diff < delay) {
      fastRaf(step);
    }
  };
  step();
}

export function removeCenterFromMover(viewer, mover) {
  if(mover.classList.contains('center')) {
    const rect = viewer.content.media.getBoundingClientRect();
    mover.style.transition = 'none';
    mover.style.transform = `translate3d(${rect.left}px,${rect.top}px,0)`;
    mover.classList.remove('center');
    viewer.clearCenterStyles(mover);
    void mover.offsetLeft;
    mover.style.transition = '';
  }
}

export function moveTheMover(viewer, mover, toLeft = true) {
  const windowW = windowSize.width;
  viewer.removeCenterFromMover(mover);
  mover.classList.add('moving');
  const rect = mover.getBoundingClientRect();
  const newTransform = mover.style.transform.replace(/translate3d\((.+?),/, (match, p1) => {
    const x = toLeft ? -rect.width : windowW;
    return match.replace(p1, x + 'px');
  });
  const delay = liteMode.isAvailable('animations') ? MOVE_TRANSITION_TIME : 0;
  const transitionPromise = viewer.waitForMoverTransition(mover, delay, 'transform');
  mover.style.transform = newTransform;
  void transitionPromise.then(() => {
    mover.middlewareHelper.destroy();
    (mover.parentElement || mover).remove();
  });
}

export function setNewMover(viewer) {
  const wrapper = document.createElement('div');
  wrapper.classList.add(MEDIA_VIEWER_CLASSNAME + '-mover-wrapper');
  const newMover = document.createElement('div');
  newMover.classList.add('media-viewer-mover');
  newMover.style.cssText = 'visibility: hidden; width: 1px; height: 1px;';
  newMover.middlewareHelper = viewer.middlewareHelper.get().create();
  wrapper.appendChild(newMover);
  if(viewer.content.mover) {
    const oldWrapper = viewer.content.mover.parentElement;
    oldWrapper.parentElement.appendChild(wrapper);
  } else {
    viewer.moversContainer.appendChild(wrapper);
  }
  return viewer.content.mover = newMover;
}

export async function setMoverToTarget(viewer, target, closing = false, fromRight = 0) {
  viewer.dispatchEvent('setMoverBefore');
  const sourceTarget = target;
  const mover = viewer.content.mover;
  if(!closing) {
    mover.replaceChildren();
  }
  const zoomValue = viewer.isZooming && closing ? viewer.transform.scale : ZOOM_INITIAL_VALUE;
  const zoomedClose = closing && zoomValue !== 1;
  const closeRotation = closing ? viewer.rotation : 0;
  const rotatedClose = closeRotation !== 0;
  let closeRotationPivotX = 0;
  let closeRotationPivotY = 0;

  if(zoomedClose || rotatedClose) {
    const zoom = viewer.transform.scale;
    const panX = viewer.transform.x;
    const panY = viewer.transform.y;
    const baseRect = (zoomedClose && viewer.initialContentRect) || viewer.content.media.getBoundingClientRect();
    const visualX = zoom * baseRect.left + panX;
    const visualY = zoom * baseRect.top + panY;
    let startTransform = `translate3d(${visualX}px, ${visualY}px, 0) scale3d(${zoom}, ${zoom}, 1)`;
    if(rotatedClose) {
      closeRotationPivotX = baseRect.width / 2;
      closeRotationPivotY = baseRect.height / 2;
      const fit = viewer.getRotationFitScale(closeRotation);
      startTransform += ` translate(${closeRotationPivotX}px, ${closeRotationPivotY}px) rotate(${closeRotation}deg) scale(${fit.toFixed(5)}) translate(${-closeRotationPivotX}px, ${-closeRotationPivotY}px)`;
    }
    viewer.moversContainer.classList.add('no-transition');
    mover.style.transition = 'none';
    mover.style.transform = startTransform;
    mover.classList.remove('center');
    viewer.clearCenterStyles(mover);
    if(!zoomedClose) {
      mover.style.width = `${baseRect.width}px`;
      mover.style.height = `${baseRect.height}px`;
    }
    viewer.moversContainer.style.transform = '';
    void mover.offsetLeft;
    mover.style.transition = '';
    viewer.moversContainer.classList.remove('no-transition');
  } else {
    viewer.removeCenterFromMover(mover);
    if(closing) {
      const mediaRect = viewer.content.media.getBoundingClientRect();
      mover.style.width = `${mediaRect.width}px`;
      mover.style.height = `${mediaRect.height}px`;
    }
  }
  if(closing) {
    void mover.offsetLeft;
    await doubleRaf();
  }

  const wasActive = fromRight !== 0;
  const delay = liteMode.isAvailable('animations') ? (wasActive ? MOVE_TRANSITION_TIME : OPEN_TRANSITION_TIME) : 0;

  let realParent;
  let rect;
  if(target) {
    if(findUpAvatar(target) || target.classList.contains('grid-item')) {
      realParent = target;
      rect = target.getBoundingClientRect();
    } else if(target instanceof SVGImageElement || target.parentElement instanceof SVGForeignObjectElement) {
      realParent = findUpClassName(target, 'attachment');
      rect = realParent.getBoundingClientRect();
    } else if(target.classList.contains('profile-avatars-avatar')) {
      realParent = findUpClassName(target, 'profile-avatars-container');
      rect = cloneDOMRect(realParent.getBoundingClientRect());
      if(closing && target.getBoundingClientRect().left !== rect.left) {
        target = realParent = rect = undefined;
      }
    }
  }
  if(!target) {
    target = viewer.content.media;
  }
  if(!rect) {
    realParent = target.parentElement;
    rect = target.getBoundingClientRect();
  }

  let needOpacity = false;
  let viewportClipPath;
  let overflowElement;
  if(target === viewer.content.media) {
    needOpacity = true;
  } else if(!target.classList.contains('profile-avatars-avatar')) {
    overflowElement = findUpClassName(realParent, 'scrollable');
    let overflowRect;
    const chatContainer = overflowElement && findUpClassName(realParent, 'chat');
    const bubblesViewport = chatContainer?.querySelector(':scope > .bubbles-viewport');
    if(bubblesViewport) {
      const baseRect = overflowElement.getBoundingClientRect();
      const viewportRect = bubblesViewport.getBoundingClientRect();
      overflowRect = {
        top: Math.max(baseRect.top, viewportRect.top),
        right: Math.min(baseRect.right, viewportRect.right),
        bottom: Math.min(baseRect.bottom, viewportRect.bottom),
        left: Math.max(baseRect.left, viewportRect.left)
      };
    }
    const visibleRect = overflowElement && getVisibleRect(realParent, overflowElement, true, rect, overflowRect);
    if(closing && overflowElement && (!visibleRect || visibleRect.overflow.vertical === 2 || visibleRect.overflow.horizontal === 2)) {
      target = viewer.content.media;
      realParent = target.parentElement;
      rect = target.getBoundingClientRect();
      needOpacity = true;
    } else if(overflowElement && !visibleRect) {
      needOpacity = true;
    } else if(visibleRect && (visibleRect.overflow.vertical || visibleRect.overflow.horizontal)) {
      viewportClipPath = getMediaViewerClipPath({
        visibleRect,
        viewportWidth: windowSize.width,
        viewportHeight: windowSize.height
      });
    }
  }

  const containerRect = viewer.content.media.getBoundingClientRect();
  let transform = '';
  const left = wasActive ? (fromRight === 1 ? windowSize.width : -containerRect.width) : rect.left;
  const top = wasActive ? containerRect.top : rect.top;
  transform += `translate3d(${left}px,${top}px,0) `;

  let aspecter;
  if(target instanceof HTMLImageElement || target instanceof HTMLVideoElement || target.tagName === 'DIV') {
    if(mover.firstElementChild && mover.firstElementChild.classList.contains('media-viewer-aspecter')) {
      aspecter = mover.firstElementChild;
      const player = aspecter.querySelector('.ckin__player');
      if(player && !needOpacity) {
        const video = player.querySelector('video');
        if(video) {
          pauseMedia(video);
          player.replaceWith(video);
        }
      }
      if(!aspecter.style.cssText) {
        mover.classList.remove('active');
        viewer.setFullAspect(aspecter, containerRect, rect);
        void mover.offsetLeft;
        mover.classList.add('active');
      }
    } else {
      aspecter = document.createElement('div');
      aspecter.classList.add('media-viewer-aspecter');
      mover.prepend(aspecter);
    }
    aspecter.style.cssText = `width: ${rect.width}px; height: ${rect.height}px; transform: scale3d(${containerRect.width / rect.width}, ${containerRect.height / rect.height}, 1);`;
  }

  mover.style.width = containerRect.width + 'px';
  mover.style.height = containerRect.height + 'px';
  const scaleX = rect.width / containerRect.width;
  const scaleY = rect.height / containerRect.height;
  if(!wasActive) {
    transform += `scale3d(${scaleX},${scaleY},1) `;
  }

  const effectiveCornerRadii = viewer.computeEffectiveCornerRadii(realParent, rect, overflowElement);
  const xRadii = effectiveCornerRadii.map((r) => r / scaleX);
  const yRadii = effectiveCornerRadii.map((r) => r / scaleY);
  const borderRadius = `${xRadii.map((v) => v + 'px').join(' ')} / ${yRadii.map((v) => v + 'px').join(' ')}`;

  if(!closing && sourceTarget) {
    viewer.hideFloatings(sourceTarget);
  }
  if(rotatedClose) {
    const upright = Math.round(closeRotation / 360) * 360;
    transform += `translate(${closeRotationPivotX}px, ${closeRotationPivotY}px) rotate(${upright}deg) scale(1) translate(${-closeRotationPivotX}px, ${-closeRotationPivotY}px)`;
  }

  const useClipPath = USE_MEDIA_VIEWER_CLIP_PATH && !!viewportClipPath && !wasActive;
  if(!wasActive) {
    mover.style.borderRadius = borderRadius;
    if(aspecter) {
      aspecter.style.borderRadius = borderRadius;
    }
  }
  needOpacity && (mover.style.opacity = '0');

  const wrapper = mover.parentElement;
  if(useClipPath) {
    if(closing && !wrapper.style.clipPath) {
      wrapper.style.transition = 'none';
      wrapper.style.clipPath = NO_MEDIA_VIEWER_CLIP_PATH;
      void wrapper.offsetLeft;
      wrapper.style.transition = '';
    } else if(!closing) {
      wrapper.style.transition = 'none';
    }
    wrapper.style.clipPath = viewportClipPath;
  } else {
    wrapper.style.clipPath = '';
  }
  mover.style.clipPath = '';

  const transitionProperty = needOpacity ? 'opacity' : 'transform';
  const closeTransitionPromise = closing ? viewer.waitForMoverTransition(mover, delay, transitionProperty) : undefined;
  mover.style.transform = transform;

  let path;
  const isOut = target.classList.contains('is-out');
  const deferred = viewer.setMoverAnimationPromise = deferredPromise();
  const ret = {onAnimationEnd: deferred};
  deferred.finally(() => {
    viewer.dispatchEvent('setMoverAfter');
    if(viewer.setMoverAnimationPromise === deferred) {
      viewer.setMoverAnimationPromise = null;
    }
  });

  if(!closing) {
    let mediaElement;
    const selector = 'video, img, .canvas-thumbnail';
    const queryFrom = target.matches(selector) ? target.parentElement : target;
    const elements = Array.from(queryFrom.querySelectorAll(selector));
    if(elements.length) {
      const snapshotSource = elements.pop();
      target = snapshotSource;
      if(viewer.live ||
        !(snapshotSource instanceof HTMLImageElement) ||
        shouldSnapshotImage(snapshotSource)) {
        const sourceWidth = snapshotSource instanceof HTMLImageElement ? snapshotSource.naturalWidth :
          snapshotSource instanceof HTMLVideoElement ? snapshotSource.videoWidth : snapshotSource.width;
        const sourceHeight = snapshotSource instanceof HTMLImageElement ? snapshotSource.naturalHeight :
          snapshotSource instanceof HTMLVideoElement ? snapshotSource.videoHeight : snapshotSource.height;
        const snapshotSize = getMediaViewerSnapshotSize({
          width: rect.width,
          height: rect.height,
          sourceWidth,
          sourceHeight,
          devicePixelRatio: viewer.live ? 1 : window.devicePixelRatio
        });
        const canvas = document.createElement('canvas');
        canvas.width = snapshotSize.width;
        canvas.height = snapshotSize.height;
        canvas.className = 'canvas-thumbnail thumbnail media-photo';
        const context = canvas.getContext('2d');
        if(context) {
          try {
            context.drawImage(snapshotSource, 0, 0, canvas.width, canvas.height);
            if(viewer.live) {
              boxBlurCanvasRGB(context, 0, 0, canvas.width, canvas.height, 8, 2);
            }
            target = canvas;
          } catch{
            // Keep the rendered source as fallback
          }
        }
      }
    }

    if(target instanceof HTMLImageElement) {
      mediaElement = new Image();
      mediaElement.src = target.currentSrc || target.src;
    } else if(target instanceof HTMLVideoElement) {
      mediaElement = createVideo({middleware: mover.middlewareHelper.get()});
      mediaElement.src = target.src;
    } else if(target.tagName === 'DIV' || findUpAvatar(target)) {
      const images = Array.from(target.querySelectorAll('img'));
      const image = images.pop();
      if(image) {
        mediaElement = new Image();
        mediaElement.src = image.currentSrc || image.src;
        mover.append(mediaElement);
      } else {
        const el = target.querySelector('.avatar[data-color]');
        if(el) {
          const el2 = el.cloneNode(true);
          el2.textContent = '';
          aspecter.append(el2);
        }
      }
    } else if(target instanceof SVGSVGElement) {
      const clipId = target.dataset.clipId;
      const newClipId = clipId + '-mv';
      const {width, height} = containerRect;
      const newSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      newSvg.setAttributeNS(null, 'width', '' + width);
      newSvg.setAttributeNS(null, 'height', '' + height);
      newSvg.setAttributeNS(null, 'viewBox', `0 0 ${width} ${height}`);
      newSvg.setAttributeNS(null, 'preserveAspectRatio', 'xMidYMid meet');
      newSvg.insertAdjacentHTML('beforeend', target.firstElementChild.outerHTML.replace(clipId, newClipId));
      newSvg.insertAdjacentHTML('beforeend', target.lastElementChild.outerHTML.replace(clipId, newClipId));
      const defs = newSvg.firstElementChild;
      const use = defs.firstElementChild.firstElementChild;
      if(use instanceof SVGUseElement) {
        let svgTransform = use.getAttributeNS(null, 'transform');
        svgTransform = svgTransform.replace(/translate\((.+?), (.+?)\) scale\((.+?), (.+?)\)/, (match, x, y, sX, sY) => {
          x = +x;
          x = x !== 2 ? width - (2 / scaleX) : 2 / scaleX;
          y = height;
          return `translate(${x}, ${y}) scale(${+sX / scaleX}, ${+sY / scaleY})`;
        });
        use.setAttributeNS(null, 'transform', svgTransform);
        path = defs.firstElementChild.lastElementChild;
        const br = borderRadius.split(' ').map((v) => parseInt(v));
        const d = isOut ?
          generatePathData(0, 0, width - 9 / scaleX, height, ...br) :
          generatePathData(9 / scaleX, 0, width - 9 / scaleX, height, ...br);
        path.setAttributeNS(null, 'd', d);
      }
      const foreignObject = newSvg.lastElementChild;
      foreignObject.setAttributeNS(null, 'width', '' + containerRect.width);
      foreignObject.setAttributeNS(null, 'height', '' + containerRect.height);
      mover.prepend(newSvg);
    } else if(target instanceof HTMLCanvasElement) {
      mediaElement = target;
    }

    if(aspecter) {
      aspecter.style.borderRadius = borderRadius;
      if(mediaElement) {
        aspecter.append(mediaElement);
      }
    }
    mediaElement = mover.querySelector('video, img');
    if(mediaElement instanceof HTMLImageElement) {
      mediaElement.classList.add('thumbnail');
      if(!aspecter) {
        mediaElement.style.width = containerRect.width + 'px';
        mediaElement.style.height = containerRect.height + 'px';
      }
    }
    mover.style.visibility = '';
    void mover.offsetLeft;
    fastRaf(() => {
      wrapper.style.transition = '';
      mover.classList.add(wasActive ? 'moving' : 'active');
    });
  } else {
    if(target instanceof SVGSVGElement) {
      path = mover.querySelector('path');
      if(path) {
        viewer.sizeTailPath(path, containerRect, scaleX, delay, false, isOut, borderRadius);
      }
    }
    viewer.toggleWholeActive(false);
    void closeTransitionPromise.then((completed) => {
      if(!completed) {
        deferred.resolve();
        return;
      }
      mover.replaceChildren();
      mover.classList.remove('moving', 'active', 'hiding');
      mover.style.cssText = 'visibility: hidden; width: 1px; height: 1px;';
      wrapper.style.transition = 'none';
      wrapper.style.clipPath = '';
      viewer.revealHiddenFloatings();
      deferred.resolve();
    });
    mover.classList.remove('opening');
    return ret;
  }

  mover.classList.add('opening');
  await doubleRaf();
  const openTransitionPromise = viewer.waitForMoverTransition(mover, delay, transitionProperty);
  mover.style.transform = `translate3d(${containerRect.left}px,${containerRect.top}px,0) scale3d(1,1,1)`;
  needOpacity && (mover.style.opacity = '');
  if(useClipPath) {
    wrapper.style.clipPath = NO_MEDIA_VIEWER_CLIP_PATH;
  }
  if(aspecter) {
    viewer.setFullAspect(aspecter, containerRect, rect);
  }
  mover.style.borderRadius = '';
  if(aspecter) {
    aspecter.style.borderRadius = '';
  }
  void openTransitionPromise.then((completed) => {
    if(!completed) {
      wrapper.style.transition = 'none';
      wrapper.style.clipPath = '';
      deferred.resolve();
      return;
    }
    mover.classList.remove('moving', 'opening');
    if(aspecter) {
      mover.classList.remove('active');
      aspecter.style.cssText = '';
      void mover.offsetLeft;
    }
    mover.classList.add('center');
    mover.style.transition = 'none';
    viewer.applyCenterStyles(mover);
    void mover.offsetLeft;
    mover.style.transition = '';
    mover.classList.add('active');
    wrapper.style.clipPath = '';
    deferred.resolve();
  });
  if(path) {
    viewer.sizeTailPath(path, containerRect, scaleX, delay, true, isOut, borderRadius);
  }
  return ret;
}
