import {NULL_PEER_ID, SEND_WHEN_ONLINE_TIMESTAMP} from '@appManagers/constants';
import Button from '@components/button';
import BotforumNewTopic from '@components/chat/bubbleParts/botforumNewTopic';
import {createUnknownUserBubble} from '@components/chat/bubbles/unknownUser';
import {ChatType} from '@components/chat/chatType';
import createDateBubble from '@components/chat/dateBubble';
import {isMessageForVerificationBot} from '@components/chat/utils';
import Icon from '@components/icon';
import PopupElement from '@components/popups';
import PopupPremium from '@components/popups/premium';
import PopupStars from '@components/popups/stars';
import {Sparkles} from '@components/sparkles';
import {wrapTopicIcon} from '@components/wrappers/messageActionTextNewUnsafe';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import wrapSticker from '@components/wrappers/sticker';
import assumeType from '@helpers/assumeType';
import anchorCallback from '@helpers/dom/anchorCallback';
import cancelEvent from '@helpers/dom/cancelEvent';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import middlewarePromise from '@helpers/middlewarePromise';
import noop from '@helpers/noop';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import getObjectKeysAndSort from '@helpers/object/getObjectKeysAndSort';
import {getRestrictionReason} from '@helpers/restrictions';
import I18n, {i18n} from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import rootScope from '@lib/rootScope';
import {fullPeersStore, getCachedFullPeer} from '@stores/fullPeers';
import {readStarsAmount} from '@stores/peerFlags';
import {getPeer} from '@stores/peers';
import {SPONSORED_MESSAGE_ID_OFFSET, TOPIC_ICON_SIZE, makeFullMid, shouldShowUnknownUserPlaceholder} from '@components/chat/bubbles/shared';

