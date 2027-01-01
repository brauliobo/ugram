import StickerType from '@config/stickerType';
import clearMediaElementSource from '@helpers/dom/clearMediaElementSource';
import backend from '@backend';
import {StickerSetRefKind} from '@backend/model';

function emptySnapshot() {
  return {
    status: 'loading',
    kind: undefined,
    url: undefined,
    animationData: undefined,
    document: undefined,
    error: undefined
  };
}

function getDocumentKey(document) {
  if(document?.id === undefined) return undefined;
  return `doc:${document.id}:${document.sticker ?? ''}:${document.w ?? ''}x${document.h ?? ''}`;
}

function getSetKey(set) {
  if(set?.id === undefined) return undefined;
  return `set:${set.id}:${backend.model.media.stickerSetDetails(set).thumbVersion}`;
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
  let loadedKey;
  let inFlightKey;
  let inFlightPromise;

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
  const commitMedia = (nextSnapshot, nextResources = {}) => {
    const previousUnpin = unpin;
    const previousObjectURLs = objectURLs;
    const previousPlayer = player;
    const keepLottiePlayerForSwap = nextSnapshot.kind === 'lottie' && snapshot.kind === 'lottie';
    unpin = nextResources.unpin;
    objectURLs = nextResources.objectURLs;
    if(!keepLottiePlayerForSwap) {
      mountId++;
      player = undefined;
      previousPlayer?.remove();
    }
    loadedKey = nextResources.key;
    inFlightKey = undefined;
    inFlightPromise = undefined;
    snapshot = {
      status: nextSnapshot.status,
      kind: nextSnapshot.kind,
      url: nextSnapshot.url,
      animationData: nextSnapshot.animationData,
      document: nextSnapshot.document,
      error: nextSnapshot.error
    };
    emit();
    previousUnpin?.();
    previousObjectURLs?.dispose();
  };
  const commitError = (error) => {
    loadedKey = undefined;
    inFlightKey = undefined;
    inFlightPromise = undefined;
    clearMedia();
    snapshot = {
      ...emptySnapshot(),
      status: 'error',
      error
    };
    emit();
    options.onError?.(error);
  };
  const resolveDocument = async(document, currentRequest, key) => {
    try {
      const downloadManager = options.downloadManager || (await import('@lib/appDownloadManager')).default;
      if(document.sticker === StickerType.Lottie) {
        const animationData = await downloadManager.downloadMedia({media: document});
        if(disposed || currentRequest !== requestId)
          return false;
        commitMedia({status: 'ready', kind: 'lottie', animationData, document}, {key});
        return true;
      }
      const url = await downloadManager.downloadMediaURL({media: document});
      if(disposed || currentRequest !== requestId)
        return false;
      const kind = document.sticker === StickerType.WebM ? 'video' : 'image';
      let nextUnpin;
      if(kind === 'video') {
        const {pinObjectURL} = await import('@helpers/objectUrl');
        if(disposed || currentRequest !== requestId)
          return false;
        nextUnpin = pinObjectURL(url);
      }
      commitMedia({status: 'ready', kind, url, document}, {key, unpin: nextUnpin});
      return true;
    } catch(error) {
      if(disposed || currentRequest !== requestId)
        return false;
      commitError(error);
      return false;
    }
  };
  const loadDocument = (document) => {
    const key = getDocumentKey(document);
    if(key !== undefined && snapshot.status === 'ready' && loadedKey === key && !inFlightKey) {
      return Promise.resolve(true);
    }
    if(key !== undefined && inFlightKey === key && inFlightPromise) {
      return inFlightPromise;
    }
    const currentRequest = ++requestId;
    inFlightKey = key;
    if(snapshot.kind === undefined && snapshot.status !== 'loading') {
      setSnapshot(emptySnapshot());
    }
    const promise = resolveDocument(document, currentRequest, key);
    inFlightPromise = promise;
    return promise;
  };
  const loadSet = (set) => {
    const key = getSetKey(set);
    if(key !== undefined && (snapshot.status === 'ready' || snapshot.status === 'empty') && loadedKey === key && !inFlightKey) {
      return Promise.resolve(true);
    }
    if(key !== undefined && inFlightKey === key && inFlightPromise) {
      return inFlightPromise;
    }
    const currentRequest = ++requestId;
    inFlightKey = key;
    if(snapshot.kind === undefined && snapshot.status !== 'loading') {
      setSnapshot(emptySnapshot());
    }
    const promise = (async() => {
      try {
        if(set.thumbs?.length) {
          const downloadOptions = backend.model.media.stickerSetThumbDownloadOptions(set);
          const downloadManager = options.downloadManager || (await import('@lib/appDownloadManager')).default;
          const blob = await downloadManager.download(downloadOptions);
          if(disposed || currentRequest !== requestId)
            return false;
          if(downloadOptions.mimeType === 'application/x-tgsticker') {
            commitMedia({status: 'ready', kind: 'lottie', animationData: blob}, {key});
            return true;
          }
          const {ObjectURLScope} = await import('@helpers/objectUrl');
          if(disposed || currentRequest !== requestId)
            return false;
          const nextObjectURLs = new ObjectURLScope();
          const url = nextObjectURLs.create(blob);
          const kind = set.thumbs.some((thumb) => thumb.type === 'v') ? 'video' : 'image';
          commitMedia({status: 'ready', kind, url}, {key, objectURLs: nextObjectURLs});
          return true;
        }
        const full = await backend.stickers.getStickerSet(backend.model.input.stickerSetRef({kind: StickerSetRefKind.ID, stickerSet: set}));
        if(disposed || currentRequest !== requestId)
          return false;
        const document = full?.documents?.find((item) => backend.model.media.isDocument(item));
        if(!document) {
          commitMedia({status: 'empty'}, {key});
          return true;
        }
        return resolveDocument(document, currentRequest, key);
      } catch(error) {
        if(disposed || currentRequest !== requestId)
          return false;
        commitError(error);
        return false;
      }
    })();
    inFlightPromise = promise;
    return promise;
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
      if(previousPlayer && previousPlayer !== nextPlayer) {
        previousPlayer.remove();
      }
      player = nextPlayer;
      applyPlayback();
    } catch(error) {
      if(disposed || currentMount !== mountId)
        return;
      if(previousPlayer && previousPlayer === player) {
        player = undefined;
        previousPlayer.remove();
      }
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
      loadedKey = undefined;
      setSnapshot({status: 'error', error});
      options.onError?.(error);
    },
    dispose(media) {
      if(disposed)
        return;
      disposed = true;
      requestId++;
      loadedKey = undefined;
      inFlightKey = undefined;
      inFlightPromise = undefined;
      if(media?.tagName === 'VIDEO')
        clearMediaElementSource(media);
      clearMedia();
      listeners.clear();
    }
  };
}
