import forEachReverse from '@helpers/array/forEachReverse';
import callbackifyAll from '@helpers/callbackifyAll';
import positionElementByIndex from '@helpers/dom/positionElementByIndex';
import { makeMediaSize } from '@helpers/mediaSize';
import appImManager from '@lib/appImManager';
import { CustomEmojiRendererElement } from '@lib/customEmoji/renderer';
import {getCachedFullPeer} from '@stores/fullPeers';
import ReactionElement, { ReactionLayoutType, REACTIONS_DISPLAY_COUNTER_AT, REACTIONS_SIZE } from '@components/chat/reaction';
import { getHeavyAnimationPromise } from '@hooks/useHeavyAnimationCheck';
import pause from '@helpers/schedulers/pause';
import backend, {BACKEND_EVENTS} from '@backend';
import {ReactionKind} from '@backend/model';
const CLASS_NAME = 'reactions';
const TAG_NAME = CLASS_NAME + '-element';
const REACTIONS_ELEMENTS = new Map();
export { REACTIONS_ELEMENTS };
const PENDING_PAID_REACTIONS = new Map();
const PENDING_PAID_REACTION_SENT_ABORT_REASON = Symbol('Reaction was sent');
export { PENDING_PAID_REACTIONS, PENDING_PAID_REACTION_SENT_ABORT_REASON };
export function getPendingPaidReactionKey(message) {
    return message.peerId + '_' + backend.model.message.id(message);
}
/** The message's reactions, or this tab's preview of a pending paid one while the message's have not changed. */
export function getShownReactions(message) {
    const pending = PENDING_PAID_REACTIONS.get(getPendingPaidReactionKey(message));
    return pending?.preview && pending.base === message.reactions ? pending.preview : message.reactions;
}
// Cache of "may this peer's posts show a paid (star) reaction" so we don't make a
// worker round-trip per bubble. Resolves to a boolean once known; cleared when the
// peer's full info changes (an admin may toggle paid reactions on/off).
const PAID_REACTION_AVAILABLE = new Map();
function getPaidReactionAvailable(peerId) {
    let value = PAID_REACTION_AVAILABLE.get(peerId);
    if(value === undefined) {
        const cachedFull = backend.profile.peekFull(peerId) ?? getCachedFullPeer(peerId);
        if(cachedFull) {
            value = backend.model.peer.isPaidReactionsAvailable(cachedFull);
            PAID_REACTION_AVAILABLE.set(peerId, value);
            return value;
        }
        value = backend.reactions.isPaidAvailable(peerId);
        PAID_REACTION_AVAILABLE.set(peerId, value);
        if(value instanceof Promise) {
            value.then((resolved) => PAID_REACTION_AVAILABLE.set(peerId, resolved), () => PAID_REACTION_AVAILABLE.delete(peerId));
        }
    }
    return value;
}
export const savedReactionTags = [];

export function initReactionsSync() {
    backend.events.on(BACKEND_EVENTS.CHAT_FULL_UPDATE, (chatId) => {
        PAID_REACTION_AVAILABLE.delete(chatId.toPeerId(true));
    });
    backend.events.on(BACKEND_EVENTS.SAVED_TAGS, ({ savedPeerId, tags }) => {
        if (savedPeerId) {
            return;
        }
        savedReactionTags.splice(0, savedReactionTags.length, ...tags);
        REACTIONS_ELEMENTS.forEach((set) => {
            set.forEach((reactionsElement) => {
                const context = reactionsElement.getContext();
                if (context.peerId === backend.session.peekMyId() && reactionsElement.getType() === ReactionLayoutType.Tag) {
                    reactionsElement.render();
                }
            });
        });
    });
}

