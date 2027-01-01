import safePlay, {pauseMedia} from '@helpers/dom/safePlay';
import deferredPromise from '@helpers/cancellablePromise';
import {MOUNT_CLASS_TO} from '@config/debug';
import {getAppWindow} from '@helpers/appWindow';
import simulateEvent from '@helpers/dom/dispatchEvent';
import SearchListLoader from '@helpers/searchListLoader';
import copy from '@helpers/object/copy';
import deepEqual from '@helpers/object/deepEqual';
import clamp from '@helpers/number/clamp';
import ListenerSetter from '@helpers/listenerSetter';
import MusicListenTracker from '@helpers/musicListenTracker';
import appDownloadManager from '@lib/appDownloadManager';
import onMediaLoad from '@helpers/onMediaLoad';
import EventListenerBase from '@helpers/eventListenerBase';
import animationIntersector from '@components/animationIntersector';
import userPreferences from '@lib/userPreferences';
import setCurrentTime from '@helpers/dom/setCurrentTime';
import {pinObjectURL} from '@helpers/objectUrl';
import clearMediaElementSource from '@helpers/dom/clearMediaElementSource';
import createMediaMetadataObjectURLPins from '@helpers/mediaMetadataObjectURLPins';
import {APP_TITLE, sanitizeAppTitle} from '@config/app';
import {
  applyVolumeToMedia,
  getOrCreateMediaGain,
  getVolumeForType
} from '@components/appMediaPlaybackController/mediaGain';
import {
  handleSafariStreamable,
  resolveMediaMetadataFields,
  SHOULD_USE_SAFARI_FIX
} from '@components/appMediaPlaybackController/mediaMetadata';
import {
  advanceShuffleCycle,
  collectRawPlaylistItems,
  getLoaderSideItems,
  jumpInActiveLoader,
  pinShuffleCurrent,
  resolvePlaylistTracks,
  syncShuffleCycle
} from '@components/chat/audioPlaylist';
import backend, {BACKEND_EVENTS} from '@backend';
import host, {HOST_EVENTS} from '@/host';

const SEEK_OFFSET = 10;
const PLAYBACK_ORDER_NAMESPACE = 'audioPlaybackOrder';

