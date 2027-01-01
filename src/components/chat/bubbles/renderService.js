import {avatarNew} from '@components/avatarNew';
import Button from '@components/button';
import wrapServiceMediaBubble from '@components/chat/bubbleParts/serviceMediaBubble';
import {checkIfNotMePosted} from '@components/chat/bubbleParts/suggestPostServiceMessage';
import {createCommunityChangedServiceBubble} from '@components/chat/bubbles/communityChangedNative';
import {createNoForwardsRequestContent, createNoForwardsRequestReplyMarkup} from '@components/chat/bubbles/noForwardsRequestNative';
import {createPremiumGiftBubble} from '@components/chat/bubbles/premiumGiftNative';
import {createStarGiftBubble} from '@components/chat/bubbles/starGiftNative';
import {createStarGiftOfferBubble, createStarGiftOfferReplyMarkup, showStarGiftOfferButtons} from '@components/chat/bubbles/starGiftOffer';
import {createSuggestBirthdayBubble} from '@components/chat/bubbles/suggestBirthdayNative';
import {getGiftAssetName} from '@components/chat/giveawayNative';
import {createSimilarChannels} from '@components/chat/similarChannelsNative';
import Icon from '@components/icon';
import AppMediaViewer from '@components/mediaViewer';
import PeerTitle from '@components/peerTitle';
import PopupElement from '@components/popups';
import PopupGiftLink from '@components/popups/giftLink';
import PopupPayment from '@components/popups/payment';
import PopupPremium from '@components/popups/premium';
import PopupStarGiftInfo from '@components/popups/starGiftInfo';
import PopupStars from '@components/popups/stars';
import {createStoryMediaController} from '@components/stories/storyMediaController';
import {createStoriesViewerWithPeer} from '@components/stories/viewer';
import {toastNew} from '@components/toast';
import wrapMessageActionTextNew from '@components/wrappers/messageActionTextNew';
import wrapMessageForReply from '@components/wrappers/messageForReply';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {getTransition} from '@config/transitions';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import callbackify from '@helpers/callbackify';
import deferredPromise from '@helpers/cancellablePromise';
import {formatDaysDuration} from '@helpers/date';
import cancelEvent from '@helpers/dom/cancelEvent';
import {attachClickEvent, simulateClickEvent} from '@helpers/dom/clickEvent';
import liteMode from '@helpers/liteMode';
import namedPromises from '@helpers/namedPromises';
import {formatNanoton, nanotonToJsNumber} from '@helpers/paymentsWrapCurrencyAmount';
import shouldDisplayGiftCodeAsGift from '@helpers/shouldDisplayGiftCodeAsGift';
import tsNow from '@helpers/tsNow';
import {getHeavyAnimationPromise} from '@hooks/useHeavyAnimationCheck';
import {INTERNAL_LINK_TYPE} from '@lib/internalLink';
import internalLinkProcessor from '@lib/internalLinkProcessor';
import {getPriceChangedActionMessageLangParams} from '@lib/lang';
import {i18n} from '@lib/langPack';
import {ACTION_LANG_PACK_KEYS} from '@components/wrappers/messageActionText/actionLangPackKeys';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import {getCachedStory, requestStory} from '@stores/uiQueries';
import {addRerenderLogBubblesCallback, IGNORE_ACTIONS, PHOTO_BUBBLE_ACTIONS, removeRerenderLogBubblesCallback, serviceMessageActionsWithReply} from '@components/chat/bubbles/shared';
import backend from '@backend';
import {MessageActionKind, StickerSetRefKind} from '@backend/model';
import host, {HOST_EVENTS} from '@/host';

