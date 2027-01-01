import appMediaPlaybackController from '@components/appMediaPlaybackController';
import toHHMMSS from '@helpers/string/toHHMMSS';
import safePlay, {pauseMedia} from '@helpers/dom/safePlay';
import setCurrentTime from '@helpers/dom/setCurrentTime';
import {APP_TITLE} from '@config/app';
import {BRAND_LOGO_SVG_PATH} from '@config/brand';
import mirrorDocumentStyles from '@helpers/dom/mirrorDocumentStyles';
import {PIP_ICONS, createPipIconSvg} from '@lib/mediaPlayer/parts/pipTitle';
import {getPlatformPip} from '@/ugram/platform';

export function setupElectronPipSession(player, {pipWin, doc, pipTitle, activeRef}) {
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

  const video = player.video;
  const wasPlaying = !video.paused;
  const videoPlaceholder = document.createComment('ugram-video-pip-video');
  const wrapperPlaceholder = document.createComment('ugram-video-pip-wrapper');
  video.before(videoPlaceholder);
  player.wrapper.before(wrapperPlaceholder);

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
  player.wrapper.classList.add('ckin__pip');
  player.wrapper.append(topBar);
  doc.body.replaceChildren(player.wrapper);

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
    if(!player.canPause || player.checkInteraction() || video.dataset.wasChangingSpeed) {
      return;
    }
    player.togglePlay();
  };

  const onMirrorDblClick = () => close({closeViewer: false});
  const onMirrorContextMenu = (event) => event.preventDefault();
  const onPipWindowClose = () => close({closeViewer: true});
  const onOpenerUnload = () => close({closeViewer: false, silent: true});
  const onPipKeyDown = (event) => {
    const target = event.target;
    const inInteractiveMenu = target?.closest?.('.playback-speed-menu, .quality-levels-menu');
    if(event.code === 'Escape') {
      if(player.playbackRateButton?.controls?.isMenuOpen?.()) {
        return;
      }
      event.preventDefault();
      close({closeViewer: false});
      return;
    }
    if(inInteractiveMenu) {
      return;
    }
    if(event.code === 'Space' && player.canPause && !target?.closest?.('button, input')) {
      event.preventDefault();
      player.togglePlay();
    } else if(event.code === 'KeyM') {
      event.preventDefault();
      if(player.useGlobalVolume) {
        appMediaPlaybackController.muted = !appMediaPlaybackController.muted;
      } else {
        video.muted = !video.muted;
      }
    } else if(event.altKey && (event.code === 'Equal' || event.code === 'Minus') && player.canSeek) {
      event.preventDefault();
      player.playbackRateButton?.controls?.changeRateByAmount?.(event.code === 'Equal' ? 1 : -1);
    } else if((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && player.canSeek && !target?.closest?.('input')) {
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
    player.playbackRateButton?.controls?.close?.();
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

    if(player._electronPip === controller) {
      player._electronPip = undefined;
    }
    if(activeRef.current === controller) {
      activeRef.current = null;
    }

    const keepPlaying = !closeViewer && !video.paused;
    if(closeViewer && player.canPause) {
      pauseMedia(video);
    }

    topBar.remove();
    mirrorVideo.remove();
    player.wrapper.classList.remove('ckin__pip');

    if(wrapperPlaceholder.parentNode) {
      wrapperPlaceholder.replaceWith(player.wrapper);
    }
    if(videoPlaceholder.parentNode) {
      videoPlaceholder.replaceWith(video);
    } else if(player.wrapper && player.wrapper.isConnected) {
      player.wrapper.prepend(video);
    }
    keeper.remove();
    disposeStyles();

    if(keepPlaying && video.paused) {
      safePlay(video);
    }
    if(keepPlaying) {
      player.progress?.onPlay?.();
    } else {
      player.progress?.setProgress?.();
    }
    player.progress?.setTimestampsClipPath?.();

    player._suppressNativeLeavePip = true;
    try {
      video.dispatchEvent(new Event('leavepictureinpicture'));
    } finally {
      player._suppressNativeLeavePip = false;
    }
    if(!silent) {
      player._onPip(false);
      if(closeViewer) {
        player.onPipClose?.();
      } else {
        getPlatformPip()?.focusMainWindow?.();
      }
    } else {
      player._inPip = false;
      player.wrapper.style.visibility = '';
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
  if(player.timeElapsed) {
    player.timeElapsed.textContent = toHHMMSS(video.currentTime | 0);
  }
  if(player.timeDuration && Number.isFinite(video.duration) && video.duration > 0) {
    player.timeDuration.textContent = toHHMMSS(Math.round(video.duration));
  }
  if(!video.paused) {
    player.progress?.onPlay?.();
  } else {
    player.progress?.setProgress?.();
  }
  player.progress?.setTimestampsClipPath?.();
  player.showControls(!video.paused);

  const controller = {pipWin, mirrorVideo, keeper, title: pipTitle, close};
  player._electronPip = controller;
  activeRef.current = controller;
  player.checkInteraction();
  player._onPip(true);
  return true;
}
