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
import {APP_TITLE, sanitizeAppTitle} from '@config/app';
import {BRAND_LOGO_SVG_PATH} from '@config/brand';
import mirrorDocumentStyles from '@helpers/dom/mirrorDocumentStyles';
import {createQualityLevelsSwitchButton} from './qualityLevelsSwitchButton';
import {createPlaybackRateButton} from './playbackRateButton';
import {createSpeedDragHandler} from './speedDragHandler';
import {createPreview} from './preview';

const VIDEO_PIP_FRAME_NAME = 'ugram-video-pip';
const PIP_TITLE_MAX_LENGTH = 120;
let activeElectronPip = null;

function extractFirstNonEmptyLine(text) {
    if(typeof text !== 'string') {
        return '';
    }
    for(const line of text.split(/\r?\n/)) {
        const trimmed = line.replace(/[ \t]+/g, ' ').trim();
        if(trimmed) {
            return trimmed;
        }
    }
    return '';
}

function clampPipTitle(text, maxLength = PIP_TITLE_MAX_LENGTH) {
    if(text.length <= maxLength) {
        return text;
    }
    return `${text.slice(0, maxLength - 1).trimEnd()}…`;
}

function getMediaFileName(media) {
    if(!media || typeof media !== 'object') {
        return '';
    }
    if(typeof media.file_name === 'string' && media.file_name.trim()) {
        return media.file_name;
    }
    if(Array.isArray(media.attributes)) {
        const filenameAttr = media.attributes.find((attr) => attr?._ === 'documentAttributeFilename' && typeof attr.file_name === 'string' && attr.file_name.trim());
        if(filenameAttr) {
            return filenameAttr.file_name;
        }
    }
    return '';
}

export function resolveVideoPipTitle({title, message, media, fallback = APP_TITLE} = {}) {
    const candidates = [
        title,
        message?.message,
        getMediaFileName(media)
    ];
    for(const raw of candidates) {
        const firstLine = extractFirstNonEmptyLine(raw);
        if(!firstLine) {
            continue;
        }
        const sanitized = sanitizeAppTitle(firstLine, '');
        if(sanitized) {
            return clampPipTitle(sanitized);
        }
    }
    return fallback;
}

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

function createPipIconSvg(doc, pathD, className) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = doc.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('aria-hidden', 'true');
    if(className) {
        svg.setAttribute('class', className);
    }
    const path = doc.createElementNS(svgNS, 'path');
    path.setAttribute('d', pathD);
    svg.append(path);
    return svg;
}

