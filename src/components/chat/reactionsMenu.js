var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import { IS_MOBILE, IS_SAFARI } from '@environment/userAgent';
import filterUnique from '@helpers/array/filterUnique';
import assumeType from '@helpers/assumeType';
import callbackifyAll from '@helpers/callbackifyAll';
import deferredPromise from '@helpers/cancellablePromise';
import cancelEvent from '@helpers/dom/cancelEvent';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import findUpClassName from '@helpers/dom/findUpClassName';
import { getOverlayRoot } from '@helpers/appWindow';
import ListenerSetter from '@helpers/listenerSetter';
import liteMode from '@helpers/liteMode';
import { getMiddleware } from '@helpers/middleware';
import noop from '@helpers/noop';
import { fastRaf } from '@helpers/schedulers';
import apiManagerProxy from '@lib/apiManagerProxy';
import lottieLoader from '@lib/lottie/lottieLoader';
import rootScope from '@lib/rootScope';
import { stashFlightSource, warmUpGenericEffectAssets, warmUpReactionEffect } from '@components/chat/reaction';
import animationIntersector from '@components/animationIntersector';
import ButtonIcon from '@components/buttonIcon';
import { EmoticonsDropdown } from '@components/emoticonsDropdown';
import EmojiTab from '@components/emoticonsDropdown/tabs/emoji';
import wrapSticker from '@components/wrappers/sticker';
import { i18n } from '@lib/langPack';
import anchorCallback from '@helpers/dom/anchorCallback';
import PopupPremium from '@components/popups/premium';
import contextMenuController from '@helpers/contextMenuController';
import callbackify from '@helpers/callbackify';
import partition from '@helpers/array/partition';
import { PAID_REACTION_EMOJI_DOCID } from '@lib/customEmoji/constants';
import { StarsStar } from '@components/popups/stars';
import { cleanEmoji } from '@lib/richTextProcessor/fixEmoji';
const REACTIONS_CLASS_NAME = 'btn-menu-reactions';
const REACTION_CLASS_NAME = REACTIONS_CLASS_NAME + '-reaction';
const REACTIONS_MAX_LENGTH = 7;
const REACTION_SIZE = 28; // 36
const PADDING = 6;
export const REACTION_CONTAINER_SIZE = REACTION_SIZE + PADDING * 2;
const CAN_USE_TRANSFORM = !IS_SAFARI;
const SCALE_ON_HOVER = CAN_USE_TRANSFORM && false;
export class ChatReactionsMenu {
    constructor(options) {
        var _a, _b;
        this.render = (renderPromises, hasMore) => __awaiter(this, void 0, void 0, function* () {
            const middleware = this.middlewareHelper.get();
            yield Promise.all(renderPromises);
            if (!middleware()) {
                return;
            }
            if (hasMore && !this.noMoreButton) {
                const moreButton = ButtonIcon(`${this.openSide === 'bottom' ? 'down' : 'up'} ${REACTIONS_CLASS_NAME}-more`, { noRipple: true });
                this.container.append(moreButton);
                attachClickEvent(moreButton, this.onMoreClick, { listenerSetter: this.listenerSetter });
            }
            const setVisible = () => {
                this.widthContainer.classList.add('is-visible');
            };
            return setVisible;
        });
        // private onScroll = () => {
        //   this.reactionsMap.forEach((players, div) => {
        //     this.onScrollProcessItem(div, players);
        //   });
        // };
        this.reactionToDocId = (reaction) => {
            if (reaction._ === 'reactionPaid')
                return PAID_REACTION_EMOJI_DOCID;
            let docId = reaction.document_id;
            if (!docId) {
                const availableReaction = this.availableReactions.find((_reaction) => _reaction.reaction === reaction.emoticon);
                docId = availableReaction.select_animation.id;
            }
            return docId;
        };
        this.reactionsToDocIds = (reactions) => {
            return reactions.map(this.reactionToDocId);
        };
        this.loadTags = () => {
            const reactionsPromise = this.managers.appReactionsManager.getTagReactions()
                .then(this.reactionsToDocIds);
            return [reactionsPromise];
        };
        this.loadEffects = () => {
            const reactionsPromise = this.managers.appReactionsManager.getAvailableEffects()
                .then((availableEffects) => {
                return availableEffects.filter((availableEffect) => {
                    return !!availableEffect.effect_animation_id;
                }).map((availableEffect) => availableEffect.effect_sticker_id);
            });
            return [reactionsPromise];
        };
        this.loadReactions = () => {
            const topReactionsPromise = Promise.resolve(this.reactions)
                // const topReactionsPromise = this.managers.appReactionsManager.getTopReactions()
                .then(this.reactionsToDocIds);
            const allRecentReactionsPromise = this.managers.appReactionsManager.getRecentReactions()
                .then(this.reactionsToDocIds);
            const topReactionsSlicedPromise = topReactionsPromise.then((docIds) => this.noPacks ? docIds : docIds.slice(0, 16));
            const recentReactionsPromise = this.noPacks ? undefined : Promise.all([
                topReactionsPromise,
                allRecentReactionsPromise,
                topReactionsSlicedPromise
            ]).then(([topDocIds, recentDocIds, topSlicedDocIds]) => {
                // filter recent reactions and add left top reactions
                recentDocIds = recentDocIds.filter((docId) => !topSlicedDocIds.includes(docId));
                recentDocIds.push(...topDocIds.slice(16));
                return filterUnique(recentDocIds);
            });
            return [topReactionsSlicedPromise, recentReactionsPromise].filter(Boolean);
        };
        this.onMoreClick = (e) => {
            cancelEvent(e);
            const canShrink = this.noPacks && this.noSearch;
            const emojiTab = new EmojiTab({
                noRegularEmoji: true,
                noPacks: this.noPacks,
                noSearch: this.noSearch,
                managers: this.managers,
                mainSets: this.isTags ? this.loadTags : (this.isEffects ? this.loadEffects : this.loadReactions),
                additionalLocalStickerSet: this.isEffects ? () => __awaiter(this, void 0, void 0, function* () {
                    const availableEffects = yield this.managers.appReactionsManager.getAvailableEffects();
                    return (yield this.splitAvailableEffects(availableEffects)).localStickerSet;
                }) : undefined,
                onClick: (emoji) => __awaiter(this, void 0, void 0, function* () {
                    if (emoji.docId && emoji.emoji) {
                        const availableReactions = yield apiManagerProxy.getAvailableReactions();
                        const hasNativeReaction = availableReactions.find((_reaction) => { var _a; return ((_a = _reaction.select_animation) === null || _a === void 0 ? void 0 : _a.id) === emoji.docId; });
                        if (hasNativeReaction) {
                            emoji.emoji = hasNativeReaction.reaction;
                            delete emoji.docId;
                        }
                    }
                    let reaction;
                    if (emoji.docId === PAID_REACTION_EMOJI_DOCID) {
                        reaction = { _: 'reactionPaid' };
                    }
                    else if (emoji.docId) {
                        reaction = {
                            _: 'reactionCustomEmoji',
                            document_id: emoji.docId
                        };
                    }
                    else {
                        reaction = {
                            _: 'reactionEmoji',
                            emoticon: cleanEmoji(emoji.emoji) // * heart can be different, like '❤' and '❤️'
                        };
                    }
                    // * snapshot the clicked element (instant flight source) + kick off the
                    // * clean first-frame render that upgrades it
                    if (!this.isEffects) {
                        stashFlightSource(reaction, emoji.element);
                    }
                    deferred.resolve(reaction);
                    emoticonsDropdown.hideAndDestroy();
                }),
                freeCustomEmoji: this.freeCustomEmoji,
                onReady: () => {
                    const element = emoticonsDropdown.getElement();
                    // element.style.setProperty('--width', element.offsetWidth + 'px');
                    if (canShrink) {
                        const container = element.querySelector('.emoticons-categories-container');
                        element.style.setProperty('--height', container.offsetHeight + 'px');
                    }
                },
                searchFetcher: this.isEffects ? (q) => __awaiter(this, void 0, void 0, function* () {
                    const availableEffects = yield this.managers.appReactionsManager.searchAvailableEffects({ q });
                    return this.splitAvailableEffects(availableEffects);
                }) : (q) => __awaiter(this, void 0, void 0, function* () {
                    const emojis = yield this.managers.appEmojiManager.prepareAndSearchEmojis({ q, limit: Infinity, minChars: 1, addCustom: true });
                    return {
                        emojis: emojis.filter((emoji) => {
                            if (!emoji.docId) {
                                if (this.availableReactions) {
                                    return this.availableReactions.some((availableReaction) => availableReaction.reaction === emoji.emoji);
                                }
                                return false;
                            }
                            return true;
                        })
                    };
                }),
                groupFetcher: this.isEffects ? (emojiGroup) => __awaiter(this, void 0, void 0, function* () {
                    const availableEffects = yield this.managers.appReactionsManager.searchAvailableEffects({ emoticon: emojiGroup.emoticons });
                    return this.splitAvailableEffects(availableEffects);
                }) : undefined,
                showLocks: this.isEffects
            });
            const emoticonsDropdown = new EmoticonsDropdown({
                tabsToRender: [emojiTab],
                // Mount into the active app window's body (a function so it resolves lazily at open time):
                // while the client is popped into a Document PiP window the reactions menu lives there, so a
                // hardcoded main-`document.body` would render this emoji picker into the now-background tab.
                customParentElement: getOverlayRoot,
                getOpenPosition: () => this.getOpenPosition(!this.noPacks)
            });
            if (canShrink) {
                emoticonsDropdown.getElement().classList.add('shrink');
            }
            if (this.isEffects) {
                emoticonsDropdown.getElement().classList.add('smaller');
            }
            const deferred = deferredPromise();
            this.onFinish(deferred);
            emoticonsDropdown.addEventListener('closed', () => {
                deferred.resolve(undefined);
                emoticonsDropdown.hideAndDestroy();
            });
            emoticonsDropdown.onButtonClick();
        };
        // private onScrollProcessItem(div: HTMLElement, players: ChatReactionsMenuPlayers) {
        //   // return;
        //   const scaleContainer = div.firstElementChild as HTMLElement;
        //   const visibleRect = getVisibleRect(div, this.scrollable.container);
        //   let transform: string;
        //   if(!visibleRect) {
        //     if(!players.appearWrapper.classList.contains('hide') || !players.appear) {
        //       return;
        //     }
        //     if(players.select) {
        //       players.select.stop();
        //     }
        //     players.appear.stop();
        //     players.appear.autoplay = true;
        //     players.appearWrapper.classList.remove('hide');
        //     players.selectWrapper.classList.add('hide');
        //     transform = '';
        //   } else if(visibleRect.overflow.left || visibleRect.overflow.right) {
        //     const diff = Math.abs(visibleRect.rect.left - visibleRect.rect.right);
        //     const scale = Math.min(diff ** 2 / REACTION_CONTAINER_SIZE ** 2, 1);
        //     transform = 'scale(' + scale + ')';
        //   } else {
        //     transform = '';
        //   }
        //   if(CAN_USE_TRANSFORM) {
        //     scaleContainer.style.transform = transform;
        //   }
        // }
        this.onMouseMove = (e) => {
            var _a;
            const reactionDiv = findUpClassName(e.target, REACTION_CLASS_NAME);
            if (!reactionDiv) {
                return;
            }
            const players = this.reactionsMap.get(reactionDiv);
            if (!players) {
                return;
            }
            // do not play select animation when appearing
            if (!((_a = players.appear) === null || _a === void 0 ? void 0 : _a.paused)) {
                return;
            }
            const player = players.select;
            if (!player) {
                return;
            }
            if (player.paused) {
                player.autoplay = true;
                player.restart();
            }
        };
        this.managers = options.managers;
        this.middlewareHelper = options.middleware ? options.middleware.create() : getMiddleware();
        this.onFinish = options.onFinish;
        this.listenerSetter = new ListenerSetter();
        this.size = (_a = options.size) !== null && _a !== void 0 ? _a : REACTION_SIZE;
        this.openSide = (_b = options.openSide) !== null && _b !== void 0 ? _b : 'bottom';
        this.getOpenPosition = options.getOpenPosition;
        this.noMoreButton = options.noMoreButton;
        this.isTags = options.isTags;
        this.isEffects = options.isEffects;
        this.middlewareHelper.get().onDestroy(() => {
            this.listenerSetter.removeAll();
        });
        const widthContainer = this.widthContainer = document.createElement('div');
        widthContainer.classList.add(REACTIONS_CLASS_NAME + '-container', REACTIONS_CLASS_NAME + '-container-' + options.type, 'btn-menu-transition');
        if (this.isTags || this.isEffects) {
            widthContainer.classList.add(REACTIONS_CLASS_NAME + '-container-' + 'tags');
            const description = this.isEffects ? i18n('AddEffectMessageHint') : i18n(rootScope.premium ? 'Reactions.Tag.Description' : 'Reactions.Tag.PremiumHint', [
                anchorCallback(() => {
                    contextMenuController.close();
                    PopupPremium.show({ feature: 'saved_tags' });
                })
            ]);
            description.classList.add(REACTIONS_CLASS_NAME + '-description');
            widthContainer.append(description);
        }
        const reactionsContainer = this.container = document.createElement('div');
        reactionsContainer.classList.add(REACTIONS_CLASS_NAME /* , 'btn-menu-transition' */);
        // const shadow = document.createElement('div');
        // shadow.classList.add('inner-shadow');
        // const reactionsScrollable = this.scrollable = type === 'vertical' ? new Scrollable(undefined) : new ScrollableX(undefined);
        // reactionsContainer.append(reactionsScrollable.container/* , shadow */);
        // reactionsScrollable.onAdditionalScroll = this.onScroll;
        // reactionsScrollable.setListeners();
        // reactionsScrollable.container.classList.add('no-scrollbar');
        ['big'].forEach((type) => {
            const bubble = document.createElement('div');
            bubble.classList.add(REACTIONS_CLASS_NAME + '-bubble', REACTIONS_CLASS_NAME + '-bubble-' + type
            // 'btn-menu-transition'
            );
            widthContainer.append(bubble);
        });
        this.reactionsMap = new Map();
        this.animationGroup = `CHAT-MENU-REACTIONS-${Date.now()}`;
        animationIntersector.setOverrideIdleGroup(this.animationGroup, true);
        if (!IS_TOUCH_SUPPORTED) {
            reactionsContainer.addEventListener('mousemove', this.onMouseMove);
        }
        attachClickEvent(reactionsContainer, (e) => {
            const reactionDiv = findUpClassName(e.target, REACTION_CLASS_NAME);
            if (!reactionDiv)
                return;
            const players = this.reactionsMap.get(reactionDiv);
            if (!players)
                return;
            // * snapshot the clicked element (instant flight source) + kick off the
            // * clean first-frame render that upgrades it
            if (!this.isEffects) {
                stashFlightSource(players.reaction, reactionDiv);
            }
            this.onFinish(players.reaction);
        }, { listenerSetter: this.listenerSetter });
        widthContainer.append(reactionsContainer);
    }
    renderReactions({ type, reactions }, availableReactions) {
        if (availableReactions) {
            this.availableReactions = availableReactions;
            this.freeCustomEmoji = new Set(this.availableReactions
                .map((availableReaction) => availableReaction.select_animation.id)
                .concat(reactions.map((reaction) => this.reactionToDocId(reaction))));
        }
        const renderPromises = reactions.slice(0, REACTIONS_MAX_LENGTH).map((reaction) => {
            const availableReaction = reaction._ === 'reactionEmoji' ? availableReactions.find((_reaction) => _reaction.reaction === reaction.emoticon) : undefined;
            return this.renderReaction(reaction, availableReaction);
        });
        return this.render(renderPromises, reactions.length > REACTIONS_MAX_LENGTH);
    }
    renderEffects(availableEffects) {
        const renderPromises = availableEffects.slice(0, REACTIONS_MAX_LENGTH).map((availableEffect) => {
            return this.renderReaction({ _: 'reactionCustomEmoji', document_id: availableEffect.effect_sticker_id });
        });
        return this.render(renderPromises, availableEffects.length > REACTIONS_MAX_LENGTH);
    }
    prepareReactions(message) {
        return __awaiter(this, void 0, void 0, function* () {
            // * most reactions resolve to the generic effect - have its assets ready
            // * by the time the user picks one
            warmUpGenericEffectAssets(this.managers);
            const middleware = this.middlewareHelper.get();
            const availableReactionsResult = apiManagerProxy.getAvailableReactions();
            const peerAvailableReactionsResult = yield this.managers.acknowledged.appReactionsManager.getAvailableReactionsByMessage(message);
            const cached = !(availableReactionsResult instanceof Promise) && peerAvailableReactionsResult.cached;
            const renderPromise = callbackifyAll([
                peerAvailableReactionsResult.result,
                availableReactionsResult
            ], (_a) => __awaiter(this, [_a], void 0, function* ([peerAvailableReactions, availableReactions]) {
                if (!middleware()) {
                    return;
                }
                if (peerAvailableReactions.type === 'chatReactionsNone') {
                    return;
                }
                this.reactions = peerAvailableReactions.reactions;
                // At reactions_uniq_max the message can take no new distinct reaction, so hide the
                // custom-emoji search/packs (like tdesktop/iOS/Android) — the grid is already narrowed
                // to the present kinds; only piling onto those stays possible.
                this.noPacks = this.noSearch = peerAvailableReactions.type !== 'chatReactionsAll' || !!peerAvailableReactions.atUniqCap;
                return this.renderReactions(peerAvailableReactions, availableReactions);
            }));
            return [cached, renderPromise];
        });
    }
    prepareEffects() {
        return __awaiter(this, void 0, void 0, function* () {
            const middleware = this.middlewareHelper.get();
            const availableEffects = yield this.managers.acknowledged.appReactionsManager.getAvailableEffects();
            const { cached } = availableEffects;
            const renderPromise = callbackify(availableEffects.result, (availableEffects) => __awaiter(this, void 0, void 0, function* () {
                if (!middleware()) {
                    return;
                }
                this.freeCustomEmoji = new Set(availableEffects
                    .filter((availableEffect) => !availableEffect.pFlags.premium_required)
                    .map((availableEffect) => availableEffect.effect_sticker_id));
                this.noPacks = true;
                return this.renderEffects(availableEffects);
            }));
            return [cached, renderPromise];
        });
    }
    init(message) {
        return __awaiter(this, void 0, void 0, function* () {
            let cached, renderPromise;
            if (this.isEffects) {
                [cached, renderPromise] = yield this.prepareEffects();
            }
            else {
                [cached, renderPromise] = yield this.prepareReactions(message);
            }
            if (cached) {
                yield renderPromise;
            }
            renderPromise.then((callback) => {
                if (!callback) {
                    return;
                }
                if (cached) {
                    callback();
                }
                else {
                    fastRaf(callback);
                }
            });
            this.inited = true;
        });
    }
    cleanup() {
        this.middlewareHelper.clean();
        // this.scrollable.removeListeners();
        this.reactionsMap.clear();
        animationIntersector.setOverrideIdleGroup(this.animationGroup, false);
        animationIntersector.checkAnimations(true, this.animationGroup, true);
    }
    splitAvailableEffects(availableEffects) {
        return __awaiter(this, void 0, void 0, function* () {
            const [stickers, customEmojis] = partition(availableEffects, (availableEffect) => !availableEffect.effect_animation_id);
            const docIds = stickers.map((availableEffect) => availableEffect.effect_sticker_id);
            const docs = yield Promise.all(docIds.map((docId) => this.managers.appDocsManager.getDoc(docId)));
            return {
                emojis: customEmojis.map((availableEffect) => {
                    return {
                        emoji: '',
                        docId: availableEffect.effect_sticker_id
                    };
                }),
                localStickerSet: {
                    title: 'StickerEffects',
                    stickers: docs
                }
            };
        });
    }
    canUseAnimations() {
        return liteMode.isAvailable('animations') && liteMode.isAvailable('stickers_chat') && !IS_MOBILE;
    }
    renderReaction(reaction, availableReaction) {
        return __awaiter(this, void 0, void 0, function* () {
            if (availableReaction) {
                warmUpReactionEffect(availableReaction);
            }
            const reactionDiv = document.createElement('div');
            reactionDiv.classList.add(REACTION_CLASS_NAME);
            const scaleContainer = document.createElement('div');
            scaleContainer.classList.add(REACTION_CLASS_NAME + '-scale');
            const appearWrapper = document.createElement('div');
            let selectWrapper;
            ;
            appearWrapper.classList.add(REACTION_CLASS_NAME + '-appear');
            if (this.canUseAnimations()) {
                selectWrapper = document.createElement('div');
                selectWrapper.classList.add(REACTION_CLASS_NAME + '-select', 'hide');
            }
            const players = {
                selectWrapper,
                appearWrapper,
                reaction
            };
            this.reactionsMap.set(reactionDiv, players);
            const middleware = this.middlewareHelper.get();
            const hoverScale = IS_TOUCH_SUPPORTED || !SCALE_ON_HOVER ? 1 : 1.25;
            const size = REACTION_SIZE * hoverScale;
            const loadPromises = [];
            const options = {
                width: size,
                height: size,
                skipRatio: 1,
                needFadeIn: false,
                withThumb: false,
                group: this.animationGroup,
                middleware,
                loadPromises
            };
            const canUseAnimations = this.canUseAnimations();
            const isPaidReaction = reaction._ === 'reactionPaid';
            this.container.append(reactionDiv);
            if (isPaidReaction && !canUseAnimations) {
                appearWrapper.append(StarsStar());
            }
            else if (isPaidReaction && canUseAnimations) {
                const promise = lottieLoader.loadAnimationAsAsset({
                    container: appearWrapper,
                    loop: false,
                    autoplay: true,
                    width: size,
                    height: size,
                    skipRatio: 1,
                    middleware,
                    group: this.animationGroup
                }, 'StarReactionAppear').then((player) => {
                    players.appear = player;
                    const selectLoadPromise = lottieLoader.loadAnimationAsAsset(Object.assign({ container: selectWrapper, loop: false, autoplay: false }, options), 'StarReactionSelect');
                    player.addEventListener('enterFrame', (frameNo) => {
                        if (player.maxFrame === frameNo) {
                            selectLoadPromise.then((selectPlayer) => {
                                assumeType(selectPlayer);
                                appearWrapper.classList.add('hide');
                                selectWrapper.classList.remove('hide');
                                players.select = selectPlayer;
                            }, noop);
                        }
                    });
                });
                loadPromises.push(promise);
            }
            else if (!canUseAnimations || !availableReaction) {
                delete options.needFadeIn;
                delete options.withThumb;
                const wrap = () => {
                    wrapSticker(Object.assign({ doc, div: appearWrapper, liteModeKey: false, play: availableReaction === undefined ? true : undefined }, options));
                };
                let doc = availableReaction === null || availableReaction === void 0 ? void 0 : availableReaction.static_icon, delay = false;
                if (!doc) {
                    const result = yield this.managers.acknowledged.appEmojiManager.getCustomEmojiDocument(reaction.document_id);
                    // * a custom emoji reaction fires the effect of its base emoji - warm
                    // * it up so the click plays it instead of the generic fallback
                    if (!this.isEffects && reaction._ === 'reactionCustomEmoji') {
                        Promise.resolve(result.result).then((doc) => {
                            return (doc === null || doc === void 0 ? void 0 : doc.stickerEmojiRaw) && Promise.resolve(apiManagerProxy.getReaction(doc.stickerEmojiRaw)).then((availableReaction) => {
                                availableReaction && warmUpReactionEffect(availableReaction);
                            });
                        }).catch(noop);
                    }
                    if (result.cached) {
                        doc = yield result.result;
                    }
                    else {
                        delete options.loadPromises;
                        delay = true;
                        result.result.then((_doc) => (doc = _doc, wrap()));
                    }
                }
                if (!delay) {
                    wrap();
                }
            }
            else {
                let isFirst = true;
                wrapSticker(Object.assign({ doc: availableReaction.appear_animation, div: appearWrapper, play: true, liteModeKey: false }, options)).then(({ render }) => render).then((player) => {
                    assumeType(player);
                    players.appear = player;
                    player.addEventListener('enterFrame', (frameNo) => {
                        if (player.maxFrame === frameNo) {
                            selectLoadPromise.then((selectPlayer) => {
                                assumeType(selectPlayer);
                                appearWrapper.classList.add('hide');
                                selectWrapper.classList.remove('hide');
                                if (isFirst) {
                                    players.select = selectPlayer;
                                    isFirst = false;
                                }
                            }, noop);
                        }
                    });
                }, noop);
                const selectLoadPromise = wrapSticker(Object.assign({ doc: availableReaction.select_animation, div: selectWrapper, liteModeKey: false }, options)).then(({ render }) => render).then((player) => {
                    assumeType(player);
                    return lottieLoader.waitForFirstFrame(player);
                }).catch(noop);
            }
            scaleContainer.append(appearWrapper);
            selectWrapper && scaleContainer.append(selectWrapper);
            reactionDiv.append(scaleContainer);
            // this.scrollable.append(reactionDiv);
            return Promise.all(loadPromises);
        });
    }
}
