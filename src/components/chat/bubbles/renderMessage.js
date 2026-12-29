import {REPLIES_PEER_ID} from '@appManagers/constants';
import getGroupedText from '@appManagers/utils/messages/getGroupedText';
import getMainGroupedMessage from '@appManagers/utils/messages/getMainGroupedMessage';
import getMediaDurationFromMessage from '@appManagers/utils/messages/getMediaDurationFromMessage';
import getMessageThreadId from '@appManagers/utils/messages/getMessageThreadId';
import getUnreadReactions from '@appManagers/utils/messages/getUnreadReactions';
import isEphemeralMessage from '@appManagers/utils/messages/isEphemeralMessage';
import isMentionUnread from '@appManagers/utils/messages/isMentionUnread';
import {isMessageSensitive} from '@appManagers/utils/messages/isMessageRestricted';
import isUnreadByReadCursor from '@appManagers/utils/messages/isUnreadByReadCursor';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import addContinueLastTopicReplyMarkup from '@components/chat/bubbleParts/continueLastTopicReplyMarkup';
import addPaidServiceMessage from '@components/chat/bubbleParts/paidServiceMessage';
import {createInlineReplyMarkup} from '@components/chat/bubbleParts/replyMarkupLayout';
import addSuggestedPostReplyMarkup from '@components/chat/bubbleParts/suggestedPostReplyMarkup';
import addSuggestedPostServiceMessage from '@components/chat/bubbleParts/suggestPostServiceMessage';
import {createRichMessageBubble} from '@components/chat/bubbles/richMessage';
import {createBooleanController, createValueController} from '@components/chat/bubbleStateControllers';
import showChatToast from '@components/chat/chatToast';
import {ChatType, translatesOwnMessage} from '@components/chat/chatType';
import {shouldRenderForwardButton} from '@components/chat/forwardButton';
import {placeMessageAttachment} from '@components/chat/messageAttachmentLayout';
import mountMessageBubbleShell from '@components/chat/messageBubbleShellVue';
import {MessageRender} from '@components/chat/messageRender';
import mountMessageSummaryButton from '@components/chat/messageSummaryButtonVue';
import {applySlowModeQueueBadge, decorateUgramHistoryBadge, decorateUgramShadowHide, setBubbleUgramSenderId} from '@components/chat/ugramHistory';
import Icon from '@components/icon';
import PopupPremium from '@components/popups/premium';
import {Sparkles} from '@components/sparkles';
import showTooltip from '@components/tooltip';
import TranslatableMessage from '@components/translatableMessage';
import wrapReply from '@components/wrappers/reply';
import wrapTopicNameButton from '@components/wrappers/topicNameButton';
import WebPageBox from '@components/wrappers/webPage';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import deferredPromise from '@helpers/cancellablePromise';
import anchorCallback from '@helpers/dom/anchorCallback';
import cancelEvent from '@helpers/dom/cancelEvent';
import clearfix from '@helpers/dom/clearfix';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import setInnerHTML from '@helpers/dom/setInnerHTML';
import {makeMediaSize} from '@helpers/mediaSize';
import mediaSizes from '@helpers/mediaSizes';
import deepEqual from '@helpers/object/deepEqual';
import {setAttachmentLayoutWidth} from '@helpers/setAttachmentSize';
import isRTL, {endsWithRTL} from '@helpers/string/isRTL';
import apiManagerProxy from '@lib/apiManagerProxy';
import canSeeMessageMedia from '@lib/appManagers/utils/messages/canSeeMessageMedia';
import I18n, {i18n} from '@lib/langPack';
import {richMessageToPage} from '@lib/richMessage';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import wrapTextWithEntities from '@lib/richTextProcessor/wrapTextWithEntities';
import rootScope from '@lib/rootScope';
import {BIG_EMOJI_SIZES, BIG_EMOJI_SIZES_LENGTH, SERVICE_AS_REGULAR, appendBubbleTime, makeFullMid} from '@components/chat/bubbles/shared';