export class AppMediaPlaybackController extends EventListenerBase {
  constructor() {
    super(...arguments);
    this.media = new Map();
    this.scheduled = new Map();
    this.mediaDetails = new Map();
    this.waitingMediaForLoad = new Map();
    this.waitingScheduledMediaForLoad = new Map();
    this.waitingDocumentsForLoad = {};
    this.playbackRates = {
      voice: 1,
      video: 1,
      audio: 1
    };
    this._volume = 1;
    this._boost = 0;
    this._muted = false;
    this._playbackRate = 1;
    this._loop = false;
    this._round = false;
    const savedOrder = userPreferences.getNamespace(PLAYBACK_ORDER_NAMESPACE, {fallback: null});
    this._shuffle = Boolean(savedOrder?.shuffle);
    this._reverse = Boolean(savedOrder?.reverse);
    this.shuffleState = null;
    this.shuffleSeed = 0x9E3779B9;
    this.isShuffleNavigating = false;
    const properties = {};
    ['volume', 'boost', 'muted', 'playbackRate', 'loop', 'round'].forEach((key) => {
      const _key = '_' + key;
      properties[key] = {
        get: () => this[_key],
        set: (value) => {
          if(key === 'volume' || key === 'boost') {
            value = clamp(value, 0, 1);
          }
          if(this[_key] === value) {
            return;
          }
          this[_key] = value;
          if(this.playingMedia && (key !== 'loop' || this.playingMediaType === 'audio') && key !== 'round') {
            if(key === 'volume' || key === 'muted' || key === 'boost') {
              this.applyVolumeToMedia(this.playingMedia, this.getVolumeForType(this.playingMediaType), this.muted, this.playingMediaType);
            } else {
              this.playingMedia[key] = value;
            }
          }
          if(key === 'playbackRate' && this.playingMediaType !== undefined) {
            this.playbackRates[this.playingMediaType] = value;
          }
          this.dispatchPlaybackParams();
        }
      };
    });
    Object.defineProperties(this, properties);
    this.mediaGainMap = new WeakMap();
    this.setMediaMetadata = createMediaMetadataObjectURLPins();

    this.seekBackward = (details, media = this.playingMedia) => {
      if(media) {
        setCurrentTime(media, Math.max(0, media.currentTime - (details.seekOffset || SEEK_OFFSET)));
      }
    };

    this.seekForward = (details, media = this.playingMedia) => {
      if(media) {
        setCurrentTime(media, Math.min(media.duration, media.currentTime + (details.seekOffset || SEEK_OFFSET)));
      }
    };

    this.seekTo = (details, media = this.playingMedia) => {
      if(media) {
        setCurrentTime(media, details.seekTime);
      }
    };

    this.onMediaDocumentLoad = async(media) => {
      const details = this.mediaDetails.get(media);
      if(!details) {
        return;
      }
      const doc = await backend.files.getDocument(details.docId);
      if(this.mediaDetails.get(media) !== details) {
        return;
      }
      if(doc.type === 'audio' && doc.supportsStreaming && SHOULD_USE_SAFARI_FIX) {
        this.handleSafariStreamable(media);
      }
      const cacheContext = host.caches.peekThumbContext(doc);
      details.unpin?.();
      details.unpin = pinObjectURL(cacheContext.url);
      media.src = cacheContext.url;
      if(this.playingMedia === media) {
        media.playbackRate = this.playbackRate;
        if(doc.type === 'audio') {
          media.loop = this.loop;
        }
      }
      const set = this.waitingDocumentsForLoad[doc.id];
      if(set) {
        set.delete(media);
        if(!set.size) {
          delete this.waitingDocumentsForLoad[doc.id];
        }
      }
    };

    this.onPlay = (e) => {
      const media = e.target;
      const details = this.mediaDetails.get(media);
      const {peerId, mid} = details;
      const pip = this.pip;
      if(pip) {
        pauseMedia(pip);
      }
      const message = this.getMessageByMedia(media);
      const previousMedia = this.playingMedia;
      if(previousMedia !== media) {
        this.stop();
        this.setMedia(media, message);
        const verify = (element) => element.mid === mid && element.peerId === peerId;
        const listLoader = this.listLoader;
        const current = listLoader?.current;
        if(listLoader && (!current || !verify(current))) {
          let jumpLength;
          for(const withOtherSide of [false, true]) {
            const previous = getLoaderSideItems(listLoader, false, withOtherSide);
            let idx = previous.findIndex(verify);
            if(idx !== -1) {
              jumpLength = -(previous.length - idx);
            } else {
              const next = getLoaderSideItems(listLoader, true, withOtherSide);
              idx = next.findIndex(verify);
              if(idx !== -1) {
                jumpLength = idx + 1;
              }
            }
            if(jumpLength !== undefined) {
              break;
            }
          }
          if(jumpLength) {
            this.go(jumpLength, false);
          } else if(!listLoader.repositionTo?.(mid, peerId)) {
            this.setTargets({peerId, mid});
          }
        }
        if(this.shuffle && !this.isShuffleNavigating) {
          this.syncShuffleCurrent({peerId, mid});
        }
      }
      setTimeout(() => {
        if(this.playingMedia !== media) {
          return;
        }
        this.dispatchEvent('play', this.getPlayingDetails());
        this.dispatchEvent('playlistChange', this.getPlaylistTracks());
        this.pauseMediaInOtherTabs();
      }, 0);
    };

    this.onPause = () => {
      this.dispatchEvent('pause');
    };

    this.onEnded = (e) => {
      if(e && !e.isTrusted) {
        return;
      }
      this.onPause(e);
      const listLoader = this.listLoader;
      if(this.lockedSwitchers || !listLoader) {
        this.stop();
        this.dispatchEvent('stop');
        return;
      }
      if(this.playingMediaType === 'audio' && this.shuffle) {
        if(!this.stepShuffle(1, {allowWrap: !!this.round})) {
          this.stop();
          this.dispatchEvent('stop');
        }
        return;
      }
      const isReverseAudio = this.playingMediaType === 'audio' && this.reverse;
      const directItems = getLoaderSideItems(listLoader, !isReverseAudio, false);
      const allItems = getLoaderSideItems(listLoader, !isReverseAudio, true);
      const hasWrapTargets = this.round && this.playingMediaType === 'audio' && this.getRawPlaylistItems().length > 1;
      if((!this.round && listLoader.current && !directItems.length) ||
        (!allItems.length && !hasWrapTargets) ||
        !this.next()) {
        this.stop();
        this.dispatchEvent('stop');
      }
    };

    this.play = () => {
      return this.toggle(true);
    };

    this.pause = () => {
      return this.toggle(false);
    };

    this.stop = (media = this.playingMedia, force) => {
      if(!media) {
        return false;
      }
      pauseMedia(media);
      setCurrentTime(media, 0);
      simulateEvent(media, 'ended');
      if(media === this.playingMedia) {
        const details = this.mediaDetails.get(media);
        if(details?.clean) {
          this.removeMedia(media);
        }
        this.playingMedia = undefined;
        this.playingMediaType = undefined;
      }
      if(force) {
        this.dispatchEvent('stop');
      }
      return true;
    };

    this.playItem = (item) => {
      const {peerId, mid} = item;
      const isScheduled = !!this.searchContext?.isScheduled;
      const media = this.getMedia(peerId, mid, isScheduled);
      if(media) safePlay(media, {explicit: true});
      setTimeout(() => {
        this.resolveWaitingForLoadMedia(peerId, mid, isScheduled);
      }, 0);
    };

    this.go = (length, dispatchJump) => {
      const listLoader = this.listLoader;
      if(this.lockedSwitchers || !listLoader) {
        return;
      }
      if(this.playingMediaType === 'audio') {
        if(typeof listLoader.goRound === 'function') {
          return listLoader.goRound(length, dispatchJump);
        }
        if(length > 0 && !listLoader.next?.length && listLoader.previous?.length) {
          return listLoader.go(-listLoader.previous.length, dispatchJump);
        }
        if(length < 0 && !listLoader.previous?.length && listLoader.next?.length) {
          return listLoader.go(listLoader.next.length, dispatchJump);
        }
      }
      return listLoader.go(length, dispatchJump);
    };

    this.browserPlay = this.bindBrowserCallback((video) => this.toggle(true, video));
    this.browserPause = this.bindBrowserCallback((video) => this.toggle(false, video));
    this.browserStop = this.bindBrowserCallback((video) => this.stop(video));
    this.browserSeekBackward = this.bindBrowserCallback((video, details) => this.seekBackward(details, video));
    this.browserSeekForward = this.bindBrowserCallback((video, details) => this.seekForward(details, video));
    this.browserSeekTo = this.bindBrowserCallback((video, details) => this.seekTo(details, video));
    this.browserNext = this.bindBrowserCallback((video) => video || this.next());
    this.browserPrevious = this.bindBrowserCallback((video) => video ? this.seekToStart(video) : this.previous());
    this.next = () => this.stepDirection(1);
    this.previous = () => {
      if(this.seekToStart(this.playingMedia)) {
        return;
      }
      return this.stepDirection(-1);
    };
  }

