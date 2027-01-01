import {computeMessageForwardability} from '@components/chat/bubbleStateControllers';
import {ChatType} from '@components/chat/chatType';
import {clearCollapsedBubbleBar, ensureCollapsedBubbleBar} from '@components/chat/ugramHistory';
import {getTimelineDate, isGuestChatMessage, isMessage, isMessageForVerificationBot} from '@components/chat/utils';
import Icon from '@components/icon';
import AppMediaViewer from '@components/mediaViewer';
import showStickersPopup from '@components/popups/stickers';
import {playWebPageVideo} from '@components/popups/webPageVideo';
import {createStoriesViewerWithPeer} from '@components/stories/viewer';
import {toastNew} from '@components/toast';
import {wrapTopicIcon} from '@components/wrappers/messageActionTextNewUnsafe';
import DEBUG from '@config/debug';
import forEachReverse from '@helpers/array/forEachReverse';
import cancelEvent from '@helpers/dom/cancelEvent';
import {CLICK_EVENT_NAME} from '@helpers/dom/clickEvent';
import {getSimulatedEvent} from '@helpers/dom/dispatchEvent';
import findUpAttribute from '@helpers/dom/findUpAttribute';
import findUpClassName from '@helpers/dom/findUpClassName';
import {getMiddleware} from '@helpers/middleware';
import noop from '@helpers/noop';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import {PEER_CHANGED_ERROR, SimulatedClickSymbol, TOPIC_ICON_SIZE, getBubbleFullMid, makeFullMid, splitFullMid} from '@components/chat/bubbles/shared';
import backend from '@backend';
import {MessageActionKind, SearchFilterKind, SpecialPeerKind} from '@backend/model';

