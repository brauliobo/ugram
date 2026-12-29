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
import onMediaLoad from '@helpers/onMediaLoad';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import ButtonIcon from '@components/buttonIcon';
import Button from '@components/button';
import {i18n} from '@lib/langPack';
import simulateEvent from '@helpers/dom/dispatchEvent';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import {createPlaybackRateButton} from '@lib/mediaPlayer/playbackRateButton';
import {createSpeedDragHandler} from '@lib/mediaPlayer/speedDragHandler';
import {isElectronPipSupported} from '@lib/mediaPlayer/parts/pipTitle';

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
    }
    if(!IS_MOBILE && (document.pictureInPictureEnabled || isElectronPipSupported())) {
      player.pipButton = ButtonIcon(`pip ${skin}__button`, {noRipple: true});
    }
    const fullScreenButton = ButtonIcon(` ${skin}__button ckin__fullscreen-btn`, {noRipple: true});
    rightControls.append(...[
      player.playbackRateButton?.element,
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
      if(player.listenKeyboardEvents) {
        listenerSetter.add(getAppWindow().document)('keydown', (e) => {
          if(overlayCounter.overlaysActive > 1 ||
            player._inPip ||
            getAppWindow().document.pictureInPictureElement === video ||
            (player.listenKeyboardEvents === 'fullscreen' && !player.isFullScreen())) {
            return;
          }
          const {key, code} = e;
          let good = true;
          if(code === 'KeyF') {
            player.toggleFullScreen();
          } else if(code === 'KeyM') {
            appMediaPlaybackController.muted = !appMediaPlaybackController.muted;
          } else if(code === 'Space' && player.canPause) {
            player.togglePlay();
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
        timeElapsed.textContent = toHHMMSS(video.currentTime | 0);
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
    if(video.duration || initDuration) {
      timeDuration.textContent = toHHMMSS(Math.round(video.duration || initDuration));
    } else {
      onMediaLoad(video).then(() => {
        timeDuration.textContent = toHHMMSS(Math.round(video.duration));
      });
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