  construct() {
    this.musicListenTracker = new MusicListenTracker((inputDoc, listenedDuration) => {
      backend.messages.reportMusicListen(inputDoc, listenedDuration).catch(() => {});
    });
    this.container = document.createElement('div');
    this.container.style.cssText = 'display: none;';
    document.body.append(this.container);
    if(navigator.mediaSession) {
      const actions = {
        play: this.browserPlay,
        pause: this.browserPause,
        stop: this.browserStop,
        seekbackward: this.browserSeekBackward,
        seekforward: this.browserSeekForward,
        seekto: this.browserSeekTo,
        previoustrack: this.browserPrevious,
        nexttrack: this.browserNext
      };
      for(const action in actions) {
        try {
          navigator.mediaSession.setActionHandler(action, actions[action]);
        } catch(err) {
          console.warn('MediaSession action is not supported:', action);
        }
      }
    }
    backend.events.on(BACKEND_EVENTS.DOCUMENT_DOWNLOADED, (docId) => {
      const set = this.waitingDocumentsForLoad[docId];
      if(set) {
        for(const media of set) {
          this.onMediaDocumentLoad(media);
        }
      }
    });
    host.events.on(HOST_EVENTS.MEDIA_PLAY, () => {
      if(this.skipMediaPlayEvent) {
        this.skipMediaPlayEvent = false;
        return;
      }
      if(!this.pause() && this.pip) {
        pauseMedia(this.pip);
      }
    });
    this.addEventListener('play', (details) => {
      if(details.doc.type === 'round') {
        animationIntersector.toggleMediaPause(false);
      }
      this.musicListenTracker.onPlay(details);
    });
    this.addEventListener('pause', () => {
      animationIntersector.toggleMediaPause(true);
    });
    this.addEventListener('stop', () => {
      this.musicListenTracker.finish();
    });
  }

