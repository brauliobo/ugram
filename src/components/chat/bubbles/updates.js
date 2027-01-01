import {peekMainAlbumMessage} from '@/ui/messages/album';
import AudioElement from '@components/audio';
import {canHaveSuggestedPostReplyMarkup} from '@components/chat/bubbleParts/suggestedPostReplyMarkup';
import {ChatType} from '@components/chat/chatType';
import {MessageRender} from '@components/chat/messageRender';
import {getShownReactions, REACTIONS_ELEMENTS} from '@components/chat/reactions';
import {applyScheduledBubbleCollapse, applySlowModeQueueBadge, clearSlowModeQueueBadge} from '@components/chat/ugramHistory';
import {tryPatchMessageBubbleInPlace} from '@components/chat/bubbles/inPlaceEdit';
import {activateConversationSenderAvatarFromKeyboard} from '@components/chat/userProfileRouting';
import attachStickerViewerListeners from '@components/stickerViewer';
import StickyIntersector from '@components/stickyIntersector';
import {toastNew} from '@components/toast';
import wrapDocument from '@components/wrappers/document';
import findAndSplice from '@helpers/array/findAndSplice';
import forEachReverse from '@helpers/array/forEachReverse';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import deferredPromise from '@helpers/cancellablePromise';
import cancelEvent from '@helpers/dom/cancelEvent';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import {getCodeBlockClickTarget, toggleCodeBlockWrap} from '@helpers/dom/codeBlockClick';
import copyFromElement from '@helpers/dom/copyFromElement';
import findUpClassName from '@helpers/dom/findUpClassName';
import {fastRaf} from '@helpers/schedulers';
import debounce from '@helpers/schedulers/debounce';
import {_tgico} from '@helpers/tgico';
import useHeavyAnimationCheck, {getHeavyAnimationPromise} from '@hooks/useHeavyAnimationCheck';
import I18n, {i18n} from '@lib/langPack';
import {DO_NOT_SLICE_VIEWPORT_ON_SCROLL, DO_NOT_UPDATE_MESSAGE_REACTIONS, DO_NOT_UPDATE_MESSAGE_REPLY, GLOBAL_MIDS, getMainMidForGrouped, makeFullMid} from '@components/chat/bubbles/shared';
import backend, {BACKEND_EVENTS} from '@backend';
import uiEvents, {UI_EVENTS} from '@/ui/uiEvents';