export default class ReactionsElement extends HTMLElement {
    constructor() {
        super();
        this.classList.add(CLASS_NAME);
        this.sorted = [];
        this.middlewareHelpers = new Map();
        
    }
    connectedCallback() {
        let set = REACTIONS_ELEMENTS.get(this.key);
        if (!set) {
            REACTIONS_ELEMENTS.set(this.key, set = new Set());
        }
        set.add(this);
        if (this.onConnectCallback && this.isConnected) {
            this.onConnectCallback();
            this.onConnectCallback = undefined;
        }
    }
    disconnectedCallback() {
        const set = REACTIONS_ELEMENTS.get(this.key);
        set.delete(this);
        if (!set.size) {
            REACTIONS_ELEMENTS.delete(this.key);
        }
    }
    getType() {
        return this.type;
    }
    getReactionCount(reactionElement) {
        return this.sorted[this.sorted.indexOf(reactionElement)].reactionCount;
    }
    getContext() {
        return this.context;
    }
    getSorted() {
        return this.sorted;
    }
    shouldUseTagsForContext(context) {
        if (context.peerId !== backend.session.peekMyId()) {
            return false;
        }
        const reactions = context.reactions;
        if (!reactions || backend.model.reaction.areReactionsAsTags(reactions)) {
            return true;
        }
        return !reactions.results.length;
    }
    init({ context, type, middleware, isPlaceholder = this.isPlaceholder, animationGroup, lazyLoadQueue, forceCounter }) {
        if (this.key !== undefined) {
            this.disconnectedCallback();
        }
        if (this.middleware !== middleware) {
            middleware.onDestroy(() => {
                this.middlewareHelpers.clear();
            });
        }
        this.context = context;
        this.key = this.context.peerId + '_' + this.context.mid;
        this.middleware = middleware;
        this.isPlaceholder = isPlaceholder;
        this.animationGroup = animationGroup;
        this.lazyLoadQueue = lazyLoadQueue;
        this.forceCounter = forceCounter;
        this.setType(type);
        this.connectedCallback();
    }
    setType(type) {
        if (type === ReactionLayoutType.Block && this.shouldUseTagsForContext(this.context)) {
            type = ReactionLayoutType.Tag;
        }
        if (this.type === type) {
            return;
        }
        this.type = type;
        for (const type in ReactionLayoutType) {
            this.classList.remove(CLASS_NAME + '-' + type);
        }
        this.classList.add(CLASS_NAME + '-' + type);
        this.classList.toggle(CLASS_NAME + '-like-block', type === ReactionLayoutType.Block || type === ReactionLayoutType.Tag);
    }
    changeContext(context) {
        return this.init({
            context,
            type: this.type,
            middleware: this.middleware
        });
    }
    update(context, changedResults, waitPromise) {
        this.context = context;
        this.render(changedResults, waitPromise);
    }
    shouldAddEmptyPaidReaction(counts) {
        if (this.type !== ReactionLayoutType.Block ||
            this.context.peerId.isUser() ||
            !counts.length ||
            counts.some((reactionCount) => backend.model.reaction.isPaid(reactionCount.reaction))) {
            return false;
        }
        const available = getPaidReactionAvailable(this.context.peerId);
        if (available instanceof Promise) {
            // Availability isn't known yet — re-render once it resolves (if still mounted).
            // Swallow rejections (e.g. CHANNEL_PRIVATE): a failed lookup just means no button.
            available.then((value) => {
                var _a;
                if (value && ((_a = this.middleware) === null || _a === void 0 ? void 0 : _a.call(this))) {
                    this.render();
                }
            }, () => { });
            return false;
        }
        return available;
    }
    render(changedResults, waitPromise) {
        changedResults = changedResults?.slice();
        const reactions = getShownReactions(this.context);
        const hasReactions = !!(reactions && reactions.results.length);
        this.classList.toggle('has-no-reactions', !hasReactions);
        if (!hasReactions && !this.sorted.length)
            return;
        // const availableReactionsResult = this.managers.appReactionsManager.getAvailableReactions();
        // callbackify(availableReactionsResult, () => {
        let counts = hasReactions ? (reactions.results
        // availableReactionsResult instanceof Promise ?
        //   reactions.results :
        //   reactions.results.filter((reactionCount) => {
        //     return this.managers.appReactionsManager.isReactionActive(reactionCount.reaction);
        //   })
        ) : [];
        // Like the official clients: on channel/group posts that already have reactions
        // but no paid one, prepend an empty (count 0) paid star reaction button so users
        // can send stars. A fresh array — never mutate the message's own results.
        if (this.shouldAddEmptyPaidReaction(counts)) {
            counts = [backend.model.input.reactionCount({reaction: backend.model.input.reaction({kind: ReactionKind.PAID}), count: 0}), ...counts];
        }
        // counts = counts.filter((count) => count.reaction._ !== 'reactionPaid');
        // if(this.context.peerId.isUser()) {
        //   counts.sort((a, b) => (b.count - a.count) || ((b.chosen_order ?? 0) - (a.chosen_order ?? 0)));
        // } else {
        // counts.sort((a, b) => (b.count - a.count) || ((a.chosen_order ?? 0) - (b.chosen_order ?? 0)));
        // }
        forEachReverse(this.sorted, (reactionElement, idx, arr) => {
            const reaction = reactionElement.reactionCount.reaction;
            const found = counts.some((reactionCount) => backend.model.reaction.equals(reactionCount.reaction, reaction));
            if (!found) {
                const middlewareHelper = this.middlewareHelpers.get(reactionElement);
                middlewareHelper.destroy();
                this.middlewareHelpers.delete(reactionElement);
                arr.splice(idx, 1);
                reactionElement.remove();
            }
        });
        let animationShouldHaveDelay = false;
        const totalReactions = counts.reduce((acc, c) => acc + c.count, 0);
        const canRenderAvatars = reactions &&
            (backend.model.reaction.canSeeList(reactions) || this.context.peerId.isUser()) &&
            totalReactions < REACTIONS_DISPLAY_COUNTER_AT[this.type];
        const customEmojiElements = new Array(counts.length);
        let paidReactionElement, pendingPaidReaction;
        this.sorted = counts.map((reactionCount, idx, arr) => {
            var _a, _b, _c;
            let reactionElement = this.sorted.find((reactionElement) => backend.model.reaction.equals(reactionElement.reactionCount.reaction, reactionCount.reaction));
            if (!reactionElement) {
                const middlewareHelper = this.middleware.create();
                reactionElement = new ReactionElement();
                reactionElement.init(this.type, middlewareHelper.get());
                this.middlewareHelpers.set(reactionElement, middlewareHelper);
            }
            reactionElement.classList.toggle('is-last', idx === (arr.length - 1));
            const isPaidReaction = backend.model.reaction.isPaid(reactionCount.reaction);
            const pending = isPaidReaction && PENDING_PAID_REACTIONS.get(getPendingPaidReactionKey(this.context));
            if (pending) {
                paidReactionElement = reactionElement;
                pendingPaidReaction = pending;
            }
            const recentReactions = backend.model.reaction.recentReactions(reactions)
                .filter((reaction) => backend.model.reaction.equals(reaction.reaction, reactionCount.reaction));
            const wasUnread = reactionElement.isUnread;
            const isUnread = recentReactions.some((reaction) => backend.model.reaction.isUnread(reaction));
            reactionElement.reactionCount = Object.assign(Object.assign({}, reactionCount), { count: reactionCount.count + ((_b = (_a = pending === null || pending === void 0 ? void 0 : pending.count) === null || _a === void 0 ? void 0 : _a.call(pending)) !== null && _b !== void 0 ? _b : 0) });
            reactionElement.setCanRenderAvatars(canRenderAvatars);
            const customEmojiElement = reactionElement.render(this.isPlaceholder);
            reactionElement.renderCounter(this.forceCounter);
            reactionElement.renderAvatars(recentReactions);
            reactionElement.isUnread = isUnread;
            reactionElement.setIsChosen(isPaidReaction ?
                !!pending || backend.model.reaction.topReactors(reactions).some((reactor) => backend.model.reaction.isMy(reactor) && reactor.count) :
                undefined);
            if (wasUnread && !isUnread && !(changedResults === null || changedResults === void 0 ? void 0 : changedResults.includes(reactionCount))) {
                (changedResults !== null && changedResults !== void 0 ? changedResults : (changedResults = [])).push(reactionCount);
                animationShouldHaveDelay = true;
            }
            customEmojiElements[idx] = customEmojiElement;
            return reactionElement;
        });
        this.sorted.forEach((element, idx) => {
            positionElementByIndex(element, this, idx);
        });
        if (pendingPaidReaction) {
            const { width } = paidReactionElement.getBoundingClientRect();
            paidReactionElement.style.setProperty('--width', width + 'px');
            paidReactionElement.setPaidReactionCounter(pendingPaidReaction.count());
            if (!paidReactionElement.classList.contains('effect-active')) {
                paidReactionElement.classList.add('effect-active');
                pendingPaidReaction.abortController.signal.addEventListener('abort', () => {
                    paidReactionElement.classList.remove('effect-active');
                    paidReactionElement.querySelectorAll('.reaction-sticker-activate').forEach((it) => it.remove());
                    paidReactionElement.destroyPaidReactionCounter();
                });
            }
        }
        callbackifyAll(customEmojiElements, (customEmojiElements) => {
            const map = new Map();
            customEmojiElements.forEach((customEmojiElement) => {
                if (!customEmojiElement) {
                    return;
                }
                map.set(customEmojiElement.docId, new Set([customEmojiElement]));
            });
            if (!map.size) {
                if (this.customEmojiRenderer) {
                    this.customEmojiRendererMiddlewareHelper.destroy();
                    this.customEmojiRenderer.remove();
                    this.customEmojiRenderer =
                        this.customEmojiRendererMiddlewareHelper =
                            undefined;
                }
                return;
            }
            if (!this.customEmojiRenderer) {
                const size = REACTIONS_SIZE[this.type];
                this.customEmojiRendererMiddlewareHelper = this.middleware.create();
                this.customEmojiRenderer = CustomEmojiRendererElement.create({
                    animationGroup: this.animationGroup,
                    customEmojiSize: makeMediaSize(size, size),
                    middleware: this.customEmojiRendererMiddlewareHelper.get(),
                    lazyLoadQueue: this.lazyLoadQueue,
                    observeResizeElement: this
                });
                this.customEmojiRenderer.classList.add(CLASS_NAME + '-renderer');
                this.customEmojiRenderer.canvas.classList.add(CLASS_NAME + '-renderer-canvas');
                this.prepend(this.customEmojiRenderer);
            }
            this.customEmojiRenderer.add({
                addCustomEmojis: map,
                lazyLoadQueue: this.lazyLoadQueue
            });
        });
        if (!this.isPlaceholder && (changedResults === null || changedResults === void 0 ? void 0 : changedResults.length)) {
            if (this.isConnected) {
                this.handleChangedResults(changedResults, waitPromise, animationShouldHaveDelay);
            }
            else {
                this.onConnectCallback = () => {
                    this.handleChangedResults(changedResults, waitPromise, animationShouldHaveDelay);
                };
            }
        }
    }
    async handleChangedResults(changedResults, waitPromise, withDelay) {
        await getHeavyAnimationPromise();
        // ! temp
        if (this.context.peerId !== appImManager.chat.peerId)
            return;
        if (withDelay) {
            waitPromise = (waitPromise || Promise.resolve()).then(() => pause(150));
        }
        changedResults.forEach((reactionCount) => {
            const reactionElement = this.sorted.find((reactionElement) => {
                return backend.model.reaction.equals(reactionElement.reactionCount.reaction, reactionCount.reaction);
            });
            reactionElement === null || reactionElement === void 0 ? void 0 : reactionElement.fireAroundAnimation(waitPromise);
        });
    }
}
if (!customElements.get(TAG_NAME)) {
    customElements.define(TAG_NAME, ReactionsElement);
}