  dispatchPlaybackParams() {
    this.dispatchEvent('playbackParams', this.getPlaybackParams());
  }

  getOrCreateMediaGain(media) {
    return getOrCreateMediaGain(this, media);
  }

  getVolumeForType(mediaType) {
    return getVolumeForType(this, mediaType);
  }

  applyVolumeToMedia(media, volume, muted, mediaType) {
    applyVolumeToMedia(this, media, volume, muted, mediaType);
  }

  stepDirection(dir) {
    if(this.lockedSwitchers || !this.listLoader) {
      return;
    }
    if(this.playingMediaType === 'audio') {
      if(this.shuffle) {
        return this.stepShuffle(dir, {allowWrap: true});
      }
      if(this.reverse) {
        return this.go(-dir);
      }
    }
    return this.go(dir);
  }

  get shuffle() {
    return !!this._shuffle;
  }

  set shuffle(value) {
    this.setOrderFlag('_shuffle', value, false);
  }

  get reverse() {
    return !!this._reverse;
  }

  set reverse(value) {
    this.setOrderFlag('_reverse', value, true);
  }

  setOrderFlag(prop, value, notifyPlaylist) {
    const next = !!value;
    if(this[prop] === next) {
      return;
    }
    this[prop] = next;
    this.shuffleState = null;
    userPreferences.patchNamespace(PLAYBACK_ORDER_NAMESPACE, {
      shuffle: !!this._shuffle,
      reverse: !!this._reverse
    });
    this.dispatchPlaybackParams();
    if(notifyPlaylist) {
      this.dispatchEvent('playlistChange', this.getPlaylistTracks());
    }
  }

  setShuffleSeed(seed) {
    this.shuffleSeed = (seed >>> 0) || 1;
    this.shuffleState = null;
  }

  getActiveListLoader() {
    const listLoader = this.listLoader;
    return listLoader?.otherSideLoader?.current ? listLoader.otherSideLoader : listLoader;
  }

  getRawPlaylistItems() {
    return collectRawPlaylistItems(this.getActiveListLoader(), this.getPlayingDetails()?.message);
  }

  getOrderedPlaylistItems() {
    const items = this.getRawPlaylistItems();
    return this.reverse ? items.slice().reverse() : items;
  }

  getPlaylistTracks() {
    return resolvePlaylistTracks({
      items: this.getOrderedPlaylistItems(),
      activeMessage: this.getPlayingDetails()?.message,
      playingMedia: this.playingMedia,
      isScheduled: !!this.searchContext?.isScheduled,
      getMedia: (peerId, mid, isScheduled) => this.getMedia(peerId, mid, isScheduled),
      mediaDetails: this.mediaDetails,
      getMessageByPeer: (peerId, mid) => backend.messages.peek(peerId, mid),
      getMediaFromMessage: (msg, onlyInner, idx) => backend.model.message.media(msg, onlyInner, idx)
    });
  }

