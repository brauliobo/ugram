import callbackify from '@helpers/callbackify';
import formatNumber from '@helpers/number/formatNumber';
import getImageFromStrippedThumb from '@helpers/getImageFromStrippedThumb';
import SetTransition from '@components/singleTransition';
import StackedAvatars from '@components/stackedAvatars';
import wrapSticker from '@components/wrappers/sticker';
import wrapStickerAnimation, {emojiAnimationContainer} from '@components/wrappers/stickerAnimation';
import LottiePlayer from '@lib/lottie/lottiePlayer';
import {fastRaf} from '@helpers/schedulers';
import throttleWithRaf from '@helpers/schedulers/throttleWithRaf';
import isInDOM from '@helpers/dom/isInDOM';
import windowSize from '@helpers/windowSize';
import clamp from '@helpers/number/clamp';
import liteMode from '@helpers/liteMode';
import appImManager from '@lib/appImManager';
import CustomEmojiElement from '@lib/customEmoji/element';
import deferredPromise from '@helpers/cancellablePromise';
import {ignoreMiddlewareError} from '@helpers/middleware';
import noop from '@helpers/noop';
import lottieLoader from '@lib/lottie/lottieLoader';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import {savedReactionTags} from '@components/chat/reactions';
import {StarsStar} from '@components/popups/stars';
import {Sparkles} from '@components/sparkles';
import {AnimatedCounter} from '@components/animatedCounter';
import getUnsafeRandomInt from '@helpers/number/getUnsafeRandomInt';
import {IS_MOBILE} from '@environment/userAgent';
import {
  CLASS_NAME,
  GENERIC_EFFECT_SIZE,
  GENERIC_EFFECT_STICKER_SIZE,
  REACTIONS_DISPLAY_COUNTER_AT,
  REACTIONS_SIZE,
  REACTION_ACTIVATE_DURATION,
  REACTION_FLY_DURATION,
  REACTION_GENERIC_DEFAULT_FPS,
  REACTION_MINI_COPIES_COUNT,
  REACTION_MINI_COPIES_DURATION_MAX,
  REACTION_MINI_COPIES_DURATION_MIN,
  REACTION_MINI_COPIES_SCALE_IN_DURATION,
  REACTION_MINI_COPIES_SCALE_OUT_DURATION,
  ReactionLayoutType,
  TAG_NAME,
  computeFlyParabola,
  isDocCached
} from '@components/chat/reaction/shared';
import {
  getGenericEffect,
  loadReactionGeneric,
  takePreparedGenericEffect,
  warmUpDownload,
  warmUpGenericEffectAssets,
  warmUpReactionEffect
} from '@components/chat/reaction/genericEffects';
import {
  mediaToCanvas,
  peekStashedFlightSource,
  stashFlightSource
} from '@components/chat/reaction/flightSource';
import backend from '@backend';
import {BackendErrorKind, PhotoSizeKind} from '@backend/model';

export {
  ReactionLayoutType,
  REACTIONS_SIZE,
  REACTIONS_DISPLAY_COUNTER_AT,
  REACTION_FLY_DURATION,
  REACTION_ACTIVATE_DURATION,
  REACTION_MINI_COPIES_COUNT,
  REACTION_MINI_COPIES_DURATION_MIN,
  REACTION_MINI_COPIES_DURATION_MAX,
  REACTION_MINI_COPIES_SCALE_IN_DURATION,
  REACTION_MINI_COPIES_SCALE_OUT_DURATION,
  REACTION_GENERIC_DEFAULT_FPS,
  computeFlyParabola,
  warmUpReactionEffect,
  stashFlightSource,
  warmUpGenericEffectAssets
};

export function scheduleReactionEffectsWarmUp() {
  setTimeout(() => warmUpGenericEffectAssets(), 5e3);
}

export default class ReactionElement extends HTMLElement {
  constructor() {
    super();
    this.classList.add(CLASS_NAME);
    
  }

  get reactionCount() {
    return this._reactionCount;
  }

  set reactionCount(reactionCount) {
    this._reactionCount = reactionCount;
  }

  get count() {
    return this.reactionCount.count;
  }

