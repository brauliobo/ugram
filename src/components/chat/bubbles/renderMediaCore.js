import {avatarNew} from '@components/avatarNew';
import Icon from '@components/icon';
import showStickersPopup from '@components/popups/stickers';
import {createStoryMediaController} from '@components/stories/storyMediaController';
import {hideToast, toastNew} from '@components/toast';
import wrapAlbum from '@components/wrappers/album';
import wrapDocument from '@components/wrappers/document';
import wrapGroupedDocuments from '@components/wrappers/groupedDocuments';
import wrapMediaSpoiler from '@components/wrappers/mediaSpoiler';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import wrapPhoto from '@components/wrappers/photo';
import wrapReply from '@components/wrappers/reply';
import wrapSticker from '@components/wrappers/sticker';
import wrapVideo from '@components/wrappers/video';
import WebPageBox from '@components/wrappers/webPage';
import {wrapCallDuration} from '@components/wrappers/wrapDuration';
import {IS_ANDROID, IS_APPLE} from '@environment/userAgent';
import callbackify from '@helpers/callbackify';
import deferredPromise from '@helpers/cancellablePromise';
import anchorCallback from '@helpers/dom/anchorCallback';
import cancelEvent from '@helpers/dom/cancelEvent';
import clearfix from '@helpers/dom/clearfix';
import {formatPhoneNumber} from '@helpers/formatPhoneNumber';
import mediaSizes from '@helpers/mediaSizes';
import setAttachmentSize from '@helpers/setAttachmentSize';
import {getHeavyAnimationPromise} from '@hooks/useHeavyAnimationCheck';
import I18n, {_i18n, i18n} from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import {getCachedStory, requestStory} from '@stores/uiQueries';
import {USE_MEDIA_TAILS, appendBubbleTime} from '@components/chat/bubbles/shared';
import backend from '@backend';
import {CallDiscardReason, MediaKind, SearchFilterKind} from '@backend/model';

