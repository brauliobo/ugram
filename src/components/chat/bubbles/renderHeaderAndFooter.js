import {avatarNew} from '@components/avatarNew';
import ButtonIcon from '@components/buttonIcon';
import {wrapRoundVideoBubble} from '@components/chat/bubbleParts/roundVideoBubble';
import {bindMessageForwardability} from '@components/chat/bubbleStateControllers';
import {shouldRenderGotoOriginalButton} from '@components/chat/forwardButton';
import {ChatType} from '@components/chat/chatType';
import {finalizeMessageAttachment} from '@components/chat/messageAttachmentLayout';
import {MessageRender} from '@components/chat/messageRender';
import placeEphemeralBadge, {shouldKeepSenderNameAcrossGroup, shouldRenderSenderNameWithEphemeralBadge} from '@components/chat/placeEphemeralBadge';
import {ReactionLayoutType} from '@components/chat/reaction';
import ReactionsElement, {getShownReactions} from '@components/chat/reactions';
import {applyScheduledBubbleCollapse} from '@components/chat/ugramHistory';
import {generateTail, getGuestChatViaFromId, isMessageForVerificationBot} from '@components/chat/utils';
import generateFakeIcon from '@components/generateFakeIcon';
import Icon from '@components/icon';
import {createNativeMessageSpoilerOverlay} from '@components/messageSpoilerOverlay/native';
import {setPeerColorToElement} from '@components/peerColors';
import PeerTitle from '@components/peerTitle';
import PopupPremium from '@components/popups/premium';
import wrapParticipantRank from '@components/wrappers/participantRank';
import {IS_FIREFOX} from '@environment/userAgent';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import setInnerHTML, {setDirection} from '@helpers/dom/setInnerHTML';
import I18n, {i18n} from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import {USER_REACTIONS_INLINE, appendBubbleTime, createForwardedHeader, makeFullMid, shouldShowBubbleSenderName, shouldShowSenderNameAboveForward} from '@components/chat/bubbles/shared';
import backend from '@backend';
import {ReplyHeaderKind, SpecialPeerKind} from '@backend/model';
import {NULL_PEER_ID} from '@backend/constants';