  init(type, middleware) {
    this.type = type;
    this.classList.add(CLASS_NAME + '-' + type);
    this.classList.toggle(CLASS_NAME + '-like-block', type === ReactionLayoutType.Block || type === ReactionLayoutType.Tag);
    this.middleware = middleware;
    if(type === ReactionLayoutType.Tag) {
      this.insertAdjacentHTML('beforeend', `
        <div class="reaction-tag-background"></div>
        <svg class="reaction-tag-svg" width="43" height="30" viewBox="0 0 43 30" xmlns="http://www.w3.org/2000/svg">
          <path class="reaction-tag-svg-path" d="M40.8317 12.0432L34.9967 4.08636C33.1129 1.51761 30.1181 0 26.9326 0H7C3.13401 0 0 3.13401 0 7V23C0 26.866 3.13401 30 7 30H26.9326C30.1181 30 33.1129 28.4824 34.9967 25.9136L40.8317 17.9568C42.1223 16.1969 42.1223 13.8031 40.8317 12.0432Z" />
        </svg>
        <div class="reaction-tag-dot"></div>
      `);
    }
  }

  setCanRenderAvatars(canRenderAvatars) {
    this.canRenderAvatars = canRenderAvatars;
  }

  render(doNotRenderSticker) {
    const hadStickerContainer = !!this.stickerContainer;
    if(!hadStickerContainer) {
      this.stickerContainer = document.createElement('div');
      this.stickerContainer.classList.add(CLASS_NAME + '-sticker');
      this.append(this.stickerContainer);
    }
    if(!doNotRenderSticker) {
      this.renderStickerPlaceholder();
    }
    if(this.stickerRendered) {
      return this.customEmojiElement;
    }
    const reactionCount = this.reactionCount;
    if(doNotRenderSticker) {
      return;
    }
    this.stickerRendered = true;
    const reaction = reactionCount.reaction;
    if(backend.model.reaction.isEmoji(reaction)) {
      const availableReaction = backend.reactions.peekReaction(reaction.emoticon);
      return callbackify(availableReaction, (availableReaction) => {
        const assets = backend.model.reaction.assets(availableReaction);
        if(!assets.centerIcon) {
          this.stickerContainer.classList.add('is-static');
        } else {
          this.stickerContainer.classList.add('is-regular');
        }
        if(backend.model.reaction.isInactive(availableReaction)) {
          this.classList.add('is-inactive');
        }
        const doc = assets.centerIcon ?? assets.staticIcon;
        this.renderDoc(doc, reaction.emoticon);
      });
    } else if(backend.model.reaction.isCustomEmoji(reaction)) {
      this.stickerContainer.classList.add('is-custom');
      if(!this.customEmojiElement) {
        this.customEmojiElement = CustomEmojiElement.create();
        const wrapPromise = this.wrapStickerPromise = this.customEmojiElement.readyPromise = deferredPromise();
        this.wrapStickerPromise.finally(() => {
          if(this.wrapStickerPromise === wrapPromise) {
            this.wrapStickerPromise = undefined;
          }
        }).catch(noop);
        this.stickerContainer.append(this.customEmojiElement);
        wrapPromise.then(() => this.maybeRemoveStickerPlaceholder(), noop);
      }
      this.customEmojiElement.docId = backend.model.media.customEmojiId(reaction);
      return this.customEmojiElement;
    } else if(backend.model.reaction.isPaid(reaction)) {
      this.classList.add('is-paid');
      if(!IS_MOBILE) {
        this.append(Sparkles({mode: 'button', isDiv: true}));
      }
      this.stickerContainer.append(StarsStar());
    }
  }

  setPaidReactionCounter(count) {
    if(!this.paidReactionCounter) {
      this.paidReactionCounter = new AnimatedCounter({
        reverse: false,
        prefix: '+',
        calculateWidth: true
      });
      this.paidReactionCounter.container.classList.add('reaction-paid-counter');
      this.append(this.paidReactionCounter.container);
      this.paidReactionCounter.setCount(count, true);
    } else {
      this.paidReactionCounter.setCount(count);
    }
  }

  destroyPaidReactionCounter() {
    if(this.paidReactionCounter) {
      const {container} = this.paidReactionCounter;
      this.paidReactionCounter = undefined;
      setTimeout(() => {
        container.remove();
      }, 300);
    }
  }

