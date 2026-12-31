import findAndSplice from '@helpers/array/findAndSplice';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import assumeType from '@helpers/assumeType';
import callbackify from '@helpers/callbackify';
import callbackifyAll from '@helpers/callbackifyAll';
import noop from '@helpers/noop';
import copy from '@helpers/object/copy';
import pause from '@helpers/schedulers/pause';
import tsNow from '@helpers/tsNow';
import applyMixins from '@helpers/applyMixins';
import {AppManager} from '@appManagers/manager';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import reactionsEqual from '@appManagers/utils/reactions/reactionsEqual';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import availableReactionToReaction from '@appManagers/utils/reactions/availableReactionToReaction';
import filterReactionsAtUniqCap, {DEFAULT_REACTIONS_UNIQ_MAX, isMessageAtUniqReactionCap} from '@appManagers/utils/reactions/filterReactionsAtUniqCap';
import {NULL_PEER_ID, SEND_PAID_REACTION_ANONYMOUS_PEER_ID} from '@appManagers/constants';
import insertInDescendSortedArray from '@helpers/array/insertInDescendSortedArray';
import bigInt from 'big-integer';
import forEachReverse from '@helpers/array/forEachReverse';
import {ReactionsParticipantMixin} from '@appManagers/reactions/participantReactions';
import {ReactionsSavedTagsAndEffectsMixin} from '@appManagers/reactions/savedTagsAndEffects';
import {
  getOfflineSafeAppConfig,
  getOfflineSafeConfig,
  getOfflineSafeLimit,
  isTransportOffline
} from '@/ugram/storage/offlineOutbox';

