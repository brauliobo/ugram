var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import rootScope from '@lib/rootScope';
import deferredPromise from '@helpers/cancellablePromise';
import { IS_APPLE, IS_SAFARI } from '@environment/userAgent';
import { MOUNT_CLASS_TO } from '@config/debug';
import { getAppWindow } from '@helpers/appWindow';
import simulateEvent from '@helpers/dom/dispatchEvent';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import I18n from '@lib/langPack';
import SearchListLoader from '@helpers/searchListLoader';
import copy from '@helpers/object/copy';
import deepEqual from '@helpers/object/deepEqual';
import clamp from '@helpers/number/clamp';
import ListenerSetter from '@helpers/listenerSetter';
import MusicListenTracker from '@helpers/musicListenTracker';
import getMediaFromMessage from '@appManagers/utils/messages/getMediaFromMessage';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import appDownloadManager from '@lib/appDownloadManager';
import onMediaLoad from '@helpers/onMediaLoad';
import EventListenerBase from '@helpers/eventListenerBase';
import animationIntersector from '@components/animationIntersector';
import apiManagerProxy from '@lib/apiManagerProxy';
import setCurrentTime from '@helpers/dom/setCurrentTime';
import { pinObjectURL } from '@helpers/objectUrl';
import clearMediaElementSource from '@helpers/dom/clearMediaElementSource';
import createMediaMetadataObjectURLPins from '@helpers/mediaMetadataObjectURLPins';
const SHOULD_USE_SAFARI_FIX = (() => {
    try {
        return IS_SAFARI && +navigator.userAgent.match(/ Version\/(\d+)/)[1] < 14;
    }
    catch (err) {
        return false;
    }
})();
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
            if (media) {
                setCurrentTime(media, Math.max(0, media.currentTime - (details.seekOffset || SEEK_OFFSET)));
            }
        };
        this.seekForward = (details, media = this.playingMedia) => {
            if (media) {
                setCurrentTime(media, Math.min(media.duration, media.currentTime + (details.seekOffset || SEEK_OFFSET)));
            }
        };
        this.seekTo = (details, media = this.playingMedia) => {
            if (media) {
                setCurrentTime(media, details.seekTime);
            }
        };
        this.onMediaDocumentLoad = (media) => __awaiter(this, void 0, void 0, function* () {
            var _a;
            const details = this.mediaDetails.get(media);
            if (!details) {
                return;
            }
            const doc = yield this.managers.appDocsManager.getDoc(details.docId);
            if (this.mediaDetails.get(media) !== details) {
                return;
            }
            if (doc.type === 'audio' && doc.supportsStreaming && SHOULD_USE_SAFARI_FIX) {
                this.handleSafariStreamable(media);
            }
            // setTimeout(() => {
            const cacheContext = apiManagerProxy.getCacheContext(doc);
            // * playback needs the blob URL alive for seeks/loops — pin it until the
            // * media element is removed
            (_a = details.unpin) === null || _a === void 0 ? void 0 : _a.call(details);
            details.unpin = pinObjectURL(cacheContext.url);
            media.src = cacheContext.url;
            if (this.playingMedia === media) {
                media.playbackRate = this.playbackRate;
                if (doc.type === 'audio') {
                    media.loop = this.loop;
                }
            }
            // }, doc.supportsStreaming ? 500e3 : 0);
            const set = this.waitingDocumentsForLoad[doc.id];
            if (set) {
                set.delete(media);
                if (!set.size) {
                    delete this.waitingDocumentsForLoad[doc.id];
                }
            }
        });
        this.onPlay = (e) => {
            var _a;
            const media = e.target;
            const details = this.mediaDetails.get(media);
            const { peerId, mid } = details;
            // console.log('appMediaPlaybackController: video playing', this.currentPeerId, this.playingMedia, media);
            const pip = this.pip;
            if (pip) {
                pip.pause();
            }
            const message = this.getMessageByMedia(media);
            const previousMedia = this.playingMedia;
            if (previousMedia !== media) {
                this.stop();
                this.setMedia(media, message);
                const verify = (element) => element.mid === mid && element.peerId === peerId;
                const listLoader = this.listLoader;
                const current = listLoader.current;
                if (!current || !verify(current)) {
                    let jumpLength;
                    for (const withOtherSide of [false, true]) {
                        const previous = listLoader.getPrevious(withOtherSide);
                        let idx = previous.findIndex(verify);
                        if (idx !== -1) {
                            jumpLength = -(previous.length - idx);
                        }
                        else {
                            const next = listLoader.getNext(withOtherSide);
                            idx = next.findIndex(verify);
                            if (idx !== -1) {
                                jumpLength = idx + 1;
                            }
                        }
                        if (jumpLength !== undefined) {
                            break;
                        }
                    }
                    if (jumpLength) {
                        this.go(jumpLength, false);
                    }
                    else if (!((_a = listLoader.repositionTo) === null || _a === void 0 ? void 0 : _a.call(listLoader, mid, peerId))) {
                        this.setTargets({ peerId, mid });
                    }
                }
            }
            // audio_pause не успеет сработать без таймаута
            setTimeout(() => {
                if (this.playingMedia !== media) {
                    return;
                }
                this.dispatchEvent('play', this.getPlayingDetails());
                this.pauseMediaInOtherTabs();
            }, 0);
        };
        this.onPause = (e) => {
            /* const target = e.target as HTMLMediaElement;
            if(!isInDOM(target)) {
              this.container.append(target);
              target.play();
              return;
            } */
            // if(this.pip) {
            //   this.pip.play();
            // }
            this.dispatchEvent('pause');
        };
        this.onEnded = (e) => {
            if (e && !e.isTrusted) {
                return;
            }
            this.onPause(e);
            // console.log('on media end');
            const listLoader = this.listLoader;
            if (this.lockedSwitchers ||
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
            if (!media) {
                return false;
            }
            if (!media.paused) {
                media.pause();
            }
            setCurrentTime(media, 0);
            simulateEvent(media, 'ended'); // ! important, will be used to hide controls for audio element
            if (media === this.playingMedia) {
                const details = this.mediaDetails.get(media);
                if (details === null || details === void 0 ? void 0 : details.clean) {
                    this.removeMedia(media);
                }
                this.playingMedia = undefined;
                this.playingMediaType = undefined;
            }
            if (force) {
                this.dispatchEvent('stop');
            }
            return true;
        };
        this.playItem = (item) => {
            const { peerId, mid } = item;
            const isScheduled = this.searchContext.isScheduled;
            const media = this.getMedia(peerId, mid, isScheduled);
            /* if(isSafari) {
              media.autoplay = true;
            } */
            media.play();
            setTimeout(() => {
                this.resolveWaitingForLoadMedia(peerId, mid, isScheduled);
            }, 0);
        };
        this.go = (length, dispatchJump) => {
            const listLoader = this.listLoader;
            if (this.lockedSwitchers || !listLoader) {
                return;
            }
            if (this.playingMediaType === 'audio') {
                return listLoader.goRound(length, dispatchJump);
            }
            else {
                return listLoader.go(length, dispatchJump);
            }
        };
        this.browserPlay = this.bindBrowserCallback((video) => this.toggle(true, video));
        this.browserPause = this.bindBrowserCallback((video) => this.toggle(false, video));
        this.browserStop = this.bindBrowserCallback((video) => this.stop(video));
        this.browserSeekBackward = this.bindBrowserCallback((video, details) => this.seekBackward(details, video));
        this.browserSeekForward = this.bindBrowserCallback((video, details) => this.seekForward(details, video));
        this.browserSeekTo = this.bindBrowserCallback((video, details) => this.seekTo(details, video));
        this.browserNext = this.bindBrowserCallback((video) => video || this.next());
        this.browserPrevious = this.bindBrowserCallback((video) => video ? this.seekToStart(video) : this.previous());
        this.next = () => {
            return this.go(1);
        };
        this.previous = () => {
            if (this.seekToStart(this.playingMedia)) {
                return;
            }
            return this.go(-1);
        };
    }
    construct(managers) {
        this.managers = managers;
        this.musicListenTracker = new MusicListenTracker((inputDoc, listenedDuration) => {
            // Fire-and-forget analytics — swallow errors (e.g. a stale file_reference) so they don't surface.
            this.managers.appMessagesManager.reportMusicListen(inputDoc, listenedDuration).catch(() => { });
        });
        this.container = document.createElement('div');
        // this.container.style.cssText = 'position: absolute; top: -10000px; left: -10000px;';
        this.container.style.cssText = 'display: none;';
        document.body.append(this.container);
        if (navigator.mediaSession) {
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
            for (const action in actions) {
                try {
                    navigator.mediaSession.setActionHandler(action, actions[action]);
                }
                catch (err) {
                    console.warn('MediaSession action is not supported:', action);
                }
            }
        }
        rootScope.addEventListener('document_downloaded', (docId) => {
            const set = this.waitingDocumentsForLoad[docId];
            if (set) {
                for (const media of set) {
                    this.onMediaDocumentLoad(media);
                }
            }
        });
        rootScope.addEventListener('media_play', () => {
            if (this.skipMediaPlayEvent) {
                this.skipMediaPlayEvent = false;
                return;
            }
            if (!this.pause() && this.pip) {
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
            const _key = ('_' + key);
            properties[key] = {
                get: () => this[_key],
                set: (value) => {
                    // Shared master volume and the voice-only boost both stay in [0, 1]; their sum
                    // (effective voice volume) tops out at 200%, the boost never touches video/music.
                    if (key === 'volume' || key === 'boost') {
                        value = clamp(value, 0, 1);
                    }
                    if (this[_key] === value) {
                        return;
                    }
                    // @ts-ignore
                    this[_key] = value;
                    if (this.playingMedia && (key !== 'loop' || this.playingMediaType === 'audio') && key !== 'round') {
                        if (key === 'volume' || key === 'muted' || key === 'boost') {
                            this.applyVolumeToMedia(this.playingMedia, this.getVolumeForType(this.playingMediaType), this.muted, this.playingMediaType);
                        }
                        else {
                            // @ts-ignore
                            this.playingMedia[key] = value;
                        }
                    }
                    if (key === 'playbackRate' && this.playingMediaType !== undefined) {
                        this.playbackRates[this.playingMediaType] = value;
                    }
                    this.dispatchPlaybackParams();
                }
            };
        });
        Object.defineProperties(this, properties);
        this.addEventListener('play', (details) => {
            if (details.doc.type === 'round') {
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
        let entry = this.mediaGainMap.get(media);
        if (entry)
            return entry;
        try {
            const AC = (window.AudioContext || window.webkitAudioContext);
            if (!AC)
                return undefined;
            if (!this.gainAudioContext)
                this.gainAudioContext = new AC();
            const ctx = this.gainAudioContext;
            const source = ctx.createMediaElementSource(media);
            const gain = ctx.createGain();
            // Brick-wall limiter after the gain — keeps amplified peaks below 0 dB so quadratic
            // boosts raise perceived loudness instead of just clipping to the same ceiling.
            const limiter = ctx.createDynamicsCompressor();
            limiter.threshold.value = -1;
            limiter.knee.value = 0;
            limiter.ratio.value = 20;
            limiter.attack.value = 0;
            limiter.release.value = 0.05;
            source.connect(gain);
            gain.connect(limiter);
            limiter.connect(ctx.destination);
            entry = { source, gain, limiter };
            this.mediaGainMap.set(media, entry);
            if (ctx.state === 'suspended')
                ctx.resume().catch(() => { });
            return entry;
        }
        catch (e) {
            return undefined;
        }
    }
    /**
     * Volume to feed playback for a given media type: voice/round add their boost on top of
     * the shared master, everything else uses the shared master alone.
     */
    getVolumeForType(mediaType) {
        return mediaType === 'voice' ? clamp(this._volume + this._boost, 0, 2) : this._volume;
    }
    applyVolumeToMedia(media, volume, muted, mediaType) {
        var _a;
        if (mediaType === 'voice') {
            const entry = this.getOrCreateMediaGain(media);
            if (entry) {
                if (((_a = this.gainAudioContext) === null || _a === void 0 ? void 0 : _a.state) === 'suspended')
                    this.gainAudioContext.resume().catch(() => { });
                // Below 100% linear (natural volume control), above 100% quadratic so the slider
                // delivers perceptual loudness, not just a 2× peak multiplier (e.g. 200% → 4× ≈ +12 dB).
                const amp = volume <= 1 ? volume : volume * volume;
                const target = muted ? 0 : amp;
                try {
                    entry.gain.gain.setTargetAtTime(target, this.gainAudioContext.currentTime, 0.01);
                }
                catch (e) {
                    entry.gain.gain.value = target;
                }
                media.volume = 1;
                media.muted = muted;
                return;
            }
        }
        media.volume = Math.min(volume, 1);
        media.muted = muted;
    }
    getPlaybackParams() {
        const { volume, boost, muted, playbackRate, playbackRates, loop, round } = this;
        return {
            volume,
            boost,
            muted,
            playbackRate,
            playbackRates,
            loop,
            round
        };
    }
    setPlaybackParams(params) {
        var _a, _b, _c;
        this.playbackRates = params.playbackRates;
        this._volume = clamp((_a = params.volume) !== null && _a !== void 0 ? _a : 1, 0, 1);
        // Older states (and the buggy >100% writes this fixes) stored the voice boost inside
        // `volume`, so when `boost` is absent recover it from the part of `volume` above 100%.
        // `volume` itself stays clamped to the [0, 1] media range.
        this._boost = clamp((_b = params.boost) !== null && _b !== void 0 ? _b : Math.max(((_c = params.volume) !== null && _c !== void 0 ? _c : 1) - 1, 0), 0, 1);
        this._muted = params.muted;
        this._playbackRate = params.playbackRate;
        this._loop = params.loop;
        this._round = params.round;
    }
    addMedia(args) {
        const { message, autoload, clean, doc: docOverride, slot, middleware } = args;
        const { peerId, mid } = message;
        const storageKey = mid + (slot !== null && slot !== void 0 ? slot : 0);
        const isScheduled = !!message.pFlags.is_scheduled;
        const s = isScheduled ? this.scheduled : this.media;
        let storage = s.get(message.peerId);
        if (!storage) {
            s.set(message.peerId, storage = new Map());
        }
        let media = storage.get(storageKey);
        if (media) {
            this.bindMediaMiddleware(media, middleware);
            return media;
        }
        const doc = docOverride !== null && docOverride !== void 0 ? docOverride : getMediaFromMessage(message, true);
        storage.set(storageKey, media = document.createElement(doc.type === 'round' || doc.type === 'video' ? 'video' : 'audio'));
        // const source = document.createElement('source');
        // source.type = doc.type === 'voice' && !opusDecodeController.isPlaySupported() ? 'audio/wav' : doc.mime_type;
        if (doc.type === 'round') {
            media.setAttribute('playsinline', 'true');
            // media.muted = true;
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
        // media.autoplay = true;
        media.volume = 1;
        // media.append(source);
        this.container.append(media);
        media.addEventListener('play', this.onPlay);
        media.addEventListener('pause', this.onPause);
        media.addEventListener('ended', this.onEnded);
        if (doc.type !== 'audio' && (message === null || message === void 0 ? void 0 : message.pFlags.media_unread) && message.fromId !== rootScope.myId) {
            media.addEventListener('timeupdate', () => {
                this.managers.appMessagesManager.readMessages(peerId, [mid]);
            }, { once: true });
        }
        /* const onError = (e: Event) => {
          //console.log('appMediaPlaybackController: video onError', e);
    
          if(this.nextMid === mid) {
            this.loadSiblingsMedia(peerId, doc.type as MediaType, mid).then(() => {
              if(this.nextMid && storage[this.nextMid]) {
                storage[this.nextMid].play();
              }
            });
          }
        };
    
        media.addEventListener('error', onError); */
        const deferred = deferredPromise();
        if (autoload) {
            deferred.resolve();
        }
        else {
            const w = message.pFlags.is_scheduled ? this.waitingScheduledMediaForLoad : this.waitingMediaForLoad;
            let waitingStorage = w.get(peerId);
            if (!waitingStorage) {
                w.set(peerId, waitingStorage = new Map());
            }
            waitingStorage.set(storageKey, deferred);
        }
        deferred.then(() => {
            // media.autoplay = true;
            // console.log('will set media url:', media, doc, doc.type, doc.url);
            if (doc.supportsStreaming || (apiManagerProxy.getCacheContext(doc)).url) {
                this.onMediaDocumentLoad(media);
            }
            else {
                let set = this.waitingDocumentsForLoad[doc.id];
                if (!set) {
                    set = this.waitingDocumentsForLoad[doc.id] = new Set();
                }
                set.add(media);
                appDownloadManager.downloadMediaURL({ media: doc });
            }
        } /* , onError */);
        return media;
    }
    getMedia(peerId, mid, isScheduled) {
        const s = (isScheduled ? this.scheduled : this.media).get(peerId);
        return s === null || s === void 0 ? void 0 : s.get(mid);
    }
    bindMediaMiddleware(media, middleware) {
        var _a;
        if (!middleware) {
            return;
        }
        const details = this.mediaDetails.get(media);
        const consumers = (_a = details.consumers) !== null && _a !== void 0 ? _a : (details.consumers = new Set());
        if (consumers.has(middleware)) {
            return;
        }
        consumers.add(middleware);
        details.clean = false;
        middleware.onClean(() => {
            if (this.mediaDetails.get(media) !== details) {
                return;
            }
            consumers.delete(middleware);
            if (consumers.size) {
                return;
            }
            if (media === this.playingMedia) {
                details.clean = true;
            }
            else {
                this.removeMedia(media);
            }
        });
    }
    removeMedia(media) {
        var _a, _b;
        const details = this.mediaDetails.get(media);
        if (!details) {
            return;
        }
        clearMediaElementSource(media);
        (_a = details.unpin) === null || _a === void 0 ? void 0 : _a.call(details);
        details.unpin = undefined;
        const storage = (details.isScheduled ? this.scheduled : this.media).get(details.peerId);
        storage === null || storage === void 0 ? void 0 : storage.delete(details.storageKey);
        if (!(storage === null || storage === void 0 ? void 0 : storage.size)) {
            (details.isScheduled ? this.scheduled : this.media).delete(details.peerId);
        }
        (_b = this.waitingDocumentsForLoad[details.docId]) === null || _b === void 0 ? void 0 : _b.delete(media);
        const waiting = (details.isScheduled ?
            this.waitingScheduledMediaForLoad :
            this.waitingMediaForLoad).get(details.peerId);
        waiting === null || waiting === void 0 ? void 0 : waiting.delete(details.storageKey);
        if (!(waiting === null || waiting === void 0 ? void 0 : waiting.size)) {
            (details.isScheduled ?
                this.waitingScheduledMediaForLoad :
                this.waitingMediaForLoad).delete(details.peerId);
        }
        media.remove();
        this.mediaDetails.delete(media);
    }
    // safari подгрузит последний чанк и песня включится,
    // при этом этот чанк нельзя руками отдать из SW, потому что браузер тогда теряется
    handleSafariStreamable(media) {
        media.addEventListener('play', () => {
            /* if(media.readyState === 4) { // https://developer.mozilla.org/ru/docs/Web/API/XMLHttpRequest/readyState
              return;
            } */
            // media.volume = 0;
            const currentTime = media.currentTime;
            // this.setSafariBuffering(media, true);
            media.addEventListener('progress', () => {
                setCurrentTime(media, media.duration - 1);
                media.addEventListener('progress', () => {
                    setCurrentTime(media, currentTime);
                    // media.volume = 1;
                    // this.setSafariBuffering(media, false);
                    if (!media.paused) {
                        media.play() /* .catch(() => {}) */;
                    }
                }, { once: true });
            }, { once: true });
        } /* , {once: true} */);
    }
    resolveWaitingForLoadMedia(peerId, mid, isScheduled, slot) {
        const w = isScheduled ? this.waitingScheduledMediaForLoad : this.waitingMediaForLoad;
        const storage = w.get(peerId);
        if (!storage) {
            return;
        }
        const storageKey = mid + (slot !== null && slot !== void 0 ? slot : 0);
        const promise = storage.get(storageKey);
        if (promise) {
            promise.resolve();
            storage.delete(storageKey);
            if (!storage.size) {
                w.delete(peerId);
            }
        }
    }
    /**
     * Only for audio
     */
    isSafariBuffering(media) {
        // @ts-ignore
        return !!media.safariBuffering;
    }
    setSafariBuffering(media, value) {
        // @ts-ignore
        media.safariBuffering = value;
    }
    setNewMediadata(message_1) {
        return __awaiter(this, arguments, void 0, function* (message, playingMedia = this.playingMedia) {
            var _a, _b;
            if (getAppWindow().document.pictureInPictureElement) {
                return;
            }
            yield onMediaLoad(playingMedia, undefined, false); // have to wait for load, otherwise on macOS won't set
            const doc = getMediaFromMessage(message, true);
            if (!doc)
                return; // live
            const artwork = [];
            const isVoice = doc.type === 'voice' || doc.type === 'round';
            let title = '', artist = '';
            if ((_a = doc.thumbs) === null || _a === void 0 ? void 0 : _a.length) {
                const size = doc.thumbs[doc.thumbs.length - 1];
                if (!size.bytes) {
                    const cacheContext = apiManagerProxy.getCacheContext(doc, size.type);
                    if (cacheContext.url) {
                        artwork.push({
                            src: cacheContext.url,
                            sizes: `${size.w}x${size.h}`,
                            type: 'image/jpeg'
                        });
                    }
                    else {
                        const download = appDownloadManager.downloadMediaURL({ media: doc, thumb: size });
                        download.then(() => {
                            if (this.playingMedia !== playingMedia || !cacheContext.url) {
                                return;
                            }
                            this.setNewMediadata(message);
                        });
                    }
                }
            }
            else if (isVoice) {
                const peerId = message.fromId || message.peerId;
                const peerPhoto = yield this.managers.appPeersManager.getPeerPhoto(peerId);
                if (peerPhoto) {
                    // const result = this.managers.appAvatarsManager.loadAvatar(peerId, peerPhoto, 'photo_small');
                    // if(result.cached) {
                    //   const url = await result.loadPromise;
                    //   artwork.push({
                    //     src: url,
                    //     sizes: '160x160',
                    //     type: 'image/jpeg'
                    //   });
                    // } else {
                    //   result.loadPromise.then((url) => {
                    //     if(this.playingMedia !== playingMedia || !url) {
                    //       return;
                    //     }
                    //     this.setNewMediadata(message);
                    //   });
                    // }
                }
                title = yield getPeerTitle({ peerId, plainText: true, onlyFirstName: false });
                artist = I18n.format(doc.type === 'voice' ? 'AttachAudio' : 'AttachRound', true);
            }
            if (!isVoice) {
                const attribute = doc.attributes.find((attribute) => attribute._ === 'documentAttributeAudio');
                title = (_b = attribute === null || attribute === void 0 ? void 0 : attribute.title) !== null && _b !== void 0 ? _b : doc.file_name;
                artist = attribute === null || attribute === void 0 ? void 0 : attribute.performer;
            }
            if (!artwork.length) {
                if (IS_APPLE) {
                    if (IS_TOUCH_SUPPORTED) {
                        artwork.push({
                            src: `assets/img/apple-touch-icon-precomposed.png`,
                            sizes: '180x180',
                            type: 'image/png'
                        });
                    }
                    else {
                        artwork.push({
                            src: `assets/img/apple-touch-icon.png`,
                            sizes: '180x180',
                            type: 'image/png'
                        });
                    }
                }
                else {
                    [72, 96, 144, 192, 256, 384, 512].forEach((size) => {
                        const sizes = `${size}x${size}`;
                        artwork.push({
                            src: `assets/img/android-chrome-${sizes}.png`,
                            sizes,
                            type: 'image/png'
                        });
                    });
                }
            }
            const metadata = new MediaMetadata({
                title,
                artist,
                artwork
            });
            this.setMediaMetadata(metadata);
        });
    }
    setCurrentMediadata() {
        const { playingMedia } = this;
        if (!playingMedia)
            return;
        const message = this.getMessageByMedia(playingMedia);
        this.setNewMediadata(message, playingMedia);
    }
    getMessageByMedia(media) {
        const details = this.mediaDetails.get(media);
        return details === null || details === void 0 ? void 0 : details.message;
        // const {peerId, mid} = details;
        // const message = details.isScheduled ?
        //   this.managers.appMessagesManager.getScheduledMessageByPeer(peerId, mid) :
        //   this.managers.appMessagesManager.getMessageByPeer(peerId, mid);
        // return message;
    }
    getPlayingDetails() {
        const { playingMedia } = this;
        if (!playingMedia) {
            return;
        }
        const message = this.getMessageByMedia(playingMedia);
        if (!message) {
            return;
        }
        const details = this.mediaDetails.get(playingMedia);
        return {
            doc: (details === null || details === void 0 ? void 0 : details.doc) || getMediaFromMessage(message, true),
            message,
            media: playingMedia,
            isSavedMusic: Boolean(message.pFlags.fakeForSavedMusic),
            /**
             * True when the media was added with a non-zero `slot` (e.g. poll
             * description / explanation audio). Such media is played in isolation:
             * its list loader is empty, so next/previous navigation and looping
             * are not meaningful.
             */
            isSlotted: !!details && details.storageKey !== details.mid,
            playbackParams: this.getPlaybackParams()
        };
    }
    pauseMediaInOtherTabs() {
        this.skipMediaPlayEvent = true;
        rootScope.dispatchEvent('media_play');
    }
    // public get pip() {
    //   return document.pictureInPictureElement as HTMLVideoElement;
    // }
    toggle(play, media = this.playingMedia) {
        if (!media) {
            return false;
        }
        if (play === undefined) {
            play = media.paused;
        }
        if (media.paused !== play) {
            return false;
        }
        if (play) {
            media.play();
        }
        else {
            media.pause();
        }
        return true;
    }
    getPlayingMedia() {
        return this.playingMedia;
    }
    /**
     * Slider value for the global-only selector (pinned audio plate) bound to whatever is
     * playing: voice shows `volume + boost` (its 0–200% range), everything else the shared
     * master `volume`.
     */
    getGlobalSliderVolume() {
        return this.getVolumeForType(this.playingMediaType);
    }
    /**
     * Apply a global-only selector value. For voice the 0–100% part sets the shared master
     * (common with video/music) and the 100–200% part sets the voice-only boost, so the
     * boost stays out of `volume`. For everything else it just sets the shared master.
     */
    setGlobalSliderVolume(value) {
        if (this.playingMediaType === 'voice') {
            this.boost = Math.max(value - 1, 0);
            this.volume = Math.min(value, 1);
        }
        else {
            this.volume = value;
        }
    }
    bindBrowserCallback(cb) {
        const handler = (details) => {
            cb(this.pip, details);
        };
        return handler;
    }
    seekToStart(media) {
        if ((media === null || media === void 0 ? void 0 : media.currentTime) > 5) {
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
        if (deepEqual(this.searchContext, context)) {
            return false;
        }
        this.searchContext = copy(context); // {_: type === 'audio' ? 'inputMessagesFilterMusic' : 'inputMessagesFilterRoundVoice'}
        return true;
    }
    getSearchContext() {
        return this.searchContext;
    }
    setTargets(current, prev, next, loaderFactory = AppMediaPlaybackController.defaultLoaderFactory) {
        let listLoader = this.listLoader;
        if (!listLoader || this.listLoaderFactory !== loaderFactory) {
            listLoader === null || listLoader === void 0 ? void 0 : listLoader.cleanup();
            listLoader = this.listLoader = loaderFactory({
                loadCount: 10,
                loadWhenLeft: 5,
                processItem: (message) => {
                    this.addMedia({ message, autoload: false });
                    return { peerId: message.peerId, mid: message.mid };
                },
                onJump: (item, older) => {
                    this.playItem(item);
                },
                onEmptied: () => {
                    this.dispatchEvent('stop');
                    this.stop();
                }
            });
            this.listLoaderFactory = loaderFactory;
        }
        else {
            listLoader.reset();
        }
        if (listLoader instanceof SearchListLoader) {
            const reverse = this.searchContext.folderId !== undefined ? false : true;
            listLoader.setSearchContext(this.searchContext);
            if (prev) {
                listLoader.setTargets(prev, next, reverse);
            }
            else {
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
        if (doc === null || doc === void 0 ? void 0 : doc.type) {
            if (doc.type === 'voice' || doc.type === 'round') {
                mediaType = 'voice';
            }
            else if (doc.type === 'video') {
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
        if (!standalone) {
            this.applyVolumeToMedia(this.playingMedia, this.getVolumeForType(mediaType), this.muted, mediaType);
            this.playingMedia.playbackRate = this.playbackRate;
            if (mediaType === 'audio') {
                this.playingMedia.loop = this.loop;
            }
        }
        if ('mediaSession' in navigator) {
            this.setNewMediadata(message);
        }
    }
    setSingleMedia({ media, message, standalone } = {}) {
        const playingMedia = this.playingMedia;
        const wasPlaying = this.pause();
        let onPlay;
        if (media) {
            onPlay = () => {
                const pip = this.pip;
                if (pip) {
                    pip.pause();
                }
                this.pauseMediaInOtherTabs();
            };
            if (!media.paused) {
                onPlay();
            }
            media.addEventListener('play', onPlay);
        }
        else { // maybe it's voice recording
            this.pauseMediaInOtherTabs();
        }
        this.willBePlayed(undefined);
        if (media)
            this.setMedia(media, message, standalone);
        else
            this.playingMedia = undefined;
        this.toggleSwitchers(false);
        this.dispatchEvent('singleMedia', media);
        return (playPaused = wasPlaying) => {
            this.toggleSwitchers(true);
            if (playingMedia) {
                if (this.mediaDetails.get(playingMedia)) {
                    this.setMedia(playingMedia, this.getMessageByMedia(playingMedia));
                }
                else {
                    this.next() || this.previous();
                }
            }
            // If it's still not cleaned
            if (this.playingMedia === media) {
                this.playingMedia = undefined;
                this.playingMediaType = undefined;
            }
            if (media) {
                media.removeEventListener('play', onPlay);
            }
            // I don't remember what it was for
            // if(media && this.playingMedia === media) {
            //   this.stop();
            // }
            if (playPaused) {
                this.play();
            }
        };
    }
    toggleSwitchers(enabled) {
        this.lockedSwitchers = !enabled;
    }
    setPictureInPicture(video) {
        this.pip = video;
        // let wasPlaying = this.pause();
        const listenerSetter = new ListenerSetter();
        listenerSetter.add(video)('leavepictureinpicture', () => {
            if (this.pip !== video) {
                return;
            }
            this.pip = undefined;
            // if(wasPlaying) {
            //   this.play();
            // }
            listenerSetter.removeAll();
        }, { once: true });
        listenerSetter.add(video)('play', (e) => {
            if (this.playingMedia !== video) {
                this.pause();
            }
            this.pauseMediaInOtherTabs();
            // if(this.pause()) {
            //   listenerSetter.add(video)('pause', () => {
            //     this.play();
            //   }, {once: true});
            // }
        });
    }
}
AppMediaPlaybackController.defaultLoaderFactory = (options) => new SearchListLoader(options);
const appMediaPlaybackController = new AppMediaPlaybackController();
MOUNT_CLASS_TO.appMediaPlaybackController = appMediaPlaybackController;
export default appMediaPlaybackController;
