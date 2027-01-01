import mediaSizes from '@helpers/mediaSizes';
import calcImageInBox from '@helpers/calcImageInBox';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import {logger} from '@lib/logger';
import rootScope from '@lib/rootScope';
import animationIntersector from '@components/animationIntersector';
import ButtonIcon from '@components/buttonIcon';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import ProgressivePreloader from '@components/preloader';
import {formatFullSentTime} from '@helpers/date';
import appNavigationController from '@components/appNavigationController';
import findUpClassName from '@helpers/dom/findUpClassName';
import renderImageFromUrl from '@helpers/dom/renderImageFromUrl';
import {getAppWindow} from '@helpers/appWindow';
import cancelEvent from '@helpers/dom/cancelEvent';
import replaceContent from '@helpers/dom/replaceContent';
import windowSize from '@helpers/windowSize';
import EventListenerBase from '@helpers/eventListenerBase';
import {attachClickEvent, hasMouseMovedSinceDown} from '@helpers/dom/clickEvent';
import wrapEmojiText from '@richTextProcessor/wrapEmojiText';
import LazyLoadQueueBase from '@helpers/lazyLoadQueueBase';
import overlayCounter from '@helpers/overlayCounter';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {avatarNew} from '@components/avatarNew';
import {getMiddleware} from '@helpers/middleware';
import Icon from '@components/icon';
import {MediaSize} from '@helpers/mediaSize';
import {i18n} from '@lib/langPack';
import overlayAvatarVideoOnMover from '@components/mediaViewer/avatarVideo';
import backend from '@backend';
import contextMenuController from '@helpers/contextMenuController';
import {
  computeEffectiveCornerRadii,
  FLOATING_CONTEXTS,
  MEDIA_VIEWER_CLASSNAME,
  normalizeRotation,
  OPEN_TRANSITION_TIME,
  RESERVE_BOTTOM_DESKTOP,
  RESERVE_BOTTOM_MOBILE,
  RESERVE_TOP_DESKTOP,
  RESERVE_TOP_MOBILE,
  ZOOM_INITIAL_VALUE,
  ZOOM_STEP
} from '@components/mediaViewer/base/constants';
import {
  buildMediaViewerContextMenuButtons,
  buildMoversTransform,
  calculateOffsetBoundaries,
  canCopyCurrentImage,
  copyCurrentImage,
  flipMedia,
  flipMediaHorizontal,
  flipMediaVertical,
  getDisplayRect,
  getMediaCenter,
  getRotationFitScale,
  getZoomBoundaries,
  initZoomControls,
  onSwipeFirst,
  onSwipeReset,
  onZoom,
  resetFlip,
  rotateMedia,
  setupMediaViewerContextMenu,
  setupSwipeHandler,
  setZoomValue,
  showCurrentMediaInFolder,
  toggleZoom
} from '@components/mediaViewer/base/zoomAndRotate';
import {
  moveTheMover,
  removeCenterFromMover,
  setFullAspect,
  setMoverToTarget,
  setNewMover,
  sizeTailPath,
  waitForMoverTransition
} from '@components/mediaViewer/base/moverTransition';
import {
  loadQualityLevelsDownloadOptions,
  openMediaBase
} from '@components/mediaViewer/base/openMedia';
import {NULL_PEER_ID} from '@backend/constants';

export {MEDIA_VIEWER_CLASSNAME};

class AppMediaViewerBase extends EventListenerBase {
  get hasQualityOptions() {
    return this.downloadQualityMenuOptions.length > 0;
  }

  get target() {
    return this.listLoader.current;
  }

  set target(value) {
    this.listLoader.current = value;
  }