  syncShuffleState(items = this.getRawPlaylistItems()) {
    const currentItem = this.getActiveListLoader()?.current || this.getPlayingDetails()?.message;
    this.shuffleState = syncShuffleCycle(this.shuffleState, items, currentItem, this.shuffleSeed);
    return this.shuffleState;
  }

  syncShuffleCurrent(target) {
    pinShuffleCurrent(this.syncShuffleState(), target);
  }

  stepShuffle(direction, {allowWrap = true} = {}) {
    const items = this.getRawPlaylistItems();
    const target = advanceShuffleCycle(this.syncShuffleState(items), items, direction, this.shuffleSeed, allowWrap);
    return target ? this.runShuffleJump(target) : undefined;
  }

  runShuffleJump(target) {
    this.isShuffleNavigating = true;
    try {
      return this.jumpToPlaylistItem(target);
    } finally {
      this.isShuffleNavigating = false;
    }
  }

  jumpToPlaylistItem(target) {
    if(!target || this.lockedSwitchers) {
      return undefined;
    }
    const activeLoader = this.getActiveListLoader();
    if(!activeLoader) {
      this.playItem(target);
      return target;
    }
    return jumpInActiveLoader(activeLoader, target, (item) => {
      const media = this.getMedia(item.peerId, item.mid, !!this.searchContext?.isScheduled);
      if(!media || media !== this.playingMedia || media.paused) {
        this.playItem(item);
      }
    });
  }

  playTrackByIndex(idx) {
    if(!Number.isInteger(idx) || idx < 0 || this.lockedSwitchers) {
      return undefined;
    }
    const target = this.getOrderedPlaylistItems()[idx];
    if(!target) {
      return undefined;
    }
    if(this.shuffle) {
      this.syncShuffleCurrent(target);
    }
    return this.runShuffleJump(target);
  }

  getPlaybackParams() {
    const {volume, boost, muted, playbackRate, playbackRates, loop, round, shuffle, reverse} = this;
    return {volume, boost, muted, playbackRate, playbackRates, loop, round, shuffle: !!shuffle, reverse: !!reverse};
  }

  setPlaybackParams(params = {}) {
    this.playbackRates = params.playbackRates ?? this.playbackRates;
    this._volume = clamp(params.volume ?? 1, 0, 1);
    this._boost = clamp(params.boost ?? Math.max((params.volume ?? 1) - 1, 0), 0, 1);
    this._muted = params.muted;
    this._playbackRate = params.playbackRate;
    this._loop = params.loop;
    this._round = params.round;
    const savedOrder = userPreferences.getNamespace(PLAYBACK_ORDER_NAMESPACE, {fallback: null});
    this._shuffle = Boolean(params.shuffle !== undefined ? params.shuffle : savedOrder?.shuffle);
    this._reverse = Boolean(params.reverse !== undefined ? params.reverse : savedOrder?.reverse);
    this.shuffleState = null;
  }