export const BubblesRenderHeaderAndFooterMixin = {
  async renderMessageHeaderAndFooter(state) {
    var _v;
    const {
      _isForwardOfForward,
      bubble,
      bubbleContainer,
      canTranslate,
      context,
      fwdFrom,
      fwdFromId,
      globalMediaDeferred,
      groupedMids,
      hasPostAuthor,
      hasReactions,
      invertMedia,
      isEphemeral,
      isMessage,
      isMessageEmpty,
      isOut,
      isRound,
      isSponsored,
      loadPromises,
      logId,
      message,
      messageDiv,
      messageWithReplies,
      middleware,
      our,
      previewOnly,
      processedWebPage,
      reactionsMessage,
      replyTo,
      ret,
      searchContext,
      sponsoredMessage,
      storyFromPeerId,
      timeSpan,
      topicNameButtonContainer,
      withReplies,
      wrapOptions
    } = state;
    const msgModel = backend.model.message;
    const peerModel = backend.model.peer;
    let {nameContainer} = state;
        const isFloatingTime = timeSpan && ((isMessageEmpty && !context.mediaRequiresMessageDiv) || (invertMedia && !processedWebPage));
        if(isMessageEmpty && !context.mediaRequiresMessageDiv) {
            messageDiv.remove();
            bubble.classList.add('is-message-empty');
        }
        else {
            if(context.attachmentDiv) {
                finalizeMessageAttachment({messageDiv, attachment: context.attachmentDiv, invertMedia});
            }
        }
        if(isFloatingTime) {
            timeSpan.classList.add('is-floating');
            bubble.classList.add('has-floating-time');
            // bubble.timeAppenders = [];
            appendBubbleTime(bubble, bubbleContainer, () => bubbleContainer.append(timeSpan));
        }
        if(context.isStandaloneMedia) {
            bubble.classList.add('just-media');
        }
        if(sponsoredMessage) {
            const canReport = msgModel.canReport(sponsoredMessage);
            const buttons = document.createElement('div');
            buttons.classList.add('bubble-beside-button', 'bubble-beside-button-top');
            let hideButton;
            if(canReport) {
                buttons.classList.add('bubble-sponsored-buttons');
                hideButton = ButtonIcon('close bubble-sponsored-buttons-button', {noRipple: true});
                const hr = document.createElement('div');
                hr.classList.add('bubble-sponsored-buttons-delimiter');
                const menu = ButtonIcon('more bubble-sponsored-buttons-button', {noRipple: true});
                buttons.append(hideButton, hr, menu);
                attachClickEvent(menu, (e) => {
                    this.chat.contextMenu.onContextMenu(e);
                });
            }
            else {
                hideButton = buttons;
                hideButton.append(Icon('close'));
                buttons.classList.add('bubble-sponsored-hide');
            }
            bubbleContainer.prepend(buttons);
            bubble.classList.add('with-beside-button');
            attachClickEvent(hideButton, () => {
                PopupPremium.show({feature: 'no_ads'});
            });
        }
        let savedFrom = '';
        if(context.isStandaloneMedia || !isOut || message.fwdFromId) {
            setPeerColorToElement({
                peerId: message.fwdFromId || backend.model.message.senderPeerId(message),
                element: bubble,
                messageHighlighting: context.isStandaloneMedia,
                colorAsOut: isOut,
                color: sponsoredMessage === null || sponsoredMessage === void 0 ? void 0 : sponsoredMessage.color
            });
        }
        const showNameForVerificationCodes = isMessageForVerificationBot(message) && !msgModel.isClientOnly(message);
        const iPostedAsSomeoneElse = backend.model.message.senderPeerId(message) !== backend.session.peekMyId() && !this.chat.isMonoforum;
        // * a guest-chat message shows "<bot> for <visitor>" and the bot's avatar, even in a 1-on-1
        const guestChatViaFromId = getGuestChatViaFromId(message);
        const needName = shouldShowBubbleSenderName({
            chat: this.chat,
            message,
            isOut,
            isSponsored,
            storyFromPeerId,
            guestChatViaFromId,
            replyTo,
            showNameForVerificationCodes
        });
        let nameDiv;
        if(needName || fwdFrom || replyTo || topicNameButtonContainer) { // chat
            let title;
            let titleVia;
            let noColor;
            let senderTitleElement;
            const peerIdForColor = backend.model.message.senderPeerId(message);
            const isForwardFromChannel = msgModel.isForwardFromSenderChannel(message);
            const fwdFromName = msgModel.fwdFromName(message);
            const hasTwoTitles = _isForwardOfForward && !isOut && fwdFrom?.fromName && fwdFrom?.savedSenderName;
            let mustHaveName = shouldKeepSenderNameAcrossGroup(isEphemeral, isOut) ||
                !!(message.viaBotId /*  || topicNameButtonContainer */) ||
                storyFromPeerId;
            const isHidden = !!(fwdFrom && (!fwdFrom.fromPeerId || fwdFromName));
            if(message.viaBotId) {
                titleVia = document.createElement('span');
                const viaUsername = backend.model.peer.activeUsernames(await backend.peers.get(message.viaBotId))[0] || '';
                titleVia.innerText = '@' + viaUsername;
                titleVia.classList.add('peer-title');
            }
            let isForward = !!(storyFromPeerId || fwdFromId || fwdFrom) && !showNameForVerificationCodes;
            if(isForward && this.chat.type === ChatType.Saved && fwdFromId === backend.session.peekMyId()) {
                isForward = false;
            }
            if(isHidden && !fwdFromId) {
                title = document.createElement('span');
                title.classList.add('peer-title');
                setInnerHTML(title, wrapEmojiText(fwdFrom.fromName || fwdFromName));
                bubble.classList.add('hidden-profile');
            }
            else {
                const titlePeerId = storyFromPeerId || fwdFromId || backend.model.message.senderPeerId(message);
                title = this.createTitle(titlePeerId, wrapOptions, isForward).element;
            }
            let replyContainer;
            if(isMessage &&
                (msgModel.replyHeaderKind(message) === ReplyHeaderKind.STORY || (message.reply_to_mid &&
                    message.reply_to_mid !== this.chat.threadId &&
                    message.reply_to_mid !== replyTo?.topId) || replyTo?.forwardInfo) &&
                (!this.chat.isAllMessagesForum && !this.chat.isBotforum || this.chat.type === ChatType.Logs || replyTo?.topId)) {
                replyContainer = await MessageRender.setReply({
                    chat: this.chat,
                    bubble,
                    bubbleContainer,
                    logId,
                    message,
                    appendCallback: (container) => {
                        nameContainer.prepend(container);
                        if(!isMessageEmpty && (!context.attachmentDiv || invertMedia)) {
                            container.classList.add('mb-shorter');
                        }
                        if(context.attachmentDiv) {
                            context.attachmentDiv.classList.add('no-brt');
                        }
                    },
                    middleware,
                    lazyLoadQueue: this.lazyLoadQueue,
                    needUpdate: this.needUpdate,
                    isStandaloneMedia: context.isStandaloneMedia,
                    isOut
                });
            }
            // this.log(title);
            if(isForward) {
                const isRegularSaved = this.peerId === backend.session.peekMyId() && (!this.chat.threadId || !msgModel.isForwardOfForward(message) /* !isOut || this.chat.threadId === fwdFromId */);
                if(!isRegularSaved && !isForwardFromChannel) {
                    bubble.classList.add('forwarded');
                }
                if(message.savedFrom) {
                    savedFrom = message.savedFrom;
                    title.dataset.savedFrom = savedFrom;
                }
                nameDiv = document.createElement('div');
                const titlePeerId = storyFromPeerId || fwdFromId;
                title.dataset.peerId = '' + (titlePeerId || NULL_PEER_ID);
                const isSimpleForwardTitle = (isRegularSaved || peerModel.specialKind(this.peerId) === SpecialPeerKind.REPLIES || isForwardFromChannel) &&
                    !context.isStandaloneMedia &&
                    !hasTwoTitles &&
                    !_isForwardOfForward &&
                    !storyFromPeerId;
                if(isSimpleForwardTitle) {
                    nameDiv.classList.add('colored-name');
                    nameDiv.append(title);
                    if(!(isHidden && !fwdFromId)) {
                        senderTitleElement = title;
                    }
                }
                else {
                    mustHaveName || (mustHaveName = true);
                    bubble.classList.remove('hide-name');
                    nameDiv.classList.add('has-forwarded-header');
                    let avatarNode;
                    if(titlePeerId) {
                        const avatar = avatarNew({
                            middleware,
                            size: 16,
                            lazyLoadQueue: this.lazyLoadQueue,
                            peerId: titlePeerId,
                            isDialog: false
                        });
                        avatar.node.classList.add('bubble-name-forwarded-avatar', 'forwarded-header-avatar');
                        avatarNode = avatar.node;
                    }
                    else {
                        title.classList.add('text-normal');
                    }
                    const forwardedHeader = createForwardedHeader({
                        title,
                        titlePeerId,
                        savedFrom,
                        postAuthor: fwdFrom?.postAuthor,
                        storyFromPeerId,
                        isHidden: isHidden && !fwdFromId,
                        avatarNode
                    });
                    nameDiv.append(forwardedHeader);
                    if(hasTwoTitles) {
                        let firstTitle;
                        if(fwdFromName) {
                            firstTitle = document.createElement('span');
                            firstTitle.classList.add('peer-title');
                            firstTitle.style.color = 'var(--message-primary-color)';
                            firstTitle.dataset.peerId = '' + NULL_PEER_ID;
                            firstTitle.append(wrapEmojiText(fwdFromName));
                        }
                        else {
                            const peerId = fwdFrom.savedSenderPeerId;
                            const {element, textColorProperty} = this.createTitle(peerId, wrapOptions, false);
                            if(textColorProperty) {
                                element.style.color = `rgb(var(--${textColorProperty}))`;
                            }
                            firstTitle = element;
                        }
                        const line = document.createElement('div');
                        line.classList.add('name-first-line');
                        line.append(firstTitle);
                        nameDiv.prepend(line);
                    }
                    else if(shouldShowSenderNameAboveForward({
                        needName,
                        message,
                        isOut,
                        iPostedAsSomeoneElse,
                        isRegularSaved,
                        isForwardFromChannel,
                        chatPeerId: this.peerId
                    })) {
                        const {element: senderTitle, textColorProperty} = this.createTitle(backend.model.message.senderPeerId(message), wrapOptions, false);
                        senderTitle.dataset.peerId = '' + backend.model.message.senderPeerId(message);
                        if(textColorProperty && !our) {
                            senderTitle.style.color = `rgb(var(--${textColorProperty}))`;
                        }
                        const senderLine = document.createElement('div');
                        senderLine.classList.add('name-first-line', 'name-sender');
                        senderLine.dataset.peerId = '' + backend.model.message.senderPeerId(message);
                        senderLine.append(senderTitle);
                        const senderPeer = backend.peers.peek(backend.model.message.senderPeerId(message));
                        const isSenderScam = peerModel.isScam(senderPeer);
                        if(isSenderScam || peerModel.isFake(senderPeer)) {
                            senderLine.append(generateFakeIcon(isSenderScam));
                        }
                        nameDiv.prepend(senderLine);
                        senderTitleElement = senderTitle;
                    }
                }
            }
            else if(!message.viaBotId) {
                if(shouldRenderSenderNameWithEphemeralBadge(!!needName, context.isStandaloneMedia, isEphemeral)) {
                    nameDiv = document.createElement('div');
                    nameDiv.append(title);
                    senderTitleElement = title;
                    if(!noColor) {
                        const peer = backend.peers.peek(peerIdForColor);
                        const isPeerScam = peerModel.isScam(peer);
                        if(isPeerScam || peerModel.isFake(peer)) {
                            nameDiv.append(generateFakeIcon(isPeerScam));
                        }
                        if(!our) {
                            nameDiv.classList.add('colored-name');
                        }
                        nameDiv.dataset.peerId = '' + peerIdForColor;
                    }
                }
                else /* if(!message.reply_to_mid) */ {
                    bubble.classList.add('hide-name');
                }
            }
            if(message.viaBotId) {
                if(!nameDiv) {
                    nameDiv = document.createElement('div');
                }
                else {
                    nameDiv.append(' ');
                }
                const span = document.createElement('span');
                span.append(i18n('ViaBot'), ' ', titleVia);
                span.classList.add('is-via');
                nameDiv.append(span);
            }
            // * append "for <visitor>" after the guest bot's name; the visitor title opens its profile on click.
            // * plain first name, no premium/status icons — those add `.peer-title.with-icons` (display: flex,
            // * i.e. block), which would drop the visitor onto its own line
            if(guestChatViaFromId) {
                if(!nameDiv) {
                    nameDiv = document.createElement('div');
                }
                else {
                    nameDiv.append(' ');
                }
                const visitorTitle = new PeerTitle({peerId: guestChatViaFromId, onlyFirstName: true, wrapOptions}).element;
                const span = document.createElement('span');
                span.classList.add('is-guest-chat-for');
                span.append(i18n('GuestChatFor'), ' ', visitorTitle);
                nameDiv.append(span);
                bubble.classList.remove('hide-name');
            }
            if(topicNameButtonContainer) {
                if(context.isStandaloneMedia) {
                    topicNameButtonContainer.classList.add('floating-part');
                }
                else {
                    if(!nameDiv) {
                        nameDiv = document.createElement('div');
                    }
                    nameDiv.append(topicNameButtonContainer);
                    bubble.classList.remove('hide-name');
                }
            }
            if(nameDiv && !bubble.classList.contains('hide-name')) {
                nameDiv.classList.add('name');
                bubble.classList.add('has-name');
                setDirection(nameDiv);
                const updateMessageDiv = (insertedElement) => {
                    if(messageDiv && insertedElement.nextElementSibling === messageDiv) {
                        insertedElement.classList.add('next-is-message');
                    }
                };
                if(context.isStandaloneMedia) {
                    const newNameContainer = document.createElement('div');
                    newNameContainer.classList.add('name-with-reply', 'floating-part');
                    nameContainer.prepend(newNameContainer);
                    updateMessageDiv(newNameContainer);
                    nameContainer = newNameContainer;
                }
                else {
                    nameDiv.classList.add('floating-part');
                }
                nameContainer.prepend(nameDiv);
                if(!context.isStandaloneMedia) {
                    updateMessageDiv(nameDiv);
                }
                if(context.isStandaloneMedia && replyContainer) {
                    nameDiv.after(replyContainer);
                }
            }
            else if(context.isStandaloneMedia && replyContainer) {
                replyContainer.classList.add('floating-part');
            }
            const postAuthor = hasPostAuthor && msgModel.postAuthor(message);
            if(postAuthor && senderTitleElement) {
                this.wrapTitleAndRank(senderTitleElement, message, postAuthor);
            }
            else if(this.canShowRanks && senderTitleElement) {
                const processRank = () => {
                    const rank = this.ranks.get(backend.model.message.senderPeerId(message));
                    if(!rank && !msgModel.senderBoosts(message)) {
                        return;
                    }
                    this.wrapTitleAndRank(senderTitleElement, message, rank);
                };
                if(this.ranks) {
                    processRank();
                }
                else {
                    const processRanks = this.processRanks;
                    processRanks.add(processRank);
                    middleware.onDestroy(() => {
                        processRanks.delete(processRank);
                    });
                }
            }
            else if(this.chat.isMegagroup && !backend.model.message.senderPeerId(message).isUser() && message.views && senderTitleElement) {
                this.wrapTitleAndRank(senderTitleElement, message, 0);
            } /*  else if((message as Message.message).from_boosts_applied) {
              this.wrapTitleAndRank(firstElement, message as Message.message);
            } */
            if(topicNameButtonContainer && context.isStandaloneMedia) {
                if(!context.attachmentDiv) {
                    this.log.error('no attachment div?', bubble, message);
                    debugger;
                }
                else {
                    context.attachmentDiv.after(topicNameButtonContainer);
                }
            }
            if(mustHaveName) {
                bubble.classList.add('must-have-name');
            }
        }
        else {
            bubble.classList.add('hide-name');
        }
        if(this.chat.type === ChatType.Pinned) {
            savedFrom = makeFullMid(this.chat.peerId, backend.model.message.id(message));
        }
        const isThreadStarter = messageWithReplies && backend.model.message.id(messageWithReplies) === this.chat.threadId;
        if(isThreadStarter) {
            bubble.classList.add('is-thread-starter', 'is-group-last');
        }
        if(shouldRenderGotoOriginalButton({
            savedFrom,
            chatType: this.chat.type,
            peerId: this.peerId,
            myId: backend.session.peekMyId(),
            fwdFrom,
            isGroup: this.chat.isAnyGroup
        })) {
            const goto = document.createElement('div');
            goto.classList.add('bubble-beside-button', 'with-hover', 'goto-original');
            goto.append(Icon('arrow_next'));
            bubbleContainer.append(goto);
            bubble.dataset.savedFrom = savedFrom;
            bubble.classList.add('with-beside-button');
        }
        if(isEphemeral) {
            const badge = this.createEphemeralBadge(message, wrapOptions);
            placeEphemeralBadge(bubbleContainer, nameDiv, badge, context.isStandaloneMedia);
        }
        bubble.classList.add(isOut ? 'is-out' : 'is-in');
        // * reserve room for the forced guest-bot avatar in 1-on-1 chats (group chats already indent)
        if(guestChatViaFromId) {
            bubble.classList.add('is-guest-chat');
            // * explain what a guest bot is when its first message scrolls into view — up to twice, like iOS.
            // * iOS shows this in any chat type (not just 1-on-1), so there's no peer-type gate here
            if(this.observer && !this.guestChatHintShown && (this.chat.appSettings.seenTooltips.guestBotPrivacy || 0) < 2) {
                this.observer.observe(bubble, this.guestChatHintObserverCallback);
            }
        }
        if(withReplies) {
            const isFooter = MessageRender.renderReplies({
                bubble,
                bubbleContainer,
                message: messageWithReplies,
                messageDiv,
                loadPromises,
                lazyLoadQueue: this.lazyLoadQueue,
                middleware
            });
            if(isFooter) {
                context.canHaveTail = true;
            }
            else {
                bubble.classList.add('with-beside-replies');
            }
        }
        else if(isMessage && message.replies && this.chat.isAnyGroup) {
            const replies = message.replies;
            this.setBubbleRepliesCount(bubble, replies.replies);
        }
        if(!previewOnly && hasReactions && this.chat.type !== ChatType.Logs) {
            this.appendReactionsElementToBubble(bubble, message, reactionsMessage, undefined, loadPromises);
        }
        if(context.canHaveTail && !isRound) {
            bubble.classList.add('can-have-tail');
        }
        if(context.canHaveTail || isRound) {
            bubbleContainer.append(generateTail());
        }
        if(!previewOnly && (context.isOutgoing || message.error || (our && (this.peerId !== backend.session.peekMyId() || isOut)))) {
            const alwaysRead = msgModel.isOutAlwaysRead(backend.peers.peek(this.peerId), message, backend.session.peekMyId());
            const isUnread = msgModel.isUnread(message);
            if(!isEphemeral && !alwaysRead && (isUnread || context.isOutgoing))
                this.unreadOut.add(backend.model.message.id(message));
            let status;
            if(message.error)
                status = 'error';
            else if(context.isOutgoing)
                status = 'sending';
            else if(isEphemeral)
                status = 'sent';
            else
                status = (!alwaysRead && isUnread) || msgModel.isScheduled(message) ? 'sent' : 'read';
            if(isOut || (status !== 'sent' && status !== 'read')) {
                this.setBubbleSendingStatus(bubble, status, true, message);
            }
        }
        if(!previewOnly && isMessage && msgModel.isScheduled(message)) {
            applyScheduledBubbleCollapse(bubble, message);
        }
        const existingCollapsedBar = bubbleContainer.querySelector(':scope > .ugram-collapsed-bar');
        if(existingCollapsedBar && bubbleContainer.firstElementChild !== existingCollapsedBar) {
            bubbleContainer.prepend(existingCollapsedBar);
        }
        if(isMessage) {
            const registry = message.peerId === this.peerId ?
                (this.forwardabilityCallbacks || (this.forwardabilityCallbacks = new Map())) :
                undefined;
            bindMessageForwardability({
                bubble,
                eventSource: backend.events,
                getFullPeer: () => this.chat.fullPeer(),
                getPeer: peerId => backend.peers.peek(peerId),
                message,
                middleware,
                registry
            });
        }
        if(!isEphemeral && !previewOnly && isMessage && message.effect && (context.isInUnread || context.isOutgoing)) {
            this.observer.observe(bubble, this.messageEffectObserverCallback);
        }
        if(isRound) {
            wrapRoundVideoBubble({
                bubble,
                message: message,
                globalMediaDeferred,
                searchContext
            });
        }
        if(!previewOnly && this.sponsoredAfterMids.size > 0) {
            const sponsoredMessageAfterMid = groupedMids ? groupedMids.find(it => this.sponsoredAfterMids.has(it)) : backend.model.message.id(message);
            const sponsoredMessage = this.sponsoredAfterMids.get(sponsoredMessageAfterMid);
            if(sponsoredMessage) {
                const sponsoredBubblePromise = this.safeRenderMessage({
                    message: sponsoredMessage,
                    reverse: false,
                    updatePosition: false,
                    processResult: async(res) => {
                        const bubble = (await res).bubble;
                        bubble.message = sponsoredMessage;
                        ret.bubble.appendChild(bubble);
                        return res;
                    },
                    canAnimateLadder: true
                });
                ret.promises.push(sponsoredBubblePromise);
            }
        }
        this.addMessageSpoilerOverlay({
            mid: backend.model.message.id(message),
            messageDiv,
            middleware,
            loadPromises,
            canTranslate
        });
  },
  async addMessageSpoilerOverlay({mid, messageDiv, middleware, loadPromises, canTranslate}) {
      if(IS_FIREFOX)
          return; // Firefox has very poor performance when drawing on canvas
      if(canTranslate && loadPromises)
          await Promise.all(loadPromises); // TranslatableMessage delays the moment when content appears in the DOM
      if(!messageDiv.querySelector('.spoiler-text'))
          return;
      const spoilerOverlay = createNativeMessageSpoilerOverlay({
          mid: mid,
          messageElement: messageDiv,
          parentElement: messageDiv,
          animationGroup: this.chat.animationGroup,
          middleware
      });
      messageDiv.append(spoilerOverlay.element);
      middleware.onDestroy(() => {
          spoilerOverlay.dispose();
      });
      await Promise.all(loadPromises);
      spoilerOverlay.controls.update(); // For chats that have custom theme differing from the one from settings
  },
  appendReactionsElementToBubble(bubble, message, reactionsMessage, changedResults, loadPromises) {
      if(this.peerId.isUser() && USER_REACTIONS_INLINE /*  || true */) {
          return;
      }
      if(!reactionsMessage || !getShownReactions(reactionsMessage)?.results.length) {
          return;
      }
      // message = this.appMessagesManager.getMessageWithReactions(message);
      const reactionsElement = new ReactionsElement();
      reactionsElement.init({
          context: reactionsMessage,
          type: ReactionLayoutType.Block,
          middleware: bubble.middlewareHelper.get(),
          animationGroup: this.chat.animationGroup,
          lazyLoadQueue: this.lazyLoadQueue
      });
      reactionsElement.render(changedResults);
      if(bubble.classList.contains('has-floating-time') || bubble.classList.contains('service')) {
          bubble.querySelector('.bubble-content-wrapper').append(reactionsElement);
      }
      else {
          const timeSpan = bubble.timeSpan;
          const messageDiv = bubble.querySelector('.message');
          appendBubbleTime(bubble, reactionsElement, () => reactionsElement.append(timeSpan));
          if(bubble.classList.contains('is-multiple-documents')) {
              const documentContainer = messageDiv.lastElementChild;
              let documentMessageDiv = documentContainer.querySelector('.document-message');
              if(!documentMessageDiv) {
                  documentMessageDiv = document.createElement('div');
                  documentMessageDiv.classList.add('document-message');
                  documentContainer.querySelector('.document-wrapper').append(documentMessageDiv);
              }
              documentMessageDiv.append(reactionsElement);
          }
          else {
              messageDiv.append(reactionsElement);
          }
      }
  },
  wrapTitleAndRank(title, message, rank) {
      const wrappedRank = rank !== undefined && this.createBubbleNameRank(rank);
      // title.after(wrappedRank);
      const container = document.createElement('div');
      container.classList.add('title-flex');
      if(title.classList.contains('topic-name-button-container')) {
          container.classList.add('title-flex-topic');
      }
      title.replaceWith(container);
      let boostsElement;
      const boosts = backend.model.message.senderBoosts(message);
      if(boosts) {
          boostsElement = document.createElement('span');
          boostsElement.classList.add('bubble-name-boosts');
          boostsElement.append(Icon('boosts', 'inline-icon', 'bubble-name-boosts-icon'), '' + boosts);
      }
      title.classList.add('bubble-name-first');
      container.append(...[title, wrappedRank, boostsElement].filter(Boolean));
  },
  createBubbleNameRank(rank) {
      const span = document.createElement('span');
      span.classList.add('bubble-name-rank');
      span.append(wrapParticipantRank(rank));
      return span;
  },
  createTitle(peerId, wrapOptions, isForward) {
      const colorIndex = backend.model.peer.colorIndex(backend.peers.peek(peerId));
      let textColorProperty;
      if(colorIndex !== -1) {
          textColorProperty = `peer-${colorIndex}-color-rgb`;
      }
      return {
          element: new PeerTitle({
              peerId,
              withPremiumIcon: !isForward,
              wrapOptions: Object.assign(Object.assign({}, wrapOptions), {textColor: textColorProperty})
          }).element,
          textColorProperty
      };
  },
  createEphemeralBadge(message, wrapOptions) {
      const container = document.createElement('div');
      container.classList.add('ephemeral-badge-container', 'bubble-name-chip-container');
      const badge = document.createElement('div');
      badge.classList.add('ephemeral-badge');
      badge.setAttribute('role', 'note');
      badge.title = I18n.format('Ephemeral.About', true);
      badge.append(Icon('eyecross_outline', 'ephemeral-badge-icon'));
      if(backend.model.message.isOut(message)) {
          const receiverPeerId = message.ephemeral_receiver_id.toPeerId(false);
          const receiver = backend.peers.peek(receiverPeerId);
          const receiverTitle = new PeerTitle({
              peerId: receiverPeerId,
              username: !!backend.model.peer.activeUsernames(receiver)[0],
              dialog: false,
              wrapOptions
          }).element;
          receiverTitle.classList.add('ephemeral-badge-peer');
          badge.append(i18n('Ephemeral.VisibleTo', [receiverTitle]));
      }
      else {
          badge.append(i18n('Ephemeral.VisibleYou'));
      }
      container.append(badge);
      return container;
  }
};