  constructor(listLoader, topButtons, extraHeightPadding = 0) {
    super(false);
    this.listLoader = listLoader;
    this.extraHeightPadding = extraHeightPadding;
    this.author = {};
    this.content = {};
    this.buttons = {};
    this.tempId = 0;
    this.preloader = null;
    this.preloaderStreamable = null;
    this.isFirstOpen = true;
    this.moverTransitionCancels = new WeakMap();
    this.streamEnded = false;
    this.downloadQualityMenuOptions = [];
    this.zoomElements = {};
    this.transform = {x: 0, y: 0, scale: ZOOM_INITIAL_VALUE};
    this.rotation = 0;
    this.flipX = false;
    this.flipY = false;
    this.lastTransform = this.transform;
    this.lastZoomCenter = this.transform;
    this.lastDragOffset = this.transform;
    this.lastDragDelta = this.transform;
    this.videoTimestamps = [];
    this.hiddenFloatings = new Set();

    this.onSwipeFirst = (e) => onSwipeFirst(this, e);
    this.onSwipeReset = (e) => onSwipeReset(this, e);
    this.onZoom = (params) => onZoom(this, params);
    this.calculateOffsetBoundaries = (transform, offsetTop = 0) => calculateOffsetBoundaries(this, transform, offsetTop);
    this.setZoomValue = (value = this.transform.scale) => setZoomValue(this, value);

    this.onClick = (e) => {
      const target = e.target;
      if(findUpClassName(target, 'popup')) {
        return;
      }
      if(this.ignoreNextClick) {
        this.ignoreNextClick = undefined;
        return;
      }
      if(this.setMoverAnimationPromise || target.tagName === 'A') {
        return;
      }
      if(!findUpClassName(target, 'admin-popup-container')) {
        cancelEvent(e);
      }
      if(mediaSizes.isMobile &&
        !this.videoPlayer &&
        !findUpClassName(target, 'media-viewer-topbar') &&
        !findUpClassName(target, 'media-viewer-caption') &&
        !findUpClassName(target, 'btn-menu')) {
        this.wholeDiv.classList.toggle('chrome-hidden');
        return;
      }
      if(IS_TOUCH_SUPPORTED) {
        if(this.highlightSwitchersTimeout) {
          clearTimeout(this.highlightSwitchersTimeout);
        } else {
          this.wholeDiv.classList.add('highlight-switchers');
        }
        this.highlightSwitchersTimeout = window.setTimeout(() => {
          this.wholeDiv.classList.remove('highlight-switchers');
          this.highlightSwitchersTimeout = 0;
        }, 3e3);
        return;
      }
      if(hasMouseMovedSinceDown(e)) {
        return;
      }
      const isZooming = this.isZooming && false;
      const classNames = [
        'admin-popup-container',
        'btn-menu',
        'ckin__player',
        'media-viewer-buttons',
        'media-viewer-author',
        'media-viewer-caption',
        'zoom-container',
        'media-viewer-topbar'
      ];
      if(isZooming) {
        classNames.push('media-viewer-movers');
      }
      const hasClickedSomething = classNames.some((s) => !!findUpClassName(target, s));
      if(!hasClickedSomething && this.live && !mediaSizes.isMobile && document.pictureInPictureEnabled) {
        this.videoPlayer.requestPictureInPicture();
        return;
      }
      if(!hasClickedSomething || (!isZooming && (target.tagName === 'IMG' || target.tagName === 'image'))) {
        this.close();
      }
    };

    this.onKeyDown = (e) => {
      if(overlayCounter.overlaysActive > 1) {
        return;
      }
      const key = e.key;
      let good = true;
      if(key === 'ArrowRight') {
        !this.isZooming && this.buttons.next.click();
      } else if(key === 'ArrowLeft') {
        !this.isZooming && this.buttons.prev.click();
      } else if(key === '-' || key === '=') {
        if(this.ctrlKeyDown) {
          this.addZoomStep(key === '=');
        }
      } else {
        good = false;
      }
      if(e.ctrlKey || e.metaKey) {
        this.ctrlKeyDown = true;
      }
      if(good) {
        cancelEvent(e);
      }
    };

    this.onKeyUp = (e) => {
      if(overlayCounter.overlaysActive > 1) {
        return;
      }
      if(!(e.ctrlKey || e.metaKey)) {
        this.ctrlKeyDown = false;
        if(this.isZooming) {
          this.setZoomValue();
        }
      }
    };

    this.applyLayoutVariables = () => {
      this.applyLayoutPadding();
      const mover = this.content.mover;
      if(mover && mover.classList.contains('center')) {
        this.refitMediaToViewport();
        this.applyCenterStyles(mover);
      }
    };

    this.middlewareHelper = getMiddleware();
    this.log = logger('AMV');
    this.preloader = new ProgressivePreloader();
    this.preloaderStreamable = new ProgressivePreloader({
      cancelable: false,
      streamable: true
    });
    this.preloader.construct();
    this.preloaderStreamable.construct();
    this.lazyLoadQueue = new LazyLoadQueueBase();

    this.wholeDiv = document.createElement('div');
    this.wholeDiv.classList.add(MEDIA_VIEWER_CLASSNAME + '-whole');
    this.overlaysDiv = document.createElement('div');
    this.overlaysDiv.classList.add('overlays');
    this.overlayActive = false;
    const mainDiv = document.createElement('div');
    mainDiv.classList.add(MEDIA_VIEWER_CLASSNAME);

    const topbar = this.topbar = document.createElement('div');
    topbar.classList.add(MEDIA_VIEWER_CLASSNAME + '-topbar', MEDIA_VIEWER_CLASSNAME + '-appear');
    const topbarLeft = document.createElement('div');
    topbarLeft.classList.add(MEDIA_VIEWER_CLASSNAME + '-topbar-left');
    this.buttons['mobile-close'] = ButtonIcon('close', {onlyMobile: true});

    this.author.container = document.createElement('div');
    this.author.container.classList.add(MEDIA_VIEWER_CLASSNAME + '-author', 'no-select');
    const authorRight = document.createElement('div');
    authorRight.classList.add(MEDIA_VIEWER_CLASSNAME + '-author-right');
    this.author.nameEl = document.createElement('div');
    this.author.nameEl.classList.add(MEDIA_VIEWER_CLASSNAME + '-name');
    this.author.date = document.createElement('div');
    this.author.date.classList.add(MEDIA_VIEWER_CLASSNAME + '-date');
    authorRight.append(this.author.nameEl, this.author.date);
    this.author.container.append(authorRight);

    const buttonsDiv = document.createElement('div');
    buttonsDiv.classList.add(MEDIA_VIEWER_CLASSNAME + '-buttons');
    topButtons.concat(['download', 'rotate', 'zoomin', 'close']).forEach((name) => {
      const icon = name === 'rotate' ? 'rotate_left' : name;
      const button = ButtonIcon(icon, {noRipple: true});
      this.buttons[name] = button;
      buttonsDiv.append(button);
    });

    initZoomControls(this);

    this.content.main = document.createElement('div');
    this.content.main.classList.add(MEDIA_VIEWER_CLASSNAME + '-content');
    this.content.container = document.createElement('div');
    this.content.container.classList.add(MEDIA_VIEWER_CLASSNAME + '-container');
    this.content.media = document.createElement('div');
    this.content.media.classList.add(MEDIA_VIEWER_CLASSNAME + '-media');
    this.content.container.append(this.content.media);
    this.content.main.append(this.content.container);
    mainDiv.append(this.content.main);
    this.overlaysDiv.append(mainDiv);

    topbarLeft.append(this.buttons['mobile-close'], this.author.container);
    topbar.append(topbarLeft, buttonsDiv);

    this.buttons.prev = document.createElement('div');
    this.buttons.prev.className = `${MEDIA_VIEWER_CLASSNAME}-switcher ${MEDIA_VIEWER_CLASSNAME}-switcher-left`;
    this.buttons.prev.append(Icon('previous', `${MEDIA_VIEWER_CLASSNAME}-sibling-button`, `${MEDIA_VIEWER_CLASSNAME}-prev-button`));
    this.buttons.next = document.createElement('div');
    this.buttons.next.className = `${MEDIA_VIEWER_CLASSNAME}-switcher ${MEDIA_VIEWER_CLASSNAME}-switcher-right`;
    this.buttons.next.append(Icon('next', `${MEDIA_VIEWER_CLASSNAME}-sibling-button`, `${MEDIA_VIEWER_CLASSNAME}-next-button`));

    this.moversContainer = document.createElement('div');
    this.moversContainer.classList.add(MEDIA_VIEWER_CLASSNAME + '-movers');
    this.moversContainer.append(this.buttons.prev, this.buttons.next);
    this.wholeDiv.append(this.overlaysDiv, this.topbar, this.moversContainer);

    this.listLoader.onLoadedMore = () => {
      this.buttons.prev.classList.toggle('hide', !this.listLoader.previous.length);
      this.buttons.next.classList.toggle('hide', !this.listLoader.next.length);
    };
    this.setNewMover();
  }

