import {getMiddleware} from '@helpers/middleware';
import {pinObjectURL} from '@helpers/objectUrl';
import {getPeerDisplayName} from '@helpers/peerDisplayName';
import {ConnectionStatus} from '@lib/mtproto/connectionStatus';
import getAbbreviation from '@lib/richTextProcessor/getAbbreviation';
import backend, {BACKEND_EVENTS} from '@backend';
import {SpecialPeerKind} from '@backend/model';
import host from '@/host';

const MAX_IMAGE_RECOVERY_ATTEMPTS = 2;
const MAX_VIDEO_RECOVERY_ATTEMPTS = 1;
const MAX_LOAD_RETRY_ATTEMPTS = 2;
const LOAD_RETRY_BASE_DELAY_MS = 1000;
const IMAGE_PREDECODE_TIMEOUT_MS = 1500;

function getCachedAvatarUrls(profile, peerId, photo, photoSize) {
  const exactUrl = profile.peekAvatarURL(peerId, photo, photoSize);
  const fallbackUrl = !exactUrl && photoSize === 'photo_big' ?
    profile.peekAvatarURL(peerId, photo, 'photo_small') :
    undefined;
  return {exactUrl, fallbackUrl};
}

function preloadAvatarImage(url) {
  if(!url || typeof Image === 'undefined') {
    return Promise.resolve();
  }
  // Skip pre-decode in jsdom/non-layout environments where Image.decode is absent
  const img = new Image();
  if(typeof img.decode !== 'function') {
    return Promise.resolve();
  }
  img.decoding = 'sync';
  img.src = url;
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if(settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, IMAGE_PREDECODE_TIMEOUT_MS);
    img.decode().then(finish, finish);
  });
}

function getInitials(peer) {
  return getAbbreviation(getPeerDisplayName(peer, {includeUsername: false})).text;
}

function resolvePhotoSize(options) {
  return options?.photoSize || 'photo_small';
}

function peerMatchesPeerId(peer, peerId) {
  if(!peer || peerId === undefined || peerId === null) {
    return false;
  }
  const numericId = peer.id;
  if(numericId === undefined || numericId === null) {
    return false;
  }
  if(backend.model.peer.isUser(peer)) {
    return typeof peerId.isUser === 'function' ? peerId.isUser() && peerId.toUserId() === numericId : peerId === numericId;
  }
  return typeof peerId.isUser === 'function' ? !peerId.isUser() && peerId.toChatId() === numericId : Math.abs(Number(peerId)) === Math.abs(Number(numericId));
}

function initialSnapshot(options) {
  return {
    color: undefined,
    error: undefined,
    forum: false,
    hasPhoto: false,
    icon: undefined,
    imageError: false,
    imageUrl: undefined,
    initials: '',
    label: 'Avatar',
    loading: true,
    monoforum: false,
    peerId: options.peerId,
    size: options.size,
    subscribed: false,
    videoError: undefined,
    videoStartTs: 0,
    videoUrl: undefined
  };
}

function createChildMiddlewareHelper(middleware) {
  if(typeof middleware?.create === 'function') {
    return middleware.create();
  }
  if(typeof middleware?.get === 'function') {
    const resolved = middleware.get();
    if(typeof resolved?.create === 'function') {
      return resolved.create();
    }
  }
  return getMiddleware();
}