export const BubblesRenderMediaCoreMixin = {
  async renderCoreMediaBranch(state) {
    var _j, _p;
    const {
      bubble,
      bubbleContainer,
      canHideNameIfMedia,
      canPossiblyHavePlainMediaTail,
      context,
      factCheckBox,
      getRichTextOptions,
      globalMediaDeferred,
      groupedId,
      groupedMessages,
      groupedMids,
      groupedMustBeRenderedFull,
      isOut,
      loadPromises,
      message,
      messageDiv,
      middleware,
      our,
      richText,
      sensitive,
      timeSpan,
      translatableParams,
      withReplies
    } = state;
    let {_clearfix, canHavePlainMediaTail, isRound, nameContainer, noAttachmentDivNeeded, processedWebPage, searchContext} = state;
    let handled = true;
    const mediaModel = backend.model.media;
    switch(mediaModel.kind(context.messageMedia)) {
                case MediaKind.PHOTO_EXTERNAL:
                case MediaKind.PHOTO: {
                    const photo = backend.model.message.media(message, true);
                    canHavePlainMediaTail = canPossiblyHavePlainMediaTail;
                    bubble.classList.add('photo');
                    if(groupedMustBeRenderedFull && groupedId && groupedMids.length !== 1) {
                        bubble.classList.add('is-album', 'is-grouped');
                        wrapAlbum({
                            messages: groupedMessages,
                            attachmentDiv: context.attachmentDiv,
                            middleware,
                            isOut: our,
                            lazyLoadQueue: this.lazyLoadQueue,
                            chat: this.chat,
                            loadPromises,
                            autoDownload: this.chat.autoDownload,
                            sensitive
                        });
                        break;
                    }
                    const withTail = !IS_ANDROID && context.canHaveTail && !withReplies && USE_MEDIA_TAILS;
                    if(withTail)
                        bubble.classList.add('with-media-tail');
                    const p = wrapPhoto({
                        photo: photo,
                        message,
                        container: context.attachmentDiv,
                        withTail,
                        isOut,
                        lazyLoadQueue: this.lazyLoadQueue,
                        middleware,
                        loadPromises,
                        autoDownloadSize: this.chat.autoDownload.photo
                    });
                    if(mediaModel.isSpoiler(context.messageMedia) || sensitive) {
                        loadPromises.push(this.wrapMediaSpoiler({
                            media: photo,
                            promise: p,
                            middleware,
                            attachmentDiv: context.attachmentDiv,
                            sensitive
                        }));
                    }
                    break;
                }
                case MediaKind.GAME: {
                    noAttachmentDivNeeded = true;
                    context.attachmentDiv = undefined;
                    const game = context.messageMedia.game;
                    if(!mediaModel.isGame(game)) {
                        break;
                    }
                    processedWebPage = true;
                    context.mediaRequiresMessageDiv = true;
                    bubble.classList.add('has-webpage', 'game');
                    const photo = mediaModel.isPhoto(game.photo) ? game.photo : undefined;
                    const doc = game.document;
                    const props = {};
                    let preview;
                    if(photo || doc) {
                        preview = document.createElement('div');
                        props.media = {
                            content: preview,
                            position: 'top'
                        };
                    }
                    if(doc) {
                        if(doc.type === 'gif' || doc.type === 'video') {
                            bubble.classList.add('video');
                            wrapVideo({
                                doc,
                                container: preview,
                                message: message,
                                boxWidth: mediaSizes.active.webpage.width,
                                boxHeight: mediaSizes.active.webpage.height,
                                lazyLoadQueue: this.lazyLoadQueue,
                                middleware,
                                isOut,
                                group: this.chat.animationGroup,
                                loadPromises,
                                autoDownload: this.chat.autoDownload,
                                noInfo: true,
                                observer: this.observer,
                                onLoad: this.onVideoLoad,
                                setShowControlsOn: bubble
                            });
                        }
                        else {
                            const docDiv = await wrapDocument({
                                message: message,
                                middleware: bubble.middlewareHelper.get(),
                                autoDownloadSize: this.chat.autoDownload.file,
                                lazyLoadQueue: this.lazyLoadQueue,
                                loadPromises,
                                sizeType: 'documentName',
                                searchContext: {
                                    useSearch: false,
                                    peerId: this.peerId,
                                    inputFilter: backend.model.input.searchFilter(SearchFilterKind.EMPTY)
                                },
                                fontSize: this.chat.appSettings.messagesTextSize
                            });
                            preview.append(docDiv);
                            props.media.hasDocument = true;
                        }
                    }
                    else if(photo) {
                        bubble.classList.add('photo');
                        wrapPhoto({
                            photo,
                            message,
                            container: preview,
                            boxWidth: mediaSizes.active.webpage.width,
                            boxHeight: mediaSizes.active.webpage.height,
                            isOut,
                            lazyLoadQueue: this.lazyLoadQueue,
                            middleware,
                            loadPromises,
                            autoDownloadSize: this.chat.autoDownload.photo
                        });
                    }
                    props.name = {
                        content: i18n('AttachGame')
                    };
                    if(game.title) {
                        props.title = wrapRichText(game.title, {noLinks: true, noLinebreaks: true});
                    }
                    if(game.description) {
                        props.text = wrapRichText(game.description, {noLinks: true});
                    }
                    props.footer = {
                        content: i18n('Bot.Game.Play')
                    };
                    WebPageBox(Object.assign(Object.assign({}, props), {
                        middleware,
                        ref: (box) => {
                            this.webPageClickCallbacks.set(box, (e) => {
                                cancelEvent(e);
                                // After an inline send confirms, the bubble's data-mid is
                                // patched in place but the closure's `message` still has the
                                // temp mid — re-read from the DOM so we hit the server mid.
                                const currentMid = +bubble.dataset.mid;
                                const captured = message;
                                const target = (currentMid && currentMid !== captured.mid ?
                                    this.chat.getMessageByPeer(captured.peerId, currentMid) :
                                    undefined) || captured;
                                this.chat.appImManager.playGame(target);
                            });
                            if(timeSpan) {
                                timeSpan.before(box);
                            }
                            else {
                                messageDiv.append(box);
                            }
                        },
                        clickable: true
                    }));
                    break;
                }
                case MediaKind.DOCUMENT: {
                    const doc = context.messageMedia.document;
                    if(doc.sticker /*  && doc.size <= 1e6 */) {
                        this.wrapSticker(context, {doc, container: context.attachmentDiv});
                    }
                    else if(doc.type === 'video' || doc.type === 'gif' || doc.type === 'round' /*  && doc.size <= 20e6 */) {
                        // this.log('never get free 2', doc);
                        isRound = doc.type === 'round';
                        if(isRound) {
                            context.isStandaloneMedia = true;
                        }
                        if(isRound /*  || isMessageEmpty */) {
                            // canHaveTail = false;
                        }
                        else {
                            canHavePlainMediaTail = canPossiblyHavePlainMediaTail;
                        }
                        if(isRound && canHideNameIfMedia) {
                            bubble.classList.add('hide-name');
                        }
                        bubble.classList.add(isRound ? 'round' : 'video');
                        if(groupedMustBeRenderedFull && groupedId && groupedMids.length !== 1) {
                            bubble.classList.add('is-album', 'is-grouped');
                            wrapAlbum({
                                messages: groupedMessages,
                                attachmentDiv: context.attachmentDiv,
                                middleware,
                                isOut: our,
                                lazyLoadQueue: this.lazyLoadQueue,
                                chat: this.chat,
                                loadPromises,
                                autoDownload: this.chat.autoDownload,
                                spoilered: sensitive
                            });
                        }
                        else {
                            const withTail = !IS_ANDROID && !IS_APPLE && !isRound && context.canHaveTail && !withReplies && USE_MEDIA_TAILS;
                            if(withTail)
                                bubble.classList.add('with-media-tail');
                            const isScheduled = backend.model.message.isScheduled(message);
                            const isSpoiler = mediaModel.isSpoiler(context.messageMedia);
                            const p = wrapVideo({
                                doc,
                                container: context.attachmentDiv,
                                message: message,
                                boxWidth: mediaSizes.active.regular.width,
                                boxHeight: mediaSizes.active.regular.height,
                                withTail,
                                isOut,
                                lazyLoadQueue: this.lazyLoadQueue,
                                middleware,
                                group: this.chat.animationGroup,
                                loadPromises,
                                autoDownload: this.chat.autoDownload,
                                searchContext: isRound ? searchContext = {
                                    peerId: this.peerId,
                                    inputFilter: backend.model.input.searchFilter(SearchFilterKind.ROUND_VOICE),
                                    threadId: this.chat.threadId,
                                    useSearch: !isScheduled,
                                    isScheduled: isScheduled || undefined
                                } : undefined,
                                noInfo: backend.model.message.id(message) <= 0,
                                noAutoplayAttribute: isSpoiler,
                                observer: this.observer,
                                onLoad: this.onVideoLoad,
                                setShowControlsOn: bubble,
                                onGlobalMedia: (media) => {
                                    globalMediaDeferred.resolve(media);
                                }
                            });
                            if(isSpoiler) {
                                loadPromises.push(this.wrapMediaSpoiler({
                                    media: doc,
                                    promise: p,
                                    middleware,
                                    attachmentDiv: context.attachmentDiv
                                }));
                            }
                        }
                    }
                    else {
                        const isAudioOrVoice = doc.type === 'voice' || doc.type === 'audio';
                        const isScheduledDoc = isAudioOrVoice && backend.model.message.isScheduled(message);
                        const newNameContainer = await wrapGroupedDocuments({
                            albumMustBeRenderedFull: groupedMustBeRenderedFull,
                            middleware,
                            message,
                            bubble,
                            messageDiv,
                            chat: this.chat,
                            loadPromises,
                            autoDownloadSize: this.chat.autoDownload.file,
                            lazyLoadQueue: this.lazyLoadQueue,
                            searchContext: isAudioOrVoice ? {
                                peerId: this.peerId,
                                inputFilter: backend.model.input.searchFilter(doc.type === 'voice' ? SearchFilterKind.ROUND_VOICE : SearchFilterKind.MUSIC),
                                threadId: this.chat.threadId,
                                useSearch: !isScheduledDoc,
                                isScheduled: isScheduledDoc || undefined
                            } : undefined,
                            sizeType: 'documentName',
                            fontSize: this.chat.appSettings.messagesTextSize,
                            richTextFragment: richText,
                            richTextOptions: getRichTextOptions(),
                            canTranscribeVoice: true,
                            translatableParams,
                            factCheckBox,
                            isOut
                        });
                        const bubbleBackground = document.createElement('div');
                        bubbleBackground.classList.add('bubble-content-background');
                        bubbleContainer.prepend(bubbleBackground);
                        if(newNameContainer) {
                            nameContainer = newNameContainer;
                        }
                        const lastContainer = messageDiv.lastElementChild.querySelector('.document-message') || messageDiv.lastElementChild.querySelector('.document, .audio');
                        if(lastContainer) {
                            appendBubbleTime(bubble, lastContainer, () => lastContainer.append(timeSpan, _clearfix !== null && _clearfix !== void 0 ? _clearfix : (_clearfix = clearfix())));
                        }
                        context.mediaRequiresMessageDiv = true;
                        const addClassName = (!['photo', 'pdf'].includes(doc.type) ? doc.type || 'document' : 'document') + '-message';
                        bubble.classList.add(addClassName);
                        if(addClassName !== 'document-message') {
                            bubble.classList.add('min-content');
                        }
                        if(!bubble.classList.contains('is-multiple-documents')) {
                            bubble.classList.add('is-single-document');
                        }
                        noAttachmentDivNeeded = true;
                    }
                    break;
                }
                case MediaKind.CALL: {
                    const action = context.messageMedia.action;
                    const isVideo = backend.model.message.isActionVideo(action);
                    const div = document.createElement('div');
                    div.classList.add('bubble-call');
                    div.append(Icon(isVideo ? 'videocamera' : 'phone', 'bubble-call-icon'));
                    const type = isVideo ? 'video' : 'voice';
                    div.dataset.type = type;
                    const title = document.createElement('div');
                    title.classList.add('bubble-call-title');
                    _i18n(title, isOut ?
                        (isVideo ? 'CallMessageVideoOutgoing' : 'CallMessageOutgoing') :
                        (isVideo ? 'CallMessageVideoIncoming' : 'CallMessageIncoming'));
                    const subtitle = document.createElement('div');
                    subtitle.classList.add('bubble-call-subtitle');
                    if(action.duration !== undefined) {
                        subtitle.append(wrapCallDuration(action.duration));
                    }
                    else {
                        let langPackKey;
                        switch(backend.model.call.discardReason(action.reason)) {
                            case CallDiscardReason.BUSY:
                                langPackKey = 'Call.StatusBusy';
                                break;
                            case CallDiscardReason.MISSED:
                                langPackKey = 'Chat.Service.Call.Missed';
                                break;
                            // case CallDiscardReason.HANGUP:
                            default:
                                langPackKey = 'Chat.Service.Call.Cancelled';
                                break;
                        }
                        subtitle.classList.add('is-reason');
                        _i18n(subtitle, langPackKey);
                    }
                    subtitle.prepend(Icon('arrow_next', 'bubble-call-arrow', 'bubble-call-arrow-' + (action.duration !== undefined ? 'green' : 'red')));
                    appendBubbleTime(bubble, subtitle, () => subtitle.append(timeSpan));
                    div.append(title, subtitle);
                    noAttachmentDivNeeded = true;
                    context.mediaRequiresMessageDiv = true;
                    bubble.classList.add('call-message');
                    messageDiv.append(div);
                    break;
                }
                case MediaKind.CONTACT: {
                    const contact = mediaModel.contact(context.messageMedia);
                    const contactDiv = document.createElement('div');
                    contactDiv.classList.add('contact');
                    const contactUserId = contact.userPeerId ? contact.userPeerId.toUserId() : 0;
                    contactDiv.dataset.peerId = '' + contactUserId;
                    noAttachmentDivNeeded = true;
                    const contactDetails = document.createElement('div');
                    contactDetails.className = 'contact-details';
                    const contactNameDiv = document.createElement('div');
                    contactNameDiv.className = 'contact-name';
                    const fullName = [
                        contact.firstName,
                        contact.lastName
                    ].filter(Boolean).join(' ');
                    contactNameDiv.append(fullName.trim() ? wrapEmojiText(fullName) : i18n('AttachContact'));
                    const contactNumberDiv = document.createElement('div');
                    contactNumberDiv.className = 'contact-number';
                    let contactNumberText = 'Unknown phone number';
                    if(contact.phoneNumber) {
                        // group the number under the viewer's country when it carries no explicit
                        // country code, prefixing '+' only when a country code is actually present
                        const {formatted, code} = formatPhoneNumber(contact.phoneNumber, {defaultCountryCode: this.myCountryCode});
                        contactNumberText = (code ? '+' : '') + formatted;
                    }
                    contactNumberDiv.textContent = contactNumberText;
                    contactDiv.append(contactDetails);
                    contactDetails.append(contactNameDiv, contactNumberDiv);
                    const avatarElem = avatarNew({
                        middleware,
                        size: 54,
                        lazyLoadQueue: this.lazyLoadQueue,
                        peerId: contact.userPeerId || 0,
                        peerTitle: contact.userPeerId ? undefined : (fullName.trim() ? fullName : I18n.format('AttachContact', true)[0])
                    });
                    contactDiv.prepend(avatarElem.node);
                    context.mediaRequiresMessageDiv = true;
                    bubble.classList.add('contact-message');
                    messageDiv.append(contactDiv);
                    break;
                }
      default:
        handled = false;
        break;
    }
    state._clearfix = _clearfix;
    state.canHavePlainMediaTail = canHavePlainMediaTail;
    state.isRound = isRound;
    state.nameContainer = nameContainer;
    state.noAttachmentDivNeeded = noAttachmentDivNeeded;
    state.processedWebPage = processedWebPage;
    state.searchContext = searchContext;
    return handled;
  },
  async wrapMediaSpoiler({media, promise, middleware, attachmentDiv, sensitive}) {
      await promise;
      if(!middleware()) {
          return;
      }
      let width = parseInt(attachmentDiv.style.width, 10);
      let height = parseInt(attachmentDiv.style.height, 10);
      if(!(width > 0 && height > 0)) {
          const rect = attachmentDiv.getBoundingClientRect();
          width = rect.width;
          height = rect.height;
      }
      const container = await wrapMediaSpoiler({
          media,
          width: Math.round(width),
          height: Math.round(height),
          middleware,
          sensitive,
          animationGroup: this.chat.animationGroup
      });
      if(!middleware()) {
          return;
      }
      attachmentDiv.append(container);
  },
  wrapSticker(context, options) {
      var _a, _b;
      const {size, loop = true, play = true, manual, initFrame, container, noFadeIn, doc, width, height} = options;
      let {boxSize} = options;
      context.bubble.classList.add('sticker');
      context.canHaveTail = false;
      context.isStandaloneMedia = true;
      const isAnimated = !!size || doc.animated;
      if(isAnimated) {
          context.bubble.classList.add('sticker-animated');
      }
      const sizes = mediaSizes.active;
      const isEmoji = context.bubble.classList.contains('emoji-big');
      boxSize || (boxSize = isEmoji ? sizes.emojiSticker : (isAnimated ? sizes.animatedSticker : sizes.staticSticker));
      setAttachmentSize({
          photo: size ? undefined : doc,
          size,
          element: container,
          boxWidth: boxSize.width,
          boxHeight: boxSize.height,
          noMinSize: true
      });
      context.bubbleContainer.style.minWidth = container.style.width;
      context.bubbleContainer.style.minHeight = container.style.height;
      const noPremium = backend.model.media.isNoPremium(context.messageMedia) || undefined;
      return callbackify(doc, (doc) => {
          if(!context.middleware()) {
              return;
          }
          const ret = wrapSticker({
              doc,
              div: container,
              middleware: context.middleware,
              lazyLoadQueue: manual ? undefined : this.lazyLoadQueue,
              group: manual ? 'none' : this.chat.animationGroup,
              play,
              liteModeKey: manual ? false : 'stickers_chat',
              loop: isEmoji ? false : loop, // * big emoji should be played once
              emoji: isEmoji ? context.messageMessage : undefined,
              withThumb: true,
              loadPromises: context.loadPromises,
              isOut: context.isOut,
              noPremium,
              scrollable: this.scrollable,
              showPremiumInfo: () => {
                  const a = anchorCallback(() => {
                      hideToast();
                      showStickersPopup(doc.stickerSetInput, undefined, this.chat.input);
                  });
                  toastNew({
                      langPackKey: 'Sticker.Premium.Click.Info',
                      langPackArguments: [a]
                  });
              },
              initFrame,
              needFadeIn: noFadeIn ? false : undefined,
              width,
              height
          });
          const effectThumb = backend.model.media.stickerEffectThumb(doc);
          if((effectThumb || isEmoji) && (context.isInUnread || context.isOutgoing) /*  || true */) {
              this.observer.observe(context.bubble, this.stickerEffectObserverCallback);
          }
          return ret;
      });
  },
  async getStoryReplyIfExpired(storyPeerId, storyId, isWebPage, noBorder) {
      const story = getCachedStory(storyPeerId, storyId);
      if(story === undefined) {
          requestStory(storyPeerId, storyId);
      }
      if(story === null) {
          if(isWebPage) {
              return null;
          }
          const peerTitle = await wrapPeerTitle({peerId: storyPeerId});
          const {container, fillPromise} = wrapReply({
              title: isWebPage ? peerTitle : undefined,
              subtitle: isWebPage ? undefined : i18n('ExpiredStorySubtitle', [peerTitle]),
              isStoryExpired: true,
              isChatSensitive: this.chat.isSensitive,
              noBorder
          });
          return container;
      }
  },
  wrapStory({message, bubble, storyPeerId: peerId, storyId, container, middleware, loadPromises, boxWidth, boxHeight}) {
      container.dataset.storyPeerId = '' + peerId;
      container.dataset.storyId = '' + storyId;
      const loadPromise = loadPromises && deferredPromise();
      if(loadPromise)
          loadPromises.push(loadPromise);
      middleware.onClean(() => loadPromise === null || loadPromise === void 0 ? void 0 : loadPromise.resolve());
      const paintedStory = getCachedStory(peerId, storyId);
      if(paintedStory === undefined)
          loadPromise === null || loadPromise === void 0 ? void 0 : loadPromise.resolve();
      Promise.resolve(paintedStory === undefined ? requestStory(peerId, storyId) : paintedStory).then(async(storyItem) => {
          if(!middleware())
              return;
          if(!storyItem) {
              loadPromise === null || loadPromise === void 0 ? void 0 : loadPromise.resolve();
              await getHeavyAnimationPromise(); // wait for scroll to end
              message = this.chat.getMessageByPeer(message.peerId, backend.model.message.id(message));
              this.safeRenderMessage({
                  message,
                  reverse: true,
                  bubble
              });
              return;
          }
          const storyMedia = createStoryMediaController({
              message,
              peerId,
              storyId,
              storyItem,
              boxWidth,
              boxHeight,
              lazyLoadQueue: this.lazyLoadQueue,
              autoDownload: this.chat.autoDownload,
              canAutoplay: false,
              forPreview: true,
              middleware,
              withPreloader: true
          });
          storyMedia.readyPromise.then(element => {
              if(!middleware())
                  return;
              container.append(element);
              loadPromise === null || loadPromise === void 0 ? void 0 : loadPromise.resolve();
          });
      });
  }
};