  setListeners() {
    attachClickEvent(this.buttons.download, (e) => {
      if(this.hasQualityOptions) {
        return;
      }
      this.onDownloadClick(e);
    });
    this.buttons.download.classList.add('quality-download-options-button-menu');
    ButtonMenuToggle({
      container: this.buttons.download,
      buttons: this.downloadQualityMenuOptions,
      direction: 'bottom-left'
    });
    [this.buttons.close, this.buttons['mobile-close'], this.preloaderStreamable.preloader].forEach((el) => {
      attachClickEvent(el, this.close.bind(this));
    });
    [[-1, this.buttons.prev], [1, this.buttons.next]].forEach(([moveLength, button]) => {
      button.addEventListener('click', (e) => {
        cancelEvent(e);
        if(this.setMoverPromise) {
          return;
        }
        this.listLoader.go(moveLength);
      });
    });
    attachClickEvent(this.buttons.zoomin, () => {
      if(this.isZooming) {
        this.resetZoom();
      } else {
        this.addZoomStep(true);
      }
    });
    attachClickEvent(this.buttons.rotate, () => this.rotateMedia());
    this.wholeDiv.addEventListener('click', this.onClick);
    this.listLoader.onJump = (item, older) => {
      if(older) {
        this.onNextClick(item);
      } else {
        this.onPrevClick(item);
      }
    };
    setupSwipeHandler(this);
    this.setupContextMenu();
  }

