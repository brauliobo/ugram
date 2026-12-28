import appMediaPlaybackController from '@components/appMediaPlaybackController';
import {IS_APPLE_MOBILE, IS_MOBILE} from '@environment/userAgent';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import cancelEvent from '@helpers/dom/cancelEvent';
import {getAppWindow, getOverlayRoot} from '@helpers/appWindow';
import ListenerSetter from '@helpers/listenerSetter';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import ControlsHover from '@helpers/dom/controlsHover';
import {addFullScreenListener, cancelFullScreen, getFullScreenElement, isFullScreen, requestFullScreen} from '@helpers/dom/fullScreen';
import {isClientPipOpen} from '@components/clientPip';
import {toastNew} from '@components/toast';
import toHHMMSS from '@helpers/string/toHHMMSS';
import MediaProgressLine from '@components/mediaProgressLine';
import VolumeSelector from '@components/volumeSelector';
import debounce from '@helpers/schedulers/debounce';
import overlayCounter from '@helpers/overlayCounter';
import onMediaLoad from '@helpers/onMediaLoad';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import safePlay from '@helpers/dom/safePlay';
import ButtonIcon from '@components/buttonIcon';
import Button from '@components/button';
import Icon from '@components/icon';
import setCurrentTime from '@helpers/dom/setCurrentTime';
import {i18n} from '@lib/langPack';
import {numberThousandSplitterForWatching} from '@helpers/number/numberThousandSplitter';
import createCanvasStream from '@helpers/canvas/createCanvasStream';
import simulateEvent from '@helpers/dom/dispatchEvent';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import apiManagerProxy from '@lib/apiManagerProxy';
import {APP_TITLE} from '@config/app';
import {createQualityLevelsSwitchButton} from './qualityLevelsSwitchButton';
import {createPlaybackRateButton} from './playbackRateButton';
import {createSpeedDragHandler} from './speedDragHandler';
import {createPreview} from './preview';

const VIDEO_PIP_FRAME_NAME = 'ugram-video-pip';
let activeElectronPip = null;

function isElectronPipSupported() {
    return Boolean(typeof window !== 'undefined' && window.electronHelpers?.pip?.supported);
}

function computeElectronPipSize(width, height) {
    const safeW = Number(width) > 0 ? Number(width) : 16;
    const safeH = Number(height) > 0 ? Number(height) : 9;
    const ratio = Math.max(0.45, Math.min(2.4, safeW / safeH));
    if(ratio >= 1) {
        const w = 480;
        return {width: w, height: Math.max(180, Math.round(w / ratio))};
    }
    const h = 420;
    return {width: Math.max(260, Math.round(h * ratio)), height: h};
}

function createPipIconSvg(doc, pathD) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = doc.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('aria-hidden', 'true');
    const path = doc.createElementNS(svgNS, 'path');
    path.setAttribute('d', pathD);
    svg.append(path);
    return svg;
}