  renderDoc(doc, emoticon) {
    const size = REACTIONS_SIZE[this.type];
    const wrapPromise = this.wrapStickerPromise = wrapSticker({
      div: this.stickerContainer,
      doc,
      width: size,
      height: size,
      static: true,
      middleware: this.middleware,
      needFadeIn: false
    }).then(({render}) => render).catch((error) => {
      if(backend.model.error.kind(error) !== BackendErrorKind.OFFLINE) return ignoreMiddlewareError(error);
      if(this.middleware()) this.stickerContainer.textContent = emoticon;
    }).finally(() => {
      if(this.wrapStickerPromise === wrapPromise) {
        this.wrapStickerPromise = undefined;
      }
    });
  }

  renderStickerPlaceholder() {
    const reaction = this.reactionCount?.reaction;
    if(this.stickerPlaceholderCleanup || this.stickerPlaceholderPending || !this.stickerContainer || !reaction) {
      return;
    }
    if(this.hasRealStickerMedia()) {
      return;
    }
    const stash = peekStashedFlightSource(reaction);
    if(!stash) {
      return;
    }
    let placeholder;
    const mount = (source) => {
      if(!source || !this.middleware() || this.stickerPlaceholderCleanup || !this.stickerContainer || this.hasRealStickerMedia()) {
        return;
      }
      placeholder = document.createElement('canvas');
      placeholder.width = source.width;
      placeholder.height = source.height;
      placeholder.getContext('2d').drawImage(source, 0, 0);
      placeholder.classList.add(CLASS_NAME + '-sticker-placeholder');
      placeholder.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;';
      const prevPosition = this.stickerContainer.style.position;
      this.stickerContainer.style.position = 'relative';
      this.stickerContainer.append(placeholder);
      const observer = new MutationObserver(() => this.maybeRemoveStickerPlaceholder());
      observer.observe(this.stickerContainer, {childList: true, subtree: true});
      const cleanup = () => {
        observer.disconnect();
        placeholder.remove();
        this.stickerContainer.style.position = prevPosition;
        if(this.stickerPlaceholderCleanup === cleanup) {
          this.stickerPlaceholderCleanup = undefined;
        }
      };
      this.stickerPlaceholderCleanup = cleanup;
      this.middleware.onDestroy(cleanup);
      this.wrapStickerPromise?.finally(() => this.maybeRemoveStickerPlaceholder()).catch(noop);
    };
    mount(stash.snapshot);
    this.stickerPlaceholderPending = !placeholder;
    stash.firstFrame.then((firstFrame) => {
      this.stickerPlaceholderPending = false;
      if(placeholder?.isConnected && !this.hasRealStickerMedia()) {
        const context = placeholder.getContext('2d');
        context.clearRect(0, 0, placeholder.width, placeholder.height);
        context.drawImage(firstFrame, 0, 0, placeholder.width, placeholder.height);
      } else if(!placeholder) {
        mount(firstFrame);
      }
    }, () => {
      this.stickerPlaceholderPending = false;
    });
  }

  hasRealStickerMedia() {
    if(this.customEmojiElement) {
      return !this.wrapStickerPromise;
    }
    return !!Array.from(this.stickerContainer.querySelectorAll('img.media-sticker, video.media-sticker')).find((media) => !(media instanceof HTMLImageElement) || (media.complete && media.naturalWidth > 0));
  }

  maybeRemoveStickerPlaceholder() {
    if(!this.stickerPlaceholderCleanup || !this.hasRealStickerMedia()) {
      return;
    }
    this.stickerPlaceholderCleanup();
  }

  findTitle() {
    let title;
    if(this.type === ReactionLayoutType.Tag) {
      const tag = savedReactionTags.find((tag) => backend.model.reaction.equals(tag.reaction, this.reactionCount.reaction));
      title = tag?.title;
    }
    return title;
  }