export const BubblesRenderServiceMixin = {
  async renderServiceMessageBranch(state) {
    var _f;
    const {
      bubble,
      bubbleContainer,
      bubbleShell,
      contentWrapper,
      isMessage,
      isSelfDestructingMedia,
      isStoryMention,
      loadPromises,
      message,
      middleware,
      our,
      wrapOptions
    } = state;
            const msgModel = backend.model.message;
            const action = msgModel.serviceAction(message);
            const actionKind = action ? msgModel.actionKind(action) : undefined;
            const actionDetails = action ? msgModel.actionDetails(action) : undefined;
            if(action) {
                const ignoreAction = IGNORE_ACTIONS.get(actionKind);
                if(ignoreAction && (ignoreAction === true || ignoreAction(message))) {
                    return 'skip';
                }
                if(Object.prototype.hasOwnProperty.call(ACTION_LANG_PACK_KEYS, actionKind) && !ACTION_LANG_PACK_KEYS[actionKind]) {
                    return 'skip';
                }
            }
            bubble.className = 'bubble service';
            const s = bubbleShell.showService();
            if(action) {
                const isGiftCode = actionKind === MessageActionKind.GIFT_CODE;
                let promise;
                if(actionKind === MessageActionKind.GIFT_STARS || actionKind === MessageActionKind.PRIZE_STARS) {
                    const content = bubbleContainer.cloneNode(false);
                    content.classList.add('has-service-before');
                    s.append(await wrapMessageActionTextNew({message, middleware}));
                    const isSent = backend.model.message.senderPeerId(message) === backend.session.peekMyId();
                    const isPrize = actionKind === MessageActionKind.PRIZE_STARS;
                    let subtitle;
                    if(isPrize) {
                        subtitle = i18n('Action.StarGiveawayPrize', [+action.stars, await wrapPeerTitle({peerId: actionDetails.boostPeerId})]);
                    }
                    else {
                        subtitle = i18n(isSent ? 'ActionGiftStarsSubtitle' : 'ActionGiftStarsSubtitleYou', [await wrapPeerTitle({peerId: message.peerId})]);
                    }
                    content.append(createPremiumGiftBubble({
                        middleware,
                        assetName: 'Gift3',
                        title: i18n(isPrize ? 'BoostingCongratulations' : 'ActionGiftStarsTitle', [action.stars]),
                        subtitle,
                        buttonText: i18n('ActionGiftPremiumView'),
                        buttonCallback: async() => {
                            PopupPayment.create({
                                message: message,
                                noPaymentForm: true,
                                transaction: backend.model.payment.buildGiftStarsTransaction({
                                    date: backend.model.message.date(message),
                                    id: actionDetails.transactionId || (isSent ? '' : '1'),
                                    isPrize,
                                    boostPeerId: actionDetails.boostPeerId,
                                    peerUserId: isSent ? message.peerId : backend.session.peekMyId(),
                                    stars: action.stars,
                                    giveawayMsgId: actionDetails.giveawayMessageId
                                })
                            });
                        }
                    }));
                    bubbleContainer.after(content);
                }
                else if(isGiftCode && !shouldDisplayGiftCodeAsGift(action)) {
                    const isUnclaimed = msgModel.isActionUnclaimed(action);
                    const isGiveaway = msgModel.isActionViaGiveaway(action);
                    const title = i18n(isUnclaimed ? 'BoostingUnclaimedPrize' : 'BoostingCongratulations');
                    const subtitle = document.createElement('span');
                    subtitle.append(i18n(isUnclaimed ? 'BoostingYouHaveUnclaimedPrize' : (isGiveaway ? 'BoostingReceivedPrizeFrom' : (actionDetails.boostPeerId ? 'BoostingReceivedGiftFrom' : 'BoostingReceivedGiftNoName')), actionDetails.boostPeerId ? [await wrapPeerTitle({peerId: actionDetails.boostPeerId})] : undefined), document.createElement('br'), document.createElement('br'), i18n(isUnclaimed ? 'BoostingUnclaimedPrizeDuration' : (isGiveaway ? 'BoostingReceivedPrizeDuration' : 'BoostingReceivedGiftDuration'), [formatDaysDuration(action.days, true)]));
                    const assetName = getGiftAssetName(action.days);
                    bubbleContainer.append(createPremiumGiftBubble({
                        middleware,
                        assetName,
                        title,
                        subtitle,
                        buttonText: i18n('BoostingReceivedGiftOpenBtn'),
                        buttonCallback: () => {
                            PopupElement.createPopup(PopupGiftLink, action.slug);
                        }
                    }));
                }
                else if(actionKind === MessageActionKind.CHANNEL_MIGRATE_FROM) {
                    const peerTitle = new PeerTitle();
                    promise = peerTitle.update({peerId: actionDetails.chatPeerId, wrapOptions});
                    s.append(i18n('ChatMigration.From', [peerTitle.element]));
                }
                else if(actionKind === MessageActionKind.CHAT_MIGRATE_TO) {
                    const peerTitle = new PeerTitle();
                    promise = peerTitle.update({peerId: actionDetails.chatPeerId, wrapOptions});
                    s.append(i18n('ChatMigration.To', [peerTitle.element]));
                }
                else if(actionKind === MessageActionKind.PAID_MESSAGES_PRICE) {
                    const result = getPriceChangedActionMessageLangParams(action, this.chat.isBroadcast, () => {
                        const peerTitle = new PeerTitle();
                        promise = peerTitle.update({peerId: message.peerId.toPeerId(true), wrapOptions});
                        return peerTitle.element;
                    });
                    s.append(i18n(result.langPackKey, result.args));
                }
                else if(actionKind === MessageActionKind.PAID_MESSAGES_REFUNDED) {
                    const peerTitle = new PeerTitle();
                    const savedPeerId = this.chat.canManageDirectMessages && msgModel.savedPeerId(message);
                    promise = peerTitle.update({peerId: savedPeerId || this.peerId, onlyFirstName: true, wrapOptions});
                    s.append(i18n(our ? 'PaidMessages.StarsRefundedByYou' : 'PaidMessages.StarsRefundedToYou', [+action.stars, peerTitle.element]));
                }
                else if(actionKind === MessageActionKind.SUGGESTED_POST_APPROVAL || actionKind === MessageActionKind.SUGGESTED_POST_REFUND || actionKind === MessageActionKind.SUGGESTED_POST_SUCCESS) {
                    const {default: SuggestedPostActionContent} = await import('@components/chat/bubbleParts/suggestedPostActionContent');
                    const content = new SuggestedPostActionContent;
                    let peerTitle;
                    if(actionKind === MessageActionKind.SUGGESTED_POST_APPROVAL && checkIfNotMePosted({peerId: this.peerId, canManageDirectMessages: this.chat.canManageDirectMessages, message})) {
                        peerTitle = new PeerTitle();
                        promise = peerTitle.update({peerId: this.peerId, onlyFirstName: this.chat.canManageDirectMessages, limitSymbols: 20, wrapOptions});
                    }
                    content.feedProps({
                        action,
                        message,
                        canManageDirectMessages: this.chat.canManageDirectMessages,
                        fromPeerTitle: peerTitle === null || peerTitle === void 0 ? void 0 : peerTitle.element
                    });
                    s.append(content);
                }
                else if(actionKind === MessageActionKind.SUGGEST_BIRTHDAY) {
                    const title = await wrapMessageActionTextNew({message, middleware});
                    const container = createSuggestBirthdayBubble({
                        birthday: action.birthday,
                        outgoing: msgModel.isOut(message),
                        title,
                        middleware
                    });
                    s.append(container);
                }
                else if(actionKind === MessageActionKind.STAR_GIFT_PURCHASE_OFFER) {
                    const title = await wrapMessageActionTextNew({message, middleware});
                    const gift = backend.model.gift.wrap(action.gift, backend.peers.peek(backend.session.peekMyId()));
                    const container = createStarGiftOfferBubble({
                        gift,
                        title,
                        action,
                        middleware,
                        modifyBubble: this.modifyBubble,
                        onOpen: (gift) => PopupStarGiftInfo.open(gift)
                    });
                    s.append(container);
                    if(!msgModel.isOut(message) && showStarGiftOfferButtons(action)) {
                        bubble.classList.add('with-reply-markup');
                        const buttons = createStarGiftOfferReplyMarkup({
                            gift,
                            message: message,
                            middleware
                        });
                        contentWrapper.append(buttons);
                    }
                }
                else if(actionKind === MessageActionKind.NO_FORWARDS_REQUEST && !msgModel.isActionExpired(action)) {
                    const isOutMsg = msgModel.isOut(message);
                    const peerTitle = isOutMsg ? undefined : await wrapPeerTitle({peerId: backend.model.message.senderPeerId(message)});
                    s.append(createNoForwardsRequestContent(peerTitle));
                    s.style.maxWidth = '20rem';
                    bubble.classList.add('has-service-description');
                    const isExpired = tsNow(true) >= backend.model.message.date(message) + backend.session.peekLimits().noForwardsRequestPeriod;
                    if(!isOutMsg && !isExpired) {
                        bubble.classList.add('with-reply-markup');
                        const buttons = createNoForwardsRequestReplyMarkup({
                            message: message,
                            chat: this.chat,
                            middleware
                        });
                        contentWrapper.append(buttons);
                    }
                }
                else if(actionKind === MessageActionKind.CHANGE_COMMUNITY &&
                    actionDetails.communityPeerId) {
                    const communityId = actionDetails.communityPeerId.toChatId();
                    const community = await backend.peers.get(communityId.toPeerId(true));
                    const text = await wrapMessageActionTextNew(Object.assign(Object.assign({message}, wrapOptions), {noLinks: !!(community === null || community === void 0 ? void 0 : community.title)}));
                    createCommunityChangedServiceBubble({
                        communityId,
                        initialCommunity: backend.model.peer.isCommunity(community) ? community : undefined,
                        initialText: text,
                        message: message,
                        onViewClick: () => {
                            host.events.emit(HOST_EVENTS.OPEN_COMMUNITY_FORUM, {communityId});
                        },
                        serviceContainer: s,
                        wrapOptions,
                        middleware
                    });
                }
                else if(PHOTO_BUBBLE_ACTIONS[actionKind] &&
                    backend.model.media.isPhoto(action.photo)) {
                    // Suggested profile photo, or a group/channel avatar change — show the
                    // photo inline (animated avatars play their looping video). Clicking
                    // opens the media viewer; for an incoming suggestion it opens the editor
                    // to set it as our own profile photo + toast.
                    const cfg = PHOTO_BUBBLE_ACTIONS[actionKind];
                    const photo = action.photo;
                    const isOutgoing = msgModel.isOut(message);
                    const openViewer = () => {
                        const mediaEl = s.querySelector('.bubble-service-media-avatar-container img, .bubble-service-media-avatar-container canvas, .bubble-service-media-avatar-container video');
                        new AppMediaViewer()
                            .setSearchContext({peerId: message.peerId, inputFilter: backend.model.input.searchFilter(cfg.filter), useSearch: cfg.useSearch})
                            .openMedia({message: message, target: mediaEl || undefined});
                    };
                    // Receiving side of a suggestion: open it in the editor, set the result
                    // as our own profile photo + toast. Otherwise just view it.
                    const acceptSuggestion = () => {
                        import('@components/avatarEdit').then(({editAndSetOwnAvatar}) => editAndSetOwnAvatar({
                            photo,
                            onUploaded: () => toastNew({langPackKey: 'UserInfo.SuggestedPhotoApplied'})
                        }));
                    };
                    const onMediaClick = (cfg.suggest && !isOutgoing) ? acceptSuggestion : openViewer;
                    const button = cfg.suggest ? {
                        text: isOutgoing ? 'UserInfo.SuggestedPhotoView' : 'UserInfo.SetPhotoTitle',
                        onClick: onMediaClick
                    } : undefined;
                    const caption = await wrapMessageActionTextNew(Object.assign({message}, wrapOptions));
                    const {loadPromise} = wrapServiceMediaBubble({
                        container: s,
                        middleware,
                        lazyLoadQueue: this.lazyLoadQueue,
                        listenerSetter: this.listenerSetter,
                        photo,
                        caption,
                        onMediaClick,
                        button
                    });
                    loadPromises.push(loadPromise);
                }
                else {
                    promise = wrapMessageActionTextNew(Object.assign({message}, wrapOptions)).then((el) => s.append(el));
                }
                if(actionKind === MessageActionKind.GIFT_PREMIUM || (isGiftCode && shouldDisplayGiftCodeAsGift(action))) {
                    const content = bubbleContainer.cloneNode(false);
                    content.classList.add('has-service-before');
                    const assetName = getGiftAssetName(action.days);
                    const title = i18n('ActionGiftPremiumTitle2', [formatDaysDuration(action.days, false)]);
                    const subtitle = actionDetails.message ?
                        wrapRichText(actionDetails.message.text, {entities: actionDetails.message.entities}) :
                        i18n('ActionGiftPremiumSubtitle2');
                    content.append(createPremiumGiftBubble({
                        middleware,
                        assetName,
                        title,
                        subtitle,
                        buttonText: i18n(isGiftCode && backend.model.message.senderPeerId(message) === message.peerId ? 'GiftPremiumUseGiftBtn' : 'ActionGiftPremiumView'),
                        buttonCallback: () => {
                            if(isGiftCode) {
                                const link = {
                                    type: INTERNAL_LINK_TYPE.GIFT_CODE,
                                    slug: action.slug,
                                    stack: this.chat.appImManager.getStackFromElement(bubble)
                                };
                                internalLinkProcessor.processGiftCodeLink(link);
                                return;
                            }
                            PopupPremium.show({
                                gift: action,
                                peerId: this.peerId,
                                isOut: msgModel.isOut(message)
                            });
                        }
                    }));
                    bubbleContainer.after(content);
                }
                else if(actionKind === MessageActionKind.GIFT_TON) {
                    const content = bubbleContainer.cloneNode(false);
                    content.classList.add('has-service-before');
                    const stickers = await backend.stickers.getStickerSet(backend.model.input.stickerSetRef({kind: StickerSetRefKind.TON_GIFTS}));
                    let idx;
                    const amountNum = nanotonToJsNumber(action.amount);
                    if(amountNum > 50)
                        idx = 2;
                    else if(amountNum > 10)
                        idx = 1;
                    else
                        idx = 0;
                    content.append(createPremiumGiftBubble({
                        middleware,
                        sticker: stickers.documents[idx],
                        title: formatNanoton(actionDetails.cryptoAmount) + ' ' + actionDetails.cryptoCurrency,
                        subtitle: i18n('TonGiftSubtitle'),
                        buttonText: i18n('ActionGiftPremiumView'),
                        buttonCallback: () => {
                            PopupElement.createPopup(PopupStars, {ton: true});
                        }
                    }));
                    bubbleContainer.after(content);
                }
                else if(actionKind === MessageActionKind.CHANNEL_JOINED) {
                    bubble.classList.add('is-similar-channels');
                    const c = document.createElement('div');
                    c.classList.add('bubble-similar-channels');
                    let visible = false;
                    const toggle = (force = !visible, noAnimation) => {
                        if(force === visible) {
                            return;
                        }
                        visible = force;
                        if(force && !c.parentElement) {
                            bubbleContainer.after(c);
                        }
                        if(!liteMode.isAvailable('animations')) {
                            noAnimation = true;
                        }
                        let scrollSaver;
                        if(bubble.isConnected) {
                            scrollSaver = this.createScrollSaver(true);
                            scrollSaver.save();
                        }
                        const {duration, easing} = getTransition('standard');
                        const options = {duration: noAnimation ? 0 : duration, fill: 'forwards', easing};
                        const keyframes = [{height: '0' /* , transform: 'scale(0)', opacity: '0' */}, {height: '9.125rem' /* , transform: 'scale(1)', opacity: '1' */}];
                        if(!force)
                            keyframes.reverse();
                        const animation = c.animate(keyframes, options);
                        if(scrollSaver)
                            this.animateSomethingWithScroll(animation.finished, scrollSaver);
                        if(!force)
                            animation.finished.then(() => {
                                if(visible === force) {
                                    c.remove();
                                }
                            });
                        updateHidden(!force);
                    };
                    const deferred = deferredPromise();
                    const updateHidden = async(hidden) => {
                        const array = this.chat.appState.hiddenSimilarChannels.slice();
                        if(hidden)
                            array.push(peerId);
                        else
                            indexOfAndSplice(array, peerId);
                        await this.chat.setAppState('hiddenSimilarChannels', array);
                    };
                    const peerId = this.chat.peerId;
                    let cached;
                    c.append(createSimilarChannels({
                        chatId: peerId.toChatId(),
                        middleware,
                        onClose: () => {
                            toggle(false);
                        },
                        onAcked: (_cached) => {
                            cached = _cached;
                            if(!cached) {
                                deferred.resolve();
                            }
                        },
                        onReady: async() => {
                            bubbleContainer.classList.add('is-clickable');
                            await getHeavyAnimationPromise();
                            if(!this.chat.appState.hiddenSimilarChannels.includes(peerId)) {
                                toggle(true, cached);
                            }
                            if(cached) {
                                deferred.resolve();
                            }
                            attachClickEvent(bubbleContainer, () => {
                                toggle();
                            });
                        },
                        onEmpty: () => {
                            if(deferred.isFulfilled) {
                                toggle(false);
                            }
                            deferred.resolve();
                        }
                    }));
                    loadPromises.push(deferred);
                }
                else if(actionKind === MessageActionKind.STAR_GIFT || actionKind === MessageActionKind.STAR_GIFT_UNIQUE) {
                    const isRegularStarGift = actionKind === MessageActionKind.STAR_GIFT;
                    const container = document.createElement('div');
                    container.classList.add('bubble-star-gift-container');
                    bubbleContainer.after(container);
                    const self = backend.peers.peek(backend.session.peekMyId());
                    const gift = backend.model.gift.fromMessage(message, self);
                    container.append(createStarGiftBubble({
                        gift,
                        fromId: backend.model.gift.savedDetails(gift.saved).fromPeerId,
                        message: actionDetails.message,
                        asUpgrade: gift.isIncoming &&
                            !(isRegularStarGift && msgModel.isActionUpgraded(action)) &&
                            (gift.isUpgradedBySender || msgModel.isActionPrepaidUpgrade(action)),
                        asPrepaidUpgrade: isRegularStarGift && msgModel.isActionUpgradeSeparate(action),
                        ownerId: gift.isIncoming ? undefined : message.peerId,
                        wrapStickerOptions: {
                            middleware,
                            lazyLoadQueue: this.lazyLoadQueue,
                            group: this.chat.animationGroup,
                            scrollable: this.scrollable,
                            liteModeKey: 'stickers_chat',
                            play: true,
                            loop: false
                        },
                        onViewClick: async() => {
                            if(isRegularStarGift && actionDetails.upgradeMessageId) {
                                const upgradeMsg = await backend.messages.get({peerId: message.peerId, messageId: actionDetails.upgradeMessageId});
                                if(!upgradeMsg) {
                                    toastNew({langPackKey: 'MessageNotFound'});
                                    return;
                                }
                                const upgradedGift = backend.model.gift.fromMessage(upgradeMsg, self);
                                PopupStarGiftInfo.open(upgradedGift);
                            }
                            else {
                                PopupStarGiftInfo.open(gift);
                            }
                        },
                        middleware
                    }));
                }
                else if(serviceMessageActionsWithReply.includes(actionKind)) {
                    bubble.classList.add('is-reply');
                }
                loadPromises.push(promise);
            }
            else if(isStoryMention) {
                const messageMedia = message.media;
                const storyPeerId = backend.model.peer.peerId(messageMedia.peer);
                const storyId = messageMedia.id;
                const isMyStory = storyPeerId === backend.session.peekMyId();
                const story = getCachedStory(storyPeerId, storyId);
                if(story === undefined) {
                    s.append(i18n('Loading'));
                    requestStory(storyPeerId, storyId).then(() => {
                        this.safeRenderMessage({
                            message,
                            reverse: true,
                            bubble
                        });
                    });
                }
                else if(!story) {
                    let elem;
                    if(isMyStory)
                        elem = i18n('ExpiredStoryMentionYou', [await wrapPeerTitle({peerId: message.peerId})]);
                    else
                        elem = i18n('ExpiredStoryMention');
                    const icon = Icon('bomb', 'expired-story-icon');
                    s.append(icon, elem);
                }
                else {
                    s.classList.add('bubble-story-mention-wrapper');
                    const avatarContainer = document.createElement('div');
                    avatarContainer.classList.add('bubble-story-mention-avatar-container');
                    const avatar = avatarNew({
                        middleware,
                        size: 100,
                        peerId: storyPeerId,
                        lazyLoadQueue: this.lazyLoadQueue,
                        withStories: true,
                        storyId,
                        storyColors: {
                            read: 'rgba(255, 255, 255, .3)'
                        }
                    });
                    avatar.node.dataset.storyId = '' + storyId;
                    loadPromises.push(avatar.readyThumbPromise);
                    const deferred = deferredPromise();
                    loadPromises.push(deferred);
                    callbackify(story, (storyItem) => {
                        if(!middleware() || !storyItem || backend.model.story.isNoForwards(storyItem)) {
                            deferred.resolve();
                            return;
                        }
                        const storyMedia = createStoryMediaController({
                            peerId: storyPeerId,
                            storyItem: storyItem,
                            forPreview: true,
                            noInfo: true,
                            lazyLoadQueue: this.lazyLoadQueue,
                            withPreloader: true,
                            noAspecter: true,
                            middleware
                        });
                        middleware.onClean(() => deferred.resolve());
                        storyMedia.readyPromise.then(container => {
                            if(!middleware())
                                return;
                            deferred.resolve();
                            container.classList.add('bubble-story-mention-preview');
                            attachClickEvent(avatarContainer, (e) => {
                                cancelEvent(e);
                                createStoriesViewerWithPeer({peerId: storyPeerId, id: storyId, target: () => container});
                            }, {listenerSetter: this.listenerSetter});
                            avatarContainer.append(container);
                        });
                    });
                    avatarContainer.append(avatar.node);
                    const text = i18n(isMyStory ? 'StoryMentionYou' : 'StoryMention', [await wrapPeerTitle({peerId: isMyStory ? message.peerId : storyPeerId})]);
                    text.classList.add('bubble-story-mention-text');
                    const button = Button('bubble-service-button bubble-story-mention-button', {noRipple: true, text: 'StoryMentionView'});
                    attachClickEvent(button, () => {
                        simulateClickEvent(avatar.node);
                        // createStoriesViewerWithPeer({peerId: storyPeerId, id: storyId});
                    }, {listenerSetter: this.listenerSetter});
                    s.append(avatarContainer, text, button);
                }
            }
            else if(isSelfDestructingMedia) {
                const promise = wrapMessageForReply(Object.assign({message}, wrapOptions)).then((el) => s.append(el));
                loadPromises.push(promise);
            }
            bubbleContainer.append(s);
            if(msgModel.isSingle(message)) { // * Ignore 'Discussion started'
                bubble.classList.add('is-group-last');
            }
            return 'service';
  },
  async renderLog({log, reverse = false, bubble, middleware}) {
      const promises = [];
      const entry = await this.resolveAdminLog({
          log,
          middleware,
          promises
      });
      if(!entry)
          return;
      this.logsByBubble.set(bubble, log);
      if(entry.type === 'service') {
          bubble.className = 'bubble service';
          const s = document.createElement('div');
          s.classList.add('service-msg');
          const contentWrapper = document.createElement('div');
          contentWrapper.classList.add('bubble-content-wrapper');
          const bubbleContainer = document.createElement('div');
          bubbleContainer.classList.add('bubble-content');
          bubbleContainer.append(s);
          contentWrapper.append(bubbleContainer);
          bubble.append(contentWrapper);
          entry.renderContent(s);
      }
      else if(entry.type === 'default') {
          const serviceContent = document.createElement('div');
          entry.renderServiceContent(serviceContent);
          const {message, originalMessage} = await namedPromises({
              message: backend.messages.saveLogsMessage(this.peerId, entry.message),
              originalMessage: backend.messages.saveLogsMessage(this.peerId, entry.originalMessage)
          });
          const existing = this.logsBubbleByMid.get(backend.model.message.id(message));
          if(existing && existing.priorityDate < log.date || !existing) {
              this.logsBubbleByMid.set(backend.model.message.id(message), {element: bubble, priorityDate: Date.now()});
              middleware.onDestroy(() => {
                  if(this.logsBubbleByMid.get(backend.model.message.id(message)).element === bubble) {
                      this.logsBubbleByMid.delete(backend.model.message.id(message));
                  }
              });
          }
          return this.renderMessage({
              message,
              originalMessage,
              colorOriginalMessagePeerId: entry.colorPeerId,
              fakeServiceContent: serviceContent,
              reverse,
              bubble,
              additionalPromises: promises,
              logId: log.id,
              middleware
          });
      }
      else if(entry.type === 'regular') {
          const isOut = backend.model.participant.peerId(log) === backend.session.peekMyId();
          bubble.classList.add('bubble', isOut ? 'is-out' : 'is-in', ...entry.bubbleClass.split(' '));
          entry.renderContent(bubble);
      }
      if(import.meta.hot) {
          const callback = () => {
              this.safeRenderMessage({
                  bubble,
                  message: log,
                  reverse
              });
          };
          addRerenderLogBubblesCallback(callback);
          middleware.onDestroy(() => {
              removeRerenderLogBubblesCallback(callback);
          });
      }
      return {
          bubble,
          message: log,
          reverse,
          promises
      };
  }
};
