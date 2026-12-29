import StickerType from '@config/stickerType';
import clearMediaElementSource from '@helpers/dom/clearMediaElementSource';
import {getStickerSetInputById} from '@lib/appManagers/utils/stickers/getStickerSetInput';

function emptySnapshot() {
  return {
    status: 'loading',
    kind: undefined,
    url: undefined,
    error: undefined
  };
}

export function createStickerMediaController(options) {
  const listeners = new Set();
  let objectURLs;
  let snapshot  = emptySnapshot();
  let disposed  = false;
  let mountId   = 0;
  let requestId = 0;
  let textColor = options.textColor;
  let autoplay  = true;
  let loop      = true;
  let unpin;
  let player;

  const emit = () => {
    if(disposed)
      return;
    listeners.forEach((listener) => listener(snapshot));
  };
  const setSnapshot = (next) => {
    snapshot = {...snapshot, ...next};
    emit();
  };
  const clearMedia = () => {
    mountId++;
    unpin?.();
    unpin = undefined;
    player?.remove();
    player = undefined;
    objectURLs?.dispose();
    objectURLs = undefined;
  };
  const resolveDocument = async(document, currentRequest) => {
    try {
      const downloadManager = options.downloadManager || (await import('@lib/appDownloadManager')).default;
      if(document.sticker === StickerType.Lottie) {
        const animationData = await downloadManager.downloadMedia({media: document});
        if(disposed || currentRequest !== requestId)
          return false;
        setSnapshot({status: 'ready', kind: 'lottie', animationData, document});
        return true;
      }
      const url = await downloadManager.downloadMediaURL({media: document});
      if(disposed || currentRequest !== requestId)
        return false;
      const kind = document.sticker === StickerType.WebM ? 'video' : 'image';
      if(kind === 'video') {
        const {pinObjectURL} = await import('@helpers/objectUrl');
        if(disposed || currentRequest !== requestId)
          return false;
        unpin = pinObjectURL(url);
      }
      setSnapshot({status: 'ready', kind, url, document});
      return true;
    } catch(error) {
      if(disposed || currentRequest !== requestId)
        return false;
      setSnapshot({status: 'error', error});
      options.onError?.(error);
      return false;
    }
  };
  const loadDocument = (document) => {
    const currentRequest = ++requestId;
    clearMedia();
    setSnapshot(emptySnapshot());
    return resolveDocument(document, currentRequest);
  };
  const loadSet = async(set) => {
    const currentRequest = ++requestId;
    clearMedia();
    setSnapshot(emptySnapshot());
    try {
      if(set.thumbs?.length) {
        const downloadOptions = await options.manager.getStickerSetThumbDownloadOptions(set);
        const downloadManager = options.downloadManager || (await import('@lib/appDownloadManager')).default;
        const blob = await downloadManager.download(downloadOptions);
        if(disposed || currentRequest !== requestId)
          return false;
        if(downloadOptions.mimeType === 'application/x-tgsticker') {
          setSnapshot({status: 'ready', kind: 'lottie', animationData: blob});
          return true;
        }
        const {ObjectURLScope} = await import('@helpers/objectUrl');
        if(disposed || currentRequest !== requestId)
          return false;
        objectURLs = new ObjectURLScope();
        const url = objectURLs.create(blob);
        const kind = set.thumbs.some((thumb) => thumb.type === 'v') ? 'video' : 'image';
        setSnapshot({status: 'ready', kind, url});
        return true;
      }
      const full = await options.manager.getStickerSet(getStickerSetInputById(set));
      if(disposed || currentRequest !== requestId)
        return false;
      const document = full?.documents?.find((item) => item?._ === 'document');
      if(!document) {
        setSnapshot({status: 'empty'});
        return true;
      }
      return resolveDocument(document, currentRequest);
    } catch(error) {
      if(disposed || currentRequest !== requestId)
        return false;
      setSnapshot({status: 'error', error});
      options.onError?.(error);
      return false;
    }
  };
  const applyPlayback = () => {
    if(!player)
      return;
    player.autoplay = autoplay;
    player.loop = loop;
    player._autoplay = autoplay;
    player._loop = loop;
    player.onPlaybackParamsMutated?.();
    if(autoplay)
      player.play?.();
    else
      player.pause?.();
  };
  const setPlayback = (nextAutoplay, nextLoop) => {
    autoplay = nextAutoplay;
    loop = nextLoop;
    applyPlayback();
  };
  const mountLottie = async(container, size, nextAutoplay, nextLoop) => {
    if(snapshot.kind !== 'lottie' || !snapshot.animationData || disposed)
      return;
    const currentMount = ++mountId;
    const previousPlayer = player;
    player = undefined;
    previousPlayer?.remove();
    setPlayback(nextAutoplay, nextLoop);
    try {
      const loader = options.lottieLoader || (await import('@lib/lottie/lottieLoader')).default;
      const nextPlayer = await loader.loadAnimationWorker({
        container,
        animationData: snapshot.animationData,
        autoplay:      nextAutoplay,
        loop:          nextLoop,
        width:         size,
        height:        size,
        name:          `sticker-settings-${snapshot.document?.id || 'set'}`,
        group:         options.group || 'GENERAL-SETTINGS',
        noOffscreen:   true,
        textColor
      });
      if(disposed || currentMount !== mountId) {
        nextPlayer.remove();
        return;
      }
      player = nextPlayer;
      applyPlayback();
    } catch(error) {
      if(disposed || currentMount !== mountId)
        return;
      setSnapshot({status: 'error', error});
      options.onError?.(error);
    }
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    loadDocument,
    loadSet,
    mountLottie,
    setPlayback,
    setTextColor(nextTextColor) {
      if(textColor === nextTextColor)
        return;
      textColor = nextTextColor;
      player?.setColor(textColor ?? '', true);
    },
    mediaFailed(error) {
      if(disposed)
        return;
      setSnapshot({status: 'error', error});
      options.onError?.(error);
    },
    dispose(media) {
      if(disposed)
        return;
      disposed = true;
      requestId++;
      if(media?.tagName === 'VIDEO')
        clearMediaElementSource(media);
      clearMedia();
      listeners.clear();
    }
  };
}