export const BubblesMediaAndLookupMixin = {
  openEmojiPackByTarget(stickerEmojiEl) {
      backend.stickers.getCustomEmoji(stickerEmojiEl.dataset.docId).then((doc) => {
          const inputStickerSet = backend.model.media.customEmojiStickerSet(doc);
          if(!inputStickerSet) {
              return;
          }
          showStickersPopup(inputStickerSet, true, this.chat.input);
      });
  },
  resolveBubbleMessage(bubble, fullMid) {
      const fromChat = fullMid ? this.chat.getMessage(fullMid) : undefined;
      if(fromChat) {
          return fromChat;
      }
      if(!bubble) {
          return undefined;
      }
      if(fullMid && Array.isArray(bubble._ugramGroupedMessages)) {
          const {mid} = splitFullMid(fullMid);
          const groupedMatch = bubble._ugramGroupedMessages.find((item) => backend.model.message.id(item) === mid);
          if(groupedMatch) {
              return groupedMatch;
          }
      }
      return bubble.message || bubble._ugramContext?.message || bubble._ugramMessage;
  },
  checkTargetForMediaViewer(target, e, mediaTimestamp) {
      var _a, _b, _c;
      const bubble = findUpClassName(target, 'bubble');
      const documentDiv = findUpClassName(target, 'document-with-thumb');
      if(this.chat.type === ChatType.Logs)
          return;
      // Prevent recursive click event simulation
      if(e && e[SimulatedClickSymbol])
          return;
      const playableWebPagePreview = findUpClassName(target, 'is-playable-video');
      if(playableWebPagePreview) {
          const videoInfo = this.webPageVideoInfo && this.webPageVideoInfo.get(playableWebPagePreview);
          if(videoInfo) {
              if(e && (e.metaKey || e.ctrlKey)) {
                  return;
              }
              if(e) {
                  cancelEvent(e);
              }
              playWebPageVideo(videoInfo);
              return true;
          }
      }
      const simulateClickEvent = (target) => {
          const event = getSimulatedEvent(CLICK_EVENT_NAME);
          event[SimulatedClickSymbol] = true;
          target.dispatchEvent(event);
      };
      let pollViewerTarget;
      if(pollViewerTarget = target.closest('[data-poll-viewer-idx]')) {
          const preloader = pollViewerTarget.querySelector('.preloader-container');
          if(preloader && e) {
              simulateClickEvent(preloader);
              cancelEvent(e);
              return;
          }
          const bubbleContext = this.contexts.get(bubble);
          (_b = (_a = bubbleContext === null || bubbleContext === void 0 ? void 0 : bubbleContext.pollMessageContentControls) === null || _a === void 0 ? void 0 : _a.openMediaViewer) === null || _b === void 0 ? void 0 : _b.call(_a, +pollViewerTarget.dataset.pollViewerIdx);
          return true;
      }
      else if(target.closest('.poll-message-content')) {
          return;
      }
      if((target.tagName === 'IMG' && !target.classList.contains('emoji') && !target.classList.contains('document-thumb')) ||
          target.classList.contains('album-item') ||
          target.classList.contains('album-item-media') ||
          // || isVideoComponentElement
          (target.tagName === 'VIDEO' && !bubble.classList.contains('round')) ||
          (documentDiv && !documentDiv.querySelector('.preloader-container')) ||
          target.classList.contains('canvas-thumbnail')) {
          const groupedItem = findUpClassName(target, 'album-item') || findUpClassName(target, 'document-container');
          const preloader = (groupedItem || bubble).querySelector('.preloader-container');
          if(preloader && e) {
              simulateClickEvent(preloader);
              cancelEvent(e);
              return;
          }
          cancelEvent(e);
          const groupedItemIndex = groupedItem ? +((_c = groupedItem.dataset.index) !== null && _c !== void 0 ? _c : -1) : -1;
          const fullMessageId = getBubbleFullMid(groupedItemIndex !== -1 ? bubble : groupedItem || bubble);
          let message = this.chat.getMessage(fullMessageId), isSponsored = false;
          let isDeletedPreserved = bubble.classList.contains('is-ugram-deleted');
          if(!message) {
              if(splitFullMid(fullMessageId).mid < 0) {
                  message = bubble.message;
                  isSponsored = true;
              }
              else {
                  message = this.resolveBubbleMessage(bubble, fullMessageId);
                  if(message) {
                      isDeletedPreserved = true;
                  }
                  else {
                      this.log.warn('no message by messageId:', fullMessageId);
                      return;
                  }
              }
          }
          if(bubble.classList.contains('story')) {
              const container = findUpAttribute(target, 'data-story-peer-id');
              const storyPeerId = container.dataset.storyPeerId.toPeerId();
              const storyId = +container.dataset.storyId;
              createStoriesViewerWithPeer({
                  target: () => container.querySelector('.media-container-aspecter') || target,
                  peerId: storyPeerId,
                  id: storyId
              });
              return;
          }
          const SINGLE_MEDIA_CLASSNAME = 'single-media';
          const isSingleMedia = bubble.classList.contains(SINGLE_MEDIA_CLASSNAME) || isDeletedPreserved;
          const mediaModel = backend.model.media;
          const msgModel = backend.model.message;
          const f = documentDiv ? (media) => {
              return AppMediaViewer.isMediaCompatibleForDocumentViewer(media);
          } : (media) => {
              return mediaModel.isPhoto(media) || ['video', 'gif'].includes(media.type);
          };
          const skipSensitive = !this.chat.isSensitive && !msgModel.isSensitive(message);
          const targets = [];
          const fullMids = isSingleMedia ? [fullMessageId] : this.getRenderedHistory('asc').map((fullMid) => {
              const bubble = this.getBubble(fullMid);
              if(!isSingleMedia && bubble.classList.contains(SINGLE_MEDIA_CLASSNAME)) {
                  return;
              }
              const message = this.resolveBubbleMessage(bubble, fullMid);
              const media = msgModel.media(message);
              if(skipSensitive && msgModel.isSensitive(message)) {
                  return;
              }
              return media && f(media) && fullMid;
          }).filter(Boolean);
          fullMids.forEach((fullMid) => {
              let bubble = this.skippedMids.has(fullMid) ? undefined : this.getBubble(fullMid);
              if(!bubble) {
                  bubble = this.chatInner.querySelector(`.grouped-item:not(.album-item)[data-mid="${fullMid}"]`);
                  if(bubble) {
                      bubble = findUpClassName(bubble, 'bubble');
                  }
              }
              if(!bubble) {
                  return;
              }
              let selector;
              if(documentDiv) {
                  selector = '.document-container';
              }
              else {
                  const withTail = bubble.classList.contains('with-media-tail');
                  // selector = '.album-item video, .album-item img, .preview video, .preview img, ';
                  selector = '.album-item, .webpage-preview, ';
                  // selector = '.album-item, ';
                  if(withTail) {
                      selector += '.bubble__media-container';
                  }
                  else {
                      selector += '.attachment';
                  }
              }
              const elements = Array.from(bubble.querySelectorAll(selector));
              const parents = new Set();
              if(documentDiv) {
                  elements.forEach((element) => {
                      if(skipSensitive && msgModel.isSensitive(message)) {
                          return;
                      }
                      targets.push({
                          element: element.querySelector('.document-ico'),
                          mid: +element.dataset.mid,
                          peerId: this.peerId,
                          fullMid: getBubbleFullMid(element)
                      });
                  });
              }
              else {
                  const hasAspecter = !!bubble.querySelector('.media-container-aspecter');
                  elements.forEach((element) => {
                      var _a;
                      element = element.querySelector('video, img') || element;
                      if(hasAspecter && !findUpClassName(element, 'media-container-aspecter'))
                          return;
                      const albumItem = findUpClassName(element, 'album-item');
                      const parent = albumItem || element.parentElement;
                      if(parents.has(parent))
                          return;
                      parents.add(parent);
                      const _fullMid = groupedItemIndex !== -1 ? fullMid : getBubbleFullMid(albumItem || element) || fullMid;
                      const targetMessage = this.resolveBubbleMessage(bubble, _fullMid);
                      targets.push({
                          element,
                          mid: splitFullMid(_fullMid).mid,
                          peerId: this.peerId,
                          fullMid: _fullMid,
                          message: isDeletedPreserved ? targetMessage : undefined,
                          index: albumItem && +((_a = albumItem.dataset.index) !== null && _a !== void 0 ? _a : -1)
                      });
                  });
              }
          });
          // * filter duplicates (can have them in grouped documents)
          forEachReverse(targets, (target, idx, arr) => {
              const foundIndex = arr.findIndex((t) => t.element === target.element);
              if(foundIndex !== idx) {
                  arr.splice(foundIndex, 1);
              }
          });
          // targets.sort((a, b) => a.mid - b.mid);
          const idx = groupedItemIndex === -1 ? targets.findIndex((t) => t.fullMid === fullMessageId) : targets.findIndex((t) => t.index === groupedItemIndex);
          if(DEBUG) {
              this.log('open mediaViewer single with ids:', fullMids, idx, targets);
          }
          if(!targets[idx]) {
              if(isDeletedPreserved) {
                  const fallbackElement = bubble.querySelector('video, img') || target;
                  targets.push({
                      element: fallbackElement,
                      mid: splitFullMid(fullMessageId).mid,
                      peerId: this.peerId,
                      fullMid: fullMessageId,
                      message,
                      index: groupedItemIndex
                  });
              }
              else {
                  this.log('no target for media viewer!', target);
                  return;
              }
          }
          const resolvedIdx = idx >= 0 && targets[idx] ? idx : targets.length - 1;
          new AppMediaViewer(undefined, isSponsored, isDeletedPreserved)
              .setSearchContext({
              threadId: this.chat.threadId,
              peerId: this.peerId,
              monoforumThreadId: this.chat.monoforumThreadId,
              inputFilter: backend.model.input.searchFilter(documentDiv ? SearchFilterKind.DOCUMENT : SearchFilterKind.PHOTO_VIDEO),
              useSearch: this.chat.type !== ChatType.Scheduled && !isSingleMedia && !isDeletedPreserved,
              skipSensitive,
              isScheduled: this.chat.type === ChatType.Scheduled
          })
              .openMedia({
              message: message,
              index: targets[resolvedIdx].index,
              target: targets[resolvedIdx].element,
              fromRight: 0,
              reverse: true,
              prevTargets: targets.slice(0, resolvedIdx),
              nextTargets: targets.slice(resolvedIdx + 1),
              mediaTimestamp
          });
          return true;
      }
  },
  async handleRepliesClick(bubbleFullMid, additionalSetPeerProps = {}) {
      if(backend.model.peer.specialKind(this.peerId) === SpecialPeerKind.REPLIES) {
          const message = this.chat.getMessage(bubbleFullMid);
          const replyInfo = backend.model.message.replyInfo(message);
          const fwdInfo = backend.model.message.forwardInfo(message);
          const peerId = replyInfo.peerId;
          const threadId = replyInfo.topId;
          const lastMsgId = fwdInfo.savedMessageId;
          return Promise.resolve(this.chat.appImManager.openThread({
              peerId,
              lastMsgId,
              threadId
          })).catch((err) => {
              this.log.error('openThread error:', err);
          });
      }
      const message1 = this.chat.getMessage(bubbleFullMid);
      const message = await backend.threads.getMessageWithReplies({message: message1});
      const repliesInfo = backend.model.message.repliesInfo(message);
      if(!repliesInfo) {
          return;
      }
      const discussionPeerId = repliesInfo.discussionPeerId;
      if(discussionPeerId && this.chat.appImManager.isPeerForbidden?.(discussionPeerId)) {
          toastNew({langPackKey: 'Community.GroupNotAccessible'});
          return;
      }
      try {
          const discussionMessage = await backend.threads.getDiscussion(this.peerId, backend.model.message.id(message));
          const targetPeerId = discussionMessage?.peerId || discussionPeerId;
          if(!discussionMessage || !targetPeerId || this.chat.appImManager.isPeerForbidden?.(targetPeerId)) {
              toastNew({langPackKey: 'Community.GroupNotAccessible'});
              return;
          }
          return await this.chat.appImManager.setInnerPeer(Object.assign(Object.assign({}, additionalSetPeerProps), {
              peerId: targetPeerId,
              type: ChatType.Discussion,
              threadId: backend.model.message.id(discussionMessage)
          }));
      } catch(err) {
          if(!this.chat.appImManager.handleDiscussionAccessError?.(err, discussionPeerId, true, true)) {
              this.log.error('getDiscussionMessage error:', err);
              toastNew({langPackKey: 'Error.AnError'});
          }
      }
  },
  playMediaWithTimestampAndMid({middleware, lastMsgFullMid, mediaTimestamp}) {
      this.getMountedBubble(lastMsgFullMid).then((mounted) => {
          if(!middleware() || !mounted) {
              return;
          }
          this.playMediaWithTimestamp(mounted.bubble, mediaTimestamp);
      });
  },
  playMediaWithTimestamp(element, timestamp) {
      const bubble = findUpClassName(element, 'bubble');
      const groupedItem = findUpClassName(element, 'grouped-item');
      const groupedItemMid = groupedItem ? +groupedItem.dataset.mid : +bubble.dataset.textMid;
      let attachment = bubble.querySelector('.attachment');
      if(attachment) {
          if(groupedItemMid) {
              attachment = attachment.querySelector(`[data-mid="${groupedItemMid}"]`);
          }
          const media = attachment.querySelector('img, video, canvas');
          this.checkTargetForMediaViewer(media, undefined, timestamp);
          return;
      }
      const audio = (groupedItem || bubble).querySelector('.audio');
      if(audio) {
          audio.playWithTimestamp(timestamp);
          return;
      }
      const replyToPeerId = bubble.dataset.replyToPeerId.toPeerId();
      const replyToMid = +bubble.dataset.replyToMid;
      if(replyToPeerId && replyToMid) {
          if(replyToPeerId === this.peerId) {
              this.chat.setMessageId({lastMsgId: replyToMid, mediaTimestamp: timestamp});
          }
          else {
              this.chat.appImManager.setInnerPeer({
                  stack: this.chat.appImManager.getStackFromElement(bubble),
                  peerId: replyToPeerId,
                  mediaTimestamp: timestamp
              });
          }
      }
  },
  getBubble(peerId, mid) {
      let fullMid;
      if(mid) {
          fullMid = makeFullMid(peerId, mid);
      }
      else {
          fullMid = peerId;
      }
      return this.bubbles[fullMid];
  },
  getBubbleByPoint(verticalSide) {
      const slice = this.getViewportSlice();
      const item = slice.visible[verticalSide === 'top' ? 0 : slice.visible.length - 1];
      return item === null || item === void 0 ? void 0 : item.element;
  },
  async getGroupedBubble(peerId, groupId) {
      const album = await backend.messages.getAlbum(groupId);
      for(const {mid} of album) {
          const fullMid = makeFullMid(peerId, mid);
          const bubble = this.getBubble(fullMid);
          if(bubble && !this.skippedMids.has(fullMid)) {
              // const maxId = Math.max(...mids); // * because in scheduled album can be rendered by lowest mid during sending
              return {
                  bubble,
                  peerId,
                  mid
                  // message: await this.chat.getMessage(maxId) as Message.message
              };
          }
      }
  },
  getBubbleGroupedItems(bubble) {
      return Array.from(bubble.querySelectorAll('.grouped-item'));
  },
  async getMountedBubble(fullMid) {
      let message, peerId, mid;
      if(typeof (fullMid) === 'string') {
          const d = splitFullMid(fullMid);
          peerId = d.peerId;
          mid = d.mid;
          message = this.chat.getMessageByPeer(peerId, mid);
      }
      else {
          message = fullMid;
          peerId = message.peerId;
          mid = backend.model.message.id(message);
          fullMid = makeFullMid(peerId, mid);
      }
      if(!message) {
          return;
      }
      const groupedId = backend.model.message.groupedId(message);
      if(groupedId) {
          const a = await this.getGroupedBubble(peerId, groupedId);
          if(a) {
              a.bubble = a.bubble.querySelector(`.document-container[data-mid="${mid}"]`) || a.bubble;
              return a;
          }
      }
      const bubble = this.getBubble(fullMid);
      if(!bubble || this.skippedMids.has(fullMid))
          return;
      return {bubble, peerId, mid};
  },
  findNextMountedBubbleByMsgId(fullMid, prev) {
      if(this.chat.type === ChatType.Search) {
          const fullMids = this.getRenderedHistory('desc', true);
          const idx = fullMids.indexOf(fullMid);
          if(idx === -1)
              return;
          const nextFullMid = fullMids[idx + (prev ? -1 : 1)];
          return this.getBubble(nextFullMid);
      }
      const fullMids = this.getRenderedHistory(prev ? 'desc' : 'asc', true);
      let filterCallback;
      if(prev)
          filterCallback = (_mid) => splitFullMid(_mid).mid < splitFullMid(fullMid).mid;
      else
          filterCallback = (_mid) => splitFullMid(fullMid).mid < splitFullMid(_mid).mid;
      const foundMid = fullMids.find((fullMid) => {
          var _a;
          if(!filterCallback(fullMid))
              return false;
          return !!((_a = this.getBubble(fullMid)) === null || _a === void 0 ? void 0 : _a.parentElement);
      });
      return this.getBubble(foundMid);
  },
  matchesCurrentThread(message) {
      if(this.chat.threadId &&
          backend.model.message.threadId(message, {
              isForum: this.chat.isForum,
              isBotforum: this.chat.isBotforum
          }) !== this.chat.threadId) {
          return false;
      }
      return !this.chat.monoforumThreadId ||
          backend.model.message.threadId(message) === this.chat.monoforumThreadId;
  },
  isMessageInCurrentThread(message) {
      if(message.peerId !== this.peerId) {
          return false;
      }
      return this.matchesCurrentThread(message);
  },
  getLastBubble() {
      var _a;
      const group = this.bubbleGroups.lastGroup;
      return (_a = group === null || group === void 0 ? void 0 : group.lastItem) === null || _a === void 0 ? void 0 : _a.bubble;
  },
  getRenderedLength() {
      return this.getRenderedHistory().length;
  },
  updateHasMessages() {
      const hasMessages = this.hasRenderedEphemeralMessages() || this.chat.hasMessages();
      [this.chatInner, this.remover].forEach((element) => {
          element.classList.toggle('no-messages', !hasMessages);
      });
  },
  renderMessagesQueue(options) {
      return this.batchProcessor.addToQueue(options);
  },
  ejectBubbles() {
      for(const bubble of this.bubblesToEject) {
          bubble.remove();
          bubble.middlewareHelper?.destroy?.();
      }
      this.bubblesToEject.clear();
  },
  groupBubbles(items) {
      let modifiedGroups;
      if(this.chat.type === ChatType.Scheduled) {
          modifiedGroups = new Set();
          items.forEach(({bubble}) => {
              const message = bubble._ugramMessage;
              const item = this.bubbleGroups.getItemByBubble(bubble);
              const group = item === null || item === void 0 ? void 0 : item.group;
              if(group && backend.model.message.date(item.message) !== backend.model.message.date(message)) {
                  this.bubbleGroups.removeItem(item);
                  modifiedGroups.add(group);
              }
          });
      }
      items.forEach(({bubble, reverse}) => {
          this.bubbleGroups.prepareForGrouping(bubble, bubble._ugramMessage, reverse);
      });
      const groups = this.bubbleGroups.groupUngrouped();
      const avatarPromises = Array.from(groups).map((group) => {
          const firstItem = group.firstItem;
          if(!firstItem) {
              return;
          }
          const shouldHaveAvatar = this.isAvatarNeeded(firstItem.message);
          if(shouldHaveAvatar) {
              if(group.avatar) {
                  return;
              }
              return group.createAvatar(firstItem.message);
          }
      }).filter(Boolean);
      if(modifiedGroups) {
          for(const group of modifiedGroups) {
              groups.add(group);
          }
      }
      return {
          groups: [...groups],
          avatarPromises
      };
  },
  getMiddleware(additionalCallback) {
      return this.middlewareHelper.get(additionalCallback);
  },
  canForward(message) {
      return computeMessageForwardability({
          message,
          getFullPeer: () => this.chat.fullPeer(),
          getPeer: peerId => backend.peers.peek(peerId)
      });
  },
  makeFullMid(message) {
      if(backend.model.participant.isAdminLogEvent(message))
          return makeFullMid(this.chat.peerId, +message.id);
      return makeFullMid(message);
  },
  isAvatarNeeded(message) {
      var _a;
      if(backend.model.participant.isAdminLogEvent(message)) {
          const entry = this.resolveAdminLogUnsafe({
              log: message,
              noJsx: true
          });
          if(!entry)
              return false;
          if(entry.type === 'default')
              message = entry.message;
          else if(entry.type === 'regular')
              return backend.model.participant.peerId(message) !== backend.session.peekMyId();
          else
              return false;
      }
      if(isMessageForVerificationBot(message))
          return true;
      // * guest-chat messages carry the guest bot's avatar even in a 1-on-1 chat
      if(isGuestChatMessage(message))
          return true;
      return this.chat.isLikeGroup && !this.chat.isOutMessage(message);
  },
  finalizeTypingMessage(message, tempId) {
      const currentlyTyping = this.currentlyTypingMessages[tempId];
      const bubble = currentlyTyping === null || currentlyTyping === void 0 ? void 0 : currentlyTyping.bubble;
      if(!currentlyTyping || !bubble)
          return false;
      currentlyTyping === null || currentlyTyping === void 0 ? void 0 : currentlyTyping.clean();
      delete this.currentlyTypingMessages[tempId];
      this.currentlyTypingMessages[backend.model.message.id(message)] = currentlyTyping;
      currentlyTyping.nextIsEnd = true;
      this.safeRenderMessage({
          message,
          bubble,
          reverse: true
      });
      return true;
  },
  setBubbleSendingStatus(bubble, status, first, message) {
      !first && bubble.classList.remove('is-sending', 'is-error', 'is-sent', 'is-read');
      status && bubble.classList.add('is-' + status);
      bubble.querySelectorAll('.time, .time-inner').forEach((element) => {
          const isReplacingFirst = !!element.querySelector('.time-sending-status');
          if(!status) {
              if(isReplacingFirst) {
                  element.firstElementChild.remove();
              }
              return;
          }
          let icon;
          if(status === 'error')
              icon = 'sendingerror';
          else if(status === 'sending')
              icon = 'sending';
          else if(status === 'sent')
              icon = 'check';
          else
              icon = 'checks';
          const newIcon = Icon(icon, 'time-sending-status');
          if(isReplacingFirst) {
              element.firstElementChild.replaceWith(newIcon);
          }
          else {
              element.prepend(newIcon);
          }
      });
      if(status === 'error') {
          ensureCollapsedBubbleBar(bubble, 'error', message);
      }
      else {
          clearCollapsedBubbleBar(bubble, 'error');
      }
  },
  setBubbleRepliesCount(bubble, count) {
      if(this.chat.threadId)
          return;
      bubble.querySelectorAll('.time, .time-inner').forEach((element) => {
          let previous = element.querySelector('.time-replies');
          if(!count) {
              previous === null || previous === void 0 ? void 0 : previous.remove();
              return;
          }
          if(!previous) {
              previous = document.createElement('span');
              previous.classList.add('time-replies');
              previous.append(document.createTextNode(''), Icon('reply_filled', 'time-replies-icon', 'time-icon'));
          }
          previous.firstChild.textContent = numberThousandSplitter(count);
          if(!previous.parentElement) {
              element.prepend(previous);
          }
      });
  },
  renderNewMessage(message, scrolledDown) {
      const promise = this._renderNewMessage(message, scrolledDown);
      this.renderNewPromises.add(promise);
      promise.catch(noop).finally(() => {
          this.renderNewPromises.delete(promise);
      });
      return promise;
  },
  async _renderNewMessage(message, scrolledDown) {
      if(!this.scrollable.loadedAll.bottom) { // seems search active or sliced
          // this.log('renderNewMessagesByIds: seems search is active, skipping render:', mids);
          const setPeerPromise = this.chat.setPeerPromise;
          if(setPeerPromise) {
              const middleware = this.getMiddleware();
              setPeerPromise.then(() => {
                  if(!middleware())
                      return;
                  const currentMid = this.changedMids.get(backend.model.message.id(message)) ?? backend.model.message.id(message);
                  const newMessage = this.chat.getMessageByPeer(message.peerId, currentMid);
                  this.renderNewMessage(newMessage);
              });
          }
          return;
      }
      if(!this.matchesCurrentThread(message)) {
          return;
      }
      const {savedReaction} = this.chat;
      if(savedReaction === null || savedReaction === void 0 ? void 0 : savedReaction.length) {
          const {reactions} = message;
          const foundReaction = (reactions === null || reactions === void 0 ? void 0 : reactions.results) && savedReaction.every((reaction) => {
              return reactions.results.some((reactionCount) => backend.model.reaction.equals(reactionCount.reaction, reaction));
          });
          if(!foundReaction) {
              return;
          }
      }
      const fullMid = makeFullMid(message);
      if(this.getBubble(fullMid)) {
          return;
      }
      // ! should scroll even without new messages
      /* if(!mids.length) {
        return;
      } */
      if(!scrolledDown) {
          scrolledDown = this.isScrolledDownOrNear() && (!this.scrollingToBubble ||
              this.scrollingToBubble === this.getLastBubble() ||
              this.scrollingToBubble === this.chatInner);
      }
      const middleware = this.getMiddleware();
      if(backend.model.message.isEphemeral(message) && this.emptyPlaceholderBubble) {
          const placeholder = this.emptyPlaceholderBubble;
          this.emptyPlaceholderBubble = undefined;
          this.cleanupPlaceholders(placeholder);
      }
      const {isPaddingNeeded, unsetPadding} = this.setTopPadding(middleware);
      if(scrolledDown) {
          // A forward/reply send collapses the input helper, kicking off
          // chat.preservePaddingScroll() — a 250ms loop pinning the view to the absolute
          // bottom every frame. That pin would follow the new bubble down instantly,
          // leaving the animated scrollToEnd() below with nothing to animate (no reveal,
          // most visibly when forwarding a tall message). Cancel it before the new bubble
          // inflates scrollHeight so the reveal animation owns the scroll.
          this.chat.cancelPreservePaddingScroll();
      }
      const promise = this.performHistoryResult({history: [message]}, false).catch((err) => {
          if(err !== PEER_CHANGED_ERROR) {
              throw err;
          }
      });
      if(scrolledDown) {
          promise.then(() => {
              if(!middleware())
                  return;
              // this.log('renderNewMessagesByIDs: messagesQueuePromise after', this.scrollable.isScrolledDown);
              // this.scrollable.scrollTo(this.scrollable.scrollHeight, 'top', true, true, 5000);
              let bubble;
              if(this.chat.type === ChatType.Scheduled) {
                  bubble = this.getBubble(fullMid);
              }
              const promise = bubble ? this.scrollToBubbleEnd(bubble) : this.scrollToEnd();
              if(isPaddingNeeded) {
                  // it will be called only once even if was set multiple times (that won't happen)
                  promise.then(unsetPadding);
              }
              // this.scrollable.scrollIntoViewNew(this.chatInner, 'end');
              /* setTimeout(() => {
                this.log('messagesQueuePromise afterafter:', this.chatInner.childElementCount, this.scrollable.scrollHeight);
              }, 10); */
          });
      }
      return promise;
  },
  async safeRenderMessage({message, reverse, bubble, updatePosition = true, processResult, canAnimateLadder}) {
      var _b;
      const fullMid = this.makeFullMid(message);
      if(!message) {
          return;
      }
      if(this.renderingMessages.has(fullMid)) {
          if(bubble || this.getBubble(fullMid)) {
              this.pendingRenderMessages.set(fullMid, {message, reverse, updatePosition, processResult, canAnimateLadder});
          }
          return;
      }
      if(this.getBubble(fullMid) && !bubble) {
          return;
      }
      const middlewareHelper = getMiddleware();
      const middleware = middlewareHelper.get();
      const realMiddleware = this.getMiddleware();
      if(this.chat.isBotforum && this.chat.threadId && backend.model.message.isService(message) && backend.model.message.actionKind(message.action) === MessageActionKind.TOPIC_EDIT && this.placeholderTopicIconContainer)
          (async() => {
              const topic = await backend.forums.getTopic({peerId: this.peerId, topicId: this.chat.threadId, cachedOnly: true});
              if(!realMiddleware())
                  return;
              const topicIcon = await wrapTopicIcon({topic, middleware: this.getMiddleware(), customEmojiSize: TOPIC_ICON_SIZE});
              if(!realMiddleware())
                  return;
              this.placeholderTopicIconContainer.replaceChildren(topicIcon);
          })();
      realMiddleware.onClean(() => {
          (this.chat.destroyPromise || this.chat.setPeerPromise || Promise.resolve()).then(() => {
              middlewareHelper.destroy();
          });
      });
      const prevBubble = bubble;
      let newBubble;
      let result;
      try {
          this.renderingMessages.add(fullMid);
          newBubble = document.createElement('div');
          newBubble.middlewareHelper = middlewareHelper;
          newBubble.dataset.mid = '' + (isMessage(message) ? backend.model.message.id(message) : message.id);
          newBubble.dataset.peerId = '' + (isMessage(message) ? message.peerId : this.chat.peerId);
          newBubble.dataset.timestamp = '' + getTimelineDate(message);
          if(prevBubble) {
              // Keep prevBubble & its Vue shell mounted and intact until processBatch swaps
              // newBubble into the DOM atomically, avoiding blank-frame flicker during async render.
              if(prevBubble._ugramHistorySummary) {
                  newBubble._ugramHistorySummary = {...prevBubble._ugramHistorySummary};
              }
              this.skippedMids.delete(fullMid);
              this.bubblesToReplace.set(newBubble, prevBubble);
          }
          newBubble._ugramMessage = message;
          bubble = this.bubbles[fullMid] = newBubble;
          let originalPromise;
          if(isMessage(message)) {
              originalPromise = this.renderMessage({message, reverse, bubble, middleware});
          }
          else {
              originalPromise = this.renderLog({log: message, bubble, reverse, middleware})
                  .then(ret => {
                  ret.message = message;
                  return ret;
              });
          }
          if(processResult) {
              originalPromise = processResult(originalPromise, bubble);
          }
          const promise = originalPromise.then((r) => (r && realMiddleware() ? Object.assign(Object.assign({}, r), {updatePosition, canAnimateLadder}) : undefined));
          this.renderMessagesQueue(promise.catch(() => undefined)).catch((err) => {
              if(err !== PEER_CHANGED_ERROR) {
                  throw err;
              }
          });
          result = await promise;
          if(!realMiddleware()) {
              return;
          }
          if(!result) {
              if(prevBubble && this.bubblesToReplace.get(newBubble) === prevBubble) {
                  this.bubblesToReplace.delete(newBubble);
                  newBubble.middlewareHelper?.destroy?.();
                  if(this.bubbles[fullMid] === newBubble) {
                      this.bubbles[fullMid] = prevBubble;
                  }
              }
              this.skippedMids.add(fullMid);
          }
      }
      catch(err) {
          if(prevBubble && newBubble && this.bubblesToReplace.get(newBubble) === prevBubble) {
              this.bubblesToReplace.delete(newBubble);
              newBubble.middlewareHelper?.destroy?.();
              if(this.bubbles[fullMid] === newBubble) {
                  this.bubbles[fullMid] = prevBubble;
              }
          }
          this.log.error('renderMessage error:', err);
      }
      finally {
          this.renderingMessages.delete(fullMid);
      }
      if(!realMiddleware()) {
          return;
      }
      const pending = this.pendingRenderMessages.get(fullMid);
      if(pending) {
          this.pendingRenderMessages.delete(fullMid);
          const latestBubble = this.getBubble(fullMid);
          if(latestBubble) {
              return this.safeRenderMessage({...pending, bubble: latestBubble});
          }
      }
      return result;
  }
};