export const BubblesPlaceholdersAndLocalMixin = {
  createDateBubble(timestamp, date = new Date(timestamp * 1000)) {
      return createDateBubble(timestamp, date, this.chat.type === ChatType.Scheduled);
  },
  getDateForDateContainer(timestamp) {
      const date = new Date(timestamp * 1000);
      if(timestamp !== SEND_WHEN_ONLINE_TIMESTAMP) {
          date.setHours(0, 0, 0);
      }
      return {date, dateTimestamp: date.getTime()};
  },
  getDateContainerByTimestamp(timestamp) {
      var _a;
      const {date, dateTimestamp} = this.getDateForDateContainer(timestamp);
      let ret = this.dateMessages[dateTimestamp];
      if(ret) {
          return ret;
      }
      const bubble = this.createDateBubble(timestamp, date);
      // bubble.classList.add('is-sticky');
      const fakeBubble = this.createDateBubble(timestamp, date);
      fakeBubble.classList.add('is-fake');
      const container = document.createElement('section');
      container.className = 'bubbles-date-group';
      container.append(bubble, fakeBubble);
      ret = this.dateMessages[dateTimestamp] = {
          div: bubble,
          container,
          firstTimestamp: date.getTime(),
          groupsLength: 0
      };
      const haveTimestamps = getObjectKeysAndSort(this.dateMessages, 'asc');
      const length = haveTimestamps.length;
      let i = 0, insertBefore; // there can be 'first bubble' (e.g. bot description) so can't insert by index
      for(; i < haveTimestamps.length; ++i) {
          const t = haveTimestamps[i];
          insertBefore = this.dateMessages[t].container;
          if(dateTimestamp < t) {
              break;
          }
      }
      if(i === length && insertBefore) {
          insertBefore = insertBefore.nextElementSibling;
      }
      if(!insertBefore) {
          this.chatInner.append(container);
      }
      else {
          this.chatInner.insertBefore(container, insertBefore);
      }
      (_a = this.stickyIntersector) === null || _a === void 0 ? void 0 : _a.observeStickyHeaderChanges(container);
      if(this.chatInner.parentElement) {
          this.container.classList.add('has-groups');
      }
      return ret;
  },
  async renderEmptyPlaceholder(type, bubble, message, elements) {
      const BASE_CLASS = 'empty-bubble-placeholder';
      bubble.classList.add(BASE_CLASS, BASE_CLASS + '-' + type);
      let title, topic;
      if(type === 'group')
          title = i18n('GroupEmptyTitle1');
      else if(type === 'saved')
          title = i18n('ChatYourSelfTitle');
      else if(type === 'noMessages' || type === 'greeting')
          title = i18n('NoMessages');
      else if(type === 'noScheduledMessages')
          title = i18n('NoScheduledMessages');
      else if(type === 'restricted') {
          title = document.createElement('span');
          const reason = getRestrictionReason(getPeer(this.peerId)?.restriction_reason || []);
          if(reason) {
              if(!reason.text && reason.reason === 'sensitive') {
                  title.replaceChildren(i18n('SensitiveChannel'));
              }
              else {
                  title.innerText = reason.text;
              }
          }
          else {
              title.replaceChildren(i18n(this.peerId.isUser() ? 'RestrictedUser' : 'RestrictedChat'));
          }
      }
      if(title) {
          title.classList.add('center', BASE_CLASS + '-title');
          elements.push(title);
      }
      let listElements;
      if(type === 'group') {
          elements.push(i18n('GroupEmptyTitle2'));
          listElements = [
              i18n('GroupDescription1'),
              i18n('GroupDescription2'),
              i18n('GroupDescription3'),
              i18n('GroupDescription4')
          ];
      }
      else if(type === 'saved') {
          listElements = [
              i18n('ChatYourSelfDescription1'),
              i18n('ChatYourSelfDescription2'),
              i18n('ChatYourSelfDescription3'),
              i18n('ChatYourSelfDescription4')
          ];
      }
      else if(type === 'greeting') {
          let subtitle = i18n('NoMessagesGreetingsDescription');
          // findAndSplice(this.messagesQueue, q => q.bubble === bubble);
          const stickerDiv = document.createElement('div');
          stickerDiv.classList.add(BASE_CLASS + '-sticker');
          const middleware = this.getMiddleware();
          const promises = Promise.all([
              this.managers.appStickersManager.getGreetingSticker(),
              getCachedFullPeer(message.peerId) || fullPeersStore.request(message.peerId)
          ]);
          await promises.then(async([doc, userFull]) => {
              if(!middleware())
                  return;
              const intro = userFull?.business_intro;
              if(intro) {
                  if(intro.title) {
                      const _title = document.createElement('span');
                      _title.append(wrapEmojiText(intro.title));
                      _title.className = title.className;
                      elements[elements.indexOf(title)] = _title;
                  }
                  if(intro.description) {
                      subtitle = document.createElement('span');
                      subtitle.append(wrapEmojiText(intro.description));
                  }
                  if(intro.sticker) {
                      doc = intro.sticker;
                  }
                  const bubbleContainer = bubble.querySelector('.bubble-content');
                  const content = bubbleContainer.cloneNode(false);
                  const service = bubbleContainer.querySelector('.service-msg').cloneNode(false);
                  service.append(i18n(intro.title || intro.description ? 'ChatEmpty.BusinessIntro.How' : 'ChatEmpty.BusinessIntro.Sticker.How', [
                      await wrapPeerTitle({peerId: message.peerId, onlyFirstName: true}),
                      anchorCallback(() => {
                          PopupPremium.show();
                      })
                  ]));
                  content.classList.add('has-service-before');
                  content.append(service);
                  bubbleContainer.after(content);
                  bubble.classList.add('wider');
              }
              const loadPromises = [];
              await wrapSticker({
                  doc,
                  // doc: appDocsManager.getDoc("5431607541660389336"), // cubigator mockup
                  div: stickerDiv,
                  middleware,
                  lazyLoadQueue: this.lazyLoadQueue,
                  group: this.chat.animationGroup,
                  // play: !!message.pending || !multipleRender,
                  play: true,
                  loop: true,
                  withThumb: true,
                  loadPromises,
                  liteModeKey: 'stickers_chat'
              });
              attachClickEvent(stickerDiv, (e) => {
                  cancelEvent(e);
                  this.chat.input.emoticonsDropdown.onMediaClick({target: e.target}, undefined, undefined, true);
              });
              return Promise.all(loadPromises);
          });
          // this.renderMessagesQueue({
          //   message,
          //   bubble,
          //   reverse: false,
          //   promises: [loadPromise]
          // });
          subtitle.classList.add('center', BASE_CLASS + '-subtitle');
          elements.push(subtitle, stickerDiv);
      }
      else if(type === 'premiumRequired') {
          const stickerDiv = document.createElement('div');
          stickerDiv.classList.add(BASE_CLASS + '-sticker');
          stickerDiv.append(Icon('premium_restrict'));
          const subtitle = i18n('Chat.PremiumRequired', [await wrapPeerTitle({peerId: this.peerId, onlyFirstName: true})]);
          subtitle.classList.add('center', BASE_CLASS + '-subtitle');
          const button = Button('bubble-service-button', {noRipple: true, text: 'Chat.PremiumRequiredButton'});
          attachClickEvent(button, () => {
              PopupPremium.show();
          });
          elements.push(stickerDiv, subtitle, button);
      }
      else if(type === 'paidMessages') {
          const stickerDiv = document.createElement('div');
          stickerDiv.classList.add(BASE_CLASS + '-sticker');
          stickerDiv.append(Icon('premium_restrict'));
          const starsAmount = readStarsAmount(getPeer(this.peerId), getCachedFullPeer(this.peerId)); // should be cached probably here
          const starsElement = document.createElement('span');
          starsElement.classList.add(BASE_CLASS + '-stars');
          starsElement.append(Icon('star', BASE_CLASS + '-star-icon'), numberThousandSplitterForStars(starsAmount));
          const subtitle = i18n('PaidMessages.NewChatDescription', [
              await wrapPeerTitle({peerId: this.peerId, onlyFirstName: true}),
              starsElement
          ]);
          subtitle.classList.add('center', BASE_CLASS + '-subtitle');
          const button = Button('bubble-service-button overflow-hidden', {noRipple: true, text: 'BuyStars'});
          button.append(Sparkles({isDiv: true, mode: 'button'}));
          attachClickEvent(button, () => {
              PopupElement.createPopup(PopupStars, {spendPurposePeerId: this.peerId});
          });
          elements.push(stickerDiv, subtitle, button);
      }
      else if(type === 'directChannelMessages') {
          const stickerDiv = document.createElement('div');
          stickerDiv.classList.add(BASE_CLASS + '-sticker');
          stickerDiv.append(Icon('round_chats_filled'));
          const starsAmount = readStarsAmount(getPeer(this.peerId), getCachedFullPeer(this.peerId));
          let starsElement;
          if(starsAmount) {
              starsElement = document.createElement('span');
              starsElement.classList.add(BASE_CLASS + '-stars');
              starsElement.append(Icon('star', BASE_CLASS + '-star-icon'), numberThousandSplitterForStars(starsAmount));
          }
          const subtitle = i18n(starsAmount ? 'ChannelDirectMessages.WelcomePaid' : 'ChannelDirectMessages.Welcome', [await wrapPeerTitle({peerId: this.peerId}), starsElement]);
          subtitle.classList.add('center', BASE_CLASS + '-subtitle');
          let button;
          if(starsAmount) {
              button = Button('bubble-service-button overflow-hidden', {noRipple: true, text: 'BuyStars'});
              button.append(Sparkles({isDiv: true, mode: 'button'}));
              attachClickEvent(button, () => {
                  PopupElement.createPopup(PopupStars, {spendPurposePeerId: this.peerId});
              });
          }
          elements.push(...[stickerDiv, subtitle, button].filter(Boolean));
      }
      else if(type === 'topic' && (topic = await this.managers.dialogsStorage.getForumTopic(this.peerId, this.chat.threadId))) {
          const stickerDiv = document.createElement('div');
          stickerDiv.classList.add(BASE_CLASS + '-sticker');
          stickerDiv.append(await wrapTopicIcon({topic, middleware: this.getMiddleware(), customEmojiSize: TOPIC_ICON_SIZE}));
          this.placeholderTopicIconContainer = stickerDiv;
          this.getMiddleware().onDestroy(() => {
              this.placeholderTopicIconContainer = undefined;
          });
          const title = i18n('TopicEmptyTitle');
          title.classList.add('center', BASE_CLASS + '-topic-title');
          const subtitle = i18n('TopicEmptyDescription');
          subtitle.classList.add('center', BASE_CLASS + '-topic-subtitle');
          elements.push(stickerDiv, title, subtitle);
      }
      else if(type === 'logs') {
          const stickerDiv = document.createElement('div');
          stickerDiv.classList.add(BASE_CLASS + '-sticker');
          stickerDiv.append(Icon('clipboard'));
          const hasFilters = this.inChatQuery || this.committedLogsFilters;
          const title = i18n(!hasFilters ? 'AdminRecentActionsPlaceholder.Title' : 'AdminRecentActionsPlaceholder.WithFilterTitle');
          title.classList.add('center', BASE_CLASS + '-title');
          const subtitle = i18n(!hasFilters ? 'AdminRecentActionsPlaceholder.Description' : 'AdminRecentActionsPlaceholder.WithFilterDescription');
          subtitle.classList.add('center', BASE_CLASS + '-logs-subtitle');
          elements.push(stickerDiv, title, subtitle);
      }
      if(listElements) {
          elements.push(...listElements.map((elem) => {
              const span = document.createElement('span');
              span.classList.add(BASE_CLASS + '-list-item');
              span.append(elem);
              return span;
          }));
          if(type === 'group') {
              listElements.forEach((elem) => {
                  const i = Icon('check', BASE_CLASS + '-list-check');
                  elem.prepend(i);
              });
          }
          else if(type === 'saved') {
              listElements.forEach((elem) => {
                  const i = document.createElement('span');
                  i.classList.add(BASE_CLASS + '-list-bullet');
                  i.innerText = '•';
                  elem.prepend(i);
              });
          }
      }
      if(elements.length > 1) {
          bubble.classList.add('has-service-description');
      }
      elements.forEach((element) => element.classList.add(BASE_CLASS + '-line'));
  },
  async processLocalMessageRender(message, animate) {
      const isSponsored = !!message.pFlags.sponsored;
      const onClearedBefore = () => {
          this.log.warn('local message was cleared before render', message);
      };
      const p = async(result) => {
          const {bubble} = await result;
          if(!bubble) {
              onClearedBefore();
              return result;
          }
          const fullMid = makeFullMid(message);
          const middleware = bubble.middlewareHelper.get();
          const m = middlewarePromise(middleware);
          bubble.message = message;
          bubble.classList.add('is-group-last', 'is-group-first');
          const updatePosition = () => {
              if(this.updatePlaceholderPosition === updatePosition) {
                  this.updatePlaceholderPosition = undefined;
              }
              if(!middleware() || this.getBubble(fullMid) !== bubble) {
                  onClearedBefore();
                  return;
              }
              appendTo[method](appendWhat);
          };
          if(!isSponsored) {
              if(!this.shouldShowBotforumNewTopic())
                  bubble.classList.add('bubble-first');
              bubble.classList.remove('can-have-tail', 'is-in');
          }
          if(this.shouldShowBotforumNewTopic())
              bubble.classList.add('bubble-last', 'botforum-new-topic-bubble');
          const elements = [];
          const isBot = this.chat.isBot;
          const appendWhat = bubble;
          let renderPromise, appendTo = this.container, method = 'append', elementsMethod = 'prepend';
          if(this.chat.isRestricted) {
              renderPromise = this.renderEmptyPlaceholder('restricted', bubble, message, elements);
          }
          else if(isSponsored) {
              bubble.classList.add('avoid-selection');
              appendTo = this.chatInner;
              method = 'append';
              animate = false;
          }
          else if(this.shouldShowBotforumNewTopic()) {
              animate = false;
              appendTo = this.chatInner;
              method = 'append';
              elementsMethod = 'replaceChildren';
              elements.push(new BotforumNewTopic);
          }
          else if(isBot && message._ === 'message') {
              if(isMessageForVerificationBot(message)) {
                  const langPackString = I18n.strings.get('VerificationCodesBotDescription');
                  assumeType(langPackString);
                  const messageText = langPackString.value;
                  elements.push(messageText);
                  elementsMethod = 'replaceChildren';
                  bubble.classList.add('placeholder-when-no-messages');
              }
              else {
                  const b = document.createElement('b');
                  b.append(i18n('BotInfoTitle'));
                  elements.push(b, '\n\n');
              }
              method = 'prepend';
              appendTo = this.chatInner;
          }
          else if(this.chat.isMonoforum && !this.chat.canManageDirectMessages) {
              renderPromise = this.renderEmptyPlaceholder('directChannelMessages', bubble, message, elements);
          }
          else if(this.chat.isAnyGroup && this.chat.peer.pFlags.creator) {
              renderPromise = this.renderEmptyPlaceholder('group', bubble, message, elements);
          }
          else if(this.chat.type === ChatType.Scheduled) {
              renderPromise = this.renderEmptyPlaceholder('noScheduledMessages', bubble, message, elements);
          }
          else if(rootScope.myId === this.peerId) {
              renderPromise = this.renderEmptyPlaceholder('saved', bubble, message, elements);
          }
          else if(this.peerId.isUser() && !isBot && (await m(this.chat.canSend())) && this.chat.type === ChatType.Chat) {
              const requirement = await this.managers.appUsersManager.getRequirementToContact(this.peerId.toUserId());
              if(requirement._ === 'requirementToContactPremium') {
                  renderPromise = this.renderEmptyPlaceholder('premiumRequired', bubble, message, elements);
              }
              else if(requirement._ === 'requirementToContactPaidMessages' &&
                  !((await this.managers.appProfileManager.hasBussinesIntro(this.peerId.toUserId())) && this.chat.starsAmount <= +this.chat.stars())) {
                  renderPromise = this.renderEmptyPlaceholder('paidMessages', bubble, message, elements);
              }
              else {
                  renderPromise = this.renderEmptyPlaceholder('greeting', bubble, message, elements);
              }
          }
          else if((this.chat.isBotforum || this.chat.isForum) && this.chat.threadId) {
              renderPromise = this.renderEmptyPlaceholder('topic', bubble, message, elements);
          }
          else if(this.chat.type === ChatType.Logs) {
              renderPromise = this.renderEmptyPlaceholder('logs', bubble, message, elements);
          }
          else {
              renderPromise = this.renderEmptyPlaceholder('noMessages', bubble, message, elements);
          }
          if(renderPromise) {
              await renderPromise;
          }
          if(elements.length) {
              const messageDiv = bubble.querySelector('.message, .service-msg');
              messageDiv[elementsMethod](...elements);
          }
          if(this.chat.setPeerPromise) {
              const setOn = bubble.firstElementChild;
              if(setOn) {
                  setOn.classList.add('no-transition');
                  this.chat.setPeerPromise.catch(noop).finally(() => {
                      setOn.classList.remove('no-transition');
                  });
              }
              const prevAttach = this.attachPlaceholderOnRender;
              this.attachPlaceholderOnRender = () => {
                  this.attachPlaceholderOnRender = undefined;
                  prevAttach?.();
                  updatePosition();
              };
          }
          else {
              this.updatePlaceholderPosition = updatePosition;
          }
          bubble.middlewareHelper.onDestroy(() => {
              if(this.emptyPlaceholderBubble === bubble) {
                  this.emptyPlaceholderBubble = undefined;
              }
          });
          this.emptyPlaceholderBubble = bubble;
          return result;
      };
      return this.safeRenderMessage({
          message,
          reverse: !isSponsored,
          updatePosition: false,
          processResult: p,
          canAnimateLadder: true
      });
  },
  makeViewButton(options) {
      const button = Button('btn-primary btn-primary-transparent bubble-view-button', options);
      const text = button.querySelector('.i18n');
      if(text) {
          text.classList.add('bubble-view-button-text');
      }
      return button;
  },
  generateLocalMessageId(addOffset = 0) {
      // const INCREMENT = 0x10;
      const offset = (this.chat.type === ChatType.Scheduled ? -1 : 0) + addOffset;
      // offset = generateMessageId(offset);
      // id: -Math.abs(+this.peerId * INCREMENT + offset),
      const id = -Math.abs(offset);
      // const mid = -Math.abs(generateMessageId(id));
      const mid = id;
      return {id, mid};
  },
  async generateLocalFirstMessage(service, fill, addOffset = 0) {
      const {id, mid} = this.generateLocalMessageId(addOffset);
      let message = {
          _: service ? 'messageService' : 'message',
          date: 0,
          id,
          mid,
          peer_id: await this.managers.appPeersManager.getOutputPeer(this.peerId),
          pFlags: {
              local: true
          }
      };
      if(!service) {
          message.message = '';
      } /*  else {
        (message as Message.messageService).action = {} as any;
      } */
      assumeType(message);
      fill === null || fill === void 0 ? void 0 : fill(message);
      const savedMessages = await this.managers.appMessagesManager.saveMessages([message], {storage: new Map()});
      message = savedMessages[0];
      message.mid = mid;
      return message;
  },
  async generateSponsoredMessage(sponsoredMessage, idx) {
      const offset = SPONSORED_MESSAGE_ID_OFFSET + idx;
      const msg = await this.generateLocalFirstMessage(false, (message) => {
          message.message = '';
          message.from_id = {_: 'peerUser', user_id: NULL_PEER_ID};
          message.pFlags.sponsored = true;
          message.pFlags.invert_media = true;
          message.sponsoredMessage = sponsoredMessage;
          const sponsoredMedia = sponsoredMessage.media;
          const localWebPage = {
              _: 'webPage',
              id: message.mid,
              pFlags: {
                  has_large_media: !!sponsoredMedia || undefined
              },
              url: '',
              display_url: '',
              hash: 0,
              description: sponsoredMessage.message,
              entities: sponsoredMessage.entities,
              document: sponsoredMedia === null || sponsoredMedia === void 0 ? void 0 : sponsoredMedia.document,
              photo: sponsoredMedia === null || sponsoredMedia === void 0 ? void 0 : sponsoredMedia.photo
          };
          message.media = {
              _: 'messageMediaWebPage',
              pFlags: {
                  force_large_media: !!sponsoredMedia || undefined
              },
              webpage: localWebPage
          };
      }, offset);
      this.sponsoredMessagesMids.push(makeFullMid(this.peerId, msg.mid));
      return msg;
  },
  async loadSponsoredMessages() {
      if(this.sponsoredMessagesLoaded)
          return;
      const log = this.log.bindPrefix('sponsored-' + (Math.random() * 1000 | 0));
      const middleware = this.getMiddleware(() => this.getSponsoredMessagePromise === promise);
      const promise = this.getSponsoredMessagePromise = this.managers.appMessagesManager.getSponsoredMessage(this.peerId)
          .then((sponsoredMessages) => {
          if(!middleware() || sponsoredMessages._ === 'messages.sponsoredMessagesEmpty') {
              return;
          }
          log('sponsored messages:', sponsoredMessages);
          if(sponsoredMessages.posts_between) {
              this.sponsoredMessageEvery = sponsoredMessages.posts_between;
              Promise.all(sponsoredMessages.messages.map((it, idx) => this.generateSponsoredMessage(it, idx))).then((msgs) => {
                  this.messagesSinceLastSponsored = 0;
                  this.sponsoredMessages = this.sponsoredMessagesAvailable = msgs;
                  if(this.scrollable.loadedAll.bottom) {
                      this.performHistoryResult({history: [msgs.shift()]}, false);
                  }
              });
              return;
          }
          const sponsoredMessage = sponsoredMessages.messages[0];
          if(!sponsoredMessage) {
              log('no message');
              return;
          }
          const messagePromise = this.generateSponsoredMessage(sponsoredMessage, 0);
          return Promise.all([
              messagePromise,
              this.getHistoryTopPromise, // wait for top load and execute rendering after or with it
              this.messagesQueuePromise
          ]).then(([message]) => {
              if(!middleware())
                  return;
              if(this.scrollable.loadedAll.bottom) {
                  this.performHistoryResult({history: [message]}, false);
              }
              else {
                  this.sponsoredMessagesAvailable = [message];
              }
          });
      }).finally(() => {
          if(this.getSponsoredMessagePromise === promise) {
              this.getSponsoredMessagePromise = undefined;
              this.sponsoredMessagesLoaded = true;
          }
      });
  },
  async renderBotPlaceholder() {
      const _log = this.log.bindPrefix('bot placeholder');
      const middleware = this.getMiddleware();
      const userFull = getCachedFullPeer(this.peerId);
      _log('getting profile, cached:', !!userFull);
      const processPromise = Promise.resolve(userFull || fullPeersStore.request(this.peerId)).then(async(userFull) => {
          var _a;
          if(!middleware()) {
              return;
          }
          if(!((_a = userFull.bot_info) === null || _a === void 0 ? void 0 : _a.description)) {
              _log.warn('no description');
              return this.checkIfEmptyPlaceholderNeeded();
          }
          const message = await this.generateLocalFirstMessage(false, (message) => {
              const botInfo = userFull.bot_info;
              message.message = botInfo.description;
              if(botInfo.description_document)
                  message.media = {_: 'messageMediaDocument', document: botInfo.description_document, pFlags: {}};
              if(botInfo.description_photo)
                  message.media = {_: 'messageMediaPhoto', photo: botInfo.description_photo, pFlags: {}};
          });
          if(!middleware()) {
              return;
          }
          _log('rendering');
          const renderPromise = this.processLocalMessageRender(message, false).then(() => {
              _log('done');
          });
          return {renderPromise};
      });
      if(!userFull) {
          return;
      }
      return processPromise;
  },
  async renderBotforumPlaceholder() {
      const middleware = this.getMiddleware();
      const message = await this.generateLocalFirstMessage(false, (message) => {
          message.message = '-'; // will get replaced anyway
          message.date = Date.now() * 1000;
      });
      if(!middleware()) {
          return;
      }
      return {
          renderPromise: this.processLocalMessageRender(message, false)
      };
  },
  async renderUnknownUserPlaceholder() {
      const middleware = this.getMiddleware();
      const [user, userFull] = await Promise.all([
          this.managers.appUsersManager.getUser(this.peerId.toUserId()),
          this.managers.appProfileManager.getProfile(this.peerId.toUserId())
      ]);
      if(!middleware())
          return;
      const message = await this.generateLocalFirstMessage(true);
      return this.safeRenderMessage({
          message,
          reverse: true,
          updatePosition: false,
          processResult: async(result) => {
              const {bubble} = await result;
              bubble.classList.add('unknown-user-bubble');
              const content = bubble.querySelector('.bubble-content');
              content.replaceChildren();
              content.append(createUnknownUserBubble({
                  middleware,
                  peerId: this.peerId,
                  peerSettings: this.peerSettings,
                  user,
                  userFull
              }));
              this.chatInner.prepend(bubble);
              this.emptyPlaceholderBubble = bubble;
              return result;
          },
          canAnimateLadder: true
      });
  },
  async checkIfEmptyPlaceholderNeeded() {
      if(this.scrollable.loadedAll.top &&
          this.scrollable.loadedAll.bottom &&
          !this.pendingEphemeralHistory &&
          !this.hasRenderedEphemeralMessages() &&
          this.emptyPlaceholderBubble === undefined &&
          !shouldShowUnknownUserPlaceholder(this.peerSettings) &&
          (!this.chat.isBotforum || this.chat.canManageBotforumTopics) &&
          (this.chat.isRestricted ||
              this.chat.type === ChatType.Logs ||
              (Object.keys(this.bubbles).length &&
                  !this.getRenderedLength()) ||
              (this.chat.type === ChatType.Scheduled && !this.getRenderedLength()) ||
              !this.chat.getHistoryStorage().count)) {
          this.log('inject empty peer placeholder');
          const message = await this.generateLocalFirstMessage(true);
          return {renderPromise: this.processLocalMessageRender(message)};
      }
  },
  shouldShowBotforumNewTopic() {
      return this.chat.isBotforum && !this.chat.threadId && this.chat.canManageBotforumTopics;
  }
};
