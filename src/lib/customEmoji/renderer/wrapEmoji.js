import animationIntersector from '@components/animationIntersector';
import wrapSticker from '@components/wrappers/sticker';
import liteMode from '@helpers/liteMode';
import apiManagerProxy from '@lib/apiManagerProxy';
import LottiePlayer, {getLottiePixelRatio} from '@lib/lottie/lottiePlayer';
import rootScope from '@lib/rootScope';
import assumeType from '@helpers/assumeType';
import {IS_WEBM_SUPPORTED} from '@environment/videoSupport';
import {PAID_REACTION_EMOJI_DOCID} from '@lib/customEmoji/constants';
import lottieLoader from '@lib/lottie/lottieLoader';
import StickerType from '@config/stickerType';
import {
  CUSTOM_EMOJI_INSTANT_PLAY,
  globalLazyLoadQueue,
  hasRasterThumbPlaceholder,
  setRenderInterval,
  syncSyncedPlayerPlayback,
  syncedPlayers,
  syncedPlayersFrames
} from '@lib/customEmoji/renderer/state';
import {
  fadeInMediaAndCleanupThumbs,
  preHideMediaWithThumbOverlay
} from '@lib/customEmoji/renderer/domFade';

export const wrapEmojiMethods = {
  async wrapPaidReactionEmoji(element) {
    const size = this.size;
    const player = await lottieLoader.loadAnimationAsAsset({
      container: element,
      width: size.width,
      height: size.height,
      loop: true,
      autoplay: false,
      sync: true
    }, 'StarReaction');
    return {
      width: size.width,
      height: size.height,
      downloaded: true,
      load: () => Promise.resolve(player),
      render: undefined
    };
  },

  wrap({doc, isPaidReactionEmoji, addCustomEmojis, usingOwnQueue, lazyLoadQueue, onlyThumb, withThumb, loadPromises}) {
    const renderer = this;
    const size = this.size;
    const managers = rootScope.managers;
    const middleware = this.middlewareHelper.get();
    const docId = doc.id;
    const newElements = addCustomEmojis.get(docId);
    const customEmojis = renderer.customEmojis.get(docId);
    const newElementsArray = Array.from(newElements);
    const stickerType = doc.sticker ?? (this.renderNonSticker ? StickerType.Static : undefined);
    const isLottie = stickerType === StickerType.Lottie;
    const isStatic = newElementsArray[0].static || (doc.mime_type === 'video/webm' && !IS_WEBM_SUPPORTED);
    const willHaveSyncedPlayer = (isLottie || (stickerType === StickerType.WebM && this.isSelectable)) && !onlyThumb && !isStatic;
    const attribute = doc.attributes.find((attribute) => attribute._ === 'documentAttributeCustomEmoji');
    if(attribute && attribute.pFlags.text_color) {
      renderer.textColored.add(customEmojis);
    }
    // If the doc is already cached locally with a URL, the media will appear
    // (almost) instantly — playing a fade-in over already-visible content reads
    // as a blink, so we skip it in that case.
    const cacheContext = apiManagerProxy.getCacheContext(doc);
    const isAlreadyAvailable = !!(cacheContext.downloaded && cacheContext.url);
    const loadStickerMiddleware = willHaveSyncedPlayer ? middleware.create().get(() => {
      return !!syncedPlayer.middlewares.size;
    }) : undefined;
    // When we'll do our own JS fade on a DOM path, tell wrapSticker to leave the
    // thumb in the DOM so we can keep it visible underneath the media as it fades
    // in (avoiding a perceptual "gap" between the thumb disappearing and the
    // fade-in reaching a visible opacity).
    const willDomFade = !willHaveSyncedPlayer &&
      !this.isSelectable &&
      (stickerType === StickerType.Static || onlyThumb || isStatic || !isAlreadyAvailable) &&
      liteMode.isAvailable('emoji_appear');
    const _loadPromises = [];
    const promise = isPaidReactionEmoji ? this.wrapPaidReactionEmoji(newElementsArray[0]) : wrapSticker({
      div: newElementsArray,
      doc,
      width: size.width,
      height: size.height,
      loop: true,
      play: willHaveSyncedPlayer ? false : CUSTOM_EMOJI_INSTANT_PLAY,
      managers,
      isCustomEmoji: true,
      group: 'none',
      loadPromises: _loadPromises,
      middleware,
      exportLoad: usingOwnQueue || lazyLoadQueue === false ? 2 : 1, // 2 - export load always, 1 - do not export load if cached static
      needFadeIn: false,
      loadStickerMiddleware,
      static: isStatic,
      onlyThumb,
      withThumb: withThumb ?? (renderer.clearedElements.has(customEmojis) ? false : undefined),
      syncedVideo: this.isSelectable,
      textColor: renderer.textColor,
      keepThumb: willDomFade,
      compositorDelivery: this.offscreen || undefined
    });
    if(loadPromises) {
      promise.then(() => loadPromises.push(..._loadPromises));
    }
    const addition = {
      elements: newElements
    };
    const readyPromise = newElementsArray[0].readyPromise;
    if(readyPromise) {
      promise.then(({render}) => {
        if(!render) {
          readyPromise.resolve();
          return;
        }
        render.then(() => readyPromise.resolve(), readyPromise.reject.bind(readyPromise));
      });
    }
    if(stickerType === StickerType.Static || onlyThumb || isStatic) {
      addition.onRender = () => {
        if(willDomFade) {
          newElementsArray.forEach(preHideMediaWithThumbOverlay);
        }
        return Promise.all(_loadPromises).then(() => {
          if(!middleware()) {
            return;
          }
          if(this.isSelectable) {
            newElementsArray.forEach((element) => {
              const {placeholder} = element;
              placeholder.src = element.firstElementChild.src;
            });
          } else {
            newElementsArray.forEach(fadeInMediaAndCleanupThumbs);
          }
        });
      };
      return promise.then((res) => Object.assign({}, res, addition));
    }
    addition.onRender = (_p) => {
      if(willDomFade) {
        newElementsArray.forEach(preHideMediaWithThumbOverlay);
      }
      return Promise.all(_loadPromises).then(() => {
        if(!middleware() || !doc.animated) {
          return;
        }
        const players = Array.isArray(_p) ? _p : [_p];
        const player = Array.isArray(players) ? players[0] : players;
        assumeType(player);
        newElementsArray.forEach((element, idx) => {
          const player = players[idx] || players[0];
          element.player = player;
          if(syncedPlayer) {
            element.syncedPlayer = syncedPlayer;
            if(!element.paused && element.isConnected) {
              syncedPlayer.pausedElements.delete(element);
              syncedPlayer.playingElements.add(element);
            } else {
              syncedPlayer.playingElements.delete(element);
              syncedPlayer.pausedElements.add(element);
            }
          }
          if(element.isConnected || middleware()) {
            animationIntersector.addAnimation({
              animation: element,
              group: element.renderer.animationGroup,
              observeElement: element.placeholder ?? element,
              controlled: true,
              type: 'emoji'
            });
          }
        });
        if(player instanceof LottiePlayer || (player instanceof HTMLVideoElement && this.isSelectable)) {
          syncedPlayer.player = player;
          renderer.playersSynced.set(customEmojis, player);
          syncSyncedPlayerPlayback(syncedPlayer);
        }
        if(player instanceof LottiePlayer) {
          player.group = renderer.animationGroup;
          if(renderer.offscreen && player.offscreen === 'emoji') {
            // force an offsets resend on the next tick: a re-attach for an already-known docId
            // (reactions re-render, instantView shared renderer) re-arms the compositor group,
            // and stale identical triples in lastSentOffsets would otherwise suppress the send
            renderer.lastSentOffsets.delete(docId);
            renderer.markOffsetsDirty?.();
            renderer.sendCompositor('attachGroup', {
              groupId: docId,
              playerReqId: player.reqId,
              textColored: renderer.textColored.has(customEmojis),
              skipFade: hasRasterThumbPlaceholder(customEmojis) // same DOM read the legacy fade does
            });
          } else {
            if(renderer.offscreen) {
              // defensive only - reachable just after the offscreen loadFromData legacy retry belt;
              // the group degrades to its visible placeholder (no crash, no blank canvas)
              console.warn('offscreen renderer received a legacy player', player, renderer);
            }
            player.overrideRender ??= (frame) => {
              syncedPlayersFrames.set(player, frame);
            };
          }
        }
        if(willHaveSyncedPlayer) {
          if(!renderer.offscreen) { // offscreen renderers got their dpr at create()
            renderer.canvas.dpr = getLottiePixelRatio(this.size.width, this.size.height);
          }
          setRenderInterval();
        } else if(!isAlreadyAvailable) {
          // DOM-rendered path (e.g. non-selectable WebM video) — fade-in via JS opacity
          newElementsArray.forEach(fadeInMediaAndCleanupThumbs);
        }
      });
    };
    let syncedPlayer;
    // the delivery mode is part of the key: a legacy (isSelectable) renderer and an offscreen one
    // must NOT share a SyncedPlayer - the loader segregates them into two LottiePlayers, and a
    // shared entry would cross-couple the pause refcounts and leak whichever player onRender
    // assigned first (sync players have no other removal path)
    const key = [docId, size.width, size.height, +!!this.offscreen].join('-');
    if(willHaveSyncedPlayer) {
      syncedPlayer = syncedPlayers.get(key);
      if(!syncedPlayer) {
        syncedPlayer = {
          player: undefined,
          middlewares: new Set(),
          pausedElements: new Set(),
          playingElements: new Set(),
          key
        };
        syncedPlayers.set(key, syncedPlayer);
      }
      for(const element of newElements) {
        const middleware = element.middlewareHelper.get();
        syncedPlayer.middlewares.add(middleware);
        middleware.onClean(this.onElementCleanup.bind(this, element, syncedPlayer, middleware));
      }
    }
    return promise.then((res) => Object.assign({}, res, addition));
  },

  add({addCustomEmojis, lazyLoadQueue, onlyThumb, withThumb}) {
    const renderer = this;
    const middleware = this.middlewareHelper.get();
    addCustomEmojis.forEach((addElements, docId) => {
      let elements = this.customEmojis.get(docId);
      if(!elements) {
        this.customEmojis.set(docId, elements = new Set());
      } else {
        this.clearedElements.delete(elements);
      }
      for(const el of addElements) {
        if(elements.has(el)) {
          addElements.delete(el);
        } else {
          el.clean = false;
          el.renderer = renderer;
          el.elements = elements;
          el.middlewareHelper = middleware.create();
          elements.add(el);
          if(el.lastChildWas && !el.lastChildWas.parentNode) {
            el.append(el.lastChildWas);
          }
        }
      }
      if(!addElements.size) {
        addCustomEmojis.delete(docId);
      }
    });
    if(!addCustomEmojis.size) {
      return;
    }
    this.markOffsetsDirty?.();
    const usingOwnQueue = !!(!lazyLoadQueue && lazyLoadQueue !== false && globalLazyLoadQueue);
    const docIds = Array.from(addCustomEmojis.keys());
    const managers = rootScope.managers;
    const loadPromise = managers.appEmojiManager.getCachedCustomEmojiDocuments(docIds).then((docs) => {
      if(!middleware()) {
        return;
      }
      const wrapOptions = {
        addCustomEmojis,
        usingOwnQueue,
        lazyLoadQueue,
        onlyThumb,
        withThumb
      };
      const loadPromises = [];
      const missing = [];
      const cachedPromises = docs.map((doc, idx) => {
        if(!doc) {
          const docId = docIds[idx];
          if(docId === PAID_REACTION_EMOJI_DOCID) {
            return this.wrap(Object.assign({}, wrapOptions, {
              doc: {
                _: 'document',
                id: docId,
                attributes: []
              },
              isPaidReactionEmoji: true,
              loadPromises
            }));
          }
          missing.push(docId);
          return;
        }
        return this.wrap(Object.assign({}, wrapOptions, {doc, loadPromises}));
      }).filter(Boolean);
      const uncachedPromisesPromise = !missing.length ?
        Promise.resolve([]) :
        managers.appEmojiManager.getCustomEmojiDocuments(missing).then((docs) => {
          if(!middleware()) {
            return [];
          }
          return docs.filter(Boolean).map((doc) => this.wrap(Object.assign({}, wrapOptions, {doc})));
        });
      const loadFromPromises = async(_promises) => {
        const arr = await Promise.all(_promises);
        const promises = arr.map(({load, onRender, elements}) => {
          if(!load) {
            return;
          }
          const l = () => load().then(onRender);
          if(!usingOwnQueue) {
            return l();
          }
          elements.forEach((element) => {
            globalLazyLoadQueue.push({
              div: element,
              load: () => {
                elements.forEach((element) => {
                  globalLazyLoadQueue.delete({div: element});
                });
                return l();
              }
            });
          });
        });
        return Promise.all(promises.filter(Boolean));
      };
      const load = () => {
        if(!middleware()) {
          return;
        }
        const cached = loadFromPromises(cachedPromises);
        const uncached = uncachedPromisesPromise.then((promises) => loadFromPromises(promises));
        return Promise.all([cached, uncached]);
      };
      if(lazyLoadQueue) {
        lazyLoadQueue.push({
          div: renderer.canvas,
          load
        });
      } else {
        load();
      }
      return Promise.all(cachedPromises).then(() => Promise.all(loadPromises)).then(() => {});
    });
    return loadPromise;
  }
};