const PIP_ICONS = {
    returnToTab: 'M19 5H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 12H5V7h14v10zm-8-7l-4 3 4 3v-2h5v-2h-5v-2z',
    close: 'M18.3 5.71L12 12l6.3 6.29-1.41 1.42L10.59 13.4 4.29 19.71 2.88 18.29 9.17 12 2.88 5.71 4.29 4.29 10.59 10.6 16.89 4.29z'
};
export default class VideoPlayer extends ControlsHover {
    constructor({video, container, play = false, streamable = false, duration, live, width, height, title, videoTimestamps, onMenuToggle, onTimePreviewToggle, onPip, onPipClose, listenKeyboardEvents, useGlobalVolume, onVolumeChange, onFullScreen, onFullScreenToPip, shouldEnableSoundOnClick, storyboard}) {
        var _a;
        super();
        this._inPip = false;
        this._onPip = (pip) => {
            var _a;
            this._inPip = pip;
            this.wrapper.style.visibility = pip && !this._electronPip ? 'hidden' : '';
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
            if(this._electronPip) {
                this._electronPip.close({closeViewer: false});
                return;
            }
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
        this.title = resolveVideoPipTitle({title});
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
            showOnLeaveToClassName: ['media-viewer-caption', 'media-viewer-topbar', 'playback-speed-menu'],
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
            const fullScreenButton = ButtonIcon(` ${skin}__button ckin__fullscreen-btn`, {noRipple: true});
            rightControls.append(...[
                (_a = this.playbackRateButton) === null || _a === void 0 ? void 0 : _a.element,
                this.createQualityLevelsButton(),
                this.pipButton,
                fullScreenButton
            ].filter(Boolean));
            const timeElapsed = this.timeElapsed = wrapper.querySelector('.ckin__time-elapsed');
            timeDuration = this.timeDuration = wrapper.querySelector('.ckin__time-duration');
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
                }, {listenerSetter: this.listenerSetter, ignoreMove: true});
            });
            if(this.pipButton) {
                attachClickEvent(this.pipButton, this.requestPictureInPicture, {listenerSetter: this.listenerSetter, ignoreMove: true});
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
            }, {listenerSetter: this.listenerSetter, ignoreMove: true});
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
        this.playbackRateButton?.controls?.close?.();
        this.speedDragHandler?.controls?.cancel?.();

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
        const pipTitle = resolveVideoPipTitle({title: this.title});
        if(document.baseURI) {
            const base = doc.createElement('base');
            base.href = document.baseURI;
            doc.head.append(base);
        }
        doc.title = pipTitle;

        const disposeStyles = mirrorDocumentStyles(document, doc);
        doc.documentElement.classList.add('ugram-pip-window');
        doc.body.classList.add('ugram-pip-body');

        const baseStyle = doc.createElement('style');
        baseStyle.textContent =
            'html.ugram-pip-window,body.ugram-pip-body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#000}';
        doc.head.append(baseStyle);

        const topBar = doc.createElement('div');
        topBar.className = 'ugram-pip__top ckin__controls';
        topBar.dataset.testid = 'pip-topbar';

        const titleGroup = doc.createElement('div');
        titleGroup.className = 'ugram-pip__title-group';
        const brandIcon = doc.createElement('img');
        brandIcon.className = 'ugram-pip__brand-icon';
        brandIcon.src = BRAND_LOGO_SVG_PATH;
        brandIcon.alt = '';
        brandIcon.setAttribute('aria-hidden', 'true');
        const titleEl = doc.createElement('span');
        titleEl.className = 'ugram-pip__title';
        titleEl.dataset.testid = 'pip-title';
        titleEl.textContent = pipTitle;
        titleEl.title = pipTitle;
        titleGroup.append(brandIcon, titleEl);

        const topActions = doc.createElement('div');
        topActions.className = 'ugram-pip__actions';
        const backBtn = doc.createElement('button');
        backBtn.type = 'button';
        backBtn.className = 'ugram-pip__btn';
        backBtn.dataset.testid = 'pip-return';
        backBtn.title = `Back to ${APP_TITLE}`;
        backBtn.setAttribute('aria-label', `Back to ${APP_TITLE}`);
        backBtn.append(createPipIconSvg(doc, PIP_ICONS.returnToTab));

        const closeBtn = doc.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'ugram-pip__btn';
        closeBtn.dataset.testid = 'pip-close';
        closeBtn.title = 'Close';
        closeBtn.setAttribute('aria-label', 'Close');
        closeBtn.append(createPipIconSvg(doc, PIP_ICONS.close));

        topActions.append(backBtn, closeBtn);
        topBar.append(titleGroup, topActions);

        const video = this.video;
        const wasPlaying = !video.paused;
        const videoPlaceholder = document.createComment('ugram-video-pip-video');
        const wrapperPlaceholder = document.createComment('ugram-video-pip-wrapper');
        video.before(videoPlaceholder);
        this.wrapper.before(wrapperPlaceholder);

        // Keep the real <video> rendered inside the opener document so Blink never
        // triggers DidMoveToNewDocument (which tears down ServiceWorker/MSE playback).
        const keeper = document.createElement('div');
        keeper.className = 'ugram-pip-video-keeper';
        keeper.setAttribute('aria-hidden', 'true');
        keeper.append(video);
        document.body.append(keeper);
        if(wasPlaying && video.paused) {
            safePlay(video);
        }

        const mirrorVideo = doc.createElement('video');
        mirrorVideo.className = 'ckin__video ugram-pip__mirror-video';
        mirrorVideo.dataset.testid = 'pip-mirror-video';
        mirrorVideo.muted = true;
        mirrorVideo.autoplay = true;
        mirrorVideo.playsInline = true;
        mirrorVideo.disablePictureInPicture = true;

        videoPlaceholder.after(mirrorVideo);
        this.wrapper.classList.add('ckin__pip');
        this.wrapper.append(topBar);
        doc.body.replaceChildren(this.wrapper);

        let closed = false;
        let mirrorStream = null;

        const captureVideoPoster = () => {
            if(closed || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
                return;
            }
            try {
                const canvas = document.createElement('canvas');
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                const ctx = canvas.getContext('2d');
                if(ctx) {
                    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                    mirrorVideo.poster = canvas.toDataURL('image/jpeg', 0.85);
                }
            } catch(error) {}
        };

        const ensureMirrorPlaying = () => {
            if(closed || !mirrorVideo.srcObject) {
                return;
            }
            if(mirrorVideo.paused) {
                const playPromise = mirrorVideo.play?.();
                playPromise?.catch?.(() => {});
            }
        };

        const syncMirrorTracks = (sourceStream) => {
            if(closed || !sourceStream) {
                return;
            }
            const videoTracks = typeof sourceStream.getVideoTracks === 'function' ?
                sourceStream.getVideoTracks() :
                [];
            if(videoTracks.length && typeof MediaStream === 'function') {
                mirrorVideo.srcObject = new MediaStream(videoTracks);
            } else {
                mirrorVideo.srcObject = sourceStream;
            }
            ensureMirrorPlaying();
        };

        const onStreamAddTrack = () => {
            syncMirrorTracks(mirrorStream);
        };

        const attachMirrorStream = () => {
            if(closed) {
                return;
            }
            captureVideoPoster();
            const captureFn = typeof video.captureStream === 'function' ?
                video.captureStream :
                typeof video.mozCaptureStream === 'function' ?
                    video.mozCaptureStream :
                    null;
            if(!captureFn) {
                return;
            }
            try {
                const hasLiveVideoTrack = mirrorStream?.getVideoTracks?.().some((track) => track.readyState === 'live');
                if(!hasLiveVideoTrack) {
                    mirrorStream?.removeEventListener?.('addtrack', onStreamAddTrack);
                    const captured = captureFn.call(video);
                    if(captured) {
                        mirrorStream = captured;
                        captured.addEventListener?.('addtrack', onStreamAddTrack);
                        syncMirrorTracks(captured);
                    }
                } else {
                    ensureMirrorPlaying();
                }
            } catch(error) {
                captureVideoPoster();
            }
        };

        const onVideoSeeked = () => {
            if(video.paused) {
                captureVideoPoster();
            }
        };

        const onMirrorClick = () => {
            if(!this.canPause || this.checkInteraction() || video.dataset.wasChangingSpeed) {
                return;
            }
            this.togglePlay();
        };

        const onMirrorDblClick = () => close({closeViewer: false});
        const onMirrorContextMenu = (event) => event.preventDefault();
        const onPipWindowClose = () => close({closeViewer: true});
        const onOpenerUnload = () => close({closeViewer: false, silent: true});
        const onPipKeyDown = (event) => {
            const target = event.target;
            const inInteractiveMenu = target?.closest?.('.playback-speed-menu, .quality-levels-menu');
            if(event.code === 'Escape') {
                if(this.playbackRateButton?.controls?.isMenuOpen?.()) {
                    return;
                }
                event.preventDefault();
                close({closeViewer: false});
                return;
            }
            if(inInteractiveMenu) {
                return;
            }
            if(event.code === 'Space' && this.canPause && !target?.closest?.('button, input')) {
                event.preventDefault();
                this.togglePlay();
            } else if(event.code === 'KeyM') {
                event.preventDefault();
                if(this.useGlobalVolume) {
                    appMediaPlaybackController.muted = !appMediaPlaybackController.muted;
                } else {
                    video.muted = !video.muted;
                }
            } else if(event.altKey && (event.code === 'Equal' || event.code === 'Minus') && this.canSeek) {
                event.preventDefault();
                this.playbackRateButton?.controls?.changeRateByAmount?.(event.code === 'Equal' ? 1 : -1);
            } else if((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && this.canSeek && !target?.closest?.('input')) {
                event.preventDefault();
                const delta = event.key === 'ArrowLeft' ? -5 : 5;
                const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
                const nextTime = Math.max(0, duration > 0 ? Math.min(duration, video.currentTime + delta) : video.currentTime + delta);
                setCurrentTime(video, nextTime);
            }
        };

        const close = ({closeViewer = false, silent = false} = {}) => {
            if(closed) {
                return;
            }
            closed = true;
            this.playbackRateButton?.controls?.close?.();
            video.removeEventListener('play', attachMirrorStream);
            video.removeEventListener('playing', attachMirrorStream);
            video.removeEventListener('loadedmetadata', attachMirrorStream);
            video.removeEventListener('loadeddata', attachMirrorStream);
            video.removeEventListener('canplay', attachMirrorStream);
            video.removeEventListener('seeked', onVideoSeeked);
            mirrorStream?.removeEventListener?.('addtrack', onStreamAddTrack);
            mirrorVideo.removeEventListener('click', onMirrorClick);
            mirrorVideo.removeEventListener('dblclick', onMirrorDblClick);
            mirrorVideo.removeEventListener('contextmenu', onMirrorContextMenu);
            pipWin.removeEventListener('pagehide', onPipWindowClose);
            pipWin.removeEventListener('beforeunload', onPipWindowClose);
            pipWin.removeEventListener('keydown', onPipKeyDown);
            window.removeEventListener('beforeunload', onOpenerUnload);

            try {
                mirrorVideo.pause?.();
                mirrorVideo.srcObject = null;
                mirrorVideo.removeAttribute('poster');
                mirrorStream?.getTracks?.().forEach((track) => {
                    try {
                        track.stop?.();
                    } catch(error) {}
                });
            } catch(error) {}
            mirrorStream = null;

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

            topBar.remove();
            mirrorVideo.remove();
            this.wrapper.classList.remove('ckin__pip');

            if(wrapperPlaceholder.parentNode) {
                wrapperPlaceholder.replaceWith(this.wrapper);
            }
            if(videoPlaceholder.parentNode) {
                videoPlaceholder.replaceWith(video);
            } else if(this.wrapper && this.wrapper.isConnected) {
                this.wrapper.prepend(video);
            }
            keeper.remove();
            disposeStyles();

            if(keepPlaying && video.paused) {
                safePlay(video);
            }
            if(keepPlaying) {
                this.progress?.onPlay?.();
            } else {
                this.progress?.setProgress?.();
            }
            this.progress?.setTimestampsClipPath?.();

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

        backBtn.addEventListener('click', () => close({closeViewer: false}));
        closeBtn.addEventListener('click', () => close({closeViewer: true}));
        mirrorVideo.addEventListener('click', onMirrorClick);
        mirrorVideo.addEventListener('dblclick', onMirrorDblClick);
        mirrorVideo.addEventListener('contextmenu', onMirrorContextMenu);

        video.addEventListener('play', attachMirrorStream);
        video.addEventListener('playing', attachMirrorStream);
        video.addEventListener('loadedmetadata', attachMirrorStream);
        video.addEventListener('loadeddata', attachMirrorStream);
        video.addEventListener('canplay', attachMirrorStream);
        video.addEventListener('seeked', onVideoSeeked);
        pipWin.addEventListener('pagehide', onPipWindowClose);
        pipWin.addEventListener('beforeunload', onPipWindowClose);
        pipWin.addEventListener('keydown', onPipKeyDown);
        window.addEventListener('beforeunload', onOpenerUnload);

        attachMirrorStream();
        if(this.timeElapsed) {
            this.timeElapsed.textContent = toHHMMSS(video.currentTime | 0);
        }
        if(this.timeDuration && Number.isFinite(video.duration) && video.duration > 0) {
            this.timeDuration.textContent = toHHMMSS(Math.round(video.duration));
        }
        if(!video.paused) {
            this.progress?.onPlay?.();
        } else {
            this.progress?.setProgress?.();
        }
        this.progress?.setTimestampsClipPath?.();
        this.showControls(!video.paused);

        const controller = {pipWin, mirrorVideo, keeper, title: pipTitle, close};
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
        if(this._electronPip) {
            this._electronPip.close({closeViewer: false});
            return;
        }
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
