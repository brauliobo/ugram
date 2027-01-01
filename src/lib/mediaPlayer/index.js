import appMediaPlaybackController from '@components/appMediaPlaybackController';
import {IS_APPLE_MOBILE} from '@environment/userAgent';
import {getAppWindow, getOverlayRoot} from '@helpers/appWindow';
import ListenerSetter from '@helpers/listenerSetter';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import ControlsHover from '@helpers/dom/controlsHover';
import {cancelFullScreen, getFullScreenElement, isFullScreen, requestFullScreen} from '@helpers/dom/fullScreen';
import {isClientPipOpen} from '@components/clientPip';
import {toastNew} from '@components/toast';
import MediaProgressLine from '@components/mediaProgressLine';
import debounce from '@helpers/schedulers/debounce';
import onMediaLoad from '@helpers/onMediaLoad';
import safePlay, {pauseMedia} from '@helpers/dom/safePlay';
import Icon from '@components/icon';
import setCurrentTime from '@helpers/dom/setCurrentTime';
import toHHMMSS from '@helpers/string/toHHMMSS';
import {i18n} from '@lib/langPack';
import {numberThousandSplitterForWatching} from '@helpers/number/numberThousandSplitter';
import createCanvasStream from '@helpers/canvas/createCanvasStream';
import {createQualityLevelsSwitchButton} from '@lib/mediaPlayer/qualityLevelsSwitchButton';
import {createPreview} from '@lib/mediaPlayer/preview';
import {
  computeElectronPipSize,
  resolveVideoPipTitle
} from '@lib/mediaPlayer/parts/pipTitle';
import {isElectronPipSupported} from '@/ugram/platform';
import {setupElectronPipSession} from '@lib/mediaPlayer/parts/electronPipSession';
import {buildControlsHtml, stylePlayerControls} from '@lib/mediaPlayer/parts/playerControls';
import {getEffectiveMediaDuration} from '@lib/mediaPlayer/parts/codecFallback';
import backend from '@backend';
import host from '@/host';

const VIDEO_PIP_FRAME_NAME = 'ugram-video-pip';
const activeElectronPipRef = {current: null};

export {resolveVideoPipTitle};

