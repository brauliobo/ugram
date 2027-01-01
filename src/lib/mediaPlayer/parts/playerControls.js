import appMediaPlaybackController from '@components/appMediaPlaybackController';
import {IS_MOBILE} from '@environment/userAgent';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import cancelEvent from '@helpers/dom/cancelEvent';
import {getAppWindow} from '@helpers/appWindow';
import {addFullScreenListener} from '@helpers/dom/fullScreen';
import toHHMMSS from '@helpers/string/toHHMMSS';
import VolumeSelector from '@components/volumeSelector';
import debounce from '@helpers/schedulers/debounce';
import overlayCounter from '@helpers/overlayCounter';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import ButtonIcon from '@components/buttonIcon';
import Button from '@components/button';
import {i18n} from '@lib/langPack';
import simulateEvent from '@helpers/dom/dispatchEvent';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import clamp from '@helpers/number/clamp';
import setCurrentTime from '@helpers/dom/setCurrentTime';
import {createPlaybackRateButton} from '@lib/mediaPlayer/playbackRateButton';
import {createSpeedDragHandler} from '@lib/mediaPlayer/speedDragHandler';
import {isElectronPipSupported} from '@lib/mediaPlayer/parts/pipTitle';
import {createSubtitlesButton, createSubtitlesController} from '@lib/mediaPlayer/parts/subtitles';
import {
  getEffectiveMediaCurrentTime,
  getEffectiveMediaDuration
} from '@lib/mediaPlayer/parts/codecFallback';

export const VIDEO_FRAME_STEP_SECONDS = 1 / 30;
const FRAME_STEP_OSD_DURATION_MS = 900;