  addMedia(args) {
    const {message, autoload, clean, doc: docOverride, slot, middleware} = args;
    const {peerId} = message;
    const mid = backend.model.message.id(message);
    const storageKey = mid + (slot ?? 0);
    const isScheduled = backend.model.message.isScheduled(message);
    const s = isScheduled ? this.scheduled : this.media;
    let storage = s.get(message.peerId);
    if(!storage) {
      s.set(message.peerId, storage = new Map());
    }
    let media = storage.get(storageKey);
    if(media) {
      this.bindMediaMiddleware(media, middleware);
      return media;
    }
    const doc = docOverride ?? backend.model.message.media(message, true);
    storage.set(storageKey, media = document.createElement(doc.type === 'round' || doc.type === 'video' ? 'video' : 'audio'));
    if(doc.type === 'round') {
      media.setAttribute('playsinline', 'true');
    }
    const details = {
      peerId,
      mid,
      storageKey,
      docId: doc.id,
      doc,
      message,
      clean,
      isScheduled: backend.model.message.isScheduled(message)
    };
    this.mediaDetails.set(media, details);
    this.bindMediaMiddleware(media, middleware);
    media.volume = 1;
    this.container.append(media);
    media.addEventListener('play', this.onPlay);
    media.addEventListener('pause', this.onPause);
    media.addEventListener('ended', this.onEnded);
    if(doc.type !== 'audio' && backend.model.message.isMediaUnread(message) && backend.model.message.senderPeerId(message) !== backend.session.peekMyId()) {
      media.addEventListener('timeupdate', () => {
        backend.messages.markRead({peerId, messageIds: [mid]});
      }, {once: true});
    }
    const deferred = deferredPromise();
    if(autoload) {
      deferred.resolve();
    } else {
      const w = backend.model.message.isScheduled(message) ? this.waitingScheduledMediaForLoad : this.waitingMediaForLoad;
      let waitingStorage = w.get(peerId);
      if(!waitingStorage) {
        w.set(peerId, waitingStorage = new Map());
      }
      waitingStorage.set(storageKey, deferred);
    }
    deferred.then(() => {
      if(doc.supportsStreaming || host.caches.peekThumbContext(doc).url) {
        this.onMediaDocumentLoad(media);
      } else {
        let set = this.waitingDocumentsForLoad[doc.id];
        if(!set) {
          set = this.waitingDocumentsForLoad[doc.id] = new Set();
        }
        set.add(media);
        appDownloadManager.downloadMediaURL({media: doc});
      }
    });
    return media;
  }

  getMedia(peerId, mid, isScheduled) {
    const s = (isScheduled ? this.scheduled : this.media).get(peerId);
    return s?.get(mid);
  }

  bindMediaMiddleware(media, middleware) {
    if(!middleware) {
      return;
    }
    const details = this.mediaDetails.get(media);
    const consumers = details.consumers ?? (details.consumers = new Set());
    if(consumers.has(middleware)) {
      return;
    }
    consumers.add(middleware);
    details.clean = false;
    middleware.onClean(() => {
      if(this.mediaDetails.get(media) !== details) {
        return;
      }
      consumers.delete(middleware);
      if(consumers.size) {
        return;
      }
      if(media === this.playingMedia) {
        details.clean = true;
      } else {
        this.removeMedia(media);
      }
    });
  }

  removeMedia(media) {
    const details = this.mediaDetails.get(media);
    if(!details) {
      return;
    }
    clearMediaElementSource(media);
    details.unpin?.();
    details.unpin = undefined;
    const storage = (details.isScheduled ? this.scheduled : this.media).get(details.peerId);
    storage?.delete(details.storageKey);
    if(!storage?.size) {
      (details.isScheduled ? this.scheduled : this.media).delete(details.peerId);
    }
    this.waitingDocumentsForLoad[details.docId]?.delete(media);
    const waiting = (details.isScheduled ?
      this.waitingScheduledMediaForLoad :
      this.waitingMediaForLoad).get(details.peerId);
    waiting?.delete(details.storageKey);
    if(!waiting?.size) {
      (details.isScheduled ?
        this.waitingScheduledMediaForLoad :
        this.waitingMediaForLoad).delete(details.peerId);
    }
    media.remove();
    this.mediaDetails.delete(media);
  }

  handleSafariStreamable(media) {
    handleSafariStreamable(media);
  }

  resolveWaitingForLoadMedia(peerId, mid, isScheduled, slot) {
    const w = isScheduled ? this.waitingScheduledMediaForLoad : this.waitingMediaForLoad;
    const storage = w.get(peerId);
    if(!storage) {
      return;
    }
    const storageKey = mid + (slot ?? 0);
    const promise = storage.get(storageKey);
    if(promise) {
      promise.resolve();
      storage.delete(storageKey);
      if(!storage.size) {
        w.delete(peerId);
      }
    }
  }