export function createSessionAvatarController(options, dependencies = {}) {
  const {chats, events, peers, profile, session} = dependencies.backend || backend;
  const myId = session.peekMyId();
  const pin = dependencies.pinObjectURL || pinObjectURL;
  const retryDelayMs = dependencies.retryDelayMs ?? LOAD_RETRY_BASE_DELAY_MS;
  const middlewareHelper = createChildMiddlewareHelper(options.middleware);
  const listeners = new Set();
  const rootListeners = [];
  let disposed = false;
  let generation = 0;
  let unpinVideo;
  let currentPhoto;
  let currentPhotoId;
  let imageRecoveryAttempts = 0;
  let videoRecoveryAttempts = 0;
  let recoveringImage = false;
  let recoveringVideo = false;
  let loadRetryAttempts = 0;
  let retryTimer;
  let snapshot = initialSnapshot(options);

  // Synchronously seed from already-cached peer + mirrored avatar URL (exact size or
  // photo_small fallback while photo_big loads) so Frame 0 renders with zero flash.
  {
    const initialPeer = options.peer || peers.peekPeer(options.peerId);
    const initialDeleted = !!options.deleted ||
      (!!options.peerId?.isUser?.() && backend.model.peer.isUnavailable(initialPeer));
    const initialSpecialKind = backend.model.peer.specialKind(options.peerId);
    if(
      !initialDeleted &&
      !(options.savedMessages && options.peerId === myId) &&
      initialSpecialKind !== SpecialPeerKind.REPLIES &&
      initialSpecialKind !== SpecialPeerKind.HIDDEN_AUTHOR &&
      initialPeer &&
      !(backend.model.peer.isMonoforum(initialPeer) && backend.model.peer.linkedMonoforumPeerId(initialPeer))
    ) {
      const initialPhoto = backend.model.peer.photo(initialPeer);
      if(initialPhoto) {
        const photoSize = resolvePhotoSize(options);
        const {exactUrl, fallbackUrl} = getCachedAvatarUrls(profile, options.peerId, initialPhoto, photoSize);
        const seededUrl = exactUrl || fallbackUrl;
        if(seededUrl) {
          currentPhoto = initialPhoto;
          currentPhotoId = backend.model.peer.photoId(initialPhoto);
          snapshot = {
            ...snapshot,
            color: backend.model.peer.avatarColor(initialPeer),
            forum: backend.model.peer.isForum(initialPeer),
            hasPhoto: true,
            imageUrl: seededUrl,
            initials: '',
            label: getPeerDisplayName(initialPeer, {fallback: 'Avatar', includeUsername: false}),
            loading: !exactUrl,
            subscribed: !!backend.model.peer.subscriptionUntil(initialPeer)
          };
        }
      }
    }
  }

  function publish(patch) {
    if(disposed)
      return;
    snapshot = {...snapshot, ...patch};
    listeners.forEach((listener) => listener(snapshot));
  }

  function clearRetryTimer() {
    if(retryTimer !== undefined) {
      clearTimeout(retryTimer);
      retryTimer = undefined;
    }
  }

  function clearVideoPin() {
    unpinVideo?.();
    unpinVideo = undefined;
  }

  function setVideoUrl(url, startTs) {
    const nextStartTs = startTs || 0;
    if(url && url === snapshot.videoUrl && nextStartTs === snapshot.videoStartTs && !snapshot.videoError) {
      return;
    }
    const previousUnpin = unpinVideo;
    unpinVideo = url ? pin(url) : undefined;
    publish({videoError: undefined, videoStartTs: nextStartTs, videoUrl: url});
    previousUnpin?.();
  }

  function resolvePeer(preferLive = false) {
    const livePeer = peers.peekPeer(options.peerId);
    if(preferLive && peerMatchesPeerId(livePeer, options.peerId)) {
      return livePeer;
    }
    return options.peer || livePeer;
  }

  function matchesPeer(value) {
    const peerId = value?.peerId ?? value;
    return peerId === options.peerId;
  }

  function listen(name, listener) {
    rootListeners.push(events.on(name, listener));
  }

  function scheduleLoadRetry(token) {
    if(disposed || loadRetryAttempts >= MAX_LOAD_RETRY_ATTEMPTS) {
      return;
    }
    clearRetryTimer();
    const attempt = ++loadRetryAttempts;
    const delay = retryDelayMs * attempt;
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      if(disposed || token !== generation) {
        return;
      }
      void refresh({isRetry: true});
    }, delay);
  }

  async function loadVideo(photo, token, middleware) {
    if(!options.withVideo || !backend.model.peer.hasPhotoVideo(photo))
      return;
    try {
      const [url, startTs] = await Promise.all([
        Promise.resolve(host.caches.loadAvatar(options.peerId, photo, 'photo_video')),
        profile.getAvatarVideoStartTs(options.peerId, photo, false)
      ]);
      if(token !== generation || !middleware())
        return;
      if(!url) {
        if(snapshot.videoUrl) {
          setVideoUrl(undefined, 0);
        }
        return;
      }
      setVideoUrl(url, startTs);
    } catch(error) {
      if(token === generation && middleware())
        publish({videoError: error});
    }
  }

  async function refresh({isRetry = false, preferLivePeer = false} = {}) {
    const token = ++generation;
    const isSamePeer = snapshot.peerId === options.peerId;
    clearRetryTimer();
    if(!isRetry) {
      loadRetryAttempts = 0;
    }
    imageRecoveryAttempts = 0;
    videoRecoveryAttempts = 0;
    recoveringImage = false;
    recoveringVideo = false;
    middlewareHelper.clean();
    const middleware = middlewareHelper.get();
    if(!isSamePeer) {
      clearVideoPin();
      currentPhoto = undefined;
      currentPhotoId = undefined;
      snapshot = initialSnapshot(options);
    }

    if(options.savedMessages && options.peerId === myId) {
      clearVideoPin();
      currentPhoto = undefined;
      currentPhotoId = undefined;
      publish({...initialSnapshot(options), icon: options.meAsNotes ? 'mynotes' : 'saved', label: 'Saved Messages', loading: false});
      return;
    }
    if(options.peerId === backend.constants.repliesPeerId) {
      clearVideoPin();
      currentPhoto = undefined;
      currentPhotoId = undefined;
      publish({...initialSnapshot(options), icon: 'reply_filled', label: 'Replies', loading: false});
      return;
    }
    if(options.peerId === backend.constants.hiddenForwardPeerId) {
      clearVideoPin();
      currentPhoto = undefined;
      currentPhotoId = undefined;
      publish({...initialSnapshot(options), color: 'violet', icon: 'author_hidden', label: 'Hidden Author', loading: false});
      return;
    }

    const peer = resolvePeer(preferLivePeer);
    const label = getPeerDisplayName(peer, {fallback: options.deleted ? 'Deleted Account' : 'Avatar', includeUsername: false});
    const isDeletedPeer = !!options.deleted ||
      (!!options.peerId?.isUser?.() && backend.model.peer.isUnavailable(peer));
    if(isDeletedPeer) {
      clearVideoPin();
      currentPhoto = undefined;
      currentPhotoId = undefined;
      publish({...initialSnapshot(options), color: 'archive', icon: 'deletedaccount', label, loading: false});
      return;
    }

    let photoPeer = peer;
    let monoforum = false;
    const monoforumPeerId = backend.model.peer.isMonoforum(peer) ? backend.model.peer.linkedMonoforumPeerId(peer) : undefined;
    if(monoforumPeerId) {
      try {
        photoPeer = await chats.getChat(monoforumPeerId.toChatId());
      } catch{
        photoPeer = peer;
      }
      if(token !== generation || !middleware())
        return;
      monoforum = !!photoPeer;
    }

    const photo = backend.model.peer.photo(photoPeer || peer);
    currentPhoto = photo;
    currentPhotoId = backend.model.peer.photoId(photo);
    if(!photo) {
      clearVideoPin();
      publish({
        ...initialSnapshot(options),
        color: backend.model.peer.avatarColor(peer),
        forum: backend.model.peer.isForum(peer),
        hasPhoto: false,
        initials: getInitials(peer),
        label,
        loading: false,
        monoforum,
        subscribed: !!backend.model.peer.subscriptionUntil(peer)
      });
      return;
    }

    const photoSize = resolvePhotoSize(options);
    const {exactUrl: cachedExactUrl, fallbackUrl: cachedFallbackUrl} = getCachedAvatarUrls(profile, options.peerId, photo, photoSize);
    const seededImageUrl = snapshot.imageUrl && !snapshot.imageError && isSamePeer ?
      snapshot.imageUrl :
      (cachedExactUrl || cachedFallbackUrl);
    const hasExistingImage = Boolean(seededImageUrl);
    const metadataPatch = {
      color: backend.model.peer.avatarColor(peer),
      error: undefined,
      forum: backend.model.peer.isForum(peer),
      hasPhoto: true,
      icon: undefined,
      initials: '',
      label,
      loading: !hasExistingImage,
      monoforum,
      peerId: options.peerId,
      size: options.size,
      subscribed: !!backend.model.peer.subscriptionUntil(peer)
    };
    if(seededImageUrl && seededImageUrl !== snapshot.imageUrl) {
      metadataPatch.imageUrl = seededImageUrl;
      metadataPatch.imageError = false;
    }
    publish(metadataPatch);

    // If the exact requested photoSize is already rendered and valid, avoid redundant reload/flash.
    if(!isRetry && cachedExactUrl && snapshot.imageUrl === cachedExactUrl && !snapshot.imageError) {
      const shouldKeepVideo = !!(options.withVideo && backend.model.peer.hasPhotoVideo(photo));
      if(shouldKeepVideo) {
        void loadVideo(photo, token, middleware);
      }
      return;
    }

    try {
      const loadResult = host.caches.loadAvatar(options.peerId, photo, photoSize);
      const url = typeof loadResult === 'string' ? loadResult : await loadResult;
      if(token !== generation || !middleware())
        return;
      if(!url)
        throw new Error('Avatar photo returned no URL');
      loadRetryAttempts = 0;
      // When upgrading from an already-visible photo (e.g. photo_small -> photo_big),
      // pre-decode the new bitmap off-DOM so the <img> swaps atomically without a blank flash.
      if(snapshot.imageUrl && snapshot.imageUrl !== url && !snapshot.imageError) {
        await preloadAvatarImage(url);
        if(token !== generation || !middleware()) {
          return;
        }
      }
      const shouldKeepVideo = !!(options.withVideo && backend.model.peer.hasPhotoVideo(photo));
      if(!shouldKeepVideo && (snapshot.videoUrl || unpinVideo)) {
        const previousUnpin = unpinVideo;
        unpinVideo = undefined;
        publish({
          error: undefined,
          imageError: false,
          imageUrl: url,
          loading: false,
          videoError: undefined,
          videoStartTs: 0,
          videoUrl: undefined
        });
        previousUnpin?.();
      } else {
        publish({error: undefined, imageError: false, imageUrl: url, loading: false});
        void loadVideo(photo, token, middleware);
      }
    } catch(error) {
      if(token === generation && middleware()) {
        publish({error, loading: false});
        scheduleLoadRetry(token);
      }
    }
  }

  function update(nextOptions) {
    options = {...options, ...nextOptions};
    return refresh();
  }

  function imageFailed(error) {
    const normalizedError = error instanceof Error ? error : new Error('Avatar image failed');
    const failedUrl = snapshot.imageUrl;
    const photo = currentPhoto;
    const token = generation;
    const middleware = middlewareHelper.get();
    const photoSize = resolvePhotoSize(options);
    if(
      !disposed &&
      failedUrl &&
      photo &&
      !recoveringImage &&
      imageRecoveryAttempts < MAX_IMAGE_RECOVERY_ATTEMPTS
    ) {
      const attempt = imageRecoveryAttempts++;
      recoveringImage = true;
      void (async() => {
        try {
          await host.caches.invalidateAvatar(options.peerId, photoSize, failedUrl, {
            dropDiskCache: attempt > 0,
            photo
          });
          if(disposed || token !== generation || !middleware()) {
            return;
          }
          const nextUrl = await Promise.resolve(host.caches.loadAvatar(options.peerId, photo, photoSize));
          if(disposed || token !== generation || !middleware()) {
            return;
          }
          recoveringImage = false;
          if(nextUrl && nextUrl !== failedUrl) {
            publish({error: undefined, imageError: false, imageUrl: nextUrl, loading: false});
            return;
          }
          publish({error: normalizedError, imageError: true, loading: false});
        } catch(recoveryError) {
          recoveringImage = false;
          if(!disposed && token === generation && middleware()) {
            publish({
              error: recoveryError instanceof Error ? recoveryError : normalizedError,
              imageError: true,
              loading: false
            });
            scheduleLoadRetry(token);
          }
        }
      })();
      return;
    }
    publish({error: normalizedError, imageError: true, loading: false});
  }

  function videoFailed(error) {
    const normalizedError = error instanceof Error ? error : new Error('Avatar video failed');
    const failedUrl = snapshot.videoUrl;
    const photo = currentPhoto;
    const token = generation;
    const middleware = middlewareHelper.get();
    clearVideoPin();
    if(
      !disposed &&
      failedUrl &&
      photo &&
      !recoveringVideo &&
      videoRecoveryAttempts < MAX_VIDEO_RECOVERY_ATTEMPTS
    ) {
      videoRecoveryAttempts++;
      recoveringVideo = true;
      void (async() => {
        try {
          await host.caches.invalidateAvatar(options.peerId, 'photo_video', failedUrl, {photo});
          if(disposed || token !== generation || !middleware()) {
            return;
          }
          const nextUrl = await Promise.resolve(host.caches.loadAvatar(options.peerId, photo, 'photo_video'));
          if(disposed || token !== generation || !middleware()) {
            return;
          }
          recoveringVideo = false;
          if(nextUrl && nextUrl !== failedUrl) {
            setVideoUrl(nextUrl, snapshot.videoStartTs);
            return;
          }
          publish({videoError: normalizedError, videoUrl: undefined});
        } catch(recoveryError) {
          recoveringVideo = false;
          if(!disposed && token === generation && middleware()) {
            publish({videoError: recoveryError instanceof Error ? recoveryError : normalizedError, videoUrl: undefined});
          }
        }
      })();
      return;
    }
    publish({videoError: normalizedError, videoUrl: undefined});
  }

  function dispose() {
    if(disposed)
      return;
    disposed = true;
    generation++;
    clearRetryTimer();
    clearVideoPin();
    rootListeners.forEach((unsubscribe) => unsubscribe());
    rootListeners.length = 0;
    listeners.clear();
    middlewareHelper.destroy();
  }

  const refreshMatchingPeer = (value) => {
    if(matchesPeer(value))
      void refresh({preferLivePeer: true});
  };
  const onPeerMetadataUpdate = (value) => {
    if(!matchesPeer(value)) {
      return;
    }
    const peer = resolvePeer(true);
    const linkedMonoforumPeerId = backend.model.peer.isMonoforum(peer) ? backend.model.peer.linkedMonoforumPeerId(peer) : undefined;
    const photoPeer = linkedMonoforumPeerId ?
      (peers.peekPeer(linkedMonoforumPeerId) || peer) :
      peer;
    const nextPhoto = backend.model.peer.photo(photoPeer);
    const nextPhotoId = backend.model.peer.photoId(nextPhoto);
    const photoChanged = nextPhotoId !== currentPhotoId || (!!nextPhoto !== snapshot.hasPhoto);
    if(photoChanged) {
      void refresh({preferLivePeer: true});
      return;
    }
    const isDeletedPeer = !!options.deleted ||
      (!!options.peerId?.isUser?.() && backend.model.peer.isUnavailable(peer));
    if(isDeletedPeer) {
      if(snapshot.icon !== 'deletedaccount') {
        void refresh({preferLivePeer: true});
      }
      return;
    }
    const specialKind = backend.model.peer.specialKind(options.peerId);
    if(
      (options.savedMessages && options.peerId === myId) ||
      specialKind === SpecialPeerKind.REPLIES ||
      specialKind === SpecialPeerKind.HIDDEN_AUTHOR
    ) {
      return;
    }
    const nextLabel = getPeerDisplayName(peer, {fallback: options.deleted ? 'Deleted Account' : 'Avatar', includeUsername: false});
    const nextInitials = nextPhoto ? '' : getInitials(peer);
    const nextColor = backend.model.peer.avatarColor(peer);
    const nextForum = backend.model.peer.isForum(peer);
    const nextSubscribed = !!backend.model.peer.subscriptionUntil(peer);
    if(
      nextLabel !== snapshot.label ||
      nextInitials !== snapshot.initials ||
      nextColor !== snapshot.color ||
      nextForum !== snapshot.forum ||
      nextSubscribed !== snapshot.subscribed
    ) {
      publish({
        color: nextColor,
        forum: nextForum,
        initials: nextInitials,
        label: nextLabel,
        subscribed: nextSubscribed
      });
    }
  };
  const onPeerCacheUpdate = (value) => {
    if(value !== undefined && !matchesPeer(value)) {
      return;
    }
    const peer = resolvePeer(true);
    const nextPhoto = backend.model.peer.photo(peer);
    const nextPhotoId = backend.model.peer.photoId(nextPhoto);
    const needsRecovery = snapshot.hasPhoto && (!snapshot.imageUrl || snapshot.imageError || !!snapshot.error);
    const photoChanged = nextPhotoId !== currentPhotoId || (!!nextPhoto !== snapshot.hasPhoto);
    if(photoChanged || needsRecovery) {
      void refresh({preferLivePeer: true});
    }
  };
  const onConnectionStatusChange = (status) => {
    if(status?.status !== ConnectionStatus.Connected) {
      return;
    }
    if(snapshot.hasPhoto && (!snapshot.imageUrl || snapshot.imageError || snapshot.error)) {
      void refresh({preferLivePeer: true});
    }
  };

  listen(BACKEND_EVENTS.AVATAR_UPDATE, refreshMatchingPeer);
  listen(BACKEND_EVENTS.PEER_TITLE_EDIT, onPeerMetadataUpdate);
  listen(BACKEND_EVENTS.PEER_FULL_UPDATE, onPeerMetadataUpdate);
  listen(BACKEND_EVENTS.PEER_CACHE_UPDATE, onPeerCacheUpdate);
  listen(BACKEND_EVENTS.CONNECTION_STATUS_CHANGE, onConnectionStatusChange);

  return {
    dispose,
    getSnapshot: () => snapshot,
    imageFailed,
    refresh,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    update,
    videoFailed
  };
}