  changeZoomByPosition(x, y, scale) {
    const {scaleOffsetX, scaleOffsetY} = this.calculateScaleOffset({x, y, scale});
    const transform = this.calculateOffsetBoundaries({x: scaleOffsetX, y: scaleOffsetY, scale})[0];
    this.setTransform(transform);
  }

  setTransform(transform) {
    this.transform = transform;
    this.changeZoom(transform.scale);
  }

  calculateScaleOffset({x, y, scale}) {
    return {
      scaleOffsetX: x - scale * x,
      scaleOffsetY: y - scale * y
    };
  }

  toggleZoom(enable) {
    toggleZoom(this, enable);
  }

  addZoomStep(add) {
    this.addZoom(ZOOM_STEP * (add ? 1 : -1));
  }

  resetZoom() {
    this.setTransform({x: 0, y: 0, scale: ZOOM_INITIAL_VALUE});
  }

  changeZoom(value = this.transform.scale) {
    this.transform.scale = value;
    this.zoomElements.rangeSelector.setProgress(value);
    this.setZoomValue(value);
  }

  addZoom(value) {
    this.lastTransform = this.transform;
    this.onZoom({
      zoomAdd: value,
      currentCenterX: 0,
      currentCenterY: 0,
      initialCenterX: 0,
      initialCenterY: 0,
      dragOffsetX: 0,
      dragOffsetY: 0
    });
    this.lastTransform = this.transform;
    this.clampZoomDebounced();
  }