  renderCounter(force, title = this.findTitle()) {
    const displayOn = REACTIONS_DISPLAY_COUNTER_AT[this.type];
    if(displayOn === undefined && !force && !title && !this.hasTitle) {
      return;
    }
    const reactionCount = this.reactionCount;
    // Empty paid (star) reaction button — show just the star, never a "0" count.
    if(backend.model.reaction.isPaid(reactionCount.reaction) && !reactionCount.count) {
      if(this.counter?.parentElement) {
        this.counter.remove();
        this.counter = undefined;
      }
      this.hasTitle = false;
      this.renderedTitle = undefined;
      this.renderedCount = undefined;
      return;
    }
    let setTitle = false;
    if(force || title || reactionCount.count >= displayOn || (this.type === ReactionLayoutType.Block && !this.canRenderAvatars)) {
      if(!this.counter) {
        this.counter = document.createElement(this.type === ReactionLayoutType.Inline ? 'i' : 'span');
        this.counter.classList.add(CLASS_NAME + '-counter');
      }
      const formatted = formatNumber(reactionCount.count);
      if(title) {
        const nextCount = force ? formatted : undefined;
        if(this.renderedTitle !== title || this.renderedCount !== nextCount) {
          const span = document.createElement('span');
          span.classList.add(CLASS_NAME + '-counter-title');
          span.append(typeof title === 'string' ? wrapEmojiText(title) : title);
          this.counter.replaceChildren(span);
          if(force) {
            this.counter.append(' ', formatted);
          }
          this.renderedTitle = title;
          this.renderedCount = nextCount;
        }
        setTitle = true;
      } else if(this.renderedTitle !== undefined || this.renderedCount !== formatted || this.counter.textContent !== formatted) {
        this.counter.textContent = formatted;
        this.renderedTitle = undefined;
        this.renderedCount = formatted;
      }
      if(!this.counter.parentElement) {
        this.append(this.counter);
      }
    } else if(this.counter?.parentElement) {
      this.counter.remove();
      this.counter = undefined;
      this.renderedTitle = undefined;
      this.renderedCount = undefined;
    }
    this.hasTitle = setTitle;
  }

  renderAvatars(recentReactions) {
    if(this.type !== ReactionLayoutType.Block) {
      return;
    }
    if(this.reactionCount.count >= REACTIONS_DISPLAY_COUNTER_AT[this.type] || !this.canRenderAvatars) {
      if(this.stackedAvatars) {
        this.stackedAvatars.container.remove();
        this.stackedAvatars = undefined;
      }
      return;
    }
    if(!this.stackedAvatars) {
      this.stackedAvatars = new StackedAvatars({
        avatarSize: 20,
        middleware: this.middleware
      });
      this.append(this.stackedAvatars.container);
    }
    this.stackedAvatars.render(recentReactions.map((reaction) => backend.model.reaction.peerId(reaction)));
  }

  setIsChosen(isChosen = backend.model.reaction.isChosen(this.reactionCount)) {
    if(this.type === ReactionLayoutType.Inline) {
      return;
    }
    const wasChosen = this.classList.contains('is-chosen') && !this.classList.contains('backwards');
    if(wasChosen !== isChosen) {
      SetTransition({
        element: this,
        className: 'is-chosen',
        forwards: isChosen,
        duration: this.isConnected ? REACTION_ACTIVATE_DURATION : 0
      });
    }
  }

  fireAroundAnimation(waitPromise) {
    let add = 0;
    if(this.type === ReactionLayoutType.Inline) {
      add = 14;
    } else if(this.type === ReactionLayoutType.Block || this.type === ReactionLayoutType.Tag) {
      add = 14;
    }
    return ReactionElement?.fireAroundAnimation({
      waitPromise,
      vibrate: false,
      cache: this,
      middleware: this.middleware,
      reaction: this.reactionCount?.reaction,
      stickerContainer: this.stickerContainer,
      sizes: {
        genericEffect: GENERIC_EFFECT_STICKER_SIZE,
        genericEffectSize: GENERIC_EFFECT_SIZE,
        size: REACTIONS_SIZE[this.type] + add,
        effectSize: 80
      },
      scrollable: appImManager.chat.bubbles.scrollable
    });
  }

