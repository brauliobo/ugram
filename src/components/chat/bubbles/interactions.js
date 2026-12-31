import {NULL_PEER_ID} from '@appManagers/constants';
import isEphemeralMessage from '@appManagers/utils/messages/isEphemeralMessage';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import reactionsEqual from '@appManagers/utils/reactions/reactionsEqual';
import {findUpAvatar} from '@components/avatarNew';
import showChatToast from '@components/chat/chatToast';
import {ChatType} from '@components/chat/chatType';
import {fireMessageEffectByBubble} from '@components/chat/messageRender';
import {ReactionLayoutType, stashFlightSource, warmUpReactionEffect} from '@components/chat/reaction';
import {getConversationUserProfilePresentation, openInConversationUserProfile, routeConversationSenderAvatarTarget, tryOpenInConversationUserProfile} from '@components/chat/userProfileRouting';
import confirmationPopup from '@components/confirmationPopup';
import PopupElement from '@components/popups';
import PopupBoost from '@components/popups/boost';
import showDatePickerPopup from '@components/popups/datePicker';
import showForwardPopup from '@components/popups/forward';
import PopupPayment from '@components/popups/payment';
import PopupPremium from '@components/popups/premium';
import showStickersPopup from '@components/popups/stickers';
import {playWebPageVideo} from '@components/popups/webPageVideo';
import SetTransition from '@components/singleTransition';
import {createStoriesViewerWithPeer} from '@components/stories/viewer';
import {toastNew} from '@components/toast';
import showTooltip from '@components/tooltip';
import {onMediaSpoilerClick} from '@components/wrappers/mediaSpoiler';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import wrapSticker from '@components/wrappers/sticker';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import assumeType from '@helpers/assumeType';
import {copyTextToClipboard} from '@helpers/clipboard';
import contextMenuController from '@helpers/contextMenuController';
import anchorCallback from '@helpers/dom/anchorCallback';
import cancelClickOrNextIfNotClick from '@helpers/dom/cancelClickOrNextIfNotClick';
import cancelEvent from '@helpers/dom/cancelEvent';
import {attachClickEvent, simulateClickEvent} from '@helpers/dom/clickEvent';
import findUpAsChild from '@helpers/dom/findUpAsChild';
import findUpAttribute from '@helpers/dom/findUpAttribute';
import findUpClassName from '@helpers/dom/findUpClassName';
import findUpTag from '@helpers/dom/findUpTag';
import onQuoteClick from '@helpers/dom/onQuoteClick';
import mediaSizes from '@helpers/mediaSizes';
import noop from '@helpers/noop';
import overlayCounter from '@helpers/overlayCounter';
import pause from '@helpers/schedulers/pause';
import apiManagerProxy from '@lib/apiManagerProxy';
import {i18n} from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import rootScope from '@lib/rootScope';
import {EMPTY_FULL_MID, getBubbleFullMid, splitFullMid} from '@components/chat/bubbles/shared';