function isEditableKeyboardTarget(target) {
  if(!target || typeof target !== 'object') {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!target.isContentEditable;
}

function ensureFrameStepOsd(player) {
  if(player._frameStepOsdEl?.isConnected) {
    return player._frameStepOsdEl;
  }
  const doc = player.wrapper?.ownerDocument || document;
  const el = doc.createElement('div');
  el.className = 'ckin__frame-step-osd';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.setAttribute('data-testid', 'frame-step-osd');
  el.dataset.visible = 'false';
  Object.assign(el.style, {
    position: 'absolute',
    top: 'var(--ds-space-4)',
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: '7',
    padding: 'var(--ds-space-1) var(--ds-space-2-5)',
    borderRadius: 'var(--ds-radius-pill)',
    background: 'rgba(0, 0, 0, .64)',
    color: 'var(--ds-on-accent)',
    fontSize: 'var(--ds-text-xs)',
    fontWeight: 'var(--ds-weight-semibold)',
    lineHeight: 'var(--ds-leading-tight)',
    pointerEvents: 'none',
    whiteSpace: 'nowrap',
    opacity: '0',
    transition: 'opacity var(--ds-duration-fast) var(--ds-ease-standard)'
  });
  player.wrapper?.append(el);
  player._frameStepOsdEl = el;
  return el;
}

function showFrameStepOsd(player, text) {
  const el = ensureFrameStepOsd(player);
  el.textContent = text;
  el.dataset.visible = 'true';
  el.style.opacity = '1';
  if(player._frameStepOsdTimeout) {
    clearTimeout(player._frameStepOsdTimeout);
  }
  player._frameStepOsdTimeout = window.setTimeout(() => {
    player._frameStepOsdTimeout = 0;
    el.dataset.visible = 'false';
    el.style.opacity = '0';
  }, FRAME_STEP_OSD_DURATION_MS);
}

export function stepVideoFrame(player, direction) {
  const video = player?.video;
  if(!video || !video.paused || !player.canSeek) {
    return false;
  }
  const step = direction >= 0 ? VIDEO_FRAME_STEP_SECONDS : -VIDEO_FRAME_STEP_SECONDS;
  const current = getEffectiveMediaCurrentTime(video);
  const effectiveDuration = getEffectiveMediaDuration(video);
  const maxTime = effectiveDuration > 0 ? effectiveDuration : Infinity;
  const nextTime = clamp(current + step, 0, maxTime);
  if(video._ugramTranscode) {
    video._ugramTranscode.seekTo(nextTime);
  } else {
    setCurrentTime(video, nextTime);
  }
  if(player.timeElapsed) {
    player.timeElapsed.textContent = toHHMMSS(getEffectiveMediaCurrentTime(video) | 0);
  }
  showFrameStepOsd(player, direction >= 0 ? '+1 frame' : '-1 frame');
  return true;
}

export function stylePlayerControls(player, initDuration) {
  const {wrapper, video, skin, listenerSetter, live} = player;
  wrapper.classList.add(skin);
  if(live) {
    wrapper.classList.add(`${skin}-live`);
  }
  const html = player.buildControls();
  wrapper.insertAdjacentHTML('beforeend', html);
  let timeDuration;
  const onPlayCallbacks = [], onPauseCallbacks = [];
  const cleanupCallbacks = [];
  const originalCleanup = typeof player.cleanup === 'function' ? player.cleanup.bind(player) : undefined;
  if(originalCleanup) {
    player.cleanup = () => {
      while(cleanupCallbacks.length) {
        const fn = cleanupCallbacks.pop();
        try {
          fn();
        } catch{}
      }
      return originalCleanup();
    };
  }
  cleanupCallbacks.push(() => {
    if(player._frameStepOsdTimeout) {
      clearTimeout(player._frameStepOsdTimeout);
      player._frameStepOsdTimeout = 0;
    }
    player._frameStepOsdEl?.remove();
    player._frameStepOsdEl = undefined;
  });
  if(skin === 'default') {
    if(player.canPause) {
      const mainToggle = player.mainToggle = Button(`${skin}__button--big toggle`, {noRipple: true, icon: 'play'});
      wrapper.firstElementChild.after(mainToggle);
    }
    const leftControls = wrapper.querySelector('.left-controls');
    if(live) {
      player.toggles = [];
    } else {
      const leftToggle = ButtonIcon(` ${skin}__button toggle`, {noRipple: true});
      leftControls.prepend(leftToggle);
      player.toggles = [leftToggle];
    }
    const rightControls = wrapper.querySelector('.right-controls');
    if(!live) {
      player.playbackRateButton = createPlaybackRateButton({skin: player.skin, onMenuToggle: player.onMenuToggle});
      player.subtitlesController = createSubtitlesController({
        video,
        onChange: () => {
          player.subtitlesButton?.syncButtonState();
        }
      });
      player.subtitlesButton = createSubtitlesButton({
        player,
        controller: player.subtitlesController
      });
      cleanupCallbacks.push(() => {
        player.subtitlesButton?.dispose();
        player.subtitlesController?.dispose();
        player.subtitlesButton = undefined;
        player.subtitlesController = undefined;
      });
    }
    if(!IS_MOBILE && (document.pictureInPictureEnabled || isElectronPipSupported())) {
      player.pipButton = ButtonIcon(`pip ${skin}__button`, {noRipple: true});
    }
    const fullScreenButton = ButtonIcon(` ${skin}__button ckin__fullscreen-btn`, {noRipple: true});
    rightControls.append(...[
      player.playbackRateButton?.element,
      player.subtitlesButton?.element,
      player.createQualityLevelsButton(),
      player.pipButton,
      fullScreenButton
    ].filter(Boolean));
    const timeElapsed = player.timeElapsed = wrapper.querySelector('.ckin__time-elapsed');
    timeDuration = player.timeDuration = wrapper.querySelector('.ckin__time-duration');
    const volumeSelector = player.volumeSelector = new VolumeSelector({
      listenerSetter,
      vertical: false,
      media: video,
      useGlobalVolume: player.useGlobalVolume,
      onVolumeChange: player.onVolumeChange
    });
    volumeSelector.btn.classList.remove('btn-icon');
    if(timeElapsed) {
      timeElapsed.parentElement.before(volumeSelector.btn);
    } else {
      leftControls.lastElementChild.before(volumeSelector.btn);
    }
    player.toggles.forEach((button) => {
      attachClickEvent(button, () => {
        player.togglePlay();
      }, {listenerSetter: player.listenerSetter, ignoreMove: true});
    });
    if(player.pipButton) {
      attachClickEvent(player.pipButton, player.requestPictureInPicture, {listenerSetter: player.listenerSetter, ignoreMove: true});
      player.debouncePipTime = 20;
      player.debouncedPip = debounce(player._onPip, player.debouncePipTime, false, true);
      player.addPipListeners(video);
    }
    if(!IS_TOUCH_SUPPORTED) {
      if(player.canPause) {
        attachClickEvent(video, () => {
          if(player.checkInteraction() || video.dataset.wasChangingSpeed) {
            return;
          }
          player.togglePlay();
        }, {listenerSetter: player.listenerSetter});
      }
    }
    if(player.listenKeyboardEvents) {
      listenerSetter.add(getAppWindow().document)('keydown', (e) => {
        if(overlayCounter.overlaysActive > 1 ||
          player._inPip ||
          getAppWindow().document.pictureInPictureElement === video ||
          isEditableKeyboardTarget(e.target) ||
          (player.listenKeyboardEvents === 'fullscreen' && !player.isFullScreen())) {
          return;
        }
        const {key, code} = e;
        const noModifiers = !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
        let good = true;
        if(code === 'KeyF') {
          player.toggleFullScreen();
        } else if(code === 'KeyM') {
          appMediaPlaybackController.muted = !appMediaPlaybackController.muted;
        } else if(code === 'Space' && player.canPause) {
          player.togglePlay();
        } else if(noModifiers && video.paused && player.canSeek && (key === '.' || code === 'Period')) {
          stepVideoFrame(player, 1);
        } else if(noModifiers && video.paused && player.canSeek && (key === ',' || code === 'Comma')) {
          stepVideoFrame(player, -1);
        } else if(e.altKey && (code === 'Equal' || code === 'Minus') && player.canSeek) {
          const add = code === 'Equal' ? 1 : -1;
          player.playbackRateButton.controls.changeRateByAmount(add);
        } else if(wrapper.classList.contains('ckin__fullscreen') && (key === 'ArrowLeft' || key === 'ArrowRight') && player.canSeek) {
          if(key === 'ArrowLeft') {
            appMediaPlaybackController.seekBackward({action: 'seekbackward'});
          } else {
            appMediaPlaybackController.seekForward({action: 'seekforward'});
          }
        } else {
          good = false;
        }
        if(good) {
          cancelEvent(e);
          return false;
        }
      });
    }
    if(player.canPause) {
      player.speedDragHandler = createSpeedDragHandler({
        video: player.video,
        onShowSpeed: () => {
          player.hideControls();
        },
        onHideSpeed: () => {
          player.showControls();
        }
      });
      player.wrapper.append(player.speedDragHandler.element);
      listenerSetter.add(video)('contextmenu', (e) => {
        e.preventDefault();
      });
    }
    listenerSetter.add(video)('dblclick', () => {
      if(!IS_TOUCH_SUPPORTED) {
        player.toggleFullScreen();
      }
    });
    attachClickEvent(fullScreenButton, () => {
      player.toggleFullScreen();
    }, {listenerSetter: player.listenerSetter, ignoreMove: true});
    addFullScreenListener(wrapper, () => player._onFullScreen(fullScreenButton), listenerSetter);
    player._onFullScreen(fullScreenButton, true);
    if(timeElapsed) {
      listenerSetter.add(video)('timeupdate', () => {
        if(!video.paused && !player.isPlaying) {
          console.warn('video: fixing missing play event');
          simulateEvent(video, 'play');
        }
        timeElapsed.textContent = toHHMMSS(getEffectiveMediaCurrentTime(video) | 0);
      });
    }
    const onPlay = () => {
      wrapper.classList.add('played');
      if(!IS_TOUCH_SUPPORTED && !live) {
        onPlayCallbacks.push(() => {
          player.hideControls(true);
        });
      }
      indexOfAndSplice(onPlayCallbacks, onPlay);
    };
    if(player.hadContainer) {
      onPlay();
    }
    onPlayCallbacks.push(onPlay);
    onPauseCallbacks.push(() => {
      player.showControls(false);
    });
    listenerSetter.add(appMediaPlaybackController)('playbackParams', () => {
      if(player.video.dataset.startedChangingSpeed) {
        return;
      }
      player.playbackRateButton.controls.setPlayBackRate(appMediaPlaybackController.playbackRate);
    });
    if(live) {
      player.liveEl = i18n('Rtmp.MediaViewer.Live');
      player.liveEl.classList.add('controls-live');
      leftControls.prepend(player.liveEl);
    }
  }
  listenerSetter.add(video)('play', () => {
    player.setIsPlaying(true);
    onPlayCallbacks.forEach((cb) => cb());
  });
  listenerSetter.add(video)('pause', () => {
    player.setIsPlaying(false);
    onPauseCallbacks.forEach((cb) => cb());
  });
  if(timeDuration) {
    const initialDuration = getEffectiveMediaDuration(video) || initDuration;
    if(initialDuration) {
      timeDuration.textContent = toHHMMSS(Math.round(initialDuration));
    } else {
      const syncDuration = () => {
        const loadedDuration = getEffectiveMediaDuration(video) || initDuration;
        if(loadedDuration) {
          timeDuration.textContent = toHHMMSS(Math.round(loadedDuration));
        }
      };
      listenerSetter.add(video)('loadedmetadata', syncDuration, {once: true});
      listenerSetter.add(video)('canplay', syncDuration, {once: true});
    }
  }
}

export function buildControlsHtml(skin, live) {
  if(skin === 'default') {
    const time = live ? `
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