const PIP_ICONS = {
    brand: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 0 0-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z',
    returnToTab: 'M19 5H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 12H5V7h14v10zm-8-7l-4 3 4 3v-2h5v-2h-5v-2z',
    close: 'M18.3 5.71L12 12l6.3 6.29-1.41 1.42L10.59 13.4 4.29 19.71 2.88 18.29 9.17 12 2.88 5.71 4.29 4.29 10.59 10.6 16.89 4.29z',
    play: 'M8 5v14l11-7z',
    pause: 'M6 5h4v14H6zm8 0h4v14h-4z',
    volumeOn: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z',
    volumeOff: 'M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.796 8.796 0 0 0 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a8.99 8.99 0 0 0 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z'
};
export default class VideoPlayer extends ControlsHover {
    constructor({video, container, play = false, streamable = false, duration, live, width, height, videoTimestamps, onMenuToggle, onTimePreviewToggle, onPip, onPipClose, listenKeyboardEvents, useGlobalVolume, onVolumeChange, onFullScreen, onFullScreenToPip, shouldEnableSoundOnClick, storyboard}) {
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
            const listener = this.listenerSetter.add(e.target)('pause', onPause, {once: true});
            const timeout = setTimeout(() => {
                this.listenerSetter.remove(listener);
            }, this.debouncePipTime);
        };
        this.onEnterPictureInPicture = (e) => {
            this.debouncedPip(true);
            this.listenerSetter.add(e.target)('leavepictureinpicture', this.onEnterPictureInPictureLeave, {once: true});
        };
        this.onLeavePictureInPicture = () => {
            if(this._suppressNativeLeavePip) {
                return;
            }
            this.debouncedPip(false);
        };
        this.requestPictureInPicture = async() => {
            var _a;
            if(isElectronPipSupported() && this.openElectronVideoPip()) {
                return;
            }
            if(this.video.duration) {
                if(this.isFullScreen()) {
                    (_a = this.onFullScreenToPip) === null || _a === void 0 ? void 0 : _a.call(this);
                }
                this.video.requestPictureInPicture();
                this.checkInteraction();
                return;
            }
            if(!this.emptyPipVideo) {
                const {width, height} = this;
                this.emptyPipVideo = document.createElement('video');
                this.emptyPipVideo.autoplay = true;
                this.emptyPipVideo.muted = true;
                this.emptyPipVideo.playsInline = true;
                this.emptyPipVideo.style.position = 'absolute';
                this.emptyPipVideo.style.visibility = 'hidden';
                getOverlayRoot().prepend(this.emptyPipVideo);
                this.emptyPipVideo.srcObject = createCanvasStream({width, height, image: this.emptyPipVideoSource});
                this.addPipListeners(this.emptyPipVideo);
            }
            await onMediaLoad(this.emptyPipVideo);
            this.emptyPipVideo.requestPictureInPicture();
            onMediaLoad(this.video).then(() => {
                if(getAppWindow().document.pictureInPictureElement === this.emptyPipVideo) {
                    getAppWindow().document.exitPictureInPicture();
                    this.video.requestPictureInPicture();
                }
            });
};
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
        if(storyboard) {
            this.previewParams = {storyboard};
        }
        this.video.playbackRate = appMediaPlaybackController.playbackRate;
        this.listenerSetter = new ListenerSetter();
        this.setup({
            element: this.wrapper,
            listenerSetter: this.listenerSetter,
            canHideControls: () => {
                var _a, _b;
                if(this.video.paused)
                    return false;
                if((_a = this.playbackRateButton) === null || _a === void 0 ? void 0 : _a.controls.isMenuOpen())
                    return false;
                if((_b = this.qualityLevelsButton) === null || _b === void 0 ? void 0 : _b.controls.isMenuOpen())
                    return false;
                return true;
            },
            canShowControls: () => {
                var _a;
                if((_a = this.speedDragHandler) === null || _a === void 0 ? void 0 : _a.controls.isChangingSpeed())
                    return false;
                return true;
            },
            showOnLeaveToClassName: ['media-viewer-caption', 'media-viewer-topbar'],
            ignoreClickClassName: 'ckin__controls'
        });
        if(!this.hadContainer) {
            video.parentNode.insertBefore(this.wrapper, video);
            this.wrapper.appendChild(video);
        }
        this.skin = 'default';
        this.stylePlayer(duration);
        if(this.skin === 'default' && !live) {
            const controls = this.controls = this.wrapper.querySelector('.default__controls.ckin__controls');
            this.gradient = this.controls.previousElementSibling;
            if(this.previewParams) {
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
                    if(this.previewParams) {
                        this.preview.controls.setTime(value * this.video.duration);
                        this.preview.controls.setVisible(true);
                    }
                    (_a = this.onTimePreviewToggle) === null || _a === void 0 ? void 0 : _a.call(this, true);
                },
                onPointerOut: () => {
                    var _a;
                    if(this.previewParams) {
                        this.preview.controls.setVisible(false);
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
        if(play /*  && video.paused */) {
            video.play().catch((err) => {
                if(err.name === 'NotAllowedError') {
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
        if(this.isPlaying === isPlaying) {
            return;
        }
        this.isPlaying = isPlaying;
        this.toggleActivity(isPlaying);
        if(this.live && !isPlaying) {
            return;
        }
        this.wrapper.classList.toggle('is-playing', isPlaying);
        this.toggles.forEach((toggle) => {
            toggle.replaceChildren(Icon(isPlaying ? 'pause' : 'play'));
        });
    }
    stylePlayer(initDuration) {
        var _a;
        const {wrapper, video, skin, listenerSetter, live} = this;
        wrapper.classList.add(skin);
        if(live)
            wrapper.classList.add(`${skin}-live`);
        const html = this.buildControls();
        wrapper.insertAdjacentHTML('beforeend', html);
        let timeDuration;
        const onPlayCallbacks = [], onPauseCallbacks = [];
        if(skin === 'default') {
            if(this.canPause) {
                const mainToggle = this.mainToggle = Button(`${skin}__button--big toggle`, {noRipple: true, icon: 'play'});
                wrapper.firstElementChild.after(mainToggle);
            }
            const leftControls = wrapper.querySelector('.left-controls');
            if(live) {
                this.toggles = [];
            }
            else {
                const leftToggle = ButtonIcon(` ${skin}__button toggle`, {noRipple: true});
                leftControls.prepend(leftToggle);
                this.toggles = [leftToggle];
            }
            const rightControls = wrapper.querySelector('.right-controls');
            if(!live) {
                this.playbackRateButton = createPlaybackRateButton({skin: this.skin, onMenuToggle: this.onMenuToggle});
            }
            if(!IS_MOBILE && (document.pictureInPictureEnabled || isElectronPipSupported())) {
                this.pipButton = ButtonIcon(`pip ${skin}__button`, {noRipple: true});
            }
            const fullScreenButton = ButtonIcon(` ${skin}__button`, {noRipple: true});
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
            if(timeElapsed) {
                timeElapsed.parentElement.before(volumeSelector.btn);
            }
            else {
                leftControls.lastElementChild.before(volumeSelector.btn);
            }
            this.toggles.forEach((button) => {
                attachClickEvent(button, () => {
                    this.togglePlay();
                }, {listenerSetter: this.listenerSetter});
            });
            if(this.pipButton) {
                attachClickEvent(this.pipButton, this.requestPictureInPicture, {listenerSetter: this.listenerSetter});
                this.debouncePipTime = 20;
                this.debouncedPip = debounce(this._onPip, this.debouncePipTime, false, true);
                this.addPipListeners(video);
            }
            if(!IS_TOUCH_SUPPORTED) {
                if(this.canPause) {
                    attachClickEvent(video, () => {
                        if(this.checkInteraction() || video.dataset.wasChangingSpeed) {
                            return;
                        }
                        this.togglePlay();
                    }, {listenerSetter: this.listenerSetter});
                }
                if(this.listenKeyboardEvents)
                    listenerSetter.add(getAppWindow().document)('keydown', (e) => {
                        if(overlayCounter.overlaysActive > 1 ||
                            this._inPip ||
                            getAppWindow().document.pictureInPictureElement === video ||
                            (this.listenKeyboardEvents === 'fullscreen' && !this.isFullScreen())) { // forward popup is active, etc
                            return;
                        }
                        const {key, code} = e;
                        let good = true;
                        if(code === 'KeyF') {
                            this.toggleFullScreen();
                        }
                        else if(code === 'KeyM') {
                            appMediaPlaybackController.muted = !appMediaPlaybackController.muted;
                        }
                        else if(code === 'Space' && this.canPause) {
                            this.togglePlay();
                        }
                        else if(e.altKey && (code === 'Equal' || code === 'Minus') && this.canSeek) {
                            const add = code === 'Equal' ? 1 : -1;
                            this.playbackRateButton.controls.changeRateByAmount(add);
                        }
                        else if(wrapper.classList.contains('ckin__fullscreen') && (key === 'ArrowLeft' || key === 'ArrowRight') && this.canSeek) {
                            if(key === 'ArrowLeft')
                                appMediaPlaybackController.seekBackward({action: 'seekbackward'});
                            else
                                appMediaPlaybackController.seekForward({action: 'seekforward'});
                        }
                        else {
                            good = false;
                        }
                        if(good) {
                            cancelEvent(e);
                            return false;
                        }
                    });
            }
            if(this.canPause) {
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
                if(!IS_TOUCH_SUPPORTED) {
                    this.toggleFullScreen();
                }
            });
            attachClickEvent(fullScreenButton, () => {
                this.toggleFullScreen();
            }, {listenerSetter: this.listenerSetter});
            addFullScreenListener(wrapper, () => this._onFullScreen(fullScreenButton), listenerSetter);
            this._onFullScreen(fullScreenButton, true);
            if(timeElapsed) {
                listenerSetter.add(video)('timeupdate', () => {
                    if(!video.paused && !this.isPlaying) {
                        console.warn('video: fixing missing play event');
                        simulateEvent(video, 'play');
                    }
                    timeElapsed.textContent = toHHMMSS(video.currentTime | 0);
                });
            }
            const onPlay = () => {
                wrapper.classList.add('played');
                if(!IS_TOUCH_SUPPORTED && !live) {
                    onPlayCallbacks.push(() => {
                        this.hideControls(true);
                    });
                }
                indexOfAndSplice(onPlayCallbacks, onPlay);
            };
            if(this.hadContainer) {
                onPlay();
            }
            onPlayCallbacks.push(onPlay);
            onPauseCallbacks.push(() => {
                this.showControls(false);
            });
            listenerSetter.add(appMediaPlaybackController)('playbackParams', () => {
                if(this.video.dataset.startedChangingSpeed)
                    return;
                this.playbackRateButton.controls.setPlayBackRate(appMediaPlaybackController.playbackRate);
            });
            if(live) {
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
        if(timeDuration) {
            if(video.duration || initDuration) {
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
        this.qualityLevelsButton = createQualityLevelsSwitchButton({skin: this.skin, video: this.video, onMenuToggle: this.onMenuToggle});
        return this.qualityLevelsButton.element;
    }
    async loadQualityLevels() {
        var _a;
        (_a = this.qualityLevelsButton) === null || _a === void 0 ? void 0 : _a.controls.loadQualityLevels();
    }
    checkInteraction() {
        var _a;
        if((_a = this.shouldEnableSoundOnClick) === null || _a === void 0 ? void 0 : _a.call(this)) {
            this.volumeSelector.setVolume({volume: 1, muted: false});
            return true;
        }
        return false;
    }
    addPipListeners(video) {
        this.listenerSetter.add(video)('enterpictureinpicture', this.onEnterPictureInPicture);
        this.listenerSetter.add(video)('leavepictureinpicture', this.onLeavePictureInPicture);
    }
    openElectronVideoPip() {
        var _a;
        if(this._electronPip) {
            try {
                this._electronPip.pipWin.focus();
            } catch(error) {}
            return true;
        }
        if(activeElectronPip) {
            activeElectronPip.close({closeViewer: true});
        }
        if(this.isFullScreen()) {
            (_a = this.onFullScreenToPip) === null || _a === void 0 ? void 0 : _a.call(this);
            cancelFullScreen();
        }
        const {width, height} = computeElectronPipSize(this.width, this.height);
        let pipWin;
        try {
            pipWin = window.open('about:blank', VIDEO_PIP_FRAME_NAME, `width=${width},height=${height}`);
        } catch(error) {
            return false;
        }
        if(!pipWin || !pipWin.document) {
            return false;
        }
        const doc = pipWin.document;
        doc.title = APP_TITLE;
        const style = doc.createElement('style');
        style.textContent =
            '*{box-sizing:border-box}' +
            'html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#000;color:#fff;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;user-select:none}' +
            '.ugram-pip{position:relative;width:100%;height:100%;background:#000;-webkit-app-region:drag;app-region:drag}' +
            '.ugram-pip video{width:100%;height:100%;object-fit:contain;display:block;background:#000}' +
            '.ugram-pip__top,.ugram-pip__bottom{position:absolute;left:0;right:0;display:flex;align-items:center;padding:8px 10px;opacity:0;transition:opacity .16s ease;pointer-events:none}' +
            '.ugram-pip:hover .ugram-pip__top,.ugram-pip:hover .ugram-pip__bottom,.ugram-pip.is-paused .ugram-pip__top,.ugram-pip.is-paused .ugram-pip__bottom{opacity:1;pointer-events:auto}' +
            '.ugram-pip__top{top:0;justify-content:space-between;background:linear-gradient(180deg,rgba(0,0,0,.72),rgba(0,0,0,0));-webkit-app-region:drag;app-region:drag}' +
            '.ugram-pip__brand{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600;letter-spacing:.01em;text-shadow:0 1px 2px rgba(0,0,0,.6)}' +
            '.ugram-pip__brand svg{color:#3390ec;flex:0 0 auto}' +
            '.ugram-pip__actions,.ugram-pip__controls-left{display:flex;align-items:center;gap:6px;-webkit-app-region:no-drag;app-region:no-drag}' +
            '.ugram-pip__btn{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border:0;border-radius:50%;background:rgba(24,24,24,.66);color:#fff;cursor:pointer;padding:0;-webkit-app-region:no-drag;app-region:no-drag;transition:background .12s ease}' +
            '.ugram-pip__btn:hover{background:rgba(255,255,255,.24)}' +
            '.ugram-pip__bottom{bottom:0;gap:8px;background:linear-gradient(0deg,rgba(0,0,0,.78),rgba(0,0,0,0));-webkit-app-region:no-drag;app-region:no-drag}' +
            '.ugram-pip__range{flex:1 1 auto;height:4px;accent-color:#3390ec;cursor:pointer;-webkit-app-region:no-drag;app-region:no-drag}' +
            '.ugram-pip__time{font-size:11px;font-variant-numeric:tabular-nums;opacity:.9;white-space:nowrap}';
        doc.head.append(style);

        const stage = doc.createElement('div');
        stage.className = 'ugram-pip';
        const topBar = doc.createElement('div');
        topBar.className = 'ugram-pip__top';
        const brand = doc.createElement('div');
        brand.className = 'ugram-pip__brand';
        const brandLabel = doc.createElement('span');
        brandLabel.textContent = APP_TITLE;
        brand.append(createPipIconSvg(doc, PIP_ICONS.brand), brandLabel);

        const topActions = doc.createElement('div');
        topActions.className = 'ugram-pip__actions';
        const backBtn = doc.createElement('button');
        backBtn.type = 'button';
        backBtn.className = 'ugram-pip__btn';
        backBtn.title = `Back to ${APP_TITLE}`;
        backBtn.setAttribute('aria-label', `Back to ${APP_TITLE}`);
        backBtn.append(createPipIconSvg(doc, PIP_ICONS.returnToTab));

        const closeBtn = doc.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'ugram-pip__btn';
        closeBtn.title = 'Close';
        closeBtn.setAttribute('aria-label', 'Close');
        closeBtn.append(createPipIconSvg(doc, PIP_ICONS.close));

        topActions.append(backBtn, closeBtn);
        topBar.append(brand, topActions);

        const bottomBar = doc.createElement('div');
        bottomBar.className = 'ugram-pip__bottom';
        const controlsLeft = doc.createElement('div');
        controlsLeft.className = 'ugram-pip__controls-left';

        let playBtn;
        if(this.canPause) {
            playBtn = doc.createElement('button');
            playBtn.type = 'button';
            playBtn.className = 'ugram-pip__btn';
            playBtn.title = 'Play / Pause';
            playBtn.setAttribute('aria-label', 'Play or Pause');
            controlsLeft.append(playBtn);
        }

        const muteBtn = doc.createElement('button');
        muteBtn.type = 'button';
        muteBtn.className = 'ugram-pip__btn';
        muteBtn.title = 'Mute / Unmute';
        muteBtn.setAttribute('aria-label', 'Mute or Unmute');
        controlsLeft.append(muteBtn);
        bottomBar.append(controlsLeft);

        let rangeInput;
        let timeLabel;
        if(!this.live) {
            rangeInput = doc.createElement('input');
            rangeInput.type = 'range';
            rangeInput.className = 'ugram-pip__range';
            rangeInput.min = '0';
            rangeInput.max = '1000';
            rangeInput.value = '0';
            timeLabel = doc.createElement('span');
            timeLabel.className = 'ugram-pip__time';
            timeLabel.textContent = '0:00 / 0:00';
            bottomBar.append(rangeInput, timeLabel);
        }

        const video = this.video;
        const placeholder = document.createComment('ugram-video-pip');
        const prevInlineStyle = video.getAttribute('style');
        const wasPlaying = !video.paused;
        video.before(placeholder);
        stage.append(video, topBar, bottomBar);
        doc.body.replaceChildren(stage);
        video.style.width = '100%';
        video.style.height = '100%';
        video.style.objectFit = 'contain';
        video.style.display = 'block';
        if(wasPlaying && video.paused) {
            safePlay(video);
        }

        const syncPlaybackUi = () => {
            stage.classList.toggle('is-paused', !!video.paused);
            if(playBtn) {
                playBtn.replaceChildren(createPipIconSvg(doc, video.paused ? PIP_ICONS.play : PIP_ICONS.pause));
            }
            const isMuted = video.muted || video.volume === 0;
            muteBtn.replaceChildren(createPipIconSvg(doc, isMuted ? PIP_ICONS.volumeOff : PIP_ICONS.volumeOn));
            if(rangeInput && timeLabel) {
                const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
                const cur = Number.isFinite(video.currentTime) ? video.currentTime : 0;
                rangeInput.value = dur > 0 ? String(Math.round((cur / dur) * 1000)) : '0';
                timeLabel.textContent = `${toHHMMSS(cur | 0)} / ${toHHMMSS(Math.round(dur))}`;
            }
        };

        let closed = false;
        const close = ({closeViewer = false, silent = false} = {}) => {
            if(closed) {
                return;
            }
            closed = true;
            video.removeEventListener('play', syncPlaybackUi);
            video.removeEventListener('pause', syncPlaybackUi);
            video.removeEventListener('volumechange', syncPlaybackUi);
            video.removeEventListener('timeupdate', syncPlaybackUi);
            video.removeEventListener('loadedmetadata', syncPlaybackUi);
            video.removeEventListener('durationchange', syncPlaybackUi);
            video.removeEventListener('dblclick', onVideoDblClick);
            pipWin.removeEventListener('pagehide', onPipWindowClose);
            pipWin.removeEventListener('beforeunload', onPipWindowClose);
            pipWin.removeEventListener('keydown', onPipKeyDown);
            window.removeEventListener('beforeunload', onOpenerUnload);
            if(this._electronPip === controller) {
                this._electronPip = undefined;
            }
            if(activeElectronPip === controller) {
                activeElectronPip = null;
            }
            const keepPlaying = !closeViewer && !video.paused;
            if(closeViewer && this.canPause) {
                video.pause();
            }
            if(prevInlineStyle === null) {
                video.removeAttribute('style');
            } else {
                video.setAttribute('style', prevInlineStyle);
            }
            if(placeholder.parentNode) {
                placeholder.replaceWith(video);
            } else if(this.wrapper && this.wrapper.isConnected) {
                this.wrapper.prepend(video);
            }
            if(keepPlaying && video.paused) {
                safePlay(video);
            }
            this._suppressNativeLeavePip = true;
            try {
                video.dispatchEvent(new Event('leavepictureinpicture'));
            } finally {
                this._suppressNativeLeavePip = false;
            }
            if(!silent) {
                this._onPip(false);
                if(closeViewer) {
                    this.onPipClose?.();
                } else {
                    window.electronHelpers?.pip?.focusMainWindow?.();
                }
            } else {
                this._inPip = false;
                this.wrapper.style.visibility = '';
            }
            try {
                if(!pipWin.closed) {
                    pipWin.close();
                }
            } catch(error) {}
        };

        const onPipWindowClose = () => close({closeViewer: true});
        const onVideoDblClick = () => close({closeViewer: false});
        const onOpenerUnload = () => close({closeViewer: false, silent: true});
        const onPipKeyDown = (event) => {
            if(event.code === 'Space' && this.canPause) {
                event.preventDefault();
                this.togglePlay();
            } else if(event.code === 'KeyM') {
                event.preventDefault();
                video.muted = !video.muted;
            } else if(event.code === 'Escape') {
                event.preventDefault();
                close({closeViewer: false});
            }
        };

        backBtn.addEventListener('click', () => close({closeViewer: false}));
        closeBtn.addEventListener('click', () => close({closeViewer: true}));
        video.addEventListener('dblclick', onVideoDblClick);
        if(playBtn) {
            playBtn.addEventListener('click', () => this.togglePlay());
        }
        muteBtn.addEventListener('click', () => {
            if(video.muted || video.volume === 0) {
                video.muted = false;
                if(video.volume === 0) {
                    video.volume = 1;
                }
            } else {
                video.muted = true;
            }
        });
        if(rangeInput) {
            rangeInput.addEventListener('input', () => {
                const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
                if(dur > 0) {
                    setCurrentTime(video, (Number(rangeInput.value) / 1000) * dur);
                }
            });
        }

        video.addEventListener('play', syncPlaybackUi);
        video.addEventListener('pause', syncPlaybackUi);
        video.addEventListener('volumechange', syncPlaybackUi);
        video.addEventListener('timeupdate', syncPlaybackUi);
        video.addEventListener('loadedmetadata', syncPlaybackUi);
        video.addEventListener('durationchange', syncPlaybackUi);
        pipWin.addEventListener('pagehide', onPipWindowClose);
        pipWin.addEventListener('beforeunload', onPipWindowClose);
        pipWin.addEventListener('keydown', onPipKeyDown);
        window.addEventListener('beforeunload', onOpenerUnload);
        syncPlaybackUi();

        const controller = {pipWin, close};
        this._electronPip = controller;
        activeElectronPip = controller;
        this.checkInteraction();
        this._onPip(true);
        return true;
    }
    togglePlay(isPaused = this.video.paused) {
        this.video[isPaused ? 'play' : 'pause']();
    }
    buildControls() {
        const skin = this.skin;
        if(skin === 'default') {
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
        if(getFullScreenElement() === this.wrapper) {
            this.toggleFullScreen();
        }
    }
    toggleFullScreen() {
        const player = this.wrapper;
        // * https://caniuse.com/#feat=fullscreen
        if(IS_APPLE_MOBILE) {
            const video = this.video;
            video.webkitEnterFullscreen();
            video.enterFullscreen();
            return;
        }
        if(!isFullScreen()) {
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
            if(isClientPipOpen()) {
                toastNew({langPackKey: 'ClientPip.FullscreenHint'});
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
        if(!isFull) {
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
        if(this._electronPip) {
            this._electronPip.close({closeViewer: false, silent: true});
        }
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