  static fireAroundAnimation(options) {
    if(options.cache.hasAroundAnimation || !liteMode.isAvailable('effects_reactions')) {
      return;
    }
    
    const reaction = options.reaction;
    if(!backend.model.reaction.isSet(reaction)) {
      return;
    }
    const onAvailableReaction = ({availableReaction, genericEffect, sticker, onlyAround, assetName, staticSticker, prepared}) => {
      const size = genericEffect ? options.sizes.genericEffect : options.sizes.size;
      const div = genericEffect ? undefined : document.createElement('div');
      div && div.classList.add(CLASS_NAME + '-sticker-activate');
      const genericEffectSize = options.sizes.genericEffectSize;
      const isGenericMasked = !!genericEffect;
      const textColor = options.textColor || 'primary-text-color';
      const assets = backend.model.reaction.assets(availableReaction);
      const aroundParams = {
        doc: genericEffect || assets?.aroundAnimation,
        size: genericEffect ? genericEffectSize : options.sizes.effectSize,
        target: options.stickerContainer,
        side: 'center',
        skipRatio: 1,
        play: false,
        vibrate: options.vibrate,
        middleware: options.middleware,
        scrollable: options.scrollable
      };
      const aroundWrap = assetName ? undefined : wrapStickerAnimation({...aroundParams, animation: prepared?.around});
      const aroundResult = assetName ? lottieLoader.loadAnimationAsAsset({
        width: options.sizes.effectSize,
        height: options.sizes.effectSize,
        skipRatio: 1,
        loop: false,
        autoplay: false,
        middleware: options.middleware,
        container: div,
        noCache: true
      }, assetName) : aroundWrap.stickerPromise;
      const liveMediaCandidate = isGenericMasked ? Array.from(options.stickerContainer.querySelectorAll('img.media-sticker, video.media-sticker'))[0] : undefined;
      const liveMaskedMedia = liveMediaCandidate instanceof HTMLVideoElement ||
        (liveMediaCandidate?.complete && liveMediaCandidate.naturalWidth > 0) ?
        liveMediaCandidate :
        undefined;
      const stickerResult = (!genericEffect || (isGenericMasked && !liveMaskedMedia)) && !onlyAround && wrapSticker({
        div: div || document.createElement('div'),
        doc: sticker || assets.centerIcon,
        width: size,
        height: size,
        withThumb: false,
        needUpscale: true,
        play: false,
        skipRatio: 1,
        group: 'none',
        needFadeIn: false,
        middleware: options.middleware,
        textColor,
        loop: false,
        static: (isGenericMasked || staticSticker) || undefined,
        noOffscreen: isGenericMasked || undefined
      }).then(({render}) => render);
      return Promise.all([
        genericEffect ? undefined : stickerResult,
        aroundResult,
        genericEffect && loadReactionGeneric(),
        options.waitPromise
      ]).then(([iconPlayer, aroundPlayer, reactionGeneric]) => {
        if(onlyAround) {
          iconPlayer = aroundPlayer;
        }
        let flightSourcePlayer;
        let flightDiv;
        let flightRafId;
        let onFlightScroll;
        let removed = false;
        const deferred = deferredPromise();
        const remove = () => {
          if(removed) {
            return;
          }
          removed = true;
          deferred.resolve();
          if(flightRafId !== undefined) {
            cancelAnimationFrame(flightRafId);
            flightRafId = undefined;
          }
          if(onFlightScroll && options.scrollable) {
            options.scrollable.container.removeEventListener('scroll', onFlightScroll);
            onFlightScroll = undefined;
          }
          flightDiv?.remove();
          if(iconPlayer && iconPlayer !== aroundPlayer) {
            iconPlayer.remove();
          } else if(onlyAround && assetName && iconPlayer) {
            iconPlayer.remove();
          }
          flightSourcePlayer?.remove();
          div?.remove();
          options.stickerContainer.classList.remove('has-animation');
        };
        if((!genericEffect && !iconPlayer) || !aroundPlayer || (genericEffect && !reactionGeneric)) {
          remove();
          return deferred;
        }
        const removeOnFrame = () => {
          fastRaf(remove);
        };
        options.middleware.onDestroy(removeOnFrame);
        if(genericEffect) {
          // Wall-clock rAF flight matching tdesktop's ReactionFlyAnimation::paintMiniCopies:
          // drives ReactionGeneric's 7 flying copies directly at its authored 60fps via
          // performance.now() without spawning a second dummy Lottie worker player.
          const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
          const newCanvasSize = Math.round(genericEffectSize * dpr);
          const baseSize = size * dpr;
          flightDiv = document.createElement('div');
          flightDiv.classList.add('emoji-animation');
          flightDiv.style.width = genericEffectSize + 'px';
          flightDiv.style.height = genericEffectSize + 'px';
          flightDiv.style.transform = 'scaleX(-1)';
          const canvas = document.createElement('canvas');
          canvas.width = newCanvasSize;
          canvas.height = newCanvasSize;
          canvas.style.width = '100%';
          canvas.style.height = '100%';
          const context = canvas.getContext('2d');
          flightDiv.append(canvas);
          const setFlightPosition = () => {
            if(!isInDOM(options.stickerContainer)) {
              remove();
              return false;
            }
            const rect = options.stickerContainer.getBoundingClientRect();
            const x = rect.left + (rect.width - genericEffectSize) / 2;
            const y = rect.top + (rect.height - genericEffectSize) / 2;
            if(y <= -genericEffectSize || y >= windowSize.height) {
              remove();
              return false;
            }
            flightDiv.style.top = y + 'px';
            flightDiv.style.left = x + 'px';
            return true;
          };
          if(options.scrollable) {
            onFlightScroll = throttleWithRaf(setFlightPosition);
            options.scrollable.container.addEventListener('scroll', onFlightScroll);
          }
          emojiAnimationContainer.append(flightDiv);
          let maskedMedia;
          let maskedMediaRank = 0;
          const setMaskedMedia = (media, rank) => {
            if(!media || rank <= maskedMediaRank) {
              return;
            }
            try {
              maskedMedia = mediaToCanvas(media);
            } catch(err) {
              void err;
              return;
            }
            maskedMediaRank = rank;
          };
          setMaskedMedia(liveMaskedMedia, 3);
          const stash = peekStashedFlightSource(reaction);
          if(stash) {
            stash.snapshot && setMaskedMedia(stash.snapshot, 2);
            stash.firstFrame.then((media) => setMaskedMedia(media, 3), noop);
          }
          if(!liveMaskedMedia && liveMediaCandidate instanceof HTMLImageElement) {
            liveMediaCandidate.addEventListener('load', () => {
              setMaskedMedia(liveMediaCandidate, 2);
            }, {once: true});
          }
          if(!maskedMedia) {
            const strippedThumb = sticker.thumbs?.find((thumb) => backend.model.media.photoSizeKind(thumb) === PhotoSizeKind.STRIPPED);
            if(strippedThumb?.bytes?.length) {
              const {image, loadPromise} = getImageFromStrippedThumb(sticker, strippedThumb, true);
              loadPromise.then(() => setMaskedMedia(image, 1)).catch(noop);
            }
          }
          if(stickerResult) {
            stickerResult.then((result) => {
              if(result instanceof LottiePlayer) {
                flightSourcePlayer = result;
                result.onFirstFrame(() => setMaskedMedia(result.canvas[0], 3));
              } else {
                setMaskedMedia(Array.isArray(result) ? result[0] : undefined, 3);
              }
            }).catch(noop);
          }
          const scale = newCanvasSize / 512;
          const {layersPositions, ip = 0, op, fr = REACTION_GENERIC_DEFAULT_FPS} = reactionGeneric;
          const renderGenericFrame = (frameNo) => {
            context.clearRect(0, 0, newCanvasSize, newCanvasSize);
            if(!maskedMedia) {
              return;
            }
            const isImageData = maskedMedia instanceof ImageData;
            for(let i = 0; i < layersPositions.length; ++i) {
              const frames = layersPositions[i];
              const transformations = frames[frameNo];
              if(!transformations) {
                continue;
              }
              let savedContext = false, flippedX = false, flippedY = false;
              let scaledWidth = baseSize, scaledHeight = baseSize;
              if(transformations.scale) {
                const [x, y] = transformations.scale;
                scaledWidth *= x * 4 / 100;
                scaledHeight *= y * 4 / 100;
                flippedX = x < 0;
                flippedY = y < 0;
              }
              let [x, y] = transformations.translation;
              x = (x + transformations.anchor[0]) * scale - Math.abs(scaledWidth) / 2;
              y = (y + transformations.anchor[1]) * scale - Math.abs(scaledHeight) / 2;
              if(flippedX || flippedY) {
                savedContext = true;
                context.save();
                context.scale(flippedX ? -1 : 1, flippedY ? -1 : 1);
                if(flippedX) {
                  x = -x;
                }
                if(flippedY) {
                  y = -y;
                }
              }
              if(transformations.opacity) {
                if(!savedContext) {
                  savedContext = true;
                  context.save();
                }
                context.globalAlpha = transformations.opacity[0] / 100;
              }
              if(isImageData) {
                context.putImageData(maskedMedia, x, y);
              } else {
                context.drawImage(maskedMedia, x, y, scaledWidth, scaledHeight);
              }
              if(savedContext) {
                context.restore();
              }
            }
          };
          aroundPlayer.onFirstFrame(() => {
            if(removed || !setFlightPosition()) {
              return;
            }
            aroundPlayer.play();
            const startTime = performance.now();
            let lastFrameNo = -1;
            const step = (now) => {
              if(removed) {
                return;
              }
              const frameNo = Math.floor(ip + ((now - startTime) * fr) / 1000);
              if(frameNo >= op) {
                removeOnFrame();
                return;
              }
              if(frameNo !== lastFrameNo) {
                lastFrameNo = frameNo;
                renderGenericFrame(frameNo);
              }
              flightRafId = requestAnimationFrame(step);
            };
            flightRafId = requestAnimationFrame(step);
          });
          return deferred;
        }
        iconPlayer.addEventListener('complete', () => {
          if(options.cache.wrapStickerPromise) {
            options.cache.wrapStickerPromise.then(removeOnFrame, removeOnFrame);
          } else {
            removeOnFrame();
          }
        }, {once: true});
        iconPlayer.onFirstFrame(() => {
          if(removed) {
            return;
          }
          if(div) {
            options.stickerContainer.append(div);
            options.stickerContainer.classList.add('has-animation');
          }
          iconPlayer.play();
          if(aroundPlayer !== iconPlayer) {
            aroundPlayer.play();
          }
        });
        return deferred;
      });
    };
    const onEmoticon = (sticker, emoticon = sticker.stickerEmojiRaw) => {
      return callbackify(backend.reactions.peekReaction(emoticon), (availableReaction) => {
        const onlyAround = !!sticker;
        let staticSticker;
        if(availableReaction) {
          const assets = backend.model.reaction.assets(availableReaction);
          const docs = [
            assets.aroundAnimation,
            !onlyAround && assets.centerIcon
          ].filter(Boolean);
          const isEffectLoaded = docs.every(isDocCached);
          if(isEffectLoaded || !docs.length) {
            return onAvailableReaction({availableReaction, onlyAround});
          }
          docs.forEach(warmUpDownload);
          if(!sticker) {
            sticker = assets.centerIcon ?? assets.staticIcon;
            staticSticker = true;
          }
        }
        if(!sticker) {
          return;
        }
        const prepared = takePreparedGenericEffect(options.sizes);
        if(prepared) {
          return onAvailableReaction({genericEffect: prepared.doc, sticker, staticSticker, prepared});
        }
        return callbackify(getGenericEffect(), (genericEffect) => {
          if(!genericEffect) {
            return availableReaction && onAvailableReaction({availableReaction, onlyAround});
          }
          return onAvailableReaction({genericEffect, sticker, staticSticker});
        });
      });
    };
    let promise;
    if(backend.model.reaction.isEmoji(reaction)) {
      promise = Promise.resolve(onEmoticon(undefined, reaction.emoticon));
    } else if(backend.model.reaction.isPaid(reaction)) {
      promise = Promise.resolve();
      onAvailableReaction({
        onlyAround: true,
        assetName: `StarReactionEffect${getUnsafeRandomInt(1, 3)}`
      });
    } else {
      promise = callbackify(backend.stickers.getCustomEmoji(backend.model.media.customEmojiId(reaction)), (doc) => {
        return onEmoticon(doc);
      });
    }
    options.middleware.onDestroy(() => {
      options.cache.hasAroundAnimation = undefined;
    });
    options.cache.hasAroundAnimation = promise;
    promise.finally(() => {
      if(options.cache.hasAroundAnimation === promise) {
        options.cache.hasAroundAnimation = undefined;
      }
    }).catch(noop);
  }
}

if(!customElements.get(TAG_NAME)) {
  customElements.define(TAG_NAME, ReactionElement);
}