  getZoomBounce() {
    return this.isGesturingNow && IS_TOUCH_SUPPORTED ? 50 : 0;
  }

  getZoomBoundaries(scale = this.transform.scale, offsetTop = 0) {
    return getZoomBoundaries(this, scale, offsetTop);
  }

  applyMoversTransform(scaleValue = this.transform.scale) {
    this.moversContainer.style.transform = this.buildMoversTransform(scaleValue);
  }

  buildMoversTransform(scaleValue = this.transform.scale) {
    return buildMoversTransform(this, scaleValue);
  }

  getMediaCenter() {
    return getMediaCenter(this);
  }

  getRotationFitScale(rotation = this.rotation) {
    return getRotationFitScale(this, rotation);
  }

  getDisplayRect() {
    return getDisplayRect(this);
  }

  rotateMedia() {
    rotateMedia(this);
  }

  flipMedia(axis) {
    flipMedia(this, axis);
  }

  flipMediaHorizontal() {
    flipMediaHorizontal(this);
  }

  flipMediaVertical() {
    flipMediaVertical(this);
  }

  resetFlip(noTransition = true) {
    resetFlip(this, noTransition);
  }

  isRotated() {
    return normalizeRotation(this.rotation) !== 0;
  }

  isFlipped() {
    return !!(this.flipX || this.flipY);
  }

  updateVideoControlsLock() {
    if(!this.videoPlayer) {
      return;
    }
    this.videoPlayer.lockControls(this.isZooming || this.isRotated() || this.isFlipped() ? false : undefined);
  }

  canCopyCurrentImage() {
    return canCopyCurrentImage(this);
  }

  copyCurrentImage(e) {
    copyCurrentImage(this, e);
  }

  showCurrentMediaInFolder() {
    return showCurrentMediaInFolder(this);
  }

  getContextMenuButtons() {
    return buildMediaViewerContextMenuButtons(this);
  }

  setupContextMenu() {
    setupMediaViewerContextMenu(this);
  }

  setBtnMenuToggle(buttons) {
    const btnMenuToggle = ButtonMenuToggle({buttonOptions: {onlyMobile: true}, direction: 'bottom-left', buttons});
    this.topbar.append(btnMenuToggle);
  }

  clearVideoAvatarOverlay() {
    this.videoAvatarCleanup?.();
    this.videoAvatarCleanup = undefined;
  }

  attachVideoAvatarOverlay(photo, openPromise, isStillCurrent) {
    this.clearVideoAvatarOverlay();
    if(backend.model.media.isPhoto(photo) && backend.model.media.videoSizes(photo).length) {
      Promise.resolve(openPromise).then(() => {
        if(!isStillCurrent() || !this.content.mover) {
          return;
        }
        this.videoAvatarCleanup = overlayAvatarVideoOnMover(this.content.mover, photo);
      });
    }
  }

  close(e) {
    this.clearVideoAvatarOverlay();
    this.adminPanelMount?.unmount();
    this.adminPanelMount = undefined;
    if(e) {
      cancelEvent(e);
    }
    if(this.closing) {
      return this.setMoverAnimationPromise;
    }
    if(this.setMoverAnimationPromise) {
      return Promise.reject();
    }
    this.closing = true;
    contextMenuController.close();
    this.contextMenu?.destroy();
    this.contextMenu = undefined;
    this.resetFlip(true);
    this.swipeHandler?.removeListeners();
    if(this.navigationItem) {
      appNavigationController.removeItem(this.navigationItem);
    }
    this.lazyLoadQueue.clear();
    this.author.pendingAvatarMiddlewareHelper?.destroy();
    this.author.pendingAvatarMiddlewareHelper = undefined;
    this.author.avatarMiddlewareHelper?.destroy();
    this.author.avatarMiddlewareHelper = undefined;
    const promise = this.setMoverToTarget(this.target?.element, true).then(({onAnimationEnd}) => onAnimationEnd);
    this.listLoader.reset();
    this.listLoader.cleanup && this.listLoader.cleanup();
    this.setMoverPromise = null;
    this.tempId = -1;
    if(window.appMediaViewer === this) {
      window.appMediaViewer = undefined;
    }
    this.removeGlobalListeners();
    promise.finally(() => {
      this.revealHiddenFloatings();
      this.wholeDiv.remove();
      this.toggleOverlay(false);
      this.middlewareHelper.destroy();
    });
    return promise;
  }