const SAVE_DOC_KEYS = [
  'static_icon',
  'appear_animation',
  'select_animation',
  'activate_animation',
  'effect_animation',
  'around_animation',
  'center_icon'
];
const REFERENCE_CONTEXT = {
  type: 'reactions'
};
const REFRESH_TAGS_INTERVAL = 10 * 60e3;
export class AppReactionsManager extends AppManager {
    constructor() {
        super(...arguments);
        this.clear = (init = false) => {
            if (init) {
                this.sendReactionPromises = new Map();
                // this.lastSendingTimes = new Map();
                this.reactions = {};
            }
            this.savedReactionsTags = new Map();
        };
        this.onUpdatePaidReactionPrivacy = (update) => {
            this.paidReactionPrivacy = update.private;
        };
    }
    after() {
        this.clear(true);
        this.appStateManager?.getState?.().then((state) => {
            if(!this.availableReactions && Array.isArray(state?.ugramAvailableReactions) && state.ugramAvailableReactions.length) {
                this.hydrateAvailableReactions(state.ugramAvailableReactions, false);
            }
        }).catch(noop);
        this.rootScope.addEventListener('user_auth', () => {
            // * load a couple of generic animations early - they are the instant
            // * fallback when a reaction effect isn't loaded yet
            setTimeout(() => {
                this.preloadGenericAnimations().catch(noop);
            }, 2e3);
            setTimeout(() => {
                Promise.resolve(this.getAvailableReactions()).then(async(availableReactions) => {
                    const toLoad = [
                        'around_animation',
                        'static_icon',
                        'appear_animation',
                        'center_icon'
                    ];
                    for (let i = 0, length = Math.min(7, availableReactions.length); i < length; ++i) {
                        const availableReaction = availableReactions[i];
                        const promises = toLoad.map((key) => {
                            // * downloadMediaURL (not downloadMedia) to mark the cache
                            // * context, so fireAroundAnimation sees the effect as loaded
                            return availableReaction[key] && this.apiFileManager.downloadMediaURL({ media: availableReaction[key] }).catch(noop);
                        });
                        await Promise.all(promises);
                        await pause(1000);
                    }
                });
                this.getTopReactions();
            }, 7.5e3);
            this.getSavedReactionTags();
        });
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateSavedReactionTags: ({ tags, savedPeerId }) => {
                if (!tags) {
                    if (this.savedReactionsTags.get(savedPeerId)) {
                        Promise.resolve(this.getSavedReactionTags(savedPeerId, true)).then((tags) => {
                            this.apiUpdatesManager.processLocalUpdate({ _: 'updateSavedReactionTags', tags, savedPeerId });
                        });
                    }
                    return;
                }
                this.setSavedReactionTags(savedPeerId, tags);
            },
            updatePaidReactionPrivacy: this.onUpdatePaidReactionPrivacy
        });
        this.rootScope.addEventListener('messages_reactions', (arr) => {
            for (const item of arr) {
                this.processMessageReactionsChanges(item);
            }
        });
        setInterval(() => {
            if (!this.savedReactionsTags.size) {
                return;
            }
            this.savedReactionsTags.clear();
            this.rootScope.dispatchEvent('saved_tags_clear');
        }, REFRESH_TAGS_INTERVAL);
    }
    hydrateAvailableReactions(reactions, persist = true) {
        const availableReactions = this.availableReactions = reactions;
        for(const reaction of availableReactions) {
            for(const key of SAVE_DOC_KEYS) {
                if(!reaction[key]) {
                    continue;
                }
                reaction[key] = this.appDocsManager.saveDoc(reaction[key], REFERENCE_CONTEXT);
            }
        }
        MTProtoMessagePort.getInstance().invokeVoid('mirror', {
            name: 'availableReactions',
            value: availableReactions,
            accountNumber: this.getAccountNumber()
        });
        if(persist) {
            this.appStateManager?.pushToState?.('ugramAvailableReactions', availableReactions);
        }
        return availableReactions;
    }
    resetAvailableReactions() {
        this.availableReactions = undefined;
        this.getAvailableReactions();
    }
    getAvailableReactions() {
        if(this.availableReactions)
            return this.availableReactions;
        if(isTransportOffline(this.apiManager, this.rootScope)) {
            const cached = this.appStateManager?.state?.ugramAvailableReactions;
            if(Array.isArray(cached) && cached.length) {
                return this.hydrateAvailableReactions(cached, false);
            }
            return [];
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'messages.getAvailableReactions',
            processResult: (messagesAvailableReactions) => {
                assumeType(messagesAvailableReactions);
                return this.hydrateAvailableReactions(messagesAvailableReactions.reactions, true);
            },
            params: {
                hash: 0
            }
        });
    }
    getActiveAvailableReactions() {
        return callbackify(this.getAvailableReactions(), (availableReactions) => {
            return availableReactions.filter((availableReaction) => !availableReaction.pFlags.inactive);
        });
    }
    buildOrderedReactionsPool(topReactions, recentReactions, activeAvailableReactions) {
        const ordered = [];
        const appendUnique = (list) => {
            if(!Array.isArray(list)) {
                return;
            }
            for(let i = 0; i < list.length; ++i) {
                const raw = list[i];
                if(!raw) {
                    continue;
                }
                const reaction = raw._ === 'availableReaction' ? availableReactionToReaction(raw) : raw;
                if(!ordered.some((existing) => reactionsEqual(existing, reaction))) {
                    ordered.push(reaction);
                }
            }
        };
        // Exact tdesktop LookupPossibleReactions order: concat(top, recent, full)
        appendUnique(topReactions);
        appendUnique(recentReactions);
        appendUnique(activeAvailableReactions);
        return ordered;
    }
    getAvailableReactionsForPeer(peerId, unshiftQuickReaction) {
        const activeAvailableReactions = this.getActiveAvailableReactions();
        const topReactions = this.getTopReactions();
        const recentReactions = this.getRecentReactions();
        const quickReaction = this.getQuickReaction();
        if(peerId.isUser()) {
            return callbackifyAll([
                activeAvailableReactions,
                topReactions,
                recentReactions,
                quickReaction
            ], ([activeAvailableReactions, topReactions, recentReactions, quickReaction]) => {
                const p = {
                    type: 'chatReactionsAll',
                    reactions: this.buildOrderedReactionsPool(topReactions, recentReactions, activeAvailableReactions)
                };
                if(unshiftQuickReaction && quickReaction) {
                    this.unshiftQuickReactionInner(p, quickReaction);
                }
                return p;
            });
        }
        const chatFull = this.appProfileManager.getChatFull(peerId.toChatId());
        return callbackifyAll([
            activeAvailableReactions,
            chatFull,
            quickReaction,
            topReactions,
            recentReactions
        ], ([activeAvailableReactions, chatFull, quickReaction, topReactions, recentReactions]) => {
            var _a;
            let chatAvailableReactions = chatFull._ === 'communityFull' ?
                { _: 'chatReactionsNone' } :
                (_a = chatFull.available_reactions) !== null && _a !== void 0 ? _a : { _: 'chatReactionsNone' };
            const orderedPool = this.buildOrderedReactionsPool(topReactions, recentReactions, activeAvailableReactions);
            let trulyAll;
            let filteredChatReactions = [];
            if(chatAvailableReactions._ === 'chatReactionsAll' && chatAvailableReactions.pFlags?.allow_custom) {
                filteredChatReactions = orderedPool.slice();
            } else if(chatAvailableReactions._ === 'chatReactionsAll') {
                // tdesktop AllowedReactionsType::Default — top -> recent -> full, non-custom only
                trulyAll = true;
                chatAvailableReactions = {
                    _: 'chatReactionsSome',
                    reactions: activeAvailableReactions.map(availableReactionToReaction)
                };
                filteredChatReactions = orderedPool.filter((reaction) => reaction._ !== 'reactionCustomEmoji');
            } else if(chatAvailableReactions._ === 'chatReactionsSome') {
                // tdesktop AllowedReactionsType::Some — intersect concat(top, recent, full) with allowed, then append any remaining allowed reactions
                const allowedList = Array.isArray(chatAvailableReactions.reactions) ? chatAvailableReactions.reactions : [];
                filteredChatReactions = orderedPool.filter((reaction) =>
                    allowedList.some((allowed) => reactionsEqual(allowed, reaction))
                );
                for(let i = 0; i < allowedList.length; ++i) {
                    const allowed = allowedList[i];
                    if(allowed && !filteredChatReactions.some((existing) => reactionsEqual(existing, allowed))) {
                        filteredChatReactions.push(allowed);
                    }
                }
            }
            const p = {
                type: chatAvailableReactions._,
                reactions: filteredChatReactions,
                trulyAll
            };
            if(unshiftQuickReaction && quickReaction) {
                const normalizedQuick = quickReaction._ === 'availableReaction' ?
                    availableReactionToReaction(quickReaction) :
                    quickReaction;
                if(chatAvailableReactions._ === 'chatReactionsAll' ||
                    p.reactions.some((reaction) => reactionsEqual(reaction, normalizedQuick))) {
                    this.unshiftQuickReactionInner(p, normalizedQuick);
                }
            }
            if(chatFull._ === 'channelFull' && chatFull.pFlags?.paid_reactions_available) {
                findAndSplice(p.reactions, (reaction) => reaction._ === 'reactionPaid');
                p.reactions.unshift({ _: 'reactionPaid' });
            }
            return p;
        });
    }
    // Whether channel/group posts in this peer may carry a paid (star ⭐) reaction —
    // server-driven via channelFull.paid_reactions_available. Used to render an empty
    // paid-reaction button on posts that already have reactions but no paid one yet.
    isPaidReactionAvailable(peerId) {
        if (peerId.isUser() || !this.appChatsManager.isChannel(peerId.toChatId())) {
            return false;
        }
        return callbackify(this.appProfileManager.getChannelFull(peerId.toChatId()), (channelFull) => {
            var _a;
            return !!((_a = channelFull === null || channelFull === void 0 ? void 0 : channelFull.pFlags) === null || _a === void 0 ? void 0 : _a.paid_reactions_available);
        });
    }
    getReactions(type) {
        if(this.reactions[type]) {
            return this.reactions[type];
        }
        if(isTransportOffline(this.apiManager, this.rootScope)) {
            const cached = this.availableReactions || this.appStateManager?.state?.ugramAvailableReactions || [];
            return cached
                .filter((availableReaction) => !availableReaction.pFlags?.inactive)
                .map(availableReactionToReaction);
        }
        let method;
        if (type === 'recent') {
            method = 'messages.getRecentReactions';
        }
        else if (type === 'top') {
            method = 'messages.getTopReactions';
        }
        else {
            method = 'messages.getDefaultTagReactions';
        }
        return this.apiManager.invokeApiHashable({
            method,
            params: {
                limit: 75
            },
            processResult: (messagesReactions) => {
                assumeType(messagesReactions);
                return this.reactions[type] = messagesReactions.reactions;
            }
        });
    }
    getTopReactions() {
        return this.getReactions('top');
    }
    getRecentReactions() {
        return this.getReactions('recent');
    }
    getTagReactions(peerId) {
        return callbackifyAll([
            this.getReactions('tags'),
            this.getSavedReactionTags(peerId)
        ], ([reactions, tags]) => {
            reactions = reactions.slice();
            forEachReverse(tags, (tag) => {
                const reaction = findAndSplice(reactions, (reaction) => reactionsEqual(reaction, tag.reaction));
                if (reaction) {
                    reactions.unshift(reaction);
                }
            });
            return reactions;
        });
    }
    unshiftQuickReactionInner(peerAvailableReactions, quickReaction) {
        if (quickReaction._ === 'availableReaction') {
            quickReaction = availableReactionToReaction(quickReaction);
        }
        peerAvailableReactions.reactions = peerAvailableReactions.reactions.slice();
        findAndSplice(peerAvailableReactions.reactions, (reaction) => reactionsEqual(reaction, quickReaction));
        peerAvailableReactions.reactions.unshift(quickReaction);
        return peerAvailableReactions;
    }
    // private unshiftQuickReaction(
    //   availableReactions: AvailableReaction[] | PromiseLike<AvailableReaction.availableReaction[]>,
    //   quickReaction: ReturnType<AppReactionsManager['getQuickReaction']> = this.getQuickReaction()
    // ) {
    //   return callbackifyAll([
    //     availableReactions,
    //     quickReaction
    //   ], ([availableReactions, quickReaction]) => {
    //     return this.unshiftQuickReactionInner(availableReactions, quickReaction);
    //   });
    // }
    getAvailableReactionsByMessage(message, unshiftQuickReaction) {
        var _a;
        // if(!message) return {type: 'chatReactionsNone', reactions: []};
        let peerId;
        if (!message) {
            peerId = NULL_PEER_ID;
        }
        else if (message._ === 'messageService') {
            peerId = message.peerId;
        }
        else {
            peerId = (((_a = message.fwd_from) === null || _a === void 0 ? void 0 : _a.channel_post) &&
                this.appPeersManager.isMegagroup(message.peerId) &&
                message.fromId === message.fwdFromId &&
                message.fromId) || message.peerId;
        }
        if (peerId === this.appPeersManager.peerId) {
            const { reactions } = message;
            if (!reactions || reactions.pFlags.reactions_as_tags) {
                return callbackify(this.getTagReactions(), (reactions) => {
                    const p = { type: 'chatReactionsAll', reactions };
                    return p;
                });
            }
        }
        return callbackifyAll([
            this.getAvailableReactionsForPeer(peerId, unshiftQuickReaction),
            getOfflineSafeAppConfig(this.apiManager, this.appStateManager, this.rootScope)
        ], ([peerAvailableReactions, appConfig]) => {
            var _a, _b;
            const messageReactionsResults = (_a = message === null || message === void 0 ? void 0 : message.reactions) === null || _a === void 0 ? void 0 : _a.results;
            // reactions_uniq_max — once a message already carries the max distinct reactions,
            // narrow the picker to the kinds already present (can't introduce a new distinct one)
            // and flag it so the UI hides the custom-emoji search/packs (tdesktop/iOS/Android parity).
            const uniqMax = (_b = appConfig === null || appConfig === void 0 ? void 0 : appConfig.reactions_uniq_max) !== null && _b !== void 0 ? _b : DEFAULT_REACTIONS_UNIQ_MAX;
            peerAvailableReactions.atUniqCap = isMessageAtUniqReactionCap(messageReactionsResults, uniqMax);
            peerAvailableReactions.reactions = filterReactionsAtUniqCap(peerAvailableReactions.reactions, messageReactionsResults, uniqMax);
            return peerAvailableReactions;
        });
    }
    // public isReactionActive(reaction: string) {
    //   if(!this.availableReactions) return false;
    //   return this.availableReactions.some((availableReaction) => availableReaction.reaction === reaction);
    // }
    getQuickReaction() {
        return callbackifyAll([
            getOfflineSafeConfig(this.apiManager, this.appStateManager, this.rootScope),
            this.getAvailableReactions()
        ], ([config, availableReactions]) => {
            const reaction = config.reactions_default;
            if ((reaction === null || reaction === void 0 ? void 0 : reaction._) === 'reactionEmoji') {
                return availableReactions.find((availableReaction) => availableReaction.reaction === reaction.emoticon);
            }
            return reaction;
        });
    }
    getReactionCached(reaction) {
        return this.availableReactions.find((availableReaction) => availableReaction.reaction === reaction);
    }
    getReaction(reaction) {
        return callbackify(this.getAvailableReactions(), () => {
            return this.getReactionCached(reaction);
        });
    }
    async sendReaction({ message, reaction, 
        // onlyLocal,
        onlyLocalWithUpdate, onlyReturn, sendAsPeerId, count }) {
        var _b, _c, _d, _e;
        if (this.appMessagesManager.isEphemeralMessage(message)) {
            return message.reactions;
        }
        if (reaction._ === 'availableReaction') {
            reaction = {
                _: 'reactionEmoji',
                emoticon: reaction.reaction
            };
        }
        const isPaidReaction = reaction._ === 'reactionPaid';
        const [limit, paidReactionPrivacy] = await Promise.all([
            getOfflineSafeLimit(this.apiManager, this.appStateManager, this.rootScope, 'reactions', 3),
            isPaidReaction && !isTransportOffline(this.apiManager, this.rootScope) && this.getPaidReactionPrivacy()
        ]);
        message = this.appMessagesManager.getMessageByPeer(message.peerId, message.mid);
        // const lastSendingTimeKey = message.peerId + '_' + message.mid;
        // const lastSendingTime = this.lastSendingTimes.get(lastSendingTimeKey);
        // if(lastSendingTime) {
        //   return;
        // } else {
        //   this.lastSendingTimes.set(lastSendingTimeKey, Date.now());
        //   setTimeout(() => {
        //     this.lastSendingTimes.delete(lastSendingTimeKey);
        //   }, 333);
        // }
        const { peerId, mid } = message;
        let myPeer;
        if (sendAsPeerId) {
            myPeer = this.appPeersManager.getOutputPeer(sendAsPeerId);
        }
        else {
            myPeer = (_b = this.appMessagesManager.generateFromId(peerId)) !== null && _b !== void 0 ? _b : this.appPeersManager.getOutputPeer(peerId);
        }
        const myPeerId = this.appPeersManager.getPeerId(myPeer);
        const unsetReactionCount = (reactionCount) => {
            --reactionCount.count;
            delete reactionCount.chosen_order;
            if (reactionsEqual(reaction, reactionCount.reaction)) {
                reaction = undefined;
            }
            if (!reactionCount.count) {
                indexOfAndSplice(reactions.results, reactionCount);
            } /*  else {
              insertInDescendSortedArray(reactions.results, chosenReaction, 'count', chosenReactionIdx);
            } */
            if (reactions.recent_reactions) {
                findAndSplice(reactions.recent_reactions, (recentReaction) => reactionsEqual(recentReaction.reaction, reactionCount.reaction) &&
                    this.appPeersManager.getPeerId(recentReaction.peer_id) === myPeerId);
            }
            if (!reactions.results.length) {
                reactions = undefined;
            }
        };
        const canSeeList = ((_d = (_c = message.reactions) === null || _c === void 0 ? void 0 : _c.pFlags) === null || _d === void 0 ? void 0 : _d.can_see_list) ||
            !this.appPeersManager.isBroadcast(message.peerId) ||
            message.peerId.isUser();
        const baseReactions = message.reactions || {
            _: 'messageReactions',
            results: [],
            recent_reactions: canSeeList ? [] : undefined,
            pFlags: {
                can_see_list: canSeeList || undefined
            }
        };
        if (!message.reactions && !onlyReturn) {
            message.reactions = baseReactions;
        }
        let reactions = /* onlyLocal ? message.reactions :  */ copy(baseReactions);
        const chosenReactions = reactions.results.filter((reactionCount) => reactionCount.chosen_order !== undefined && reactionCount.chosen_order >= 0);
        chosenReactions.sort((a, b) => b.chosen_order - a.chosen_order);
        const unsetReactions = [];
        const chosenReactionIdx = chosenReactions.findIndex((reactionCount) => reactionsEqual(reactionCount.reaction, reaction));
        if (chosenReactionIdx !== -1)
            unsetReactions.push(...chosenReactions.splice(chosenReactionIdx, 1));
        unsetReactions.push(...chosenReactions.splice(limit - +(chosenReactionIdx === -1)));
        unsetReactions.forEach((reactionCount) => {
            chosenReactions.forEach((chosenReactionCount) => {
                if (chosenReactionCount.chosen_order > reactionCount.chosen_order) {
                    --chosenReactionCount.chosen_order;
                }
            });
            unsetReactionCount(reactionCount);
        });
        const chosenReactionsLength = chosenReactions.length;
        chosenReactions.forEach((reactionCount, idx) => {
            reactionCount.chosen_order = chosenReactionsLength - 1 - idx;
        });
        if (reaction) {
            if (!reactions) {
                reactions /*  = message.reactions */ = {
                    _: 'messageReactions',
                    results: [],
                    pFlags: {}
                };
                if (canSeeList) {
                    reactions.pFlags.can_see_list = true;
                }
            }
            if (!reactions.results.length && peerId === this.appPeersManager.peerId) {
                reactions.pFlags.reactions_as_tags = true;
            }
            let reactionCountIdx = reactions.results.findIndex((reactionCount) => reactionsEqual(reactionCount.reaction, reaction));
            let reactionCount = reactionCountIdx !== -1 && reactions.results[reactionCountIdx];
            if (!reactionCount) {
                reactionCount = {
                    _: 'reactionCount',
                    count: 0,
                    reaction
                };
                if (isPaidReaction) {
                    reactions.results.unshift(reactionCount);
                    reactionCountIdx = 0;
                }
                else {
                    reactionCountIdx = reactions.results.push(reactionCount) - 1;
                }
            }
            if (isPaidReaction) {
                reactionCount.count += count;
                reactionCount.chosen_order = -1;
                (_e = reactions.top_reactors) !== null && _e !== void 0 ? _e : (reactions.top_reactors = []);
                let topReactor = findAndSplice(reactions.top_reactors, (topReactor) => topReactor.pFlags.my);
                if (!topReactor) {
                    topReactor = {
                        _: 'messageReactor',
                        count: 0,
                        pFlags: {
                            my: true
                        }
                    };
                }
                let myPeerId = sendAsPeerId;
                if (!myPeerId) {
                    if (topReactor.pFlags.anonymous) {
                        myPeerId = SEND_PAID_REACTION_ANONYMOUS_PEER_ID;
                    }
                    else if (topReactor.peer_id) {
                        myPeerId = this.appPeersManager.getPeerId(topReactor.peer_id);
                    }
                    else if (paidReactionPrivacy._ === 'paidReactionPrivacyPeer') {
                        myPeerId = this.appPeersManager.getPeerId(paidReactionPrivacy.peer);
                    }
                    else if (paidReactionPrivacy._ === 'paidReactionPrivacyDefault') {
                        myPeerId = this.appPeersManager.peerId;
                    }
                    else {
                        myPeerId = SEND_PAID_REACTION_ANONYMOUS_PEER_ID;
                    }
                }
                delete topReactor.pFlags.anonymous;
                if (sendAsPeerId === SEND_PAID_REACTION_ANONYMOUS_PEER_ID) {
                    topReactor.pFlags.anonymous = true;
                    myPeerId = this.appPeersManager.peerId;
                }
                topReactor.peer_id = this.appPeersManager.getOutputPeer(myPeerId);
                topReactor.count += count;
                insertInDescendSortedArray(reactions.top_reactors, topReactor, 'count');
                topReactor.pFlags.top = reactions.top_reactors.indexOf(topReactor) < 3 || undefined;
            }
            else {
                ++reactionCount.count;
                reactionCount.chosen_order = chosenReactions.length ? chosenReactions[0].chosen_order + 1 : 0;
                chosenReactions.unshift(reactionCount);
                if(Array.isArray(this.reactions.recent) && reaction._ !== 'reactionPaid') {
                    findAndSplice(this.reactions.recent, (item) => reactionsEqual(item, reaction));
                    this.reactions.recent.unshift(reaction);
                }
            }
            if (!reactions.recent_reactions && canSeeList) {
                reactions.recent_reactions = [];
            }
            if (reactions.recent_reactions) {
                const peerReaction = {
                    _: 'messagePeerReaction',
                    reaction,
                    peer_id: myPeer,
                    pFlags: {},
                    date: tsNow(true)
                };
                if (!this.appPeersManager.isMegagroup(peerId) && false) {
                    reactions.recent_reactions.push(peerReaction);
                    reactions.recent_reactions = reactions.recent_reactions.slice(-3);
                }
                else {
                    reactions.recent_reactions.unshift(peerReaction);
                    reactions.recent_reactions = reactions.recent_reactions.slice(0, 3);
                }
            }
            // insertInDescendSortedArray(reactions.results, reactionCount, 'count', reactionCountIdx);
        }
        const availableReactions = this.availableReactions;
        if (reactions && (availableReactions === null || availableReactions === void 0 ? void 0 : availableReactions.length)) {
            const indexes = new Map();
            availableReactions.forEach((availableReaction, idx) => {
                indexes.set(availableReaction.reaction, idx);
            });
            reactions.results.sort((a, b) => {
                var _a, _b;
                const id1 = a.reaction.document_id || a.reaction.emoticon;
                const id2 = b.reaction.document_id || b.reaction.emoticon;
                return (b.count - a.count) || (((_a = indexes.get(id1)) !== null && _a !== void 0 ? _a : 0) - ((_b = indexes.get(id2)) !== null && _b !== void 0 ? _b : 0));
            });
            const paidReactionIndex = reactions.results.findIndex((reactionCount) => reactionCount.reaction._ === 'reactionPaid');
            if (paidReactionIndex !== -1) {
                reactions.results.unshift(reactions.results.splice(paidReactionIndex, 1)[0]);
            }
        }
        if (onlyReturn) {
            return reactions;
        }
        // if(onlyLocal) {
        //   message.reactions = reactions;
        //   this.rootScope.dispatchEvent('messages_reactions', [{
        //     message: message as Message.message,
        //     changedResults: [],
        //     removedResults: []
        //   }]);
        //   return;
        // }
        this.apiUpdatesManager.processLocalUpdate({
            _: 'updateMessageReactions',
            peer: message.peer_id,
            msg_id: message.id,
            reactions: reactions,
            local: true
        });
        if(onlyLocalWithUpdate) {
            return;
        }
        const msgId = getServerMessageId(mid);
        if(isTransportOffline(this.apiManager, this.rootScope)) {
            if(isPaidReaction) {
                return;
            }
            const outbox = this.appMessagesManager?.getOfflineOutbox?.();
            if(outbox) {
                await outbox.enqueue({
                    kind: 'send_reaction',
                    coalesceKey: `reaction:${peerId}:${mid}`,
                    peerId,
                    payload: {
                        peerId,
                        mid,
                        msgId,
                        reaction: chosenReactions.map((reactionCount) => reactionCount.reaction).reverse()
                    }
                });
            }
            return;
        }
        const onUpdates = (updates) => this.processSendReactionUpdates({peerId, msgId, updates, isPaidReaction, count});
        if(isPaidReaction) {
            const currentTime = tsNow(true);
            const randomPart = Math.floor(Math.random() * Math.pow(2, 32));
            const uniqueId = bigInt(currentTime).shiftLeft(32).or(randomPart);
            const randomId = uniqueId.toString();
            const key = `${peerId}_${mid}`;
            return this.apiManager.invokeApi('messages.sendPaidReaction', {
                count,
                msg_id: msgId,
                peer: this.appPeersManager.getInputPeerById(peerId),
                random_id: randomId,
                private: this.peerIdToPaidReactionPrivacy(sendAsPeerId)
            }).then((updates) => {
                this.localReactionsBackups?.delete(key);
                return onUpdates(updates);
            }).catch((err) => {
                this.cancelPaid(peerId, mid);
                throw err;
            });
        }
        const promiseKey = [peerId, mid].join('-');
        const promise = this.apiManager.invokeApi('messages.sendReaction', {
            peer: this.appPeersManager.getInputPeerById(peerId),
            msg_id: msgId,
            reaction: chosenReactions.map((reactionCount) => reactionCount.reaction).reverse()
        }).then(onUpdates).catch((err) => {
            var _a;
            if(err.type === 'REACTION_INVALID' && this.sendReactionPromises.get(promiseKey) === promise) {
                this.sendReaction({
                    message,
                    reaction: (_a = chosenReactions[0]) === null || _a === void 0 ? void 0 : _a.reaction,
                    onlyLocalWithUpdate: true,
                    sendAsPeerId
                });
            }
        }).finally(() => {
            if(this.sendReactionPromises.get(promiseKey) === promise) {
                this.sendReactionPromises.delete(promiseKey);
            }
        });
        this.sendReactionPromises.set(promiseKey, promise);
    }
    async stagePaid(options) {
        const storedMessage = this.appMessagesManager.getMessageByPeer(options.message.peerId, options.message.mid);
        const target = storedMessage || options.message;
        const key = `${target.peerId}_${target.mid}`;
        this.localReactionsBackups ??= new Map();
        if (!this.localReactionsBackups.has(key)) {
            this.localReactionsBackups.set(key, target.reactions);
        }
        const messageReactions = await this.sendReaction(Object.assign({}, options, {
            count: 0,
            onlyReturn: true
        }));
        target.reactions = messageReactions;
        this.rootScope.dispatchEvent('messages_reactions', [{
            message: target,
            changedResults: messageReactions?.results?.[0] ? [messageReactions.results[0]] : [],
            removedResults: []
        }]);
        return messageReactions;
    }
    commitPaid(options) {
        const storedMessage = this.appMessagesManager.getMessageByPeer(options.message.peerId, options.message.mid);
        if (storedMessage) {
            this.rootScope.dispatchEvent('messages_reactions', [{
                message: storedMessage,
                changedResults: [],
                removedResults: []
            }]);
        }
        return this.sendReaction(options);
    }
    cancelPaid(peerId, mid) {
        const storedMessage = this.appMessagesManager.getMessageByPeer(peerId, mid);
        const key = `${peerId}_${mid}`;
        if (this.localReactionsBackups?.has(key)) {
            const previousReactions = this.localReactionsBackups.get(key);
            this.localReactionsBackups.delete(key);
            if (storedMessage) {
                if (previousReactions === undefined) {
                    delete storedMessage.reactions;
                }
                else {
                    storedMessage.reactions = previousReactions;
                }
            }
        }
        if (storedMessage) {
            this.rootScope.dispatchEvent('messages_reactions', [{
                message: storedMessage,
                changedResults: [],
                removedResults: []
            }]);
        }
    }
    processSendReactionUpdates({peerId, msgId, updates, isPaidReaction, count}) {
        if(!updates) {
            return;
        }
        assumeType(updates);
        const editMessageUpdateIdx = Array.isArray(updates.updates) ?
            updates.updates.findIndex((update) => update._ === 'updateEditMessage' || update._ === 'updateEditChannelMessage') :
            -1;
        if(editMessageUpdateIdx !== -1) {
            const editMessageUpdate = updates.updates[editMessageUpdateIdx];
            updates.updates[editMessageUpdateIdx] = {
                _: 'updateMessageReactions',
                msg_id: msgId,
                peer: this.appPeersManager.getOutputPeer(peerId),
                reactions: editMessageUpdate.message.reactions,
                pts: editMessageUpdate.pts,
                pts_count: editMessageUpdate.pts_count
            };
        }
        this.apiUpdatesManager.processUpdateMessage(updates);
        if(isPaidReaction) {
            this.apiUpdatesManager.processPaidMessageUpdate({
                paidStars: count,
                wereStarsReserved: true
            });
        }
    }
    async replayOfflineSendReaction(item) {
        const {peerId, mid, msgId, reaction} = item.payload;
        const resolvedMsgId = msgId || getServerMessageId(mid);
        const updates = await this.apiManager.invokeApi('messages.sendReaction', {
            peer: this.appPeersManager.getInputPeerById(peerId),
            msg_id: resolvedMsgId,
            reaction
        });
        this.processSendReactionUpdates({peerId, msgId: resolvedMsgId, updates, isPaidReaction: false});
    }
}

applyMixins(AppReactionsManager, [ReactionsParticipantMixin, ReactionsSavedTagsAndEffectsMixin]);