  isSafariBuffering(media) {
    return !!media.safariBuffering;
  }

  setSafariBuffering(media, value) {
    media.safariBuffering = value;
  }

  async setNewMediadata(message, playingMedia = this.playingMedia) {
    if(getAppWindow().document.pictureInPictureElement || !playingMedia) {
      return;
    }
    try {
      await onMediaLoad(playingMedia, undefined, false);
    } catch {
      return;
    }
    const fields = await resolveMediaMetadataFields(this, message, playingMedia);
    if(!fields) {
      return;
    }
    const metadata = new MediaMetadata({
      title: sanitizeAppTitle(fields.title, APP_TITLE),
      artist: sanitizeAppTitle(fields.artist, APP_TITLE),
      album: APP_TITLE,
      artwork: fields.artwork
    });
    this.setMediaMetadata(metadata);
  }

  setCurrentMediadata() {
    const {playingMedia} = this;
    if(!playingMedia) {
      return;
    }
    const message = this.getMessageByMedia(playingMedia);
    this.setNewMediadata(message, playingMedia);
  }

  getMessageByMedia(media) {
    const details = this.mediaDetails.get(media);
    return details?.message;
  }

  getPlayingDetails() {
    const {playingMedia} = this;
    if(!playingMedia) {
      return;
    }
    const message = this.getMessageByMedia(playingMedia);
    if(!message) {
      return;
    }
    const details = this.mediaDetails.get(playingMedia);
    return {
      doc: details?.doc || backend.model.message.media(message, true),
      message,
      media: playingMedia,
      isSavedMusic: backend.model.message.isFakeForSavedMusic(message),
      isSlotted: !!details && details.storageKey !== details.mid,
      playbackParams: this.getPlaybackParams()
    };
  }

  pauseMediaInOtherTabs() {
    this.skipMediaPlayEvent = true;
    host.events.emit(HOST_EVENTS.MEDIA_PLAY);
  }

  toggle(play, media = this.playingMedia) {
    if(!media) {
      return false;
    }
    if(play === undefined) {
      play = media.paused;
    }
    if(media.paused !== play) {
      return false;
    }
    if(play) {
      safePlay(media, {explicit: true});
    } else {
      pauseMedia(media);
    }
    return true;
  }

  getPlayingMedia() {
    return this.playingMedia;
  }

  getGlobalSliderVolume() {
    return this.getVolumeForType(this.playingMediaType);
  }

  setGlobalSliderVolume(value) {
    if(this.playingMediaType === 'voice') {
      this.boost = Math.max(value - 1, 0);
      this.volume = Math.min(value, 1);
    } else {
      this.volume = value;
    }
  }

  bindBrowserCallback(cb) {
    return (details) => {
      cb(this.pip, details);
    };
  }

  seekToStart(media) {
    if(media?.currentTime > 5) {
      setCurrentTime(media, 0);
      this.toggle(true, media);
      return true;
    }
    return false;
  }

  willBePlayed(media) {
    this.willBePlayedMedia = media;
  }

  getListLoaderFactory() {
    return this.listLoaderFactory;
  }

  setSearchContext(context) {
    if(deepEqual(this.searchContext, context)) {
      return false;
    }
    this.searchContext = copy(context);
    return true;
  }

  getSearchContext() {
    return this.searchContext;
  }