  toggleOverlay(active) {
    if(this.overlayActive === active) {
      return;
    }
    this.overlayActive = active;
    overlayCounter.isDarkOverlayActive = active;
    animationIntersector.checkAnimations2(active);
  }

  toggleGlobalListeners(active) {
    if(active) {
      this.setGlobalListeners();
    } else {
      this.removeGlobalListeners();
    }
  }

  removeGlobalListeners() {
    getAppWindow().removeEventListener('keydown', this.onKeyDown);
    getAppWindow().removeEventListener('keyup', this.onKeyUp);
    mediaSizes.removeEventListener('resize', this.applyLayoutVariables);
  }

  setGlobalListeners() {
    getAppWindow().addEventListener('keydown', this.onKeyDown);
    getAppWindow().addEventListener('keyup', this.onKeyUp);
    mediaSizes.addEventListener('resize', this.applyLayoutVariables);
  }

  setMediaTimestamp(timestamp) {
    this.videoPlayer?.setTimestamp(timestamp);
  }

  setMoverToTarget(target, closing = false, fromRight = 0) {
    return setMoverToTarget(this, target, closing, fromRight);
  }

  waitForMoverTransition(mover, duration, propertyName) {
    return waitForMoverTransition(this, mover, duration, propertyName);
  }

  cancelMoverTransition(mover) {
    this.moverTransitionCancels.get(mover)?.();
  }

  toggleWholeActive(active) {
    if(active) {
      this.wholeDiv.classList.add('active');
    } else {
      this.wholeDiv.classList.add('backwards');
      setTimeout(() => {
        this.wholeDiv.classList.remove('active');
      }, 0);
    }
  }

  setFullAspect(aspecter, containerRect, rect) {
    setFullAspect(aspecter, containerRect, rect);
  }

  sizeTailPath(path, rect, scaleX, delay, upscale, isOut, borderRadius) {
    sizeTailPath(path, rect, scaleX, delay, upscale, isOut, borderRadius);
  }

  removeCenterFromMover(mover) {
    removeCenterFromMover(this, mover);
  }

  moveTheMover(mover, toLeft = true) {
    moveTheMover(this, mover, toLeft);
  }

  setNewMover() {
    return setNewMover(this);
  }

  updateMediaSource(target, url, tagName) {
    const el = target.tagName.toLowerCase() === tagName ? target : target.querySelector(tagName);
    if(el && !findUpClassName(target, 'document')) {
      if(findUpClassName(target, 'attachment')) {
        const preloader = target.parentElement.parentElement.querySelector('.preloader-container');
        if(preloader) {
          if(tagName === 'video') {
            if(preloader.classList.contains('manual')) {
              preloader.click();
            }
            return;
          }
          preloader.remove();
        }
      }
      if(el.getAttribute('src') !== url) {
        renderImageFromUrl(el, url);
      }
      if(el.classList.contains('thumbnail') && el.parentElement.classList.contains('media-container-aspecter')) {
        el.classList.remove('thumbnail');
      }
    }
  }

