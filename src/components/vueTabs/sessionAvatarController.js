import {HIDDEN_PEER_ID, REPLIES_PEER_ID} from '@appManagers/constants';
import {getPeerAvatarColorByPeer} from '@appManagers/utils/peers/getPeerColorById';
import getPeerPhoto from '@appManagers/utils/peers/getPeerPhoto';
import {getMiddleware} from '@helpers/middleware';
import {pinObjectURL} from '@helpers/objectUrl';
import apiManagerProxy from '@lib/apiManagerProxy';
import {ConnectionStatus} from '@lib/mtproto/connectionStatus';
import rootScope from '@lib/rootScope';
import getAbbreviation from '@lib/richTextProcessor/getAbbreviation';

const MAX_IMAGE_RECOVERY_ATTEMPTS = 2;
const MAX_VIDEO_RECOVERY_ATTEMPTS = 1;
const MAX_LOAD_RETRY_ATTEMPTS = 2;
const LOAD_RETRY_BASE_DELAY_MS = 1000;

function getPeerName(peer) {
  return peer?.title || [peer?.first_name, peer?.last_name].filter(Boolean).join(' ');
}

function getInitials(peer) {
  return getAbbreviation(getPeerName(peer)).text;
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
  if(peer._ === 'user') {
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
  const avatarProxy = dependencies.avatarProxy || apiManagerProxy;
  const eventSource = dependencies.eventSource || rootScope;
  const managers = dependencies.managers || rootScope.managers;
  const myId = dependencies.myId ?? rootScope.myId;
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
    clearVideoPin();
    if(url)
      unpinVideo = pin(url);
    publish({videoError: undefined, videoStartTs: startTs || 0, videoUrl: url});
  }

  function resolvePeer(preferLive = false) {
    const livePeer = avatarProxy.getPeer?.(options.peerId);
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
    eventSource.addEventListener(name, listener);
    rootListeners.push([name, listener]);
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
    if(!options.withVideo || !photo?.pFlags?.has_video)
      return;
    try {
      const [url, startTs] = await Promise.all([
        Promise.resolve(avatarProxy.loadAvatar(options.peerId, photo, 'photo_video')),
        managers.appAvatarsManager.getAvatarVideoStartTs(options.peerId, photo, false)
      ]);
      if(token !== generation || !middleware() || !url)
        return;
      setVideoUrl(url, startTs);
    } catch(error) {
      if(token === generation && middleware())
        publish({videoError: error});
    }
  }

  async function refresh({isRetry = false, preferLivePeer = false} = {}) {
    const token = ++generation;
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
    clearVideoPin();
    currentPhoto = undefined;
    currentPhotoId = undefined;
    snapshot = initialSnapshot(options);

    if(options.savedMessages && options.peerId === myId) {
      publish({icon: options.meAsNotes ? 'mynotes' : 'saved', label: 'Saved Messages', loading: false});
      return;
    }
    if(options.peerId === REPLIES_PEER_ID) {
      publish({icon: 'reply_filled', label: 'Replies', loading: false});
      return;
    }
    if(options.peerId === HIDDEN_PEER_ID) {
      publish({color: 'violet', icon: 'author_hidden', label: 'Hidden Author', loading: false});
      return;
    }

    const peer = resolvePeer(preferLivePeer);
    const label = getPeerName(peer) || (options.deleted ? 'Deleted Account' : 'Avatar');
    const isDeletedPeer = !!options.deleted ||
      (!!options.peerId?.isUser?.() && (peer?._ === 'userEmpty' || !!peer?.pFlags?.deleted));
    if(isDeletedPeer) {
      publish({color: 'archive', icon: 'deletedaccount', label, loading: false});
      return;
    }

    let photoPeer = peer;
    let monoforum = false;
    if(peer?._ === 'channel' && peer.pFlags?.monoforum && peer.linked_monoforum_id) {
      try {
        photoPeer = await managers.appChatsManager.getChat(peer.linked_monoforum_id);
      } catch{
        photoPeer = peer;
      }
      if(token !== generation || !middleware())
        return;
      monoforum = !!photoPeer;
    }

    const photo = getPeerPhoto(photoPeer || peer);
    currentPhoto = photo;
    currentPhotoId = photo?.photo_id;
    publish({
      color: getPeerAvatarColorByPeer(peer),
      forum: !!peer?.pFlags?.forum,
      hasPhoto: !!photo,
      initials: photo ? '' : getInitials(peer),
      label,
      loading: !!photo,
      monoforum,
      subscribed: !!peer?.subscription_until_date
    });
    if(!photo)
      return;

    const photoSize = resolvePhotoSize(options);
    try {
      const url = await Promise.resolve(avatarProxy.loadAvatar(options.peerId, photo, photoSize));
      if(token !== generation || !middleware())
        return;
      if(!url)
        throw new Error('Avatar photo returned no URL');
      loadRetryAttempts = 0;
      publish({error: undefined, imageError: false, imageUrl: url, loading: false});
      void loadVideo(photo, token, middleware);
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
      typeof avatarProxy.invalidateAvatar === 'function' &&
      failedUrl &&
      photo &&
      !recoveringImage &&
      imageRecoveryAttempts < MAX_IMAGE_RECOVERY_ATTEMPTS
    ) {
      const attempt = imageRecoveryAttempts++;
      recoveringImage = true;
      void (async() => {
        try {
          await avatarProxy.invalidateAvatar(options.peerId, photoSize, failedUrl, {
            dropDiskCache: attempt > 0,
            photo
          });
          if(disposed || token !== generation || !middleware()) {
            return;
          }
          const nextUrl = await Promise.resolve(avatarProxy.loadAvatar(options.peerId, photo, photoSize));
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
      typeof avatarProxy.invalidateAvatar === 'function' &&
      failedUrl &&
      photo &&
      !recoveringVideo &&
      videoRecoveryAttempts < MAX_VIDEO_RECOVERY_ATTEMPTS
    ) {
      videoRecoveryAttempts++;
      recoveringVideo = true;
      void (async() => {
        try {
          await avatarProxy.invalidateAvatar(options.peerId, 'photo_video', failedUrl, {photo});
          if(disposed || token !== generation || !middleware()) {
            return;
          }
          const nextUrl = await Promise.resolve(avatarProxy.loadAvatar(options.peerId, photo, 'photo_video'));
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
    rootListeners.forEach(([name, listener]) => eventSource.removeEventListener(name, listener));
    rootListeners.length = 0;
    listeners.clear();
    middlewareHelper.destroy();
  }

  const refreshMatchingPeer = (value) => {
    if(matchesPeer(value))
      void refresh({preferLivePeer: true});
  };
  const onPeerCacheUpdate = (value) => {
    if(value !== undefined && !matchesPeer(value)) {
      return;
    }
    const peer = resolvePeer(true);
    const nextPhoto = getPeerPhoto(peer);
    const nextPhotoId = nextPhoto?.photo_id;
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

  listen('avatar_update', refreshMatchingPeer);
  listen('peer_title_edit', refreshMatchingPeer);
  listen('peer_full_update', refreshMatchingPeer);
  listen('peer_cache_update', onPeerCacheUpdate);
  listen('connection_status_change', onConnectionStatusChange);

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