export const BubblesUpdatesMixin = {
  initBubbleListeners() {
        this.updateMessageReply = async(options) => {
            const middleware = this.getMiddleware();
            await getHeavyAnimationPromise();
            if(!middleware())
                return;
            const callbacks = [];
            const peerId = options.peerId;
            const ids = options.mids || options.ids;
            const needUpdate = this.needUpdate;
            const property = options.mids ? 'replyMid' : 'replyStoryId';
            const promises = ids.map((id) => {
                const filtered = [];
                forEachReverse(needUpdate, (obj, idx) => {
                    if(obj[property] === id && (obj.replyToPeerId === peerId || !peerId)) {
                        // needUpdate.splice(idx, 1)[0];
                        filtered.push(obj);
                    }
                });
                const promises = filtered.map(async({peerId, mid, replyMid, replyToPeerId, logId}) => {
                    const fullMid = makeFullMid(peerId, mid);
                    const logFullMid = logId ? makeFullMid(peerId, +logId) : undefined;
                    const bubble = this.getBubble(fullMid) || (logId && this.getBubble(logFullMid));
                    if(!bubble)
                        return;
                    const [message, originalMessage] = await Promise.all([
                        this.chat.getMessage(fullMid),
                        replyMid && backend.messages.get({peerId: replyToPeerId, messageId: replyMid})
                    ]);
                    if(!message)
                        return;
                    callbacks.push(async() => {
                        const promise = MessageRender.setReply({
                            chat: this.chat,
                            bubble,
                            message,
                            logId,
                            middleware: bubble.middlewareHelper.get(),
                            lazyLoadQueue: this.lazyLoadQueue,
                            needUpdate: this.needUpdate,
                            isStandaloneMedia: bubble.classList.contains('just-media'),
                            isOut: bubble.classList.contains('is-out'),
                            fromUpdate: true
                        });
                        if(!originalMessage) {
                            return promise;
                        }
                        await promise;
                        let maxMediaTimestamp;
                        const timestamps = bubble.querySelectorAll('.timestamp');
                        if(maxMediaTimestamp = backend.model.message.mediaDuration(originalMessage)) {
                            timestamps.forEach((timestamp) => {
                                const value = +timestamp.dataset.timestamp;
                                if(value < maxMediaTimestamp) {
                                    timestamp.classList.remove('is-disabled');
                                }
                                else {
                                    timestamp.removeAttribute('href');
                                }
                            });
                        }
                    });
                });
                return Promise.all(promises);
            });
            await Promise.all(promises);
            if(!middleware() || !callbacks.length)
                return;
            const wasScrolledDown = this.isScrolledDownOrNear();
            const scrollSaver = this.createScrollSaver(true);
            scrollSaver.save();
            await Promise.all(callbacks.map((callback) => callback()));
            if(!middleware()) {
                return;
            }
            if(wasScrolledDown && this.scrollable?.loadedAll?.bottom && this.scrollable.lastScrollDirection >= 0) {
                this.schedulePinToBottomIfAtEnd(middleware);
            }
            else {
                scrollSaver.restore();
            }
        };
        this.onDatePick = (timestampSeconds) => {
            const peerId = this.peerId;
            const {inputFilter, ...query} = this.chat.requestHistoryOptionsPart;
            backend.messages.getHistory({...query, filter: inputFilter, limit: 2, offsetDate: timestampSeconds}).then((history) => {
                var _a;
                if(!((_a = history === null || history === void 0 ? void 0 : history.messages) === null || _a === void 0 ? void 0 : _a.length)) {
                    this.log.error('no history!');
                    return;
                }
                else if(this.peerId !== peerId) {
                    return;
                }
                this.chat.setMessageId({lastMsgId: backend.model.message.id(history.messages[0])});
                // console.log('got history date:', history);
            });
        };
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.HISTORY_UPDATE, async({storageKey, sequential, tempId, message}) => {
            if(this.chat.messagesStorageKey !== storageKey || this.chat.type === ChatType.Scheduled) {
                return;
            }
            const mid = backend.model.message.id(message);
            const log = false ? this.log.bindPrefix('history_update-' + mid) : undefined;
            log && log('start');
            if(this.finalizeTypingMessage(message, tempId))
                return;
            const fullMid = makeFullMid(message);
            const bubble = this.getBubble(fullMid);
            if(!bubble)
                return;
            if(this.renderNewPromises.size) {
                log && log.error('will await new messages render');
                await Promise.all(Array.from(this.renderNewPromises));
            }
            if(this.messagesQueuePromise) {
                log && log.error('messages render in process');
                await this.messagesQueuePromise;
            }
            if(this.getBubble(fullMid) !== bubble)
                return;
            // await getHeavyAnimationPromise();
            const item = this.bubbleGroups.getItemByBubble(bubble);
            if(!item) { // probably a group item
                log && log.error('no item by bubble', bubble);
                return;
            }
            else if(item.mid === mid) {
                log && log.warn('wow what', item, mid);
                return;
            }
            if(sequential) {
                const group = item.group;
                const newItem = this.bubbleGroups.createItem(bubble, message, item.reverse);
                // newItem.mid = item.mid;
                const _items = this.bubbleGroups.itemsArr.slice();
                indexOfAndSplice(_items, item);
                const foundItem = this.bubbleGroups.findGroupSiblingByItem(newItem, _items);
                if(group === (foundItem === null || foundItem === void 0 ? void 0 : foundItem.group) ||
                    (group === this.bubbleGroups.lastGroup && group.items.length === 1 && newItem.dateTimestamp === item.dateTimestamp) ||
                    (this.peerId === backend.session.peekMyId() && sequential && newItem.dateTimestamp === item.dateTimestamp)) {
                    log && log('item has correct position', item);
                    this.bubbleGroups.changeBubbleMessage(bubble, message);
                    return;
                }
            }
            // return;
            // await fastRafPromise();
            // if(this.bubbles[mid] !== bubble) return;
            // const groupIndex = this.bubbleGroups.groups.indexOf(group);
            this.bubbleGroups.removeAndUnmountBubble(bubble);
            // if(!group.items.length) { // group has collapsed, next message can have higher mid so have to reposition them too
            //   log && log('group has collapsed', item);
            //   const siblingGroups = this.bubbleGroups.groups.slice(0, groupIndex + 1);
            //   for(let length = siblingGroups.length, i = length - 2; i >= 0; --i) {
            //     const siblingGroup = siblingGroups[i];
            //     const siblingItems = siblingGroup.items;
            //     const nextGroup = siblingGroups[i + 1];
            //     const nextItems = nextGroup.items;
            //     let _break = false, moved = false;
            //     for(let j = siblingItems.length - 1; j >= 0; --j) {
            //       const siblingItem = siblingItems[j];
            //       const foundItem = this.bubbleGroups.findGroupSiblingByItem(siblingItem, nextItems);
            //       if(!foundItem) {
            //         _break = true;
            //         break;
            //       }
            //       log('will move item', siblingItem, nextGroup);
            //       this.bubbleGroups.removeAndUnmountBubble(siblingItem.bubble);
            //       this.bubbleGroups.addItemToGroup(siblingItem, nextGroup);
            //       moved = true;
            //     }
            //     if(moved) {
            //       nextGroup.mount();
            //     }
            //     if(_break) {
            //       break;
            //     }
            //   }
            // }
            const {groups} = this.groupBubbles([{bubble, message, reverse: item.reverse}]);
            this.bubbleGroups.mountUnmountGroups(groups);
            if(this.scrollingToBubble) {
                this.scrollToEnd();
            }
            log && log('end');
            // this.bubbleGroups.findIncorrentPositions();
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOG_FLUSH, ({peerId}) => {
            if(this.peerId === peerId) {
                this.deleteMessagesByIds(this.getRenderedHistory('asc'));
            }
        }));
        // Calls when message successfully sent and we have an id
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.MESSAGE_SENT, (e) => {
            const {storageKey, tempId, tempMessage, mid, message} = e;
            // ! can't use peerId to validate here, because id can be the same in 'scheduled' and 'chat' types
            if(this.chat.messagesStorageKey !== storageKey) {
                return;
            }
            this.changedMids.set(tempId, mid);
            this.needUpdate.forEach((obj) => {
                if(obj.peerId === tempMessage.peerId && obj.mid === tempId) {
                    obj.mid = mid;
                }
            });
            const fullTempMid = makeFullMid(tempMessage);
            const fullMid = makeFullMid(message);
            this.pendingSlowModeQueue.delete(fullTempMid);
            this.pendingSlowModeQueue.delete(fullMid);
            let _bubble = this.getBubble(fullTempMid);
            if(_bubble) {
                const bubble = _bubble;
                clearSlowModeQueueBadge(bubble, bubble.timeSpan);
                applyScheduledBubbleCollapse(bubble, message);
                delete this.bubbles[fullTempMid];
                this.bubbles[fullMid] = bubble;
                bubble._ugramMessage = message;
                bubble.dataset.mid = '' + mid;
                if(this.chat.type === ChatType.Scheduled) {
                    this.bubbleGroups.changeBubbleMessage(bubble, message);
                }
                const context = this.contexts.get(bubble);
                if(context) {
                    if(context.releaseDice) {
                        context.releaseDice(message.media.value);
                    }
                }
                fastRaf(() => {
                    const mid = +bubble.dataset.mid;
                    if(this.getBubble(fullMid) !== bubble || !bubble.classList.contains('is-outgoing')) {
                        return;
                    }
                    bubble.classList.remove('is-outgoing');
                    let status;
                    if(bubble.classList.contains('is-out')) {
                        const alwaysRead = this.chat.type !== ChatType.Scheduled &&
                            backend.model.message.isOutAlwaysRead(backend.peers.peek(this.peerId), message, backend.session.peekMyId());
                        status = alwaysRead || !this.unreadOut.has(mid) ?
                            'read' :
                            'sent';
                    }
                    this.setBubbleSendingStatus(bubble, status);
                });
            }
            if(this.updateLocalOnEdit.has(_bubble)) {
                this.updateLocalOnEdit.get(_bubble)(message);
            }
            if(this.unreadOut.has(tempId)) {
                this.unreadOut.delete(tempId);
                this.unreadOut.add(mid);
            }
            // * check timing of scheduled message
            if(this.chat.type === ChatType.Scheduled) {
                const timestamp = Date.now() / 1000 | 0;
                const maxTimestamp = backend.model.message.date(tempMessage) - 10;
                if(timestamp >= maxTimestamp) {
                    this.deleteMessagesByIds([fullMid]);
                }
            }
            let messages, tempIds;
            const groupedId = backend.model.message.groupedId(message);
            if(groupedId) {
                messages = backend.messages.peekAlbum(groupedId);
                const mids = messages.map(({mid}) => mid);
                const lastMid = mids[mids.length - 1];
                if(lastMid !== mid) {
                    return;
                }
                _bubble = this.getBubble(message.peerId, getMainMidForGrouped(mids));
                if(_bubble) {
                    clearSlowModeQueueBadge(_bubble, _bubble.timeSpan);
                }
                tempIds = Array.from(_bubble.querySelectorAll('.grouped-item')).map((el) => +el.dataset.mid);
                _bubble.maxBubbleMid = lastMid;
            }
            else {
                messages = [message];
                tempIds = [tempId];
                if(_bubble) {
                    _bubble.maxBubbleMid = mid;
                }
            }
            if(!_bubble) {
                return;
            }
            const reactionsElements = Array.from(_bubble.querySelectorAll('reactions-element'));
            if(reactionsElements.length) {
                const mainMessage = peekMainAlbumMessage(message);
                reactionsElements.forEach((reactionsElement) => {
                    reactionsElement.changeContext(mainMessage);
                });
            }
            messages.forEach((message, idx) => {
                var _a, _b, _c, _d, _e;
                if(!message) {
                    return;
                }
                const tempId = tempIds[idx];
                const mid = backend.model.message.id(message);
                const bubble = _bubble.querySelector(`.document-container[data-mid="${mid}"]`) || _bubble;
                if(!backend.model.message.isRegular(message)) {
                    return;
                }
                if(message.replies) {
                    const repliesElement = _bubble.querySelector('replies-element');
                    if(repliesElement) {
                        repliesElement.message = message;
                        repliesElement.init();
                    }
                }
                const media = (_a = message.media) !== null && _a !== void 0 ? _a : {};
                const doc = media.document;
                const poll = media.poll;
                const webPage = media.webpage;
                if(doc) {
                    const documentContainer = bubble.querySelector(`.document-container[data-mid="${tempId}"]`);
                    const div = documentContainer === null || documentContainer === void 0 ? void 0 : documentContainer.querySelector(`.document`);
                    if(div && !((_d = (_c = (_b = tempMessage.media) === null || _b === void 0 ? void 0 : _b.document) === null || _c === void 0 ? void 0 : _c.thumbs) === null || _d === void 0 ? void 0 : _d.length) && ((_e = doc.thumbs) === null || _e === void 0 ? void 0 : _e.length)) {
                        const middleware = this.getMiddleware();
                        getHeavyAnimationPromise().then(async() => {
                            if(!middleware() || !div.isConnected) {
                                return;
                            }
                            const wasScrolledDown = this.isScrolledDownOrNear();
                            const timeSpan = div.querySelector('.time');
                            const newDiv = await wrapDocument({
                                message,
                                middleware: bubble.middlewareHelper.get(),
                                fontSize: this.chat.appSettings.messagesTextSize
                            });
                            if(!middleware() || !div.isConnected) {
                                return;
                            }
                            div.replaceWith(newDiv);
                            if(timeSpan) {
                                (newDiv.querySelector('.document') || newDiv).append(timeSpan);
                            }
                            if(wasScrolledDown) {
                                this.schedulePinToBottomIfAtEnd(middleware);
                            }
                        });
                    }
                    if(documentContainer) {
                        documentContainer.dataset.mid = '' + mid;
                    }
                    const element = bubble.querySelector(`audio-element[data-mid="${tempId}"], .document[data-doc-id="${tempId}"], .media-round[data-mid="${tempId}"]`);
                    if(element) {
                        if(element instanceof AudioElement || element.classList.contains('media-round')) {
                            element.dataset.mid = '' + backend.model.message.id(message);
                            delete element.dataset.isOutgoing;
                            element.message = message;
                            element.onLoad(true);
                        }
                        else {
                            element.dataset.docId = '' + doc.id;
                            element.doc = doc;
                        }
                    }
                }
                else if(backend.model.media.isWebPage(webPage) && !bubble.querySelector('.web')) {
                    const isLast = this.getLastBubble() === bubble;
                    const middleware = this.getMiddleware();
                    onMessageEdit(message, true).then(async(result) => {
                        if(isLast && result && middleware()) {
                            await this.messagesQueuePromise;
                            if(!middleware()) {
                                return;
                            }
                            this.scrollToEnd();
                        }
                    });
                }
                // set new mids to album items for mediaViewer
                if(groupedId) {
                    const item = bubble.querySelector(`.grouped-item[data-mid="${tempId}"]`) ||
                        (bubble.classList.contains('document-container') ? bubble : undefined);
                    if(item) {
                        item.dataset.mid = '' + mid;
                    }
                }
            });
        }));
        const onMessageEdit = async(message, reverse = false) => {
            var _a;
            const fullMid = makeFullMid(message);
            const bubble = this.getBubble(fullMid);
            if(!bubble)
                return;
            const middleware = this.getMiddleware();
            const wasScrolledDown = this.isScrolledDownOrNear();
            const updateLocalOnEdit = this.updateLocalOnEdit.get(bubble);
            if(updateLocalOnEdit) {
                await updateLocalOnEdit(message);
                if(wasScrolledDown && middleware()) {
                    this.schedulePinToBottomIfAtEnd(middleware);
                }
                return;
            }
            // do not edit geo messages
            if(bubble.querySelector('.geo-container')) {
                return;
            }
            if(tryPatchMessageBubbleInPlace({bubbles: this, bubble, message})) {
                if(wasScrolledDown && middleware()) {
                    this.schedulePinToBottomIfAtEnd(middleware);
                }
                return {bubble, message};
            }
            if(this.chat.isMonoforum && backend.model.message.isRegular(message) && !canHaveSuggestedPostReplyMarkup(message)) {
                const group = bubble.closest('.bubbles-group');
                const cls = 'avatar-for-suggested-reply-markup';
                (_a = group === null || group === void 0 ? void 0 : group.querySelector(`.${cls}`)) === null || _a === void 0 ? void 0 : _a.classList.remove(cls);
            }
            const result = await this.safeRenderMessage({
                message,
                reverse,
                bubble
            });
            if(!wasScrolledDown || !middleware()) {
                return result;
            }
            if(this.messagesQueuePromise) {
                await this.messagesQueuePromise;
            }
            if(middleware()) {
                this.schedulePinToBottomIfAtEnd(middleware);
            }
            return result;
        };
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.MESSAGE_EDIT, ({storageKey, message}) => {
            if(storageKey !== this.chat.messagesStorageKey)
                return;
            onMessageEdit(message);
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.EPHEMERAL_HISTORY_EDIT, ({storageKey, message}) => {
            if(storageKey !== this.chat.messagesStorageKey ||
                (this.chat.type !== ChatType.Chat && this.chat.type !== ChatType.Discussion)) {
                return;
            }
            onMessageEdit(message);
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.SLOWMODE_QUEUE_UPDATE, ({peerId, mid, sendAtMs, position}) => {
            if(this.peerId !== peerId) {
                return;
            }
            const fullMid = makeFullMid(peerId, mid);
            if(sendAtMs > 0) {
                this.pendingSlowModeQueue.set(fullMid, {sendAtMs, position});
            }
            else {
                this.pendingSlowModeQueue.delete(fullMid);
            }
            const bubble = this.getBubble(fullMid);
            if(!bubble) {
                return;
            }
            if(sendAtMs > 0) {
                applySlowModeQueueBadge(bubble, bubble.timeSpan, {sendAtMs, position});
            }
            else {
                clearSlowModeQueueBadge(bubble, bubble.timeSpan);
            }
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.MESSAGE_ERROR, async({storageKey, tempId, peerId}) => {
            if(storageKey !== this.chat.messagesStorageKey)
                return;
            const fullTempMid = makeFullMid(peerId, tempId);
            this.pendingSlowModeQueue.delete(fullTempMid);
            const bubble = this.getBubble(fullTempMid);
            if(!bubble)
                return;
            clearSlowModeQueueBadge(bubble, bubble.timeSpan);
            await getHeavyAnimationPromise();
            if(this.getBubble(fullTempMid) !== bubble)
                return;
            bubble.classList.remove('is-outgoing');
            const message = backend.messages.peek(peerId, +bubble.dataset.mid);
            this.setBubbleSendingStatus(bubble, 'error', false, message);
            if(!message || !('repayRequest' in message) || !message.repayRequest)
                return;
            const serviceMsgText = bubble.querySelector('.service-msg-i18n-element');
            if(!serviceMsgText)
                return;
            const i18nElement = I18n.weakMap.get(serviceMsgText);
            if(!(i18nElement instanceof I18n.IntlElement))
                return;
            i18nElement.update({
                key: 'PaidMessages.FailedToPayForMessage'
            });
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.REPLIES_SHORT_UPDATE, (message) => {
            if(this.peerId !== message.peerId)
                return;
            const bubble = this.getBubble(makeFullMid(message));
            if(!bubble)
                return;
            this.setBubbleRepliesCount(bubble, message.replies.replies);
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.MESSAGE_TRANSCRIBED, ({peerId, mid, text, pending}) => {
            if(peerId !== this.peerId)
                return;
            const bubble = this.getBubble(makeFullMid(peerId, mid));
            if(!bubble)
                return;
            // TODO: Move it to AudioElement method `finishVoiceTranscription`
            const audioElement = bubble.querySelector('audio-element');
            if(!audioElement) {
                return;
            }
            // const scrollSaver = this.createScrollSaver(false);
            // scrollSaver.save();
            const speechTextDiv = bubble.querySelector('.document-wrapper, .quote-text.has-document');
            const speechRecognitionIcon = audioElement.querySelector('.audio-to-text-button span');
            const speechRecognitionLoader = audioElement.querySelector('.loader');
            if(speechTextDiv && speechRecognitionIcon) {
                let transcribedText = speechTextDiv.querySelector('.audio-transcribed-text');
                if(!transcribedText) {
                    transcribedText = document.createElement('div');
                    transcribedText.classList.add('audio-transcribed-text');
                    transcribedText.append(document.createTextNode(''));
                    if(speechTextDiv.classList.contains('document-wrapper')) {
                        audioElement.after(transcribedText);
                    }
                    else {
                        speechTextDiv.append(transcribedText);
                    }
                    if(pending) {
                        const dots = document.createElement('span');
                        dots.classList.add('audio-transcribing-dots');
                        transcribedText.append(dots);
                    }
                }
                else if(!pending) {
                    const dots = transcribedText.querySelector('.audio-transcribing-dots');
                    dots === null || dots === void 0 ? void 0 : dots.remove();
                }
                if(!text && !pending /*  && !transcribedText.classList.contains('has-some-text') */) {
                    transcribedText.replaceChildren(i18n('Chat.Voice.Transribe.Error'));
                    transcribedText.classList.add('is-error');
                }
                else if(text) {
                    // transcribedText.classList.add('has-some-text');
                    transcribedText.firstChild.textContent = text;
                }
                speechRecognitionIcon.classList.remove(_tgico('transcribe'));
                speechRecognitionIcon.classList.add(_tgico('up'));
                if(!pending && speechRecognitionLoader) {
                    speechRecognitionLoader.classList.remove('active');
                    setTimeout(() => {
                        speechRecognitionLoader.remove();
                    }, 300);
                }
                audioElement.transcriptionState = 2;
            }
            // scrollSaver.restore();
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.GROUPED_EDIT, async({peerId, messages, deletedMids}) => {
            if(peerId !== this.peerId)
                return;
            const mids = messages.map(({mid}) => mid);
            const oldMids = mids.concat(Array.from(deletedMids));
            const wasMainMid = getMainMidForGrouped(oldMids);
            const wasFullMid = makeFullMid(peerId, wasMainMid);
            const bubble = this.getBubble(wasFullMid);
            if(!bubble) {
                return;
            }
            const middleware = this.getMiddleware();
            const wasScrolledDown = this.isScrolledDownOrNear();
            const mainMid = getMainMidForGrouped(mids);
            const message = messages.find((message) => backend.model.message.id(message) === mainMid);
            if(!message) {
                return;
            }
            const nextFullMid = makeFullMid(peerId, mainMid);
            if(wasFullMid !== nextFullMid && this.bubbles[wasFullMid] === bubble) {
                delete this.bubbles[wasFullMid];
            }
            await this.safeRenderMessage({
                message,
                reverse: true,
                bubble
            });
            if(!wasScrolledDown || !middleware()) {
                return;
            }
            if(this.messagesQueuePromise) {
                await this.messagesQueuePromise;
            }
            if(middleware()) {
                this.schedulePinToBottomIfAtEnd(middleware);
            }
        }));
        // this.listenerSetter.add(rootScope)('peer_title_edit', async(peerId) => {
        //   if(peerId.isUser()) {
        //     const middleware = this.getMiddleware();
        //     const user = await this.managers.appUsersManager.getUser(peerId.toUserId());
        //     if(!middleware()) return;
        //     const isPremium = user?.pFlags?.premium;
        //     const groups = this.bubbleGroups.groups.filter((group) => group.avatar?.peerId === peerId);
        //     groups.forEach((group) => {
        //       group.avatar.classList.toggle('is-premium', isPremium);
        //       group.avatar.classList.toggle('tgico-star', isPremium);
        //     });
        //   }
        // });
        if(!DO_NOT_UPDATE_MESSAGE_REACTIONS /*  && false */) {
            const updateReactions = async(arr) => {
                if(this.chat.type === ChatType.Scheduled) {
                    return;
                }
                let scrollSaver;
                const a = arr.map(async({message, changedResults}) => {
                    if(this.peerId !== message.peerId && !GLOBAL_MIDS) {
                        return;
                    }
                    const result = await this.getMountedBubble(message);
                    if(!result) {
                        return;
                    }
                    // can be .document-container
                    return {bubble: findUpClassName(result.bubble, 'bubble'), message, changedResults};
                });
                const waitPromise = deferredPromise();
                (await Promise.all(a)).filter(Boolean).forEach(({bubble, message, changedResults}) => {
                    if(!scrollSaver) {
                        scrollSaver = this.createScrollSaver(false);
                        scrollSaver.save();
                    }
                    if(bubble.dataset.ignoreReactions) {
                        delete bubble.dataset.ignoreReactions;
                        changedResults = [];
                    }
                    const unreadReactions = backend.model.message.unreadReactions(message);
                    if(unreadReactions) {
                        changedResults = [];
                    }
                    const key = message.peerId + '_' + backend.model.message.id(message);
                    const bubbleReactionsEl = bubble.querySelector('reactions-element');
                    const set = REACTIONS_ELEMENTS.get(key);
                    const hasReactions = Boolean(getShownReactions(message)?.results.length);
                    if(set) {
                        for(const element of set) {
                            element.update(message, changedResults, waitPromise);
                            if(!hasReactions) {
                                const parentElement = element.parentElement;
                                element.remove();
                                const timeSpan = element.querySelector('.time');
                                if(timeSpan && bubble.contains(element)) {
                                    findAndSplice(bubble.timeAppenders, ({element: el}) => el === element);
                                    bubble.timeAppenders[0]?.callback();
                                }
                                if(parentElement &&
                                    parentElement.classList.contains('document-message') &&
                                    !parentElement.childNodes.length) {
                                    parentElement.remove();
                                }
                            }
                        }
                    }
                    if(!bubbleReactionsEl && hasReactions) {
                        this.appendReactionsElementToBubble(bubble, message, message, changedResults);
                    }
                    else if(!set && !hasReactions) {
                        return;
                    }
                    if(unreadReactions) {
                        this.setUnreadObserver('content', bubble, backend.model.message.id(message));
                    }
                });
                scrollSaver === null || scrollSaver === void 0 ? void 0 : scrollSaver.restore();
                waitPromise.resolve();
            };
            this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.MESSAGES_REACTIONS, updateReactions));
            this.listenerSetter.own(uiEvents.on(UI_EVENTS.REACTIONS_PREVIEW, updateReactions));
        }
        !DO_NOT_UPDATE_MESSAGE_REPLY && this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.MESSAGES_DOWNLOADED, this.updateMessageReply));
        !DO_NOT_UPDATE_MESSAGE_REPLY && this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.STORIES_DOWNLOADED, this.updateMessageReply));
        attachStickerViewerListeners({
            listenTo: this.scrollable.container,
            listenerSetter: this.listenerSetter,
            findTarget: (e) => {
                const target = e.target;
                const found = target.closest('.attachment.media-sticker-wrapper, .attachment.media-gif-wrapper, .poll-option-sticker.media-sticker-wrapper') || (findUpClassName(target, 'attachment') && target.closest('.custom-emoji'));
                return found;
            }
        });
        attachClickEvent(this.scrollable.container, this.onBubblesClick, {listenerSetter: this.listenerSetter});
        this.listenerSetter.add(this.scrollable.container)('keydown', activateConversationSenderAvatarFromKeyboard);
        // this.listenerSetter.add(this.bubblesContainer)('click', this.onBubblesClick/* , {capture: true, passive: false} */);
        this.listenerSetter.add(this.scrollable.container)('mousedown', (e) => {
            if(e.button !== 0)
                return;
            const codeTarget = getCodeBlockClickTarget(e.target);
            if(codeTarget) {
                cancelEvent(e);
                if(!codeTarget.isWrapToggle) {
                    copyFromElement(codeTarget.code);
                }
                const onClick = (e) => {
                    cancelEvent(e);
                    if(codeTarget.isWrapToggle) {
                        toggleCodeBlockWrap(codeTarget);
                        return;
                    }
                    toastNew({
                        langPackKey: 'CodeCopied',
                        onClose: () => {
                            detach();
                        }
                    });
                };
                const detach = attachClickEvent(window, onClick, {
                    listenerSetter: this.listenerSetter,
                    once: true,
                    capture: true,
                    ignoreMove: true
                });
                return;
            }
        });
        const stuckContainers = new WeakSet();
        this.stickyIntersector = new StickyIntersector(this.scrollable.container, (stuck, target) => {
            // target.classList.toggle('is-sticky', stuck);
            // return;
            if(stuck)
                stuckContainers.add(target);
            else
                stuckContainers.delete(target);
            // Only the bottom-most (latest-timestamp) stuck date should carry is-sticky.
            let newStickyDate;
            let latestTimestamp = -Infinity;
            for(const timestamp in this.dateMessages) {
                const dateMessage = this.dateMessages[timestamp];
                const ts = +timestamp;
                if(stuckContainers.has(dateMessage.container) && ts > latestTimestamp) {
                    latestTimestamp = ts;
                    newStickyDate = dateMessage.div;
                }
            }
            if(this.previousStickyDate !== newStickyDate) {
                if(this.previousStickyDate) {
                    this.previousStickyDate.classList.remove('is-sticky');
                }
                newStickyDate === null || newStickyDate === void 0 ? void 0 : newStickyDate.classList.add('is-sticky');
                this.previousStickyDate = newStickyDate;
            }
        });
        if(!DO_NOT_SLICE_VIEWPORT_ON_SCROLL) {
            this.sliceViewportDebounced = debounce(this.sliceViewport.bind(this), 3000, false, true);
        }
        let middleware;
        useHeavyAnimationCheck(() => {
            this.isHeavyAnimationInProgress = true;
            this.lazyLoadQueue.lock();
            middleware = this.getMiddleware();
            // if(this.sliceViewportDebounced) {
            //   this.sliceViewportDebounced.clearTimeout();
            // }
        }, () => {
            this.isHeavyAnimationInProgress = false;
            if(middleware === null || middleware === void 0 ? void 0 : middleware()) {
                this.lazyLoadQueue.unlockAndRefresh();
                this.reobserveAllUnreadContent();
                // if(this.sliceViewportDebounced) {
                //   this.sliceViewportDebounced();
                // }
            }
            middleware = null;
        }, this.listenerSetter);

        if(!this.forwardabilityCallbacks) {
            this.forwardabilityCallbacks = new Map();
        }
        const refreshForwardability = () => {
            if(!this.forwardabilityCallbacks.size) {
                return;
            }
            this.forwardabilityCallbacks.forEach((refresh) => refresh());
        };
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.CHAT_UPDATE, (chatId) => {
            if(this.peerId && !this.peerId.isUser() && chatId === this.peerId.toChatId()) {
                refreshForwardability();
            }
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.USER_UPDATE, (userId) => {
            if(this.peerId && this.peerId.isUser() && userId === this.peerId.toUserId()) {
                refreshForwardability();
            }
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.PEER_FULL_UPDATE, (peerId) => {
            if(this.peerId === peerId) {
                refreshForwardability();
            }
        }));

        this.listenerSetter.own(uiEvents.on(UI_EVENTS.UGRAM_DELETIONS_CLEARED, ({peerId, mids}) => {
            if(this.peerId !== peerId || !mids?.length) {
                return;
            }
            for(const mid of mids) {
                const fullMid = makeFullMid(peerId, mid);
                const bubble = this.getBubble(fullMid);
                if(bubble) {
                    this.bubbleGroups.removeAndUnmountBubble(bubble);
                    bubble.middlewareHelper?.destroy?.();
                    delete this.bubbles[fullMid];
                }
            }
            this.deleteEmptyDateGroups();
            this.updateHasMessages();
        }));
  }
};