  setAuthorInfo(fromId, timestamp) {
    replaceContent(this.author.date, this.live ? i18n('Rtmp.MediaViewer.Streaming') : formatFullSentTime(timestamp));
    if(this.author.fromId === fromId && (this.author.avatarEl || this.author.pendingAvatarMiddlewareHelper)) {
      return Promise.resolve();
    }
    this.author.fromId = fromId;
    const isPeerId = fromId.isPeerId();
    let wrapTitlePromise;
    if(isPeerId) {
      wrapTitlePromise = wrapPeerTitle({
        peerId: fromId,
        dialog: false,
        onlyFirstName: false,
        plainText: false
      });
    } else {
      const title = wrapTitlePromise = document.createElement('span');
      title.append(wrapEmojiText(fromId));
      title.classList.add('peer-title');
    }
    const nextAvatarMiddlewareHelper = this.middlewareHelper.get().create();
    const newAvatar = avatarNew({
      middleware: nextAvatarMiddlewareHelper.get(),
      size: 44,
      peerId: fromId || NULL_PEER_ID,
      peerTitle: isPeerId ? undefined : '' + fromId
    });
    newAvatar.node.classList.add(MEDIA_VIEWER_CLASSNAME + '-userpic');
    const requestSeq = (this.author.requestSeq || 0) + 1;
    this.author.requestSeq = requestSeq;
    const previousPendingMiddlewareHelper = this.author.pendingAvatarMiddlewareHelper;
    this.author.pendingAvatarMiddlewareHelper = nextAvatarMiddlewareHelper;
    previousPendingMiddlewareHelper?.destroy();

    const avatarReadyPromise = Promise.resolve(newAvatar.readyThumbPromise).catch(() => {});
    return Promise.all([
      Promise.resolve(wrapTitlePromise),
      avatarReadyPromise
    ]).then(([title]) => {
      if(this.closing || this.author.requestSeq !== requestSeq) {
        nextAvatarMiddlewareHelper.destroy();
        return;
      }
      if(this.author.pendingAvatarMiddlewareHelper === nextAvatarMiddlewareHelper) {
        this.author.pendingAvatarMiddlewareHelper = undefined;
      }
      const oldAvatar = this.author.avatarEl;
      const oldAvatarMiddlewareHelper = this.author.avatarMiddlewareHelper;
      this.author.avatarEl = newAvatar;
      this.author.avatarMiddlewareHelper = nextAvatarMiddlewareHelper;
      if(oldAvatar?.node && oldAvatar.node.parentElement) {
        oldAvatar.node.replaceWith(newAvatar.node);
      } else {
        this.author.container.prepend(newAvatar.node);
      }
      replaceContent(this.author.nameEl, title);
      if(oldAvatar && oldAvatar !== newAvatar) {
        oldAvatar.node.remove();
        oldAvatarMiddlewareHelper?.destroy();
      }
    }, (err) => {
      if(this.author.pendingAvatarMiddlewareHelper === nextAvatarMiddlewareHelper) {
        this.author.pendingAvatarMiddlewareHelper = undefined;
      }
      nextAvatarMiddlewareHelper.destroy();
      throw err;
    });
  }

  computeEffectiveCornerRadii(element, elementRect, clippingBoundary) {
    return computeEffectiveCornerRadii(element, elementRect, clippingBoundary);
  }

  setDateExtra(content) {
    const dateEl = this.author?.date;
    if(!dateEl) {
      return;
    }
    dateEl.querySelector('.media-viewer-date-extra')?.remove();
    dateEl.querySelector('.media-viewer-date-dot')?.remove();
    if(!content) {
      return;
    }
    const extra = document.createElement('span');
    extra.classList.add('media-viewer-date-extra');
    extra.append(content);
    const dot = document.createElement('span');
    dot.classList.add('media-viewer-date-dot');
    dateEl.prepend(extra, dot);
  }

  getBottomChromeHeight() {
    return 0;
  }

