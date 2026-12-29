import rootScope from '@lib/rootScope';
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
import getMediaFromMessage from '@appManagers/utils/messages/getMediaFromMessage';
import appDownloadManager from '@lib/appDownloadManager';
import onMediaLoad from '@helpers/onMediaLoad';
import EventListenerBase from '@helpers/eventListenerBase';
import animationIntersector from '@components/animationIntersector';
import apiManagerProxy from '@lib/apiManagerProxy';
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

const SEEK_OFFSET = 10;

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
      const doc = await this.managers.appDocsManager.getDoc(details.docId);
      if(this.mediaDetails.get(media) !== details) {
        return;
      }
      if(doc.type === 'audio' && doc.supportsStreaming && SHOULD_USE_SAFARI_FIX) {
        this.handleSafariStreamable(media);
      }
      const cacheContext = apiManagerProxy.getCacheContext(doc);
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
        pip.pause();
      }
      const message = this.getMessageByMedia(media);
      const previousMedia = this.playingMedia;
      if(previousMedia !== media) {
        this.stop();
        this.setMedia(media, message);
        const verify = (element) => element.mid === mid && element.peerId === peerId;
        const listLoader = this.listLoader;
        const current = listLoader.current;
        if(!current || !verify(current)) {
          let jumpLength;
          for(const withOtherSide of [false, true]) {
            const previous = listLoader.getPrevious(withOtherSide);
            let idx = previous.findIndex(verify);
            if(idx !== -1) {
              jumpLength = -(previous.length - idx);
            } else {
              const next = listLoader.getNext(withOtherSide);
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
      }
      setTimeout(() => {
        if(this.playingMedia !== media) {
          return;
        }
        this.dispatchEvent('play', this.getPlayingDetails());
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
      if(this.lockedSwitchers ||
        (!this.round && listLoader.current && !listLoader.getNext(false).length) ||
        !listLoader.getNext(true).length ||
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
      if(!media.paused) {
        media.pause();
      }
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
      const isScheduled = this.searchContext.isScheduled;
      const media = this.getMedia(peerId, mid, isScheduled);
      media.play();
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
        return listLoader.goRound(length, dispatchJump);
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
    this.next = () => this.go(1);
    this.previous = () => {
      if(this.seekToStart(this.playingMedia)) {
        return;
      }
      return this.go(-1);
    };
  }

  construct(managers) {
    this.managers = managers;
    this.musicListenTracker = new MusicListenTracker((inputDoc, listenedDuration) => {
      this.managers.appMessagesManager.reportMusicListen(inputDoc, listenedDuration).catch(() => {});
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
    rootScope.addEventListener('document_downloaded', (docId) => {
      const set = this.waitingDocumentsForLoad[docId];
      if(set) {
        for(const media of set) {
          this.onMediaDocumentLoad(media);
        }
      }
    });
    rootScope.addEventListener('media_play', () => {
      if(this.skipMediaPlayEvent) {
        this.skipMediaPlayEvent = false;
        return;
      }
      if(!this.pause() && this.pip) {
        this.pip.pause();
      }
    });
    const properties = {};
    const keys = [
      'volume',
      'boost',
      'muted',
      'playbackRate',
      'loop',
      'round'
    ];
    keys.forEach((key) => {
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

  getPlaybackParams() {
    const {volume, boost, muted, playbackRate, playbackRates, loop, round} = this;
    return {volume, boost, muted, playbackRate, playbackRates, loop, round};
  }

  setPlaybackParams(params) {
    this.playbackRates = params.playbackRates;
    this._volume = clamp(params.volume ?? 1, 0, 1);
    this._boost = clamp(params.boost ?? Math.max((params.volume ?? 1) - 1, 0), 0, 1);
    this._muted = params.muted;
    this._playbackRate = params.playbackRate;
    this._loop = params.loop;
    this._round = params.round;
  }

  addMedia(args) {
    const {message, autoload, clean, doc: docOverride, slot, middleware} = args;
    const {peerId, mid} = message;
    const storageKey = mid + (slot ?? 0);
    const isScheduled = !!message.pFlags.is_scheduled;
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
    const doc = docOverride ?? getMediaFromMessage(message, true);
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
      isScheduled: message.pFlags.is_scheduled
    };
    this.mediaDetails.set(media, details);
    this.bindMediaMiddleware(media, middleware);
    media.volume = 1;
    this.container.append(media);
    media.addEventListener('play', this.onPlay);
    media.addEventListener('pause', this.onPause);
    media.addEventListener('ended', this.onEnded);
    if(doc.type !== 'audio' && message?.pFlags.media_unread && message.fromId !== rootScope.myId) {
      media.addEventListener('timeupdate', () => {
        this.managers.appMessagesManager.readMessages(peerId, [mid]);
      }, {once: true});
    }
    const deferred = deferredPromise();
    if(autoload) {
      deferred.resolve();
    } else {
      const w = message.pFlags.is_scheduled ? this.waitingScheduledMediaForLoad : this.waitingMediaForLoad;
      let waitingStorage = w.get(peerId);
      if(!waitingStorage) {
        w.set(peerId, waitingStorage = new Map());
      }
      waitingStorage.set(storageKey, deferred);
    }
    deferred.then(() => {
      if(doc.supportsStreaming || apiManagerProxy.getCacheContext(doc).url) {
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
    await onMediaLoad(playingMedia, undefined, false);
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
      doc: details?.doc || getMediaFromMessage(message, true),
      message,
      media: playingMedia,
      isSavedMusic: Boolean(message.pFlags.fakeForSavedMusic),
      isSlotted: !!details && details.storageKey !== details.mid,
      playbackParams: this.getPlaybackParams()
    };
  }

  pauseMediaInOtherTabs() {
    this.skipMediaPlayEvent = true;
    rootScope.dispatchEvent('media_play');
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
      media.play();
    } else {
      media.pause();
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
          return {peerId: message.peerId, mid: message.mid};
        },
        onJump: (item) => {
          this.playItem(item);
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
  }

  getPlaybackMediaTypeFromMessage(message) {
    const doc = getMediaFromMessage(message, true);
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
          pip.pause();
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
