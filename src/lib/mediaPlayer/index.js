var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import appMediaPlaybackController from '@components/appMediaPlaybackController';
import { IS_APPLE_MOBILE, IS_MOBILE } from '@environment/userAgent';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import cancelEvent from '@helpers/dom/cancelEvent';
import { getAppWindow, getOverlayRoot } from '@helpers/appWindow';
import ListenerSetter from '@helpers/listenerSetter';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import ControlsHover from '@helpers/dom/controlsHover';
import { addFullScreenListener, cancelFullScreen, getFullScreenElement, isFullScreen, requestFullScreen } from '@helpers/dom/fullScreen';
import { isClientPipOpen } from '@components/clientPip';
import { toastNew } from '@components/toast';
import toHHMMSS from '@helpers/string/toHHMMSS';
import MediaProgressLine from '@components/mediaProgressLine';
import VolumeSelector from '@components/volumeSelector';
import debounce from '@helpers/schedulers/debounce';
import overlayCounter from '@helpers/overlayCounter';
import onMediaLoad from '@helpers/onMediaLoad';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import safePlay from '@helpers/dom/safePlay';
import ButtonIcon from '@components/buttonIcon';
import Button from '@components/button';
import Icon from '@components/icon';
import setCurrentTime from '@helpers/dom/setCurrentTime';
import { i18n } from '@lib/langPack';
import { numberThousandSplitterForWatching } from '@helpers/number/numberThousandSplitter';
import createCanvasStream from '@helpers/canvas/createCanvasStream';
import simulateEvent from '@helpers/dom/dispatchEvent';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import apiManagerProxy from '@lib/apiManagerProxy';
import { createSignal } from 'solid-js';
import { createQualityLevelsSwitchButton } from './qualityLevelsSwitchButton';
import { createPlaybackRateButton } from './playbackRateButton';
import { createSpeedDragHandler } from './speedDragHandler';
import { createPreview } from './preview';
export default class VideoPlayer extends ControlsHover {
    constructor({ video, container, play = false, streamable = false, duration, live, width, height, videoTimestamps, onMenuToggle, onTimePreviewToggle, onPip, onPipClose, listenKeyboardEvents, useGlobalVolume, onVolumeChange, onFullScreen, onFullScreenToPip, shouldEnableSoundOnClick, storyboard }) {
        var _a;
        super();
        this._inPip = false;
        this._onPip = (pip) => {
            var _a;
            this._inPip = pip;
            this.wrapper.style.visibility = pip ? 'hidden' : '';
            (_a = this.onPip) === null || _a === void 0 ? void 0 : _a.call(this, pip);
        };
        this.onEnterPictureInPictureLeave = (e) => {
            const onPause = () => {
                var _a;
                clearTimeout(timeout);
                (_a = this.onPipClose) === null || _a === void 0 ? void 0 : _a.call(this);
            };
            const listener = this.listenerSetter.add(e.target)('pause', onPause, { once: true });
            const timeout = setTimeout(() => {
                this.listenerSetter.remove(listener);
            }, this.debouncePipTime);
        };
        this.onEnterPictureInPicture = (e) => {
            this.debouncedPip(true);
            this.listenerSetter.add(e.target)('leavepictureinpicture', this.onEnterPictureInPictureLeave, { once: true });
        };
        this.onLeavePictureInPicture = () => {
            this.debouncedPip(false);
        };
        this.requestPictureInPicture = () => __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (this.video.duration) {
                if (this.isFullScreen()) {
                    (_a = this.onFullScreenToPip) === null || _a === void 0 ? void 0 : _a.call(this);
                }
                this.video.requestPictureInPicture();
                this.checkInteraction();
                return;
            }
            if (!this.emptyPipVideo) {
                const { width, height } = this;
                this.emptyPipVideo = document.createElement('video');
                this.emptyPipVideo.autoplay = true;
                this.emptyPipVideo.muted = true;
                this.emptyPipVideo.playsInline = true;
                this.emptyPipVideo.style.position = 'absolute';
                this.emptyPipVideo.style.visibility = 'hidden';
                getOverlayRoot().prepend(this.emptyPipVideo);
                this.emptyPipVideo.srcObject = createCanvasStream({ width, height, image: this.emptyPipVideoSource });
                this.addPipListeners(this.emptyPipVideo);
            }
            yield onMediaLoad(this.emptyPipVideo);
            this.emptyPipVideo.requestPictureInPicture();
            onMediaLoad(this.video).then(() => {
                if (getAppWindow().document.pictureInPictureElement === this.emptyPipVideo) {
                    getAppWindow().document.exitPictureInPicture();
                    this.video.requestPictureInPicture();
                }
            });
        });
        this.video = video;
        this.video.classList.add('ckin__video');
        this.wrapper = container !== null && container !== void 0 ? container : document.createElement('div');
        this.wrapper.classList.add('ckin__player');
        this.live = live;
        this.canPause = !live;
        this.canSeek = !live;
        this._width = width;
        this._height = height;
        this.onMenuToggle = onMenuToggle;
        this.onTimePreviewToggle = onTimePreviewToggle;
        this.onPip = onPip;
        this.onPipClose = onPipClose;
        this.onVolumeChange = onVolumeChange;
        this.onFullScreen = onFullScreen;
        this.onFullScreenToPip = onFullScreenToPip;
        this.listenKeyboardEvents = listenKeyboardEvents;
        this.hadContainer = !!container;
        this.useGlobalVolume = useGlobalVolume;
        this.shouldEnableSoundOnClick = shouldEnableSoundOnClick;
        if (storyboard) {
            [this.previewVisible, this.previewSetVisible] = createSignal(false);
            [this.previewTime, this.previewSetTime] = createSignal(0);
            this.previewParams = {
                storyboard,
                visible: this.previewVisible,
                time: this.previewTime
            };
        }
        this.video.playbackRate = appMediaPlaybackController.playbackRate;
        this.listenerSetter = new ListenerSetter();
        this.setup({
            element: this.wrapper,
            listenerSetter: this.listenerSetter,
            canHideControls: () => {
                var _a, _b;
                if (this.video.paused)
                    return false;
                if ((_a = this.playbackRateButton) === null || _a === void 0 ? void 0 : _a.controls.isMenuOpen())
                    return false;
                if ((_b = this.qualityLevelsButton) === null || _b === void 0 ? void 0 : _b.controls.isMenuOpen())
                    return false;
                return true;
            },
            canShowControls: () => {
                var _a;
                if ((_a = this.speedDragHandler) === null || _a === void 0 ? void 0 : _a.controls.isChangingSpeed())
                    return false;
                return true;
            },
            showOnLeaveToClassName: ['media-viewer-caption', 'media-viewer-topbar'],
            ignoreClickClassName: 'ckin__controls'
        });
        if (!this.hadContainer) {
            video.parentNode.insertBefore(this.wrapper, video);
            this.wrapper.appendChild(video);
        }
        this.skin = 'default';
        this.stylePlayer(duration);
        if (this.skin === 'default' && !live) {
            const controls = this.controls = this.wrapper.querySelector('.default__controls.ckin__controls');
            this.gradient = this.controls.previousElementSibling;
            if (this.previewParams) {
                this.preview = createPreview(this.previewParams);
            }
            const debouncedToggleControls = debounce((show) => {
                this.wrapper.classList.toggle('show-time', show);
            }, 200, false, true);
            this.addEventListener('toggleControls', debouncedToggleControls);
            this.progress = new MediaProgressLine({
                videoTimestamps,
                withTime: true,
                appendToTimeElement: (_a = this.preview) === null || _a === void 0 ? void 0 : _a.element,
                onSeekStart: () => {
                    this.wrapper.classList.add('is-seeking');
                },
                onSeekEnd: () => {
                    this.wrapper.classList.remove('is-seeking');
                },
                onHover: (value) => {
                    var _a;
                    if (this.previewParams) {
                        this.previewSetTime(value * this.video.duration);
                        this.previewSetVisible(true);
                    }
                    (_a = this.onTimePreviewToggle) === null || _a === void 0 ? void 0 : _a.call(this, true);
                },
                onPointerOut: () => {
                    var _a;
                    if (this.previewParams) {
                        this.previewSetVisible(false);
                    }
                    (_a = this.onTimePreviewToggle) === null || _a === void 0 ? void 0 : _a.call(this, false);
                }
            });
            this.progress.setMedia({
                media: video,
                streamable,
                duration
            });
            controls.prepend(this.progress.container);
        }
        if (play /*  && video.paused */) {
            video.play().catch((err) => {
                if (err.name === 'NotAllowedError') {
                    video.muted = true;
                    video.autoplay = true;
                    safePlay(video);
                }
            }).finally(() => {
                this.setIsPlaying(!this.video.paused);
            });
        }
        else {
            this.setIsPlaying(!this.video.paused);
        }
    }
    get width() {
        return this.video.videoWidth || this._width;
    }
    get height() {
        return this.video.videoHeight || this._height;
    }
    setIsPlaying(isPlaying) {
        if (this.isPlaying === isPlaying) {
            return;
        }
        this.isPlaying = isPlaying;
        this.toggleActivity(isPlaying);
        if (this.live && !isPlaying) {
            return;
        }
        this.wrapper.classList.toggle('is-playing', isPlaying);
        this.toggles.forEach((toggle) => {
            toggle.replaceChildren(Icon(isPlaying ? 'pause' : 'play'));
        });
    }
    stylePlayer(initDuration) {
        var _a;
        const { wrapper, video, skin, listenerSetter, live } = this;
        wrapper.classList.add(skin);
        if (live)
            wrapper.classList.add(`${skin}-live`);
        const html = this.buildControls();
        wrapper.insertAdjacentHTML('beforeend', html);
        let timeDuration;
        const onPlayCallbacks = [], onPauseCallbacks = [];
        if (skin === 'default') {
            if (this.canPause) {
                const mainToggle = this.mainToggle = Button(`${skin}__button--big toggle`, { noRipple: true, icon: 'play' });
                wrapper.firstElementChild.after(mainToggle);
            }
            const leftControls = wrapper.querySelector('.left-controls');
            if (live) {
                this.toggles = [];
            }
            else {
                const leftToggle = ButtonIcon(` ${skin}__button toggle`, { noRipple: true });
                leftControls.prepend(leftToggle);
                this.toggles = [leftToggle];
            }
            const rightControls = wrapper.querySelector('.right-controls');
            if (!live) {
                this.playbackRateButton = createPlaybackRateButton({ skin: this.skin, onMenuToggle: this.onMenuToggle });
            }
            if (!IS_MOBILE && document.pictureInPictureEnabled) {
                this.pipButton = ButtonIcon(`pip ${skin}__button`, { noRipple: true });
            }
            const fullScreenButton = ButtonIcon(` ${skin}__button`, { noRipple: true });
            rightControls.append(...[
                (_a = this.playbackRateButton) === null || _a === void 0 ? void 0 : _a.element,
                this.createQualityLevelsButton(),
                this.pipButton,
                fullScreenButton
            ].filter(Boolean));
            const timeElapsed = wrapper.querySelector('.ckin__time-elapsed');
            timeDuration = wrapper.querySelector('.ckin__time-duration');
            const volumeSelector = this.volumeSelector = new VolumeSelector({
                listenerSetter,
                vertical: false,
                media: video,
                useGlobalVolume: this.useGlobalVolume,
                onVolumeChange: this.onVolumeChange
            });
            volumeSelector.btn.classList.remove('btn-icon');
            if (timeElapsed) {
                timeElapsed.parentElement.before(volumeSelector.btn);
            }
            else {
                leftControls.lastElementChild.before(volumeSelector.btn);
            }
            this.toggles.forEach((button) => {
                attachClickEvent(button, () => {
                    this.togglePlay();
                }, { listenerSetter: this.listenerSetter });
            });
            if (this.pipButton) {
                attachClickEvent(this.pipButton, this.requestPictureInPicture, { listenerSetter: this.listenerSetter });
                this.debouncePipTime = 20;
                this.debouncedPip = debounce(this._onPip, this.debouncePipTime, false, true);
                this.addPipListeners(video);
            }
            if (!IS_TOUCH_SUPPORTED) {
                if (this.canPause) {
                    attachClickEvent(video, () => {
                        if (this.checkInteraction() || video.dataset.wasChangingSpeed) {
                            return;
                        }
                        this.togglePlay();
                    }, { listenerSetter: this.listenerSetter });
                }
                if (this.listenKeyboardEvents)
                    listenerSetter.add(getAppWindow().document)('keydown', (e) => {
                        if (overlayCounter.overlaysActive > 1 ||
                            getAppWindow().document.pictureInPictureElement === video ||
                            (this.listenKeyboardEvents === 'fullscreen' && !this.isFullScreen())) { // forward popup is active, etc
                            return;
                        }
                        const { key, code } = e;
                        let good = true;
                        if (code === 'KeyF') {
                            this.toggleFullScreen();
                        }
                        else if (code === 'KeyM') {
                            appMediaPlaybackController.muted = !appMediaPlaybackController.muted;
                        }
                        else if (code === 'Space' && this.canPause) {
                            this.togglePlay();
                        }
                        else if (e.altKey && (code === 'Equal' || code === 'Minus') && this.canSeek) {
                            const add = code === 'Equal' ? 1 : -1;
                            this.playbackRateButton.controls.changeRateByAmount(add);
                        }
                        else if (wrapper.classList.contains('ckin__fullscreen') && (key === 'ArrowLeft' || key === 'ArrowRight') && this.canSeek) {
                            if (key === 'ArrowLeft')
                                appMediaPlaybackController.seekBackward({ action: 'seekbackward' });
                            else
                                appMediaPlaybackController.seekForward({ action: 'seekforward' });
                        }
                        else {
                            good = false;
                        }
                        if (good) {
                            cancelEvent(e);
                            return false;
                        }
                    });
            }
            if (this.canPause) {
                this.speedDragHandler = createSpeedDragHandler({
                    video: this.video,
                    onShowSpeed: () => {
                        this.hideControls();
                    },
                    onHideSpeed: () => {
                        this.showControls();
                    }
                });
                this.wrapper.append(this.speedDragHandler.element);
                listenerSetter.add(video)('contextmenu', (e) => {
                    e.preventDefault();
                });
            }
            listenerSetter.add(video)('dblclick', () => {
                if (!IS_TOUCH_SUPPORTED) {
                    this.toggleFullScreen();
                }
            });
            attachClickEvent(fullScreenButton, () => {
                this.toggleFullScreen();
            }, { listenerSetter: this.listenerSetter });
            addFullScreenListener(wrapper, () => this._onFullScreen(fullScreenButton), listenerSetter);
            this._onFullScreen(fullScreenButton, true);
            if (timeElapsed) {
                listenerSetter.add(video)('timeupdate', () => {
                    if (!video.paused && !this.isPlaying) {
                        console.warn('video: fixing missing play event');
                        simulateEvent(video, 'play');
                    }
                    timeElapsed.textContent = toHHMMSS(video.currentTime | 0);
                });
            }
            const onPlay = () => {
                wrapper.classList.add('played');
                if (!IS_TOUCH_SUPPORTED && !live) {
                    onPlayCallbacks.push(() => {
                        this.hideControls(true);
                    });
                }
                indexOfAndSplice(onPlayCallbacks, onPlay);
            };
            if (this.hadContainer) {
                onPlay();
            }
            onPlayCallbacks.push(onPlay);
            onPauseCallbacks.push(() => {
                this.showControls(false);
            });
            listenerSetter.add(appMediaPlaybackController)('playbackParams', () => {
                if (this.video.dataset.startedChangingSpeed)
                    return;
                this.playbackRateButton.controls.setPlayBackRate(appMediaPlaybackController.playbackRate);
            });
            if (live) {
                this.liveEl = i18n('Rtmp.MediaViewer.Live');
                this.liveEl.classList.add('controls-live');
                leftControls.prepend(this.liveEl);
            }
        }
        listenerSetter.add(video)('play', () => {
            this.setIsPlaying(true);
            onPlayCallbacks.forEach((cb) => cb());
        });
        listenerSetter.add(video)('pause', () => {
            this.setIsPlaying(false);
            onPauseCallbacks.forEach((cb) => cb());
        });
        if (timeDuration) {
            if (video.duration || initDuration) {
                timeDuration.textContent = toHHMMSS(Math.round(video.duration || initDuration));
            }
            else {
                onMediaLoad(video).then(() => {
                    timeDuration.textContent = toHHMMSS(Math.round(video.duration));
                });
            }
        }
    }
    createQualityLevelsButton() {
        this.qualityLevelsButton = createQualityLevelsSwitchButton({ skin: this.skin, video: this.video, onMenuToggle: this.onMenuToggle });
        return this.qualityLevelsButton.element;
    }
    loadQualityLevels() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            (_a = this.qualityLevelsButton) === null || _a === void 0 ? void 0 : _a.controls.loadQualityLevels();
        });
    }
    checkInteraction() {
        var _a;
        if ((_a = this.shouldEnableSoundOnClick) === null || _a === void 0 ? void 0 : _a.call(this)) {
            this.volumeSelector.setVolume({ volume: 1, muted: false });
            return true;
        }
        return false;
    }
    addPipListeners(video) {
        this.listenerSetter.add(video)('enterpictureinpicture', this.onEnterPictureInPicture);
        this.listenerSetter.add(video)('leavepictureinpicture', this.onLeavePictureInPicture);
    }
    togglePlay(isPaused = this.video.paused) {
        this.video[isPaused ? 'play' : 'pause']();
    }
    buildControls() {
        const skin = this.skin;
        if (skin === 'default') {
            const time = this.live ? `
      <span class="left-controls-watching"></span>
      ` : `
      <time class="ckin__time-elapsed">0:00</time>
      <span> / </span>
      <time class="ckin__time-duration">0:00</time>
      `;
            return `
      <div class="${skin}__gradient-bottom ckin__controls"></div>
      <div class="${skin}__controls ckin__controls">
        <div class="bottom-controls night">
          <div class="left-controls">
            <div class="ckin__time">
              ${time}
            </div>
          </div>
          <div class="right-controls"></div>
        </div>
      </div>`;
        }
    }
    cancelFullScreen() {
        if (getFullScreenElement() === this.wrapper) {
            this.toggleFullScreen();
        }
    }
    toggleFullScreen() {
        const player = this.wrapper;
        // * https://caniuse.com/#feat=fullscreen
        if (IS_APPLE_MOBILE) {
            const video = this.video;
            video.webkitEnterFullscreen();
            video.enterFullscreen();
            return;
        }
        if (!isFullScreen()) {
            /* const videoParent = this.video.parentElement;
            const videoWhichChild = whichChild(this.video);
            const needVideoRemount = videoParent !== player;
      
            if(needVideoRemount) {
              this.videoParent = videoParent;
              this.videoWhichChild = videoWhichChild;
              player.prepend(this.video);
            } */
            // Fullscreen genuinely can't be entered while the client is popped into a Document PiP window:
            // the Fullscreen API is disabled there by spec, AND Chrome won't carry the click's user-activation
            // from the PiP window over to the tab — so there's no single gesture that can fullscreen the tab's
            // video either. Rather than silently fail (or close PiP with nothing to show for it), tell the user
            // to return to the tab first. Outside PiP this branch is a no-op.
            if (isClientPipOpen()) {
                toastNew({ langPackKey: 'ClientPip.FullscreenHint' });
                return;
            }
            requestFullScreen(player);
            this.checkInteraction();
        }
        else {
            /* if(this.videoParent) {
              const {videoWhichChild, videoParent} = this;
              if(!videoWhichChild) {
                videoParent.prepend(this.video);
              } else {
                videoParent.insertBefore(this.video, videoParent.children[videoWhichChild]);
              }
      
              this.videoParent = null;
              this.videoWhichChild = -1;
            } */
            cancelFullScreen();
        }
    }
    toggleActivity(active) {
        apiManagerProxy.invokeVoid('toggleUninteruptableActivity', {
            activity: 'UsingVideoPlayer',
            active
        });
    }
    isFullScreen() {
        return isFullScreen();
    }
    _onFullScreen(fullScreenButton, noEvent) {
        var _a;
        const isFull = isFullScreen();
        this.wrapper.classList.toggle('ckin__fullscreen', isFull);
        if (!isFull) {
            fullScreenButton.replaceChildren(Icon('fullscreen'));
            fullScreenButton.setAttribute('title', 'Full Screen');
        }
        else {
            fullScreenButton.replaceChildren(Icon('smallscreen'));
            fullScreenButton.setAttribute('title', 'Exit Full Screen');
        }
        !noEvent && ((_a = this.onFullScreen) === null || _a === void 0 ? void 0 : _a.call(this, isFull));
    }
    dimBackground() {
        this.wrapper.classList.add('dim-background');
    }
    setTimestamp(timestamp) {
        setCurrentTime(this.video, timestamp);
        this.togglePlay(true);
    }
    cleanup() {
        var _a, _b, _c, _d, _e, _f, _g;
        super.cleanup();
        this.listenerSetter.removeAll();
        (_a = this.progress) === null || _a === void 0 ? void 0 : _a.removeListeners();
        (_b = this.volumeSelector) === null || _b === void 0 ? void 0 : _b.removeListeners();
        (_c = this.qualityLevelsButton) === null || _c === void 0 ? void 0 : _c.dispose();
        (_d = this.playbackRateButton) === null || _d === void 0 ? void 0 : _d.dispose();
        (_e = this.speedDragHandler) === null || _e === void 0 ? void 0 : _e.dispose();
        (_f = this.preview) === null || _f === void 0 ? void 0 : _f.dispose();
        this.onMenuToggle =
            this.onTimePreviewToggle =
                this.onPip =
                    this.onVolumeChange =
                        this.onFullScreen =
                            this.onFullScreenToPip =
                                this.shouldEnableSoundOnClick =
                                    undefined;
        (_g = this.progress) === null || _g === void 0 ? void 0 : _g.cleanup();
        this.toggleActivity(false);
    }
    unmount() {
        [this.mainToggle, this.gradient, this.controls].forEach((element) => {
            element.remove();
        });
    }
    setupLiveMenu(buttons) {
        this.liveMenuButton = ButtonMenuToggle({
            direction: 'top-left',
            buttons: buttons,
            buttonOptions: {
                noRipple: true
            }
        });
        this.wrapper.querySelector('.right-controls').prepend(this.liveMenuButton);
    }
    updateLiveViewersCount(count) {
        this.wrapper.querySelector('.left-controls-watching').replaceChildren(i18n('Rtmp.Watching', [numberThousandSplitterForWatching(Math.max(1, count))]));
    }
    get inPip() {
        return this._inPip;
    }
}