export const BubblesInteractionsMixin = {
  initInteractionHandlers() {
        this.onBubblesMouseMove = async(e) => {
            var _a;
            const mediaVideoContainer = findUpClassName(e.target, 'media-video-mini');
            (_a = mediaVideoContainer === null || mediaVideoContainer === void 0 ? void 0 : mediaVideoContainer.onMiniVideoMouseMove) === null || _a === void 0 ? void 0 : _a.call(mediaVideoContainer, e);
            const content = findUpClassName(e.target, 'bubble-content');
            if(!(this.chat.type !== ChatType.Scheduled &&
                content &&
                !this.chat.selection.isSelecting &&
                !findUpClassName(e.target, 'service') &&
                !findUpClassName(e.target, 'bubble-beside-button'))) {
                this.unhoverPrevious();
                return;
            }
            const bubble = findUpClassName(content, 'bubble');
            if(!this.chat.selection.canSelectBubble(bubble)) {
                this.unhoverPrevious();
                return;
            }
            let {hoverBubble, hoverReaction, hoverReply} = this;
            if(bubble === hoverBubble) {
                return;
            }
            this.unhoverPrevious();
            let message = this.chat.getMessage(getBubbleFullMid(bubble));
            if((message === null || message === void 0 ? void 0 : message._) !== 'message' || isEphemeralMessage(message)) {
                return;
            }
            const canShowReaction = this.peerId !== rootScope.myId;
            const canShowReply = this.canReplyToBubble(bubble, {requireSendPlain: true});
            if(!canShowReaction && !canShowReply) {
                return;
            }
            hoverBubble = this.hoverBubble = bubble;

            // tdesktop parity (history_view_reply_button.cpp): kButtonShowDelay = 0ms, kToggleDuration = 120ms
            if(canShowReply) {
                hoverReply = this.hoverReply = document.createElement('button');
                hoverReply.type = 'button';
                hoverReply.className = 'bubble-hover-reply';
                hoverReply.dataset.testid = 'bubble-hover-reply';
                hoverReply.append(i18n('Reply'));
                hoverReply.middlewareHelper = this.getMiddleware().create();
                const replyMessage = message;
                content.append(hoverReply);
                this.setHoverVisible(hoverReply, true, {isReaction: false});
                attachClickEvent(hoverReply, async(ev) => {
                    cancelEvent(ev);
                    await this.initReplyToMessage(replyMessage);
                    this.unhoverPrevious();
                }, {listenerSetter: this.listenerSetter});
            }

            if(!canShowReaction) {
                return;
            }

            hoverReaction = this.hoverReaction = document.createElement('div');
            hoverReaction.classList.add('bubble-hover-reaction');
            const middlewareHelper = hoverReaction.middlewareHelper = this.getMiddleware().create();
            const middleware = middlewareHelper.get(() => this.hoverReaction === hoverReaction);
            const stickerWrapper = document.createElement('div');
            stickerWrapper.classList.add('bubble-hover-reaction-sticker');
            hoverReaction.append(stickerWrapper);
            content.append(hoverReaction);
            message = await this.managers.appMessagesManager.getGroupsFirstMessage(message);
            // tdesktop parity (history_view_reactions_button.cpp): kButtonShowDelay = 300ms
            Promise.all([
                this.managers.appReactionsManager.getAvailableReactionsByMessage(message, true),
                apiManagerProxy.getAvailableReactions(),
                pause(300)
            ]).then(async([{reactions}, availableReactions]) => {
                var _b;
                const reaction = reactions.find((reaction) => reaction._ !== 'reactionPaid');
                if(!reaction) {
                    hoverReaction.remove();
                    return;
                }
                const availableReaction = reaction._ === 'reactionEmoji' ? availableReactions.find((r) => r.reaction === reaction.emoticon) : undefined;
                if(availableReaction) {
                    warmUpReactionEffect(availableReaction);
                }
                const doc = (_b = availableReaction === null || availableReaction === void 0 ? void 0 : availableReaction.select_animation) !== null && _b !== void 0 ? _b : await this.managers.appEmojiManager.getCustomEmojiDocument(reaction.document_id);
                if(!middleware()) {
                    return;
                }
                wrapSticker({
                    div: stickerWrapper,
                    doc,
                    width: 18,
                    height: 18,
                    skipRatio: 1,
                    needUpscale: true,
                    middleware,
                    group: this.chat.animationGroup,
                    withThumb: false,
                    needFadeIn: false
                }).then(({render}) => render).then((player) => {
                    assumeType(player);
                    const onFirstFrame = () => {
                        if(!middleware()) {
                            // debugger;
                            return;
                        }
                        hoverReaction.dataset.loaded = '1';
                        this.setHoverVisible(hoverReaction, true);
                    };
                    if(Array.isArray(player)) {
                        onFirstFrame();
                    }
                    else {
                        player.addEventListener('firstFrame', onFirstFrame, {once: true});
                    }
                    attachClickEvent(hoverReaction, (e) => {
                        cancelEvent(e); // cancel triggering selection
                        // * snapshot the hovered quick-reaction (instant flight source) + the
                        // * clean first-frame render that upgrades it
                        stashFlightSource(reaction, hoverReaction);
                        this.chat.sendReaction({
                            message: message,
                            reaction
                        });
                        this.unhoverPrevious();
                    }, {listenerSetter: this.listenerSetter});
                }, noop);
            });
        };
        this.unhoverPrevious = () => {
            const {hoverBubble, hoverReaction, hoverReply} = this;
            if(hoverBubble) {
                if(hoverReaction) {
                    this.setHoverVisible(hoverReaction, false, {isReaction: true});
                }
                if(hoverReply) {
                    this.setHoverVisible(hoverReply, false, {isReaction: false});
                }
                this.hoverBubble =
                    this.hoverReaction =
                    this.hoverReply =
                        undefined;
            }
        };
        this.onBubblesClick = async(e) => {
            var _a, _b, _c, _d, _e, _f, _g, _h, _j;
            // Previews are read-only — no media open, no jump-to-reply, no link follow, no
            // context menu. Belt-and-suspenders to the CSS `pointer-events: none` we put on
            // `.bubble` for preview mode.
            if(this.chat.isPreview)
                return;
            let target = e.target;
            if(findUpClassName(target, 'ugram-collapsed-bar')) {
                return;
            }
            let bubble = null, bubbleFullMid;
            try {
                bubble = findUpClassName(target, 'bubble');
                if(bubble) {
                    bubbleFullMid = getBubbleFullMid(bubble);
                }
            }
            catch(err) { }
            const stack = this.chat.appImManager.getStackFromElement(target);
            const additionalSetPeerProps = {stack};
            if(!bubble && !this.chat.selection.isSelecting) {
                const avatar = findUpClassName(target, 'bubbles-group-avatar');
                if(!avatar) {
                    return;
                }
                // const sponsoredContainer = findUpClassName(target, 'bubbles-group-sponsored');
                // if(sponsoredContainer) {
                //   if(sponsoredContainer.dataset.toCallback) {
                //     sponsoredContainer.querySelector<HTMLElement>('.webpage').click();
                //   }
                //   return;
                // }
                const route = routeConversationSenderAvatarTarget({
                    target: avatar,
                    presentation: getConversationUserProfilePresentation(mediaSizes.activeScreen),
                    openProfile: openInConversationUserProfile,
                    openConversation: (peerId) => {
                        this.chat.appImManager.setInnerPeer(Object.assign(Object.assign({}, additionalSetPeerProps), {peerId}));
                    },
                    showHiddenAccount: () => toastNew({langPackKey: 'HidAccount'})
                });
                if(route === 'profile') {
                    cancelEvent(e);
                }
                return;
            }
            if(!bubble) {
                return;
            }
            if(bubble.classList.contains('is-date') && findUpClassName(target, 'bubble-content')) {
                if(bubble.classList.contains('is-fake')) {
                    bubble = bubble.previousElementSibling;
                }
                if(bubble.classList.contains('is-sticky') && !this.chatInner.classList.contains('is-scrolling')) {
                    return;
                }
                for(const timestamp in this.dateMessages) {
                    const d = this.dateMessages[timestamp];
                    if(d.div === bubble) {
                        // Multi-select range only makes sense when the user can actually
                        // delete messages on both sides — otherwise the range pick is a
                        // dead-end UI.
                        const {peerId, threadId, monoforumThreadId} = this.chat;
                        const canDeleteDays = peerId.isUser() && !threadId && !monoforumThreadId;
                        showDatePickerPopup({
                            initDate: new Date(+timestamp),
                            onPick: this.onDatePick,
                            peerId,
                            canMultiSelect: canDeleteDays,
                            // When revoke is allowed, swap the multi-select primary action
                            // to a danger "Clear History" that gates on a confirmation.
                            multiSelectAction: canDeleteDays ? {
                                langKey: 'Calendar.ClearHistory',
                                isDanger: true,
                                callback: async(fromTs, toTs) => {
                                    const dayCount = Math.round((toTs - fromTs) / 86400);
                                    await confirmationPopup({
                                        descriptionLangKey: 'Calendar.ClearHistory.Confirm',
                                        descriptionLangArgs: [
                                            i18n('Calendar.ClearHistory.SelectedDays', [dayCount])
                                        ],
                                        button: {langKey: 'Delete', isDanger: true}
                                    });
                                    this.managers.appMessagesManager.flushHistory({
                                        peerId,
                                        justClear: true,
                                        revoke: true,
                                        minDate: fromTs,
                                        maxDate: toTs
                                    });
                                }
                            } : undefined
                        });
                        break;
                    }
                }
                return;
            }
            const timeEffect = findUpClassName(target, 'time-effect');
            if(timeEffect) {
                fireMessageEffectByBubble({timeEffect, bubble, e, scrollable: this.scrollable});
                return;
            }
            if(!IS_TOUCH_SUPPORTED && findUpClassName(target, 'time')) {
                this.chat.selection.toggleByElement(bubble);
                return;
            }
            const attachmentDiv = findUpClassName(target, 'attachment');
            if(bubble &&
                bubble.dataset.dice &&
                attachmentDiv) {
                const canSend = await this.chat.canSend('send_stickers');
                const emoticon = bubble.dataset.dice;
                setTimeout(() => {
                    const {close} = showTooltip({
                        element: attachmentDiv,
                        container: this.container,
                        vertical: 'top',
                        textElement: i18n(canSend ? 'Dice.Tooltip' : 'Dice.Tooltip.CantSend', [
                            wrapEmojiText(emoticon),
                            canSend ? anchorCallback(() => {
                                close();
                                this.managers.appMessagesManager.sendText(Object.assign(Object.assign({}, this.chat.getMessageSendingParams()), {text: emoticon}));
                            }) : undefined
                        ]),
                        auto: true
                    });
                }, 0);
                return;
            }
            // ! Trusted - due to audio autoclick
            if(this.chat.selection.isSelecting && e.isTrusted) {
                if(bubble.classList.contains('service') && bubbleFullMid === undefined) {
                    return;
                }
                cancelEvent(e);
                // console.log('bubble click', e);
                if(IS_TOUCH_SUPPORTED && this.chat.selection.selectedText) {
                    this.chat.selection.selectedText = undefined;
                    return;
                }
                // this.chatSelection.toggleByBubble(bubble);
                this.chat.selection.toggleByElement(findUpClassName(target, 'grouped-item') || bubble);
                return;
            }
            const contactDiv = findUpClassName(target, 'contact');
            if(contactDiv) {
                const peerId = contactDiv.dataset.peerId.toPeerId();
                if(peerId) {
                    this.chat.appImManager.setInnerPeer(Object.assign(Object.assign({}, additionalSetPeerProps), {peerId}));
                }
                else {
                    const phone = contactDiv.querySelector('.contact-number');
                    copyTextToClipboard(phone.innerText.replace(/\s/g, ''));
                    toastNew({langPackKey: 'PhoneCopied'});
                    cancelEvent(e);
                }
                return;
            }
            const callDiv = findUpClassName(target, 'bubble-call');
            if(callDiv) {
                this.chat.appImManager.callUser(this.peerId.toUserId(), callDiv.dataset.type);
                return;
            }
            const buyButton = findUpClassName(target, 'is-buy');
            if(buyButton) {
                cancelEvent(e);
                const message = this.chat.getMessage(bubbleFullMid);
                if(!message) {
                    return;
                }
                const media = message.media;
                const paidMedia = (media === null || media === void 0 ? void 0 : media._) === 'messageMediaPaidMedia' ? media : undefined;
                const inputInvoice = await this.managers.appPaymentsManager.getInputInvoiceByPeerId(message.peerId, message.mid);
                const popup = await PopupPayment.create({
                    message: message,
                    inputInvoice,
                    isReceipt: buyButton.classList.contains('is-receipt'),
                    paidMedia
                });
                if(paidMedia) {
                    popup.addEventListener('finish', async(result) => {
                        if(result === 'paid') {
                            showChatToast({
                                icon: 'cash_circle',
                                title: i18n('StarsMediaPurchaseCompleted'),
                                textElement: i18n('StarsMediaPurchaseCompletedInfo', [
                                    paidMedia.stars_amount,
                                    await wrapPeerTitle({peerId: message.fwdFromId || message.peerId})
                                ]),
                                duration: 5000
                            });
                        }
                    });
                }
                return;
            }
            const mediaSpoiler = findUpClassName(target, 'media-spoiler-container');
            if(mediaSpoiler) {
                onMediaSpoilerClick({
                    event: e,
                    mediaSpoiler
                });
                return;
            }
            const reactionElement = findUpTag(target, 'REACTION-ELEMENT');
            if(reactionElement) {
                if(findUpClassName(target, 'tooltip')) {
                    return;
                }
                cancelEvent(e);
                if(reactionElement.classList.contains('is-inactive')) {
                    return;
                }
                const reactionsElement = reactionElement.parentElement;
                const reactionCount = reactionsElement.getReactionCount(reactionElement);
                const {reaction} = reactionCount;
                if(reactionsElement.getType() === ReactionLayoutType.Tag) {
                    if(!rootScope.premium) {
                        PopupPremium.show({feature: 'saved_tags'});
                        return;
                    }
                    const search = this.chat.searchSignal();
                    if(reactionsEqual(search === null || search === void 0 ? void 0 : search.reaction, reaction)) {
                        this.chat.contextMenu.onContextMenu(e);
                        return;
                    }
                    this.chat.initSearch({reaction: reaction});
                }
                else {
                    const message = reactionsElement.getContext();
                    this.chat.sendReaction({message, reaction});
                }
                return;
            }
            const stickerEmojiEl = findUpAttribute(target, 'data-sticker-emoji');
            if(stickerEmojiEl &&
                stickerEmojiEl.parentElement.querySelectorAll('[data-sticker-emoji]').length === 1 &&
                bubble.classList.contains('emoji-big')) {
                this.chat.appImManager.onEmojiStickerClick({
                    event: e,
                    container: stickerEmojiEl,
                    managers: this.managers,
                    middleware: this.getMiddleware(),
                    peerId: this.peerId
                }).then((firedAnimation) => {
                    if(firedAnimation) {
                        return;
                    }
                    this.openEmojiPackByTarget(stickerEmojiEl);
                });
                return;
            }
            else if(stickerEmojiEl) {
                this.openEmojiPackByTarget(stickerEmojiEl);
                return;
            }
            const quoteDiv = findUpClassName(target, 'quote-like-collapsable');
            if(quoteDiv) {
                const isGood = onQuoteClick(e, quoteDiv, this.scrollable, () => this.createScrollSaver(true));
                if(isGood) {
                    return;
                }
            }
            const commentsDiv = findUpClassName(target, 'replies');
            if(commentsDiv) {
                await this.handleRepliesClick(bubbleFullMid, additionalSetPeerProps);
                return;
            }
            const via = findUpClassName(target, 'is-via');
            if(via) {
                const el = via.querySelector('.peer-title');
                if(target === el || findUpAsChild(target, el)) {
                    if(this.chat.input.canSendPlain()) {
                        const message = el.innerText + ' ';
                        this.managers.appDraftsManager.setDraft(this.peerId, this.chat.threadId, message);
                    }
                    cancelEvent(e);
                    return;
                }
            }
            const peerIdentity = findUpClassName(target, 'peer-title') || findUpAvatar(target);
            const nameDiv = peerIdentity ||
                findUpClassName(target, 'forwarded-header-source') ||
                findUpClassName(target, 'selector-user') ||
                findUpAttribute(target, 'data-saved-from') ||
                findUpAttribute(target, 'data-follow');
            if(nameDiv && nameDiv !== bubble) {
                target = nameDiv || target;
                const peerIdStr = target.dataset.peerId || target.getAttribute('peer') || target.dataset.key || target.dataset.follow /*  || (target as AvatarElement).peerId */;
                const savedFrom = target.dataset.savedFrom;
                if(typeof (peerIdStr) === 'string' || savedFrom) {
                    cancelEvent(e);
                    if(savedFrom) {
                        const {peerId, mid} = splitFullMid(savedFrom);
                        if(target.classList.contains('is-receipt-link')) {
                            const message = await this.managers.appMessagesManager.getMessageByPeer(peerId.toPeerId(), +mid);
                            if(message) {
                                const inputInvoice = await this.managers.appPaymentsManager.getInputInvoiceByPeerId(message.peerId, message.mid);
                                PopupPayment.create({
                                    message: message,
                                    inputInvoice,
                                    isReceipt: true
                                });
                            }
                        }
                        else if(target.classList.contains('is-game-link')) {
                            const gameMessage = await this.managers.appMessagesManager.getMessageByPeer(peerId.toPeerId(), +mid);
                            if((gameMessage === null || gameMessage === void 0 ? void 0 : gameMessage._) === 'message') {
                                this.chat.appImManager.playGame(gameMessage);
                            }
                        }
                        else {
                            this.chat.appImManager.setInnerPeer(Object.assign(Object.assign({}, additionalSetPeerProps), {peerId: peerId.toPeerId(), lastMsgId: +mid}));
                        }
                    }
                    else {
                        const peerId = peerIdStr.toPeerId();
                        const {mid} = splitFullMid(getBubbleFullMid(bubble) || EMPTY_FULL_MID);
                        if(peerId !== NULL_PEER_ID) {
                            const isPeerModalTarget = nameDiv === peerIdentity ||
                                Boolean(target.dataset.follow) ||
                                nameDiv.classList.contains('forwarded-header-source');
                            if(tryOpenInConversationUserProfile({
                                peerId,
                                presentation: getConversationUserProfilePresentation(mediaSizes.activeScreen),
                                isPeerIdentity: isPeerModalTarget,
                                openProfile: openInConversationUserProfile
                            })) {
                                return;
                            }
                            const chat = this.chat.peer;
                            const linkedChat = (chat === null || chat === void 0 ? void 0 : chat._) === 'channel' && ((_a = chat === null || chat === void 0 ? void 0 : chat.pFlags) === null || _a === void 0 ? void 0 : _a.monoforum) && (chat === null || chat === void 0 ? void 0 : chat.linked_monoforum_id) ?
                                apiManagerProxy.getChat(chat.linked_monoforum_id) :
                                undefined;
                            const shouldOpenAsMonoforum = this.chat.isMonoforum && this.chat.canManageDirectMessages && peerId !== ((_b = linkedChat === null || linkedChat === void 0 ? void 0 : linkedChat.id) === null || _b === void 0 ? void 0 : _b.toPeerId());
                            this.chat.appImManager.setInnerPeer(Object.assign(Object.assign({}, additionalSetPeerProps), {peerId: shouldOpenAsMonoforum ? this.peerId : peerId, monoforumThreadId: shouldOpenAsMonoforum ? peerId : undefined}));
                            this.chat.appImManager.clickIfSponsoredMessage(bubble.message);
                        }
                        else {
                            toastNew({langPackKey: 'HidAccount'});
                        }
                    }
                }
                return;
            }
            // this.log('chatInner click:', target);
            // const isVideoComponentElement = target.tagName === 'SPAN' && findUpClassName(target, 'media-container');
            /* if(isVideoComponentElement) {
              const video = target.parentElement.querySelector('video') as HTMLElement;
              if(video) {
                video.click(); // hot-fix for time and play button
                return;
              }
            } */
            if(bubble.classList.contains('sticker') && target.parentElement.classList.contains('attachment')) {
                const message = this.resolveBubbleMessage(bubble, bubbleFullMid);
                const doc = (_c = message === null || message === void 0 ? void 0 : message.media) === null || _c === void 0 ? void 0 : _c.document;
                if(doc === null || doc === void 0 ? void 0 : doc.stickerSetInput) {
                    showStickersPopup(doc.stickerSetInput, undefined, this.chat.input);
                }
                return;
            }
            let pollOptionEl;
            if(target.closest('.poll-option-sticker') && (pollOptionEl = target.closest('[data-poll-option-idx]'))) {
                const message = this.chat.getMessage(bubbleFullMid);
                const idx = +((_d = pollOptionEl.dataset.pollOptionIdx) !== null && _d !== void 0 ? _d : 0);
                if(idx !== undefined && (message === null || message === void 0 ? void 0 : message._) === 'message' && ((_e = message.media) === null || _e === void 0 ? void 0 : _e._) === 'messageMediaPoll') {
                    const {poll} = await this.managers.appPollsManager.getPoll(message.media.poll.id);
                    const answer = (_f = poll === null || poll === void 0 ? void 0 : poll.answers) === null || _f === void 0 ? void 0 : _f[idx];
                    if(((_g = answer.media) === null || _g === void 0 ? void 0 : _g._) === 'messageMediaDocument' && ((_h = answer.media.document) === null || _h === void 0 ? void 0 : _h._) === 'document' && ((_j = answer.media.document) === null || _j === void 0 ? void 0 : _j.stickerSetInput)) {
                        showStickersPopup(answer.media.document.stickerSetInput, undefined, this.chat.input);
                    }
                }
            }
            const videoMini = findUpClassName(target, 'media-video-mini');
            if(videoMini && false) {
                if(findUpClassName(target, 'video-to-viewer')) {
                    if(this.checkTargetForMediaViewer(videoMini.querySelector('video'), e)) {
                        cancelClickOrNextIfNotClick(e);
                        return;
                    }
                }
                else if(findUpClassName(target, 'media-photo')) {
                    simulateClickEvent(videoMini.querySelector('video'));
                }
                cancelEvent(e);
                // if(findUpClassName(target, 'ckin__controls')) {
                //   return;
                // }
                // // console.log('video click', e);
                // cancelEvent(e);
                return;
            }
            if(this.checkTargetForMediaViewer(target, e)) {
                cancelClickOrNextIfNotClick(e);
                return;
            }
            const webPageContainer = findUpClassName(target, 'webpage');
            if(webPageContainer) {
                if(findUpClassName(target, 'webpage-name-tip')) {
                    return;
                }
                if(findUpClassName(target, 'webpage-preview-resizer')) {
                    if(!(e.metaKey || e.ctrlKey)) {
                        e.preventDefault();
                        return;
                    }
                }
                this.dispatchWebPageClick(webPageContainer, e);
                return;
            }
            if(['IMG', 'DIV', 'SPAN'].indexOf(target.tagName) === -1)
                target = findUpTag(target, 'DIV');
            if(['DIV', 'SPAN'].indexOf(target.tagName) !== -1 /*  || target.tagName === 'A' */) {
                if(target.classList.contains('goto-original')) {
                    const savedFrom = bubble.dataset.savedFrom;
                    const {peerId, mid} = splitFullMid(savedFrom);
                    this.chat.appImManager.setInnerPeer(Object.assign(Object.assign({}, additionalSetPeerProps), {peerId: peerId.toPeerId(), lastMsgId: +mid}));
                    return;
                }
                else if(target.classList.contains('forward')) {
                    if(bubble.classList.contains('is-ugram-deleted')) {
                        return;
                    }
                    const message = this.chat.getMessage(bubbleFullMid);
                    if(!message) {
                        return;
                    }
                    showForwardPopup({
                        [this.peerId]: await this.managers.appMessagesManager.getMidsByMessage(message)
                    });
                    // appSidebarRight.forwardTab.open([mid]);
                    return;
                }
                let isReplyClick = false;
                try {
                    isReplyClick = !!e.target.closest('.reply, .bubble.service.is-reply');
                }
                catch(err) { }
                if(isReplyClick && bubble.classList.contains('is-reply') /*  || bubble.classList.contains('forwarded') */) {
                    let replyTo;
                    let message;
                    if(this.chat.type === ChatType.Logs) {
                        const log = this.logsByBubble.get(bubble);
                        const entry = this.resolveAdminLogUnsafe({log, noJsx: true});
                        if(entry.type !== 'default' || entry.message._ !== 'message')
                            return;
                        message = entry.message;
                        replyTo = entry.message.reply_to;
                    }
                    else {
                        message = this.resolveBubbleMessage(bubble, bubbleFullMid);
                        replyTo = message === null || message === void 0 ? void 0 : message.reply_to;
                    }
                    if(!replyTo) {
                        return;
                    }
                    if(replyTo._ === 'messageReplyStoryHeader') {
                        const target = bubble.querySelector('.reply-media');
                        const peerId = getPeerId(replyTo.peer);
                        createStoriesViewerWithPeer({
                            target: () => target,
                            peerId,
                            id: replyTo.story_id
                        });
                        return;
                    }
                    if(replyTo.reply_to_msg_deleted) {
                        toastNew({langPackKey: 'DeletedMessageToast'});
                        return;
                    }
                    let replyToMid = replyTo.reply_to_msg_id;
                    if(!replyToMid) {
                        toastNew({langPackKey: replyTo.pFlags.quote ? 'QuotePrivate' : 'ReplyPrivate'});
                        return;
                    }
                    let replyToPeerId = replyTo.reply_to_peer_id ?
                        getPeerId(replyTo.reply_to_peer_id) :
                        this.chat.type === ChatType.Logs ?
                            this.peerId :
                            message.peerId;
                    if(this.chat.type === ChatType.Discussion && !this.chat.isForum) {
                        const historyResult = await this.managers.appMessagesManager.getHistory({
                            peerId: replyToPeerId,
                            threadId: this.chat.threadId,
                            limit: 1,
                            offsetId: 1,
                            addOffset: -1
                        });
                        const message = this.chat.getMessageByPeer(replyToPeerId, historyResult.history[0]);
                        const fwdFrom = message.fwd_from;
                        if((fwdFrom === null || fwdFrom === void 0 ? void 0 : fwdFrom.channel_post) === replyToMid) {
                            replyToMid = message.mid;
                            replyToPeerId = message.peerId;
                        }
                    }
                    this.followStack.push(bubbleFullMid);
                    if(this.chat.type === ChatType.Logs) {
                        let existingMessage;
                        replyToMid = await this.managers.appMessagesIdsManager.generateMessageId(replyToMid, this.chat.isChannel ? this.peerId.toChatId() : undefined);
                        try {
                            existingMessage = await this.managers.appMessagesManager.reloadMessage(replyToPeerId, replyToMid);
                        }
                        catch(_k) { }
                        if(!existingMessage) {
                            const existingLogBubble = this.logsBubbleByMid.get(replyToMid);
                            if(!existingLogBubble)
                                return;
                            this.scrollToBubble(existingLogBubble.element, 'center');
                            this.highlightBubble(existingLogBubble.element);
                            return;
                        }
                    }
                    this.chat.appImManager.setInnerPeer(Object.assign(Object.assign({}, additionalSetPeerProps), {peerId: replyToPeerId, lastMsgId: replyToMid, pollOption: replyTo.poll_option,
                        // * only a manual quote points at a specific part of the message
                        highlight: replyTo.pFlags.quote && replyTo.quote_text ? {
                            type: 'quote',
                            text: replyTo.quote_text,
                            offset: replyTo.quote_offset
                        } : undefined, type: this.chat.type === ChatType.Logs ? undefined : this.chat.type, threadId: this.chat.threadId, monoforumThreadId: this.chat.monoforumThreadId}));
                    return;
                }
            }
            if(bubbleFullMid) {
                const message = this.chat.getMessage(bubbleFullMid);
                const action = message === null || message === void 0 ? void 0 : message.action;
                if((action === null || action === void 0 ? void 0 : action._) === 'messageActionBoostApply') {
                    PopupElement.createPopup(PopupBoost, this.peerId);
                    return;
                }
            }
        };
  },
  setReactionsHoverListeners() {
      this.listenerSetter.add(contextMenuController)('toggle', this.unhoverPrevious);
      this.listenerSetter.add(overlayCounter)('change', this.unhoverPrevious);
      this.listenerSetter.add(this.chat.selection)('toggle', this.unhoverPrevious);
      this.listenerSetter.add(this.container)('mousemove', this.onBubblesMouseMove);
  },
  setHoverVisible(hoverEl, visible, {isReaction = true} = {}) {
      if(!hoverEl) {
          return;
      }
      if(isReaction && hoverEl.parentElement) {
          hoverEl.parentElement.classList.toggle('hover-reaction-visible', visible);
      }
      SetTransition({
          element: hoverEl,
          className: 'is-visible',
          forwards: visible,
          duration: 120,
          onTransitionEnd: visible ? undefined : () => {
              hoverEl.remove();
              hoverEl.middlewareHelper?.destroy();
          },
          useRafs: visible ? 2 : 0
      });
  },
  dispatchWebPageClick(webPageContainer, event) {
      const target = event.target instanceof Element ? event.target : undefined;
      if(target === null || target === void 0 ? void 0 : target.closest('.webpage-name-tip'))
          return false;
      const playablePreview = target === null || target === void 0 ? void 0 : target.closest('.webpage-preview.is-playable-video');
      if(playablePreview) {
          const videoInfo = this.webPageVideoInfo && this.webPageVideoInfo.get(playablePreview);
          if(videoInfo && !(event && (event.metaKey || event.ctrlKey))) {
              if(event) {
                  cancelEvent(event);
              }
              playWebPageVideo(videoInfo);
              return true;
          }
      }
      if(target === null || target === void 0 ? void 0 : target.closest('.webpage-preview-resizer')) {
          if(!(event && (event.metaKey || event.ctrlKey))) {
              event.preventDefault();
              return false;
          }
      }
      const targetAnchor = (target === null || target === void 0 ? void 0 : target.closest('a')) || webPageContainer;
      const callback = webPageContainer.dataset.callback;
      if(callback) {
          window[callback](targetAnchor, event);
      }
      const webPageCallback = this.webPageClickCallbacks.get(webPageContainer);
      webPageCallback === null || webPageCallback === void 0 ? void 0 : webPageCallback(event);
      return true;
  }
};