export const BubblesRenderMessageMixin = {
  async renderMessage({message, originalMessage, colorOriginalMessagePeerId, fakeServiceContent, additionalPromises = [], reverse = false, logId, bubble, middleware, previewOnly = false}) {
      // if(DEBUG) {
      //   this.log('message to render:', message);
      // }
      var _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v;
      // if(!bubble && this.bubbles[message.mid]) {
      //   return;
      // }
      // await pause(1000);
      const loadPromises = [...additionalPromises];
      const isMessage = message._ === 'message';
      const isEphemeral = isEphemeralMessage(message);
      const hasReactions = !isEphemeral && (message._ === 'message' ||
          (message._ === 'messageService' && message.pFlags.reactions_are_possible));
      const groupedId = isMessage && message.grouped_id;
      let groupedMids, reactionsMessage;
      const groupedMessages = groupedId ? apiManagerProxy.getMessagesByGroupedId(groupedId) : undefined;
      const groupedMustBeRenderedFull = this.chat.type !== ChatType.Pinned;
      if(groupedId && groupedMustBeRenderedFull) { // will render only first album's message
          groupedMids = groupedMessages.map((message) => message.mid);
          const mainMessage = getMainGroupedMessage(groupedMessages);
          if(message.mid !== mainMessage.mid) {
              return;
          }
      }
      const maxBubbleMid = groupedMids ? Math.max(...groupedMids) : message.mid;
      bubble.maxBubbleMid = maxBubbleMid;
      bubble._ugramMessage = message;
      if(groupedMessages?.length) {
          bubble._ugramGroupedMessages = groupedMessages.slice();
      }
      if(hasReactions) {
          reactionsMessage = groupedId ? getMainGroupedMessage(groupedMessages) : message;
      }
      // * can't use 'message.pFlags.out' here because this check will be used to define side of message (left-right)
      const our = this.chat.isOurMessage(message);
      bubble.classList.add('bubble');
      setBubbleUgramSenderId(bubble, message);
      const bubbleShell = mountMessageBubbleShell({bubble, middleware});
      const messageDiv = bubbleShell.message;
      const contentWrapper = bubbleShell.contentWrapper;
      const bubbleContainer = bubbleShell.bubbleContent;
      if(isEphemeral) {
          bubble.classList.add('is-ephemeral');
      }
      const context = {
          bubble,
          bubbleContainer,
          contentWrapper,
          messageDiv,
          message,
          bubbles: this,
          middleware,
          loadPromises
      };
      this.contexts.set(bubble, context);
      middleware.onDestroy(() => {
          if(this.contexts.get(bubble) === context) {
              this.contexts.delete(bubble);
          }
      });
      let tmpPromise;
      tmpPromise = addPaidServiceMessage({
          isAnyGroup: this.chat.isAnyGroup,
          bubble,
          message,
          our,
          peerId: this.peerId,
          groupedMessages
      });
      if(tmpPromise)
          await tmpPromise;
      tmpPromise = addSuggestedPostServiceMessage({
          bubble,
          message,
          peerId: this.peerId,
          canManageDirectMessages: this.chat.canManageDirectMessages,
          loadPromises
      });
      if(tmpPromise)
          await tmpPromise;
      context.isInUnread = !isEphemeral && !previewOnly && !our &&
          !message.pFlags.out &&
          !!message.pFlags.unread;
      const unreadMention = isMentionUnread(message);
      const unreadReactions = getUnreadReactions(message);
      // A group/channel message loaded without its dialog carries no `unread` flag, so fall
      // back to the peer's inbox read cursor — only a message ABOVE it is still unread. Our
      // own messages never are: the inbox cursor tracks incoming ones and stays below them.
      if(!isEphemeral &&
          !previewOnly &&
          !message.pFlags.out &&
          !context.isInUnread &&
          this.chat.peerId.isAnyChat()) {
          const readMaxId = await this.getRenderReadMaxId(this.chat.peerId, this.chat.threadId);
          if(isUnreadByReadCursor(readMaxId, maxBubbleMid)) {
              context.isInUnread = true;
          }
      }
      const ret = {
          bubble,
          promises: loadPromises,
          message: message,
          reverse
      };
      const wrapOptions = {
          lazyLoadQueue: this.lazyLoadQueue,
          middleware,
          customEmojiSize: this.chat.appImManager.customEmojiSize,
          animationGroup: this.chat.animationGroup
      };
      const isStoryMention = isMessage && !!((_c = (_b = message.media) === null || _b === void 0 ? void 0 : _b.pFlags) === null || _c === void 0 ? void 0 : _c.via_mention);
      const isSelfDestructingMedia = isMessage && !!((_d = message.media) === null || _d === void 0 ? void 0 : _d.ttl_seconds);
      const regularAsService = isStoryMention || (isSelfDestructingMedia && !canSeeMessageMedia(message));
      let returnService;
      if(this.chat.isBotforum &&
          ((_e = message.action) === null || _e === void 0 ? void 0 : _e._) === 'messageActionTopicCreate' &&
          this.chat.threadId) {
          return;
      }
      if(regularAsService || (!isMessage && (!message.action || !SERVICE_AS_REGULAR.has(message.action._)))) {
          const serviceResult = await this.renderServiceMessageBranch({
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
          });
          if(serviceResult === 'skip') {
              return;
          }
          returnService = true;
      }
      if(fakeServiceContent) {
          bubble.classList.add('has-fake-service', 'is-forced-rounded');
          const fakeServiceMessage = document.createElement('div');
          fakeServiceMessage.classList.add('service-msg');
          fakeServiceMessage.append(fakeServiceContent);
          bubble.prepend(fakeServiceMessage);
      }
      const setUnreadObserver = !previewOnly && context.isInUnread && this.observer ? this.setUnreadObserver.bind(this, 'history', bubble, maxBubbleMid) : undefined;
      const isBroadcast = this.chat.isBroadcast;
      if(returnService) {
          setUnreadObserver === null || setUnreadObserver === void 0 ? void 0 : setUnreadObserver();
          if(!previewOnly && hasReactions && this.chat.type !== ChatType.Logs) {
              this.appendReactionsElementToBubble(bubble, message, reactionsMessage, undefined, loadPromises);
          }
          if(!previewOnly && this.observer && (unreadMention || unreadReactions)) {
              this.setUnreadObserver('content', bubble, reactionsMessage.mid);
          }
          return ret;
      }
      if(!isBroadcast) {
          setUnreadObserver === null || setUnreadObserver === void 0 ? void 0 : setUnreadObserver();
      }
      if(!previewOnly && this.observer && (unreadMention || unreadReactions)) {
          this.setUnreadObserver('content', bubble, reactionsMessage.mid);
      }
      const isSponsored = message.pFlags.sponsored;
      const sponsoredMessage = message.sponsoredMessage;
      const factCheck = /* !!isSponsored === !sponsoredMessage &&  */ isMessage && message.factcheck;
      const richMessage = isMessage ? message.rich_message : undefined;
      const richMessagePage = richMessage && richMessageToPage(richMessage);
      context.messageMedia = isMessage && message.media;
      let needToSetHTML = true;
      let totalEntities, messageWithMessage, groupedTextMessage;
      if(isMessage) {
          if(groupedId && groupedMustBeRenderedFull) {
              const t = groupedTextMessage = getGroupedText(groupedMessages);
              context.messageMessage = (t === null || t === void 0 ? void 0 : t.message) || '';
              // totalEntities = t.entities;
              totalEntities = (t === null || t === void 0 ? void 0 : t.totalEntities) || [];
              messageWithMessage = groupedTextMessage;
          }
          else {
              context.messageMessage = message.message;
              // totalEntities = message.entities;
              totalEntities = message.totalEntities;
              messageWithMessage = message;
          }
          const document = (_g = context.messageMedia) === null || _g === void 0 ? void 0 : _g.document;
          if(document) {
              if((document === null || document === void 0 ? void 0 : document.type) === 'sticker') {
                  context.messageMessage = totalEntities = undefined;
              }
              else if(!['video', 'gif'].includes(document.type)) {
                  needToSetHTML = false;
              }
          }
          if(((_h = context.messageMedia) === null || _h === void 0 ? void 0 : _h._) === 'messageMediaPoll') {
              context.messageMessage = totalEntities = undefined;
          }
      }
      else {
          if(message.action._ === 'messageActionPhoneCall') {
              context.messageMedia = {
                  _: 'messageMediaCall',
                  action: message.action
              };
          }
      }
      let bigEmojis = 0, customEmojiSize;
      if(totalEntities && !context.messageMedia && !factCheck) {
          const emojiEntities = [];
          for(let i = 0, length = totalEntities.length; i < length; ++i) {
              const entity = totalEntities[i];
              if(entity._ === 'messageEntityCustomEmoji') {
                  ++i;
                  emojiEntities.push(entity);
              }
              else if(entity._ === 'messageEntityEmoji') {
                  emojiEntities.push(entity);
              }
          }
          const strLength = context.messageMessage.replace(/\s/g, '').length;
          const emojiStrLength = emojiEntities.reduce((acc, curr) => acc + curr.length, 0);
          if(emojiStrLength === strLength /* && emojiEntities.length <= 3 */ /*  && totalEntities.length === emojiEntities.length */) {
              bigEmojis = Math.min(BIG_EMOJI_SIZES_LENGTH, emojiEntities.length);
              customEmojiSize = mediaSizes.active.customEmoji;
              const size = BIG_EMOJI_SIZES[bigEmojis];
              if(size) {
                  customEmojiSize = makeMediaSize(size, size);
                  bubble.style.setProperty('--emoji-size', size + 'px');
              }
          }
      }
      customEmojiSize !== null && customEmojiSize !== void 0 ? customEmojiSize : (customEmojiSize = this.chat.appImManager.customEmojiSize);
      let maxMediaTimestamp = getMediaDurationFromMessage(groupedTextMessage || message);
      if(groupedTextMessage && needToSetHTML) {
          bubble.dataset.textMid = '' + groupedTextMessage.mid;
      }
      const replyTo = message.reply_to;
      if((replyTo === null || replyTo === void 0 ? void 0 : replyTo._) === 'messageReplyHeader') {
          const replyToPeerId = replyTo.reply_to_peer_id ? getPeerId(replyTo.reply_to_peer_id) : this.peerId;
          bubble.dataset.replyToPeerId = '' + replyToPeerId;
          bubble.dataset.replyToMid = '' + message.reply_to_mid;
          if(maxMediaTimestamp === undefined) {
              const originalMessage = apiManagerProxy.getMessageByPeer(replyToPeerId, message.reply_to_mid);
              if(originalMessage) {
                  maxMediaTimestamp = getMediaDurationFromMessage(originalMessage);
              }
              else {
                  // this.managers.appMessagesManager.fetchMessageReplyTo(message);
                  // this.needUpdate.push({replyToPeerId, replyMid: message.reply_to_mid, mid: message.mid});
                  maxMediaTimestamp = Infinity;
              }
          }
      }
      else if(replyTo) {
          bubble.dataset.replyToPeerId = '' + getPeerId(replyTo.peer);
          bubble.dataset.replyToStoryId = '' + replyTo.story_id;
      }
      const getRichTextOptions = (entities) => ({
          entities,
          passEntities: this.passEntities,
          loadPromises,
          lazyLoadQueue: this.lazyLoadQueue,
          customEmojiSize,
          middleware,
          animationGroup: this.chat.animationGroup,
          maxMediaTimestamp,
          textColor: 'primary-text-color',
          passMaskedLinks: !!message.sponsoredMessage
      });
      // * one's own messages too, once the server has them (the body asks by the message's id)
      const canTranslate = !bigEmojis &&
          this.chat.type !== ChatType.Search &&
          (!our || !!(isMessage && (translatesOwnMessage(this.chat.type, message) || message.summary_from_language)));
      context.canTranslate = canTranslate;
      const summaryController = createBooleanController();
      const summarizing = summaryController.accessor;
      const setSummarizing = summaryController.set;
      const translatableParams = canTranslate ? {
          peerId: message.peerId,
          middleware,
          observeElement: bubble,
          observer: this.observer,
          onTranslation: (set) => {
              this.modifyBubble(() => {
                  set();
                  if(summarizing())
                      queueMicrotask(() => {
                          this.scrollToBubble(bubble, 'start');
                      });
              });
          },
          richTextOptions: getRichTextOptions(),
          summarizing,
          onFragment: (fragment) => {
              if(!summarizing()) {
                  return fragment;
              }
              const title = i18n('Summary.Title');
              title.classList.add('text-bold');
              const subtitle = i18n(IS_TOUCH_SUPPORTED ? 'Summary.Subtitle' : 'Summary.Subtitle.Click');
              const {container} = wrapReply({
                  title,
                  subtitle,
                  // setColorPeerId: props.message.fromId,
                  // animationGroup: this.chat.animationGroup,
                  message,
                  textColor: 'secondary-text-color'
                  // quote
              });
              container.classList.add('reply-summary');
              middleware.onClean(attachClickEvent(container, (e) => {
                  cancelEvent(e);
                  setSummarizing(false);
              }));
              container.prepend(Sparkles({
                  count: 30,
                  mode: 'progress'
              }));
              fragment.prepend(container);
              return fragment;
          },
          onError: (error) => {
              if(error.type === 'SUMMARY_FLOOD_PREMIUM') {
                  const {hide} = showChatToast({
                      icon: 'premium_speed',
                      title: i18n('Summary.Limited'),
                      textElement: i18n('Summary.Limited.Text', [
                          anchorCallback(() => {
                              hide();
                              PopupPremium.show();
                          })
                      ]),
                      duration: 10000
                  });
              }
              setSummarizing(false);
          }
      } : undefined;
      const richText = context.messageMessage ? (!canTranslate ?
          wrapRichText(context.messageMessage, getRichTextOptions(totalEntities)) :
          TranslatableMessage(Object.assign({message: messageWithMessage}, translatableParams))) : undefined;
      let isMessageEmpty = !context.messageMessage && !isSponsored && !factCheck /*  && (!topicNameButtonContainer || isStandaloneMedia) */;
      context.mediaRequiresMessageDiv = false;
      context.canHaveTail = true;
      const canHavePlainMediaTail = false;
      context.isStandaloneMedia = false;
      if(bigEmojis) {
          if(this.chat.appSettings.emoji.big) {
              const sticker = bigEmojis === 1 &&
                  !totalEntities.find((entity) => entity._ === 'messageEntityCustomEmoji') &&
                  (await this.managers.appStickersManager.getAnimatedEmojiSticker(context.messageMessage));
              if(bigEmojis === 1 && !context.messageMedia && sticker) {
                  context.messageMedia = {
                      _: 'messageMediaDocument',
                      document: sticker,
                      pFlags: {}
                  };
              }
              else {
                  context.attachmentDiv = document.createElement('div');
                  context.attachmentDiv.classList.add('attachment', 'spoilers-container');
                  setInnerHTML(context.attachmentDiv, richText);
                  bubbleContainer.append(context.attachmentDiv);
              }
              isMessageEmpty = true;
              bubble.classList.add('emoji-big');
              context.isStandaloneMedia = true;
              context.canHaveTail = false;
              needToSetHTML = false;
          }
          bubble.classList.add('can-have-big-emoji');
      }
      if(needToSetHTML) {
          context.needToSetHTML = true;
          context.bigEmojis = bigEmojis;
          context.isMessageEmpty = isMessageEmpty;
          context.getRichTextOptions = getRichTextOptions;
          context.hasOriginalMessage = Boolean(originalMessage);
          if(canTranslate && richText) {
              context.translatableElement = richText;
              setInnerHTML(messageDiv, richText);
          } else if(richText) {
              const textNodesHost = document.createElement('span');
              textNodesHost.className = 'message-text-content';
              setInnerHTML(textNodesHost, richText);
              context.textNodesHost = textNodesHost;
              setInnerHTML(messageDiv, textNodesHost);
          } else {
              setInnerHTML(messageDiv, richText);
          }
          const canShowPreviousMessage = ((originalMessage) => {
              if((originalMessage === null || originalMessage === void 0 ? void 0 : originalMessage._) !== 'message' || !originalMessage.message)
                  return false;
              if((message === null || message === void 0 ? void 0 : message._) !== 'message')
                  return false;
              return (message.message !== originalMessage.message ||
                  !deepEqual(message.entities, originalMessage.entities));
          });
          if(canShowPreviousMessage(originalMessage)) {
              const container = wrapReply({
                  setColorPeerId: colorOriginalMessagePeerId,
                  title: i18n('AdminRecentActions.PreviousMessage'),
                  quote: {
                      text: originalMessage.message,
                      entities: originalMessage.entities
                  },
                  middleware
              }).container;
              container.classList.add('margin-0');
              messageDiv.appendChild(container);
          }
      }
      if(richMessagePage) {
          const container = createRichMessageBubble({
              animationGroup: this.chat.animationGroup,
              lazyLoadQueue: this.lazyLoadQueue,
              loadPromises,
              managers: this.managers,
              message,
              middleware,
              page: richMessagePage,
              richMessage,
              scrollToElement: element => this.scrollToBubble(element, 'start')
          });
          messageDiv.append(container);
          isMessageEmpty = false;
          context.mediaRequiresMessageDiv = true;
      }
      const usedId = message.mid;
      if(isMessage && message.pFlags.currentlyTyping || this.currentlyTypingMessages[usedId]) {
          const {wrapContinuouslyTypingMessage} = await import('@components/chat/bubbleParts/continuouslyTypingMessage');
          const previous = this.currentlyTypingMessages[usedId];
          previous === null || previous === void 0 ? void 0 : previous.clean();
          const current = this.currentlyTypingMessages[usedId] = wrapContinuouslyTypingMessage({
              scrollable: this.scrollable.container,
              bubble,
              root: richText,
              prevPosition: previous === null || previous === void 0 ? void 0 : previous.currentPosition,
              isEnd: previous === null || previous === void 0 ? void 0 : previous.nextIsEnd
          });
          middleware.onDestroy(() => {
              current === null || current === void 0 ? void 0 : current.clean();
              setTimeout(() => {
                  if(current === this.currentlyTypingMessages[usedId]) {
                      this.currentlyTypingMessages[usedId] = undefined;
                  }
              }, 1000); // leave some time in case the message is swapped
          });
      }
      const isOut = context.isOut = this.chat.isOutMessage(message);
      const haveRTLChar = isRTL(context.messageMessage, true);
      let timeSpan, _clearfix;
      if(!isSponsored) {
          timeSpan = bubble.timeSpan = MessageRender.setTime({
              chat: this.chat,
              chatType: this.chat.type,
              groupedMessagesCount: groupedMessages === null || groupedMessages === void 0 ? void 0 : groupedMessages.length,
              message,
              reactionsMessage,
              isOut,
              middleware,
              loadPromises
          });
          decorateUgramHistoryBadge({
              managers: this.managers,
              bubble,
              message,
              timeSpan,
              middleware
          });
          const slowModeQueueInfo = this.pendingSlowModeQueue.get(makeFullMid(message)) || (message.slowModeSendAt > Date.now() ? {
              sendAtMs: message.slowModeSendAt,
              position: message.slowModeQueuePosition
          } : undefined);
          if(slowModeQueueInfo && slowModeQueueInfo.sendAtMs > Date.now()) {
              applySlowModeQueueBadge(bubble, timeSpan, slowModeQueueInfo);
          }
          decorateUgramShadowHide(bubble, message);
          let _clearfix;
          appendBubbleTime(bubble, messageDiv, () => {
              messageDiv.append(timeSpan, _clearfix !== null && _clearfix !== void 0 ? _clearfix : (_clearfix = clearfix()));
          });
          if(I18n.getIsRTL() ? !endsWithRTL(context.messageMessage) : haveRTLChar) {
              timeSpan.classList.add('is-block');
          }
          if(isBroadcast) {
              setUnreadObserver === null || setUnreadObserver === void 0 ? void 0 : setUnreadObserver(timeSpan);
          }
      }
      else {
          bubble.classList.add('is-sponsored');
      }
      bubbleContainer.prepend(messageDiv);
      let topicNameButtonContainer;
      if(isMessage && (this.chat.isAllMessagesForum || (this.chat.hashtagType === 'my' && isOut))) {
          const result = await wrapTopicNameButton({
              peerId: message.peerId,
              threadId: getMessageThreadId(message, {isForum: this.chat.isForum}),
              lastMsgId: message.mid,
              wrapOptions: {
                  middleware
              },
              withIcons: true,
              dialog: true,
              noLink: this.chat.type === ChatType.Search
          });
          const {element} = result;
          // if(isStandaloneMedia) {
          //   element.classList.add('floating-part');
          // }
          topicNameButtonContainer = document.createElement('div');
          topicNameButtonContainer.classList.add(
          /* 'name',  */ 'topic-name-button-container', 'bubble-name-chip-container');
          topicNameButtonContainer.append(element);
      }
      let hasBesideButton = false;
      if(isMessage) {
          if(message.views) {
              bubble.classList.add('channel-post');
          }
          if(shouldRenderForwardButton(message, this.chat.type, this.canForward(message), {
              isGroup: this.chat.isAnyGroup,
              isSavedMessages: this.peerId === rootScope.myId || this.chat.type === ChatType.Saved
          })) {
              const forward = document.createElement('div');
              forward.classList.add('bubble-beside-button', 'with-hover', 'forward');
              forward.append(Icon('forward_filled'));
              bubbleContainer.append(forward);
              bubble.classList.add('with-beside-button');
              hasBesideButton = true;
          }
          if(message.views) {
              if(!previewOnly && !message.pFlags.is_outgoing && this.observer) {
                  this.observer.observe(bubble, this.viewsObserverCallback);
                  // Engagement metrics only for the main channel feed (not preview/pinned/search/scheduled views).
                  if(this.chat.type === ChatType.Chat && !this.chat.isPreview) {
                      this.observer.observe(bubble, this.readMetricsObserverCallback);
                  }
              }
          }
      }
      if(isMessage && message.summary_from_language) {
          const size = 38;
          const sparkles = Sparkles({
              mode: 'button',
              containerSize: {width: size, height: size},
              sparkles: [
                  {x: 22 / size * 100, y: 6 / size * 100, scale: 1.5, delay: 0, translateX: 0, translateY: 0, minOpacity: 0.2},
                  {x: 9.5 / size * 100, y: 19 / size * 100, scale: 1.25, delay: 1500, translateX: 0, translateY: 0, minOpacity: 0.2}
              ],
              isDiv: true,
              fixedScale: true,
              duration: 3000
          });
          const summaryButton = mountMessageSummaryButton({
              ariaLabel: I18n.format('Summary.Title', true),
              controller: summaryController,
              hasPreviousButton: hasBesideButton,
              middleware
          });
          summaryButton.setSparkles(sparkles);
          bubbleContainer.append(summaryButton.element);
          bubble.classList.add('with-beside-button');
      }
      const replyMarkup = isMessage && message.reply_markup;
      if((replyMarkup === null || replyMarkup === void 0 ? void 0 : replyMarkup._) === 'replyInlineMarkup') {
          const containerDiv = createInlineReplyMarkup({
              rows: replyMarkup.rows,
              chat: this.chat,
              message: message,
              wrapOptions
          });
          if(containerDiv.childElementCount) {
              bubble.classList.add('with-reply-markup');
              contentWrapper.append(containerDiv);
          }
      }
      if(!isOut && isMessage) {
          tmpPromise = addSuggestedPostReplyMarkup({message, bubble, contentWrapper, chat: this.chat});
          if(tmpPromise)
              await tmpPromise;
      }
      if(isMessage) {
          addContinueLastTopicReplyMarkup({message, bubble, contentWrapper, chat: this.chat});
      }
      context.isOutgoing = !previewOnly && message.pFlags.is_outgoing /*  && this.peerId !== rootScope.myId */;
      const sensitive = this.chat.isSensitive || isMessageSensitive(message);
      if(context.isOutgoing && !message.error) {
          bubble.classList.add('is-outgoing');
          if(message.reactions) {
              bubble.dataset.ignoreReactions = '1';
          }
      }
      const canHaveCommentReplies = isMessage && (message.peerId === REPLIES_PEER_ID ||
          !!message.replies ||
          !!message.grouped_id);
      const messageWithReplies = canHaveCommentReplies && (await this.managers.appMessagesManager.getMessageWithCommentReplies(message));
      const withReplies = !!messageWithReplies && message.mid > 0;
      if(withReplies) {
          bubble.classList.add('with-replies');
      }
      const fwdFrom = isMessage && message.fwd_from;
      const fwdFromId = isMessage && message.fwdFromId;
      const _isForwardOfForward = this.chat.isForwardOfForward(message);
      const nameContainer = bubbleContainer;
      const hasPostAuthor = isMessage && message.post_author && !this.chat.isLikeGroup;
      const canHideNameIfMedia = !isEphemeral &&
          !message.viaBotId &&
          (message.fromId === rootScope.myId || !message.pFlags.out) &&
          (!hasPostAuthor || !fwdFrom) &&
          !_isForwardOfForward /*  &&
      !fwdFromId */;
      // (!getFwdFromName(fwdFrom) || !fwdFromId);
      const invertMedia = isMessage && message.pFlags.invert_media;
      if(invertMedia) {
          bubble.classList.add('invert-media');
      }
      let factCheckBox;
      if(factCheck) {
          const country = I18n.countriesList.find(value => value.iso2 === factCheck.country);
          const countryName = country.name || country.default_name;
          const textController = createValueController(factCheck.text);
          if(!factCheck.text) {
              this.managers.appMessagesManager.getFactCheck(message.peerId, message.mid)
                  .then(result => {
                      this.modifyBubble(() => textController.set(result.text));
                  });
          }
          WebPageBox({
              footer: {
                  content: i18n('FactCheckFooter', [countryName]),
                  text: true
              },
              name: {
                  content: i18n('FactCheck'),
                  tip: {
                      content: i18n('FactCheckWhat'),
                      onClick: (e) => {
                          showTooltip({
                              element: e.target,
                              container: this.container,
                              vertical: 'top',
                              textElement: i18n('FactCheckToast', [countryName])
                          });
                      }
                  }
              },
              textController: textController.accessor,
              renderText: textWithEntities => {
                  if(!textWithEntities) {
                      return i18n('Loading');
                  }
                  const {text, entities} = wrapTextWithEntities(textWithEntities);
                  return wrapRichText(text, {entities});
              },
              middleware,
              ref: (box) => {
                  factCheckBox = box;
                  if(timeSpan) {
                      timeSpan.before(box);
                  }
                  else {
                      messageDiv.append(box);
                  }
              },
              minContent: true
          });
          const box = document.createElement('div');
          box.classList.add('bubble-fact-check', 'quote-like', 'quote-like-hoverable');
      }
      const canPossiblyHavePlainMediaTail = isMessageEmpty || invertMedia;
      const globalMediaDeferred = deferredPromise();
      const renderState = {
          _clearfix,
          _isForwardOfForward,
          attachmentInserted: false,
          attachmentLayoutWidthSet: false,
          bubble,
          bubbleContainer,
          canHavePlainMediaTail,
          canHideNameIfMedia,
          canPossiblyHavePlainMediaTail,
          canTranslate,
          context,
          factCheckBox,
          fwdFrom,
          fwdFromId,
          getRichTextOptions,
          globalMediaDeferred,
          groupedId,
          groupedMessages,
          groupedMids,
          groupedMustBeRenderedFull,
          hasPostAuthor,
          hasReactions,
          invertMedia,
          isEphemeral,
          isMessage,
          isMessageEmpty,
          isOut,
          isRound: false,
          isSponsored,
          loadPromises,
          logId,
          message,
          messageDiv,
          messageWithReplies,
          middleware,
          nameContainer,
          noAttachmentDivNeeded: false,
          our,
          previewOnly,
          processedWebPage: false,
          reactionsMessage,
          replyTo,
          ret,
          richMessagePage,
          richText,
          searchContext: undefined,
          sensitive,
          sponsoredMessage,
          storyFromPeerId: undefined,
          timeSpan,
          topicNameButtonContainer,
          totalEntities,
          translatableParams,
          withReplies,
          wrapOptions
      };
      // media
      if(context.messageMedia) {
          context.attachmentDiv = document.createElement('div');
          context.attachmentDiv.classList.add('attachment');
          if(context.messageMedia._ === 'messageMediaWebPage') {
              await this.renderWebPageMediaBranch(renderState);
          } else if(!(await this.renderCoreMediaBranch(renderState))) {
              await this.renderExtraMediaBranch(renderState);
          }
          if(renderState.noAttachmentDivNeeded) {
              context.attachmentDiv = undefined;
          } else {
              if(!renderState.attachmentInserted) {
                  placeMessageAttachment({messageDiv, attachment: context.attachmentDiv, invertMedia});
              }
              if(!renderState.attachmentLayoutWidthSet) {
                  setAttachmentLayoutWidth(bubbleContainer, context.attachmentDiv);
              }
          }
          if(renderState.canHavePlainMediaTail && !withReplies) {
              bubble.classList.add('has-plain-media-tail');
          }
      }
      await this.renderMessageHeaderAndFooter(renderState);
      return ret;
  }
};