export default class VideoPlayer extends ControlsHover {
  constructor({
    video,
    container,
    play = false,
    streamable = false,
    duration,
    live,
    width,
    height,
    title,
    videoTimestamps,
    onMenuToggle,
    onTimePreviewToggle,
    onPip,
    onPipClose,
    listenKeyboardEvents,
    useGlobalVolume,
    onVolumeChange,
    onFullScreen,
    onFullScreenToPip,
    shouldEnableSoundOnClick,
    storyboard
  }) {
    super();
    this._inPip = false;
    this._onPip = (pip) => {
      this._inPip = pip;
      this.wrapper.style.visibility = pip && !this._electronPip ? 'hidden' : '';
      this.onPip?.(pip);
    };
    this.onEnterPictureInPictureLeave = (e) => {
      const onPause = () => {
        clearTimeout(timeout);
        this.onPipClose?.();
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
      if(this._electronPip) {
        this._electronPip.close({closeViewer: false});
        return;
      }
      if(isElectronPipSupported() && this.openElectronVideoPip()) {
        return;
      }
      if(this.video.duration) {
        if(this.isFullScreen()) {
          this.onFullScreenToPip?.();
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
    this.wrapper = container ?? document.createElement('div');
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
        if(this.video.paused) {
          return false;
        }
        if(this.playbackRateButton?.controls.isMenuOpen()) {
          return false;
        }
        if(this.qualityLevelsButton?.controls.isMenuOpen()) {
          return false;
        }
        return true;
      },
      canShowControls: () => {
        if(this.speedDragHandler?.controls.isChangingSpeed()) {
          return false;
        }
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
        appendToTimeElement: this.preview?.element,
        onSeekStart: () => {
          this.wrapper.classList.add('is-seeking');
        },
        onSeekEnd: () => {
          this.wrapper.classList.remove('is-seeking');
        },
        onHover: (value) => {
          if(this.previewParams) {
            this.preview.controls.setTime(value * getEffectiveMediaDuration(this.video));
            this.preview.controls.setVisible(true);
          }
          this.onTimePreviewToggle?.(true);
        },
        onPointerOut: () => {
          if(this.previewParams) {
            this.preview.controls.setVisible(false);
          }
          this.onTimePreviewToggle?.(false);
        }
      });
      this.progress.setMedia({
        media: video,
        streamable,
        duration: duration || video._ugramTranscode?.duration
      });
      controls.prepend(this.progress.container);
    }
    if(play) {
      safePlay(video, {explicit: true}).catch((err) => {
        if(err.name !== 'NotAllowedError') throw err;
        video.muted = true;
        video.autoplay = true;
        return safePlay(video, {explicit: true});
      }).finally(() => {
        this.setIsPlaying(!this.video.paused);
      });
    } else {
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
    stylePlayerControls(this, initDuration);
  }

  createQualityLevelsButton() {
    this.qualityLevelsButton = createQualityLevelsSwitchButton({skin: this.skin, video: this.video, onMenuToggle: this.onMenuToggle});
    return this.qualityLevelsButton.element;
  }

  async loadQualityLevels() {
    this.qualityLevelsButton?.controls.loadQualityLevels();
  }

  checkInteraction() {
    if(this.shouldEnableSoundOnClick?.()) {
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
    if(this._electronPip) {
      try {
        this._electronPip.pipWin.focus();
      } catch(error) {}
      return true;
    }
    if(activeElectronPipRef.current) {
      activeElectronPipRef.current.close({closeViewer: true});
    }
    if(this.isFullScreen()) {
      this.onFullScreenToPip?.();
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

    return setupElectronPipSession(this, {
      pipWin,
      doc,
      pipTitle,
      activeRef: activeElectronPipRef
    });
  }

  togglePlay(isPaused = this.video.paused) {
    if(isPaused) safePlay(this.video, {explicit: true});
    else pauseMedia(this.video);
  }

  buildControls() {
    return buildControlsHtml(this.skin, this.live);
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
    if(IS_APPLE_MOBILE) {
      const video = this.video;
      video.webkitEnterFullscreen();
      video.enterFullscreen();
      return;
    }
    if(!isFullScreen()) {
      if(isClientPipOpen()) {
        toastNew({langPackKey: 'ClientPip.FullscreenHint'});
        return;
      }
      requestFullScreen(player);
      this.checkInteraction();
    } else {
      cancelFullScreen();
    }
  }

  toggleActivity(active) {
    host.workers.setUninterruptibleActivity({
      activity: 'UsingVideoPlayer',
      active
    });
  }

  isFullScreen() {
    return isFullScreen();
  }

  _onFullScreen(fullScreenButton, noEvent) {
    const isFull = isFullScreen();
    this.wrapper.classList.toggle('ckin__fullscreen', isFull);
    if(!isFull) {
      fullScreenButton.replaceChildren(Icon('fullscreen'));
      fullScreenButton.setAttribute('title', 'Full Screen');
    } else {
      fullScreenButton.replaceChildren(Icon('smallscreen'));
      fullScreenButton.setAttribute('title', 'Exit Full Screen');
    }
    !noEvent && this.onFullScreen?.(isFull);
  }

  dimBackground() {
    this.wrapper.classList.add('dim-background');
  }

  setTimestamp(timestamp) {
    if(this.video._ugramTranscode) {
      this.video._ugramTranscode.seekTo(timestamp);
    } else {
      setCurrentTime(this.video, timestamp);
    }
    this.togglePlay(true);
  }

  syncTranscodeDuration() {
    if(!this.video?._ugramTranscode) {
      return;
    }
    const totalDuration = getEffectiveMediaDuration(this.video);
    if(totalDuration > 0) {
      this.progress?.setSeekMax(totalDuration);
      if(this.timeDuration) {
        this.timeDuration.textContent = toHHMMSS(Math.round(totalDuration));
      }
    }
  }

  cleanup() {
    if(this._electronPip) {
      this._electronPip.close({closeViewer: false, silent: true});
    }
    super.cleanup();
    this.listenerSetter.removeAll();
    this.progress?.removeListeners();
    this.volumeSelector?.removeListeners();
    this.qualityLevelsButton?.dispose();
    this.playbackRateButton?.dispose();
    this.speedDragHandler?.dispose();
    this.preview?.dispose();
    this.onMenuToggle =
      this.onTimePreviewToggle =
        this.onPip =
          this.onVolumeChange =
            this.onFullScreen =
              this.onFullScreenToPip =
                this.shouldEnableSoundOnClick =
                  undefined;
    this.progress?.cleanup();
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