  setTargets(current, prev, next, loaderFactory = AppMediaPlaybackController.defaultLoaderFactory) {
    let listLoader = this.listLoader;
    if(!listLoader || this.listLoaderFactory !== loaderFactory) {
      listLoader?.cleanup();
      listLoader = this.listLoader = loaderFactory({
        loadCount: 10,
        loadWhenLeft: 5,
        processItem: (message) => {
          this.addMedia({message, autoload: false});
          return {peerId: message.peerId, mid: backend.model.message.id(message)};
        },
        onJump: (item) => {
          this.playItem(item);
        },
        onLoadedMore: () => {
          if(this.shuffle) {
            this.syncShuffleState();
          }
          this.dispatchEvent('playlistChange', this.getPlaylistTracks());
        },
        onEmptied: () => {
          this.dispatchEvent('stop');
          this.stop();
        }
      });
      this.listLoaderFactory = loaderFactory;
    } else {
      listLoader.reset();
    }
    this.shuffleState = null;
    if(listLoader instanceof SearchListLoader) {
      const reverse = this.searchContext.folderId !== undefined ? false : true;
      listLoader.setSearchContext(this.searchContext);
      if(prev) {
        listLoader.setTargets(prev, next, reverse);
      } else {
        listLoader.reverse = reverse;
      }
    }
    listLoader.setCurrent(current);
    listLoader.load(true);
    listLoader.load(false);
    this.dispatchEvent('playlistChange', this.getPlaylistTracks());
  }

  getPlaybackMediaTypeFromMessage(message) {
    const doc = backend.model.message.media(message, true);
    let mediaType = 'audio';
    if(doc?.type) {
      if(doc.type === 'voice' || doc.type === 'round') {
        mediaType = 'voice';
      } else if(doc.type === 'video') {
        mediaType = 'video';
      }
    }
    return mediaType;
  }

  setMedia(media, message, standalone) {
    const mediaType = this.getPlaybackMediaTypeFromMessage(message);
    this._playbackRate = this.playbackRates[mediaType];
    this.playingMedia = media;
    this.playingMediaType = mediaType;
    if(!standalone) {
      this.applyVolumeToMedia(this.playingMedia, this.getVolumeForType(mediaType), this.muted, mediaType);
      this.playingMedia.playbackRate = this.playbackRate;
      if(mediaType === 'audio') {
        this.playingMedia.loop = this.loop;
      }
    }
    if('mediaSession' in navigator) {
      this.setNewMediadata(message);
    }
  }

  setSingleMedia({media, message, standalone} = {}) {
    const playingMedia = this.playingMedia;
    const wasPlaying = this.pause();
    let onPlay;
    if(media) {
      onPlay = () => {
        const pip = this.pip;
        if(pip) {
          pauseMedia(pip);
        }
        this.pauseMediaInOtherTabs();
      };
      if(!media.paused) {
        onPlay();
      }
      media.addEventListener('play', onPlay);
    } else {
      this.pauseMediaInOtherTabs();
    }
    this.willBePlayed(undefined);
    if(media) {
      this.setMedia(media, message, standalone);
    } else {
      this.playingMedia = undefined;
    }
    this.toggleSwitchers(false);
    this.dispatchEvent('singleMedia', media);
    return (playPaused = wasPlaying) => {
      this.toggleSwitchers(true);
      if(playingMedia) {
        if(this.mediaDetails.get(playingMedia)) {
          this.setMedia(playingMedia, this.getMessageByMedia(playingMedia));
        } else {
          this.next() || this.previous();
        }
      }
      if(this.playingMedia === media) {
        this.playingMedia = undefined;
        this.playingMediaType = undefined;
      }
      if(media) {
        media.removeEventListener('play', onPlay);
      }
      if(playPaused) {
        this.play();
      }
    };
  }

  toggleSwitchers(enabled) {
    this.lockedSwitchers = !enabled;
  }

  setPictureInPicture(video) {
    this.pip = video;
    const listenerSetter = new ListenerSetter();
    listenerSetter.add(video)('leavepictureinpicture', () => {
      if(this.pip !== video) {
        return;
      }
      this.pip = undefined;
      listenerSetter.removeAll();
    }, {once: true});
    listenerSetter.add(video)('play', () => {
      if(this.playingMedia !== video) {
        this.pause();
      }
      this.pauseMediaInOtherTabs();
    });
  }
}

AppMediaPlaybackController.defaultLoaderFactory = (options) => new SearchListLoader(options);
const appMediaPlaybackController = new AppMediaPlaybackController();
MOUNT_CLASS_TO.appMediaPlaybackController = appMediaPlaybackController;
export default appMediaPlaybackController;