  getLayoutReserves() {
    if(mediaSizes.isMobile) {
      return {top: RESERVE_TOP_MOBILE, bottom: RESERVE_BOTTOM_MOBILE};
    }
    return {top: RESERVE_TOP_DESKTOP, bottom: RESERVE_BOTTOM_DESKTOP + this.getBottomChromeHeight()};
  }

  hideFloatings(target) {
    if(!target) {
      return;
    }
    const context = AppMediaViewerBase.FLOATING_CONTEXTS.find(({trigger}) => findUpClassName(target, trigger));
    if(!context) {
      return;
    }
    const targetAlbumItem = findUpClassName(target, 'album-item');
    for(const {containerClass, selectors} of context.layers) {
      const container = findUpClassName(target, containerClass);
      if(!container) {
        continue;
      }
      container.querySelectorAll(selectors).forEach((el) => {
        if(this.hiddenFloatings.has(el)) {
          return;
        }
        const albumItem = findUpClassName(el, 'album-item');
        if(albumItem && albumItem !== targetAlbumItem) {
          return;
        }
        el.style.transition = 'none';
        el.style.opacity = '0';
        this.hiddenFloatings.add(el);
      });
    }
  }

  revealHiddenFloatings() {
    if(!this.hiddenFloatings.size) {
      return;
    }
    const elements = Array.from(this.hiddenFloatings);
    this.hiddenFloatings.clear();
    elements.forEach((el) => {
      el.style.transition = `opacity ${OPEN_TRANSITION_TIME}ms`;
      el.style.opacity = '';
    });
    setTimeout(() => {
      elements.forEach((el) => {
        el.style.transition = '';
      });
    }, OPEN_TRANSITION_TIME);
  }

  applyLayoutPadding() {
    const {top, bottom} = this.getLayoutReserves();
    const cs = this.content.main.style;
    cs.paddingTop = `${top}px`;
    cs.paddingBottom = `${bottom}px`;
  }

  refitMediaToViewport() {
    const media = this.content.media;
    const w = parseFloat(media.style.width);
    const h = parseFloat(media.style.height);
    if(!w || !h) {
      return;
    }
    const {width: boxW, height: boxH} = this.mediaBoxSize;
    const fit = calcImageInBox(w, h, boxW, boxH, !mediaSizes.isMobile);
    media.style.width = `${fit.width}px`;
    media.style.height = `${fit.height}px`;
    const mover = this.content.mover;
    if(mover) {
      mover.style.width = `${fit.width}px`;
      mover.style.height = `${fit.height}px`;
    }
  }

  applyCenterStyles(mover) {
    const {top, bottom} = this.getLayoutReserves();
    const s = mover.style;
    s.left = '50%';
    s.top = `calc(50% + ${(top - bottom) / 2}px)`;
    s.transform = 'translate3d(-50%, -50%, 0)';
    s.maxWidth = '100vw';
    s.maxHeight = `calc(100vh - ${top + bottom}px)`;
    if(mediaSizes.isMobile) {
      s.width = '100%';
      s.height = '100%';
    }
  }

  clearCenterStyles(mover) {
    const s = mover.style;
    s.left = '';
    s.top = '';
    s.maxWidth = '';
    s.maxHeight = '';
  }

  get mediaBoxSize() {
    const {width, height} = windowSize;
    const {top, bottom} = this.getLayoutReserves();
    return new MediaSize(width, height - top - bottom - this.extraHeightPadding);
  }

  removeQualityOptions() {
    this.downloadQualityMenuOptions.splice(0);
  }

  loadQualityLevelsDownloadOptions(doc, tempId = this.tempId) {
    return loadQualityLevelsDownloadOptions(this, doc, tempId);
  }

  _openMedia(args) {
    if(!this.setMoverPromise) {
      this.resetFlip(true);
    }
    return openMediaBase(this, args);
  }
}

AppMediaViewerBase.FLOATING_CONTEXTS = FLOATING_CONTEXTS;
export default AppMediaViewerBase;
