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
import lottieLoader from '@lib/lottie/lottieLoader';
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
import fromLocalThenFetch, {readSwrThenFetch} from '@helpers/fromLocalThenFetch';
import {availableEffectsStore, availableReactionsByMessageStore, customEmojiStore, getCachedCustomEmoji} from '@stores/uiQueries';
import partition from '@helpers/array/partition';
import { PAID_REACTION_EMOJI_DOCID } from '@lib/customEmoji/constants';
import { StarsStar } from '@components/popups/stars';
import { cleanEmoji } from '@lib/richTextProcessor/fixEmoji';
import backend from '@backend';
import {ChatReactionsKind, ReactionKind} from '@backend/model';
const REACTIONS_CLASS_NAME = 'btn-menu-reactions';
const REACTION_CLASS_NAME = REACTIONS_CLASS_NAME + '-reaction';
const REACTIONS_MAX_LENGTH = 7;
const REACTION_SIZE = 28; // 36
const PADDING = 6;
export const REACTION_CONTAINER_SIZE = REACTION_SIZE + PADDING * 2;
// tdesktop parity (history_view_reactions_strip.cpp):
// kHoverScale = 1.24, kHoverScaleDuration = 200ms
export const REACTION_STRIP_HOVER_SCALE = 1.24;
export const REACTION_STRIP_HOVER_SCALE_DURATION = 200;
const CAN_USE_TRANSFORM = !IS_SAFARI;
const SCALE_ON_HOVER = CAN_USE_TRANSFORM;
export class ChatReactionsMenu {
    constructor(options) {
        var _a, _b;
        this.render = async(renderPromises, hasMore) => {
            const middleware = this.middlewareHelper.get();
            await Promise.all(renderPromises);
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
        };
        // private onScroll = () => {
        //   this.reactionsMap.forEach((players, div) => {
        //     this.onScrollProcessItem(div, players);
        //   });
        // };
        this.reactionToDocId = (reaction) => {
            if (backend.model.reaction.isPaid(reaction))
                return PAID_REACTION_EMOJI_DOCID;
            let docId = backend.model.media.customEmojiId(reaction);
            if (!docId) {
                const availableReaction = this.availableReactions.find((_reaction) => _reaction.reaction === reaction.emoticon);
                docId = backend.model.reaction.assets(availableReaction).selectAnimation.id;
            }
            return docId;
        };
        this.reactionsToDocIds = (reactions) => {
            return reactions.map(this.reactionToDocId);
        };
        this.loadTags = () => {
            const reactionsPromise = backend.reactions.getTagReactions()
                .then(this.reactionsToDocIds);
            return [reactionsPromise];
        };
        this.loadEffects = () => {
            const reactionsPromise = backend.reactions.getAvailableEffects()
                .then((availableEffects) => {
                return availableEffects.filter((availableEffect) => {
                    return !!backend.model.message.effectDetails(availableEffect).animationDocId;
                }).map((availableEffect) => backend.model.message.effectDetails(availableEffect).stickerDocId);
            });
            return [reactionsPromise];
        };
        this.loadReactions = () => {
            const topReactionsPromise = Promise.resolve(this.reactions)
                // const topReactionsPromise = this.managers.appReactionsManager.getTopReactions()
                .then(this.reactionsToDocIds);
            const allRecentReactionsPromise = backend.reactions.getRecentReactions()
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
                mainSets: this.isTags ? this.loadTags : (this.isEffects ? this.loadEffects : this.loadReactions),
                additionalLocalStickerSet: this.isEffects ? async() => {
                    const availableEffects = await backend.reactions.getAvailableEffects();
                    return (await this.splitAvailableEffects(availableEffects)).localStickerSet;
                } : undefined,
                onClick: async(emoji) => {
                    if (emoji.docId && emoji.emoji) {
                        const availableReactions = await backend.reactions.peekAvailableReactions();
                        const hasNativeReaction = availableReactions.find((_reaction) => backend.model.reaction.assets(_reaction)?.selectAnimation?.id === emoji.docId);
                        if (hasNativeReaction) {
                            emoji.emoji = hasNativeReaction.reaction;
                            delete emoji.docId;
                        }
                    }
                    let reaction;
                    if (emoji.docId === PAID_REACTION_EMOJI_DOCID) {
                        reaction = backend.model.input.reaction({kind: ReactionKind.PAID});
                    }
                    else if (emoji.docId) {
                        reaction = backend.model.input.reaction({
                            kind: ReactionKind.CUSTOM_EMOJI,
                            documentId: emoji.docId
                        });
                    }
                    else {
                        reaction = backend.model.input.reaction({
                            kind: ReactionKind.EMOJI,
                            emoticon: cleanEmoji(emoji.emoji) // * heart can be different, like '❤' and '❤️'
                        });
                    }
                    // * snapshot the clicked element (instant flight source) + kick off the
                    // * clean first-frame render that upgrades it
                    if (!this.isEffects) {
                        stashFlightSource(reaction, emoji.element);
                    }
                    deferred.resolve(reaction);
                    emoticonsDropdown.hideAndDestroy();
                },
                freeCustomEmoji: this.freeCustomEmoji,
                onReady: () => {
                    const element = emoticonsDropdown.getElement();
                    // element.style.setProperty('--width', element.offsetWidth + 'px');
                    if (canShrink) {
                        const container = element.querySelector('.emoticons-categories-container');
                        element.style.setProperty('--height', container.offsetHeight + 'px');
                    }
                },
                searchFetcher: this.isEffects ? async(q) => {
                    const availableEffects = await backend.reactions.searchAvailableEffects({ q });
                    return this.splitAvailableEffects(availableEffects);
                } : async(q) => {
                    const emojis = await backend.stickers.searchEmojis({ q, limit: Infinity, minChars: 1, addCustom: true });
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
                },
                groupFetcher: this.isEffects ? async(emojiGroup) => {
                    const availableEffects = await backend.reactions.searchAvailableEffects({ emoticon: emojiGroup.emoticons });
                    return this.splitAvailableEffects(availableEffects);
                } : undefined,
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
        this.playSelectAnimationIfReady = (reactionDiv, players) => {
            if(!players || players.selectAnimated) {
                return;
            }
            // Match tdesktop Strip::setSelected: do not play select animation while appearing
            if(!players.appearDone && players.appear && !players.appear.paused) {
                return;
            }
            const player = players.select;
            if(!player || !player.paused) {
                return;
            }
            players.selectAnimated = true;
            player.autoplay = true;
            player.addEventListener('complete', () => {
                if(this.hoveredReactionDiv !== reactionDiv) {
                    players.selectAnimated = false;
                }
            }, {once: true});
            player.restart();
        };
        this.setHoveredReaction = (reactionDiv) => {
            if(this.hoveredReactionDiv === reactionDiv) {
                return;
            }
            const prevDiv = this.hoveredReactionDiv;
            if(prevDiv) {
                prevDiv.classList.remove('is-hovered');
                const prevPlayers = this.reactionsMap.get(prevDiv);
                if(prevPlayers && (!prevPlayers.select || prevPlayers.select.paused)) {
                    prevPlayers.selectAnimated = false;
                }
            }
            this.hoveredReactionDiv = reactionDiv;
            if(!reactionDiv) {
                return;
            }
            reactionDiv.classList.add('is-hovered');
            const players = this.reactionsMap.get(reactionDiv);
            if(!players) {
                return;
            }
            if(players.availableReaction) {
                warmUpReactionEffect(players.availableReaction);
            }
            this.playSelectAnimationIfReady(reactionDiv, players);
        };
        this.onMouseMove = (e) => {
            const reactionDiv = findUpClassName(e.target, REACTION_CLASS_NAME);
            this.setHoveredReaction(reactionDiv || undefined);
        };
        this.onMouseLeave = () => {
            this.setHoveredReaction(undefined);
        };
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
            const description = this.isEffects ? i18n('AddEffectMessageHint') : i18n(backend.session.peekPremium() ? 'Reactions.Tag.Description' : 'Reactions.Tag.PremiumHint', [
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
            this.listenerSetter.add(reactionsContainer)('mousemove', this.onMouseMove);
            this.listenerSetter.add(reactionsContainer)('mouseleave', this.onMouseLeave);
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
                .map((availableReaction) => backend.model.reaction.assets(availableReaction).selectAnimation.id)
                .concat(reactions.map((reaction) => this.reactionToDocId(reaction))));
        }
        const renderPromises = reactions.slice(0, REACTIONS_MAX_LENGTH).map((reaction) => {
            const availableReaction = backend.model.reaction.isEmoji(reaction) ? availableReactions.find((_reaction) => _reaction.reaction === reaction.emoticon) : undefined;
            return this.renderReaction(reaction, availableReaction);
        });
        return this.render(renderPromises, reactions.length > REACTIONS_MAX_LENGTH);
    }
    renderEffects(availableEffects) {
        const renderPromises = availableEffects.slice(0, REACTIONS_MAX_LENGTH).map((availableEffect) => {
            return this.renderReaction(backend.model.input.reaction({kind: ReactionKind.CUSTOM_EMOJI, documentId: backend.model.message.effectDetails(availableEffect).stickerDocId}));
        });
        return this.render(renderPromises, availableEffects.length > REACTIONS_MAX_LENGTH);
    }
    async prepareReactions(message) {
        // * most reactions resolve to the generic effect - have its assets ready
        // * by the time the user picks one
        warmUpGenericEffectAssets();
        const middleware = this.middlewareHelper.get();
        const availableReactionsResult = backend.reactions.peekAvailableReactions();
        const peerAvailableReactionsResult = readSwrThenFetch(availableReactionsByMessageStore, message);
        const cached = !(availableReactionsResult instanceof Promise) && peerAvailableReactionsResult.cached;
        const renderPromise = callbackifyAll([
            peerAvailableReactionsResult.result,
            availableReactionsResult
        ], async([peerAvailableReactions, availableReactions]) => {
            if (!middleware()) {
                return;
            }
            const reactionsKind = peerAvailableReactions.kind;
            if(reactionsKind === ChatReactionsKind.NONE) {
                return;
            }
            this.reactions = peerAvailableReactions.reactions;
            // At reactions_uniq_max the message can take no new distinct reaction, so hide the
            // custom-emoji search/packs (like tdesktop/iOS/Android) — the grid is already narrowed
            // to the present kinds; only piling onto those stays possible.
            this.noPacks = this.noSearch = reactionsKind !== ChatReactionsKind.ALL || !!peerAvailableReactions.atUniqCap;
            return this.renderReactions(peerAvailableReactions, availableReactions);
        });
        return [cached, renderPromise];
    }
    async prepareEffects() {
        const middleware = this.middlewareHelper.get();
        const availableEffects = readSwrThenFetch(availableEffectsStore);
        const { cached } = availableEffects;
        const renderPromise = callbackify(availableEffects.result, async(availableEffects) => {
            if (!middleware()) {
                return;
            }
            this.freeCustomEmoji = new Set(availableEffects
                .filter((availableEffect) => !backend.model.reaction.isEffectPremiumRequired(availableEffect))
                .map((availableEffect) => backend.model.message.effectDetails(availableEffect).stickerDocId));
            this.noPacks = true;
            return this.renderEffects(availableEffects);
        });
        return [cached, renderPromise];
    }
    async init(message) {
        let cached, renderPromise;
        if (this.isEffects) {
            [cached, renderPromise] = await this.prepareEffects();
        }
        else {
            [cached, renderPromise] = await this.prepareReactions(message);
        }
        if (cached) {
            await renderPromise;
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
    }
    cleanup() {
        this.hoveredReactionDiv = undefined;
        this.middlewareHelper.clean();
        // this.scrollable.removeListeners();
        this.reactionsMap.clear();
        animationIntersector.setOverrideIdleGroup(this.animationGroup, false);
        animationIntersector.checkAnimations(true, this.animationGroup, true);
    }
    async splitAvailableEffects(availableEffects) {
        const [stickers, customEmojis] = partition(availableEffects, (availableEffect) => !backend.model.message.effectDetails(availableEffect).animationDocId);
        const docIds = stickers.map((availableEffect) => backend.model.message.effectDetails(availableEffect).stickerDocId);
        const docs = await Promise.all(docIds.map((docId) => backend.files.getDocument(docId)));
        return {
            emojis: customEmojis.map((availableEffect) => {
                return {
                    emoji: '',
                    docId: backend.model.message.effectDetails(availableEffect).stickerDocId
                };
            }),
            localStickerSet: {
                title: 'StickerEffects',
                stickers: docs
            }
        };
    }
    canUseAnimations() {
        return liteMode.isAvailable('animations') && liteMode.isAvailable('stickers_chat') && !IS_MOBILE;
    }
    async renderReaction(reaction, availableReaction) {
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
            reaction,
            availableReaction,
            appearDone: false,
            selectAnimated: false
        };
        this.reactionsMap.set(reactionDiv, players);
        const middleware = this.middlewareHelper.get();
        const hoverScale = IS_TOUCH_SUPPORTED || !SCALE_ON_HOVER ? 1 : REACTION_STRIP_HOVER_SCALE;
        const size = Math.round(REACTION_SIZE * hoverScale);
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
        const bindAppearToSelect = (player, selectLoadPromise) => {
            assumeType(player);
            players.appear = player;
            player.addEventListener('complete', () => {
                players.appearDone = true;
                selectLoadPromise.then((selectPlayer) => {
                    if(!middleware() || !selectPlayer) {
                        return;
                    }
                    assumeType(selectPlayer);
                    appearWrapper.classList.add('hide');
                    selectWrapper.classList.remove('hide');
                    players.select = selectPlayer;
                    if(this.hoveredReactionDiv === reactionDiv) {
                        this.playSelectAnimationIfReady(reactionDiv, players);
                    }
                }, noop);
            }, {once: true});
        };
        const canUseAnimations = this.canUseAnimations();
        const isPaidReaction = backend.model.reaction.isPaid(reaction);
        this.container.append(reactionDiv);
        if (isPaidReaction && !canUseAnimations) {
            appearWrapper.append(StarsStar());
        }
        else if (isPaidReaction && canUseAnimations) {
            const selectLoadPromise = lottieLoader.loadAnimationAsAsset(Object.assign({ container: selectWrapper, loop: false, autoplay: false }, options), 'StarReactionSelect').then((selectPlayer) => {
                assumeType(selectPlayer);
                players.select = selectPlayer;
                return lottieLoader.waitForFirstFrame(selectPlayer);
            }).catch(noop);
            const promise = lottieLoader.loadAnimationAsAsset({
                container: appearWrapper,
                loop: false,
                autoplay: true,
                width: size,
                height: size,
                skipRatio: 1,
                middleware,
                group: this.animationGroup
            }, 'StarReactionAppear').then((player) => bindAppearToSelect(player, selectLoadPromise));
            loadPromises.push(promise);
        }
        else if (!canUseAnimations || !availableReaction) {
            delete options.needFadeIn;
            delete options.withThumb;
            const wrap = () => {
                if(!middleware()) {
                    return;
                }
                wrapSticker(Object.assign({ doc, div: appearWrapper, liteModeKey: false, play: availableReaction === undefined ? true : undefined }, options))
                    .then(({ render }) => render)
                    .catch((err) => {
                        if(err?.type !== 'MIDDLEWARE') {
                            throw err;
                        }
                    });
            };
            const availableAssets = backend.model.reaction.assets(availableReaction);
            let doc = availableAssets?.staticIcon, delay = false;
            if (!doc) {
                const reactionDocId = backend.model.media.customEmojiId(reaction);
                const result = fromLocalThenFetch(getCachedCustomEmoji(reactionDocId), () => customEmojiStore.request(reactionDocId));
                // * a custom emoji reaction fires the effect of its base emoji - warm
                // * it up so the click plays it instead of the generic fallback
                if (!this.isEffects && backend.model.reaction.isCustomEmoji(reaction)) {
                    Promise.resolve(result.result).then((doc) => {
                        return (doc === null || doc === void 0 ? void 0 : doc.stickerEmojiRaw) && Promise.resolve(backend.reactions.peekReaction(doc.stickerEmojiRaw)).then((availableReaction) => {
                            availableReaction && warmUpReactionEffect(availableReaction);
                        });
                    }).catch(noop);
                }
                if (result.cached) {
                    doc = await result.result;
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
            const availableAssets = backend.model.reaction.assets(availableReaction);
            const selectLoadPromise = wrapSticker(Object.assign({ doc: availableAssets.selectAnimation, div: selectWrapper, play: false, loop: false, liteModeKey: false }, options)).then(({ render }) => render).then((player) => {
                assumeType(player);
                players.select = player;
                return lottieLoader.waitForFirstFrame(player);
            }).catch(noop);
            wrapSticker(Object.assign({ doc: availableAssets.appearAnimation, div: appearWrapper, play: true, loop: false, liteModeKey: false }, options)).then(({ render }) => render).then((player) => bindAppearToSelect(player, selectLoadPromise), noop);
        }
        scaleContainer.append(appearWrapper);
        selectWrapper && scaleContainer.append(selectWrapper);
        reactionDiv.append(scaleContainer);
        // this.scrollable.append(reactionDiv);
        return Promise.all(loadPromises);
    }
}
