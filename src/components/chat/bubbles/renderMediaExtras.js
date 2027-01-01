import wrapDice from '@components/chat/bubbleParts/dice';
import {createPollMessageContent} from '@components/chat/bubbleParts/pollMessageContent/pollMessageContentNative';
import {createValueController} from '@components/chat/bubbleStateControllers';
import {ChatType} from '@components/chat/chatType';
import mountChecklistBubble from '@components/chat/checklistBubbleVue';
import {createGiveaway, onGiveawayClick} from '@components/chat/giveawayNative';
import renderMessageMediaStoryBranch from '@components/chat/messageMediaStory';
import DotRenderer from '@components/dotRenderer';
import Icon from '@components/icon';
import PopupPremium from '@components/popups/premium';
import {toastNew} from '@components/toast';
import wrapAlbum from '@components/wrappers/album';
import wrapGeo from '@components/wrappers/geo';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import wrapPhoto from '@components/wrappers/photo';
import wrapVideo from '@components/wrappers/video';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import setInnerHTML from '@helpers/dom/setInnerHTML';
import mediaSizes from '@helpers/mediaSizes';
import paymentsWrapCurrencyAmount, {formatNanoton} from '@helpers/paymentsWrapCurrencyAmount';
import NBSP from '@helpers/string/nbsp';
import toHHMMSS from '@helpers/string/toHHMMSS';
import {UNSUPPORTED_LANG_PACK_KEY, i18n} from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import backend from '@backend';
import {ExtendedMediaKind, MediaKind} from '@backend/model';

export const BubblesRenderMediaExtrasMixin = {
  async renderExtraMediaBranch(state) {
    var _q, _r, _s, _t, _u;
    const {
      bubble,
      bubbleContainer,
      canPossiblyHavePlainMediaTail,
      context,
      invertMedia,
      isMessageEmpty,
      isOut,
      loadPromises,
      message,
      messageDiv,
      middleware,
      our,
      richMessagePage,
      sensitive,
      timeSpan,
      withReplies,
      wrapOptions
    } = state;
    let {
      attachmentInserted,
      attachmentLayoutWidthSet,
      canHavePlainMediaTail,
      noAttachmentDivNeeded,
      replyTo,
      storyFromPeerId,
      totalEntities
    } = state;
    const mediaModel = backend.model.media;
    const mediaKind = mediaModel.kind(context.messageMedia);
    switch(mediaKind) {
                case MediaKind.POLL: {
                    if(backend.model.message.isRegular(message)) {
                        context.mediaRequiresMessageDiv = true;
                        context.messageMessage = totalEntities = undefined;
                        const container = document.createElement('div');
                        container.classList.add('poll-message-content');
                        const pollController = createPollMessageContent({
                            element: container,
                            isOutgoing: isOut,
                            isRegularSurface: ![ChatType.Logs, ChatType.Static, ChatType.Scheduled].includes(this.chat.type),
                            message,
                            peerId: this.peerId,
                            poll: context.messageMedia.poll,
                            results: context.messageMedia.results,
                            media: context.messageMedia,
                            autoDownload: this.chat.autoDownload,
                            lazyLoadQueue: this.lazyLoadQueue,
                            animationGroup: this.chat.animationGroup,
                            canSend: (rights) => this.chat.canSend(rights),
                            loadPromises,
                            middleware,
                            controls: context.pollMessageContentControls = {},
                            uploadingFileNames: message.uploadingFileName?.length ?
                              await backend.polls.getUploadingFileNamesForPoll(context.messageMedia.poll.id) :
                              undefined
                        });
                        this.updateLocalOnEdit.set(bubble, msg => pollController.update(msg));
                        middleware.onDestroy(() => {
                            this.updateLocalOnEdit.delete(bubble);
                        });
                        messageDiv.prepend(container);
                        bubble.classList.add('poll-message');
                        break;
                    }
                }
                case MediaKind.TODO: {
                    context.mediaRequiresMessageDiv = true;
                    const content = document.createElement('div');
                    content.classList.add('checklist-content');
                    const messageController = createValueController(message);
                    this.updateLocalOnEdit.set(bubble, msg => messageController.set(msg));
                    middleware.onClean(() => {
                        this.updateLocalOnEdit.delete(bubble);
                    });
                    mountChecklistBubble({
                        actions: {
                            isPremium: () => backend.session.peekPremium(),
                            showPremium: () => PopupPremium.show(),
                            toast: toastNew,
                            updateTodo: options => backend.messages.toggleChecklistItems(options),
                            wrapPeerTitle
                        },
                        messageController,
                        middleware,
                        out: our,
                        peerId: this.chat.peerId,
                        target: content
                    });
                    messageDiv.prepend(content);
                    break;
                }
                case MediaKind.PAID_MEDIA:
                case MediaKind.INVOICE: {
                    const isTest = backend.model.payment.isInvoiceTest(context.messageMedia);
                    const isInvoice = mediaKind === MediaKind.INVOICE;
                    const rawExtendedMedia = mediaModel.extendedMedia(context.messageMedia);
                    const extendedMedia = (Array.isArray(rawExtendedMedia) ? rawExtendedMedia : [rawExtendedMedia]).filter(Boolean);
                    const firstExtendedKind = mediaModel.extendedMediaKind(extendedMedia[0]);
                    const isAlreadyPaid = firstExtendedKind === ExtendedMediaKind.FULL;
                    const isNotPaid = firstExtendedKind === ExtendedMediaKind.PREVIEW;
                    if(!isInvoice) {
                        bubble.classList.add('single-media');
                        canHavePlainMediaTail = canPossiblyHavePlainMediaTail;
                    }
                    let innerMedia, videoTimes;
                    if(isInvoice) {
                        innerMedia = context.messageMedia.photo;
                    }
                    else if(isAlreadyPaid) {
                        innerMedia = extendedMedia.map((media) => {
                            return backend.model.message.media(media);
                        });
                    }
                    const invoiceAmount = isInvoice ? mediaModel.invoiceAmount(context.messageMedia) : undefined;
                    const wrappedPrice = isInvoice ?
                        paymentsWrapCurrencyAmount(invoiceAmount?.amount, invoiceAmount?.currency) :
                        paymentsWrapCurrencyAmount(mediaModel.paidStars(context.messageMedia), backend.constants.virtualCurrency);
                    let priceEl;
                    const receiptMsgId = mediaModel.receiptMessageId(context.messageMedia);
                    if(!extendedMedia.length || (!isInvoice && isAlreadyPaid)) {
                        priceEl = document.createElement(innerMedia ? 'span' : 'div');
                        const f = document.createDocumentFragment();
                        const l = i18n(receiptMsgId ? 'PaymentReceipt' : (isTest ? 'PaymentTestInvoice' : 'PaymentInvoice'));
                        l.classList.add('text-uppercase');
                        const joiner = ' ' + NBSP;
                        const p = document.createElement('span');
                        p.classList.add('text-bold');
                        p.append(wrappedPrice);
                        f.append(p);
                        if(isInvoice) {
                            p.append(joiner);
                            f.append(l);
                        }
                        else {
                            priceEl.classList.add('other-side');
                        }
                        if(isTest && receiptMsgId) {
                            const a = document.createElement('span');
                            a.classList.add('text-uppercase', 'pre-wrap');
                            a.append(joiner + '(Test)');
                            f.append(a);
                        }
                        setInnerHTML(priceEl, f);
                    }
                    else if(isNotPaid) {
                        context.attachmentDiv.classList.add('is-buy');
                        priceEl = document.createElement('span');
                        priceEl.classList.add('extended-media-buy');
                        if(isInvoice) {
                            priceEl.append(Icon('premium_lock', 'extended-media-buy-icon'), i18n('Checkout.PayPrice', [wrappedPrice]));
                        }
                        else {
                            priceEl.append(i18n('PaidMedia.Unlock', [wrappedPrice]));
                        }
                        videoTimes = extendedMedia.map((extendedMedia) => {
                            const videoDuration = mediaModel.extendedDuration(extendedMedia);
                            if(videoDuration === undefined) {
                                return;
                            }
                            const videoTime = document.createElement('span');
                            videoTime.classList.add('video-time');
                            videoTime.textContent = toHHMMSS(videoDuration, false);
                            return videoTime;
                        });
                        if(videoTimes.length === 1 && videoTimes[0]) {
                            context.attachmentDiv.append(videoTimes[0]);
                        }
                    }
                    if(isNotPaid) {
                        innerMedia = extendedMedia.map((extendedMedia) => {
                            return mediaModel.extendedPreviewPhoto(extendedMedia);
                        });
                    }
                    if(Array.isArray(innerMedia) && innerMedia.length === 1) {
                        innerMedia = innerMedia[0];
                    }
                    if(innerMedia) {
                        const mediaSize = extendedMedia.length ? mediaSizes.active.extendedInvoice : mediaSizes.active.invoice;
                        if(Array.isArray(innerMedia)) {
                            bubble.classList.add('is-album', 'photo');
                            wrapAlbum({
                                media: innerMedia,
                                attachmentDiv: context.attachmentDiv,
                                middleware,
                                isOut: our,
                                lazyLoadQueue: this.lazyLoadQueue,
                                chat: this.chat,
                                loadPromises,
                                autoDownload: this.chat.autoDownload,
                                spoilered: !isAlreadyPaid || sensitive,
                                videoTimes,
                                uploadingFileName: message.uploadingFileName
                            });
                        }
                        else if(mediaModel.isDocument(innerMedia)) {
                            wrapVideo({
                                doc: innerMedia,
                                container: context.attachmentDiv,
                                withTail: false,
                                isOut,
                                lazyLoadQueue: this.lazyLoadQueue,
                                middleware,
                                loadPromises,
                                boxWidth: mediaSize.width,
                                boxHeight: mediaSize.height,
                                group: this.chat.animationGroup,
                                message: message,
                                observer: this.observer,
                                onLoad: this.onVideoLoad,
                                setShowControlsOn: bubble,
                                uploadingFileName: (_s = message.uploadingFileName) === null || _s === void 0 ? void 0 : _s[0]
                            });
                            bubble.classList.add('video');
                        }
                        else {
                            wrapPhoto({
                                photo: innerMedia,
                                container: context.attachmentDiv,
                                withTail: false,
                                isOut,
                                lazyLoadQueue: this.lazyLoadQueue,
                                middleware,
                                loadPromises,
                                boxWidth: mediaSize.width,
                                boxHeight: mediaSize.height,
                                message: isAlreadyPaid ? message : undefined
                            });
                            bubble.classList.add('photo');
                        }
                        if(priceEl) {
                            if(!extendedMedia.length || (!isInvoice && isAlreadyPaid)) {
                                priceEl.classList.add('video-time');
                            }
                            context.attachmentDiv.append(priceEl);
                        }
                    }
                    else {
                        context.attachmentDiv = undefined;
                        noAttachmentDivNeeded = true;
                    }
                    if(isNotPaid) {
                        const mid = backend.model.message.id(message);
                        this.extendedMediaMessages.add(mid);
                        middleware.onClean(() => {
                            this.extendedMediaMessages.delete(mid);
                        });
                        this.setExtendedMediaMessagesPollInterval();
                        if(extendedMedia.length === 1) {
                            const {width, height} = context.attachmentDiv.style;
                            const {canvas, readyResult} = DotRenderer.create({
                                width: parseInt(width),
                                height: parseInt(height),
                                middleware,
                                animationGroup: this.chat.animationGroup
                            });
                            loadPromises === null || loadPromises === void 0 ? void 0 : loadPromises.push(readyResult);
                            context.attachmentDiv.append(canvas);
                        }
                    }
                    let titleDiv;
                    if(isInvoice) {
                        titleDiv = document.createElement('div');
                        titleDiv.classList.add('bubble-primary-color');
                        setInnerHTML(titleDiv, wrapEmojiText(context.messageMedia.title));
                    }
                    let richText;
                    if(isInvoice) {
                        richText = isAlreadyPaid ? undefined : wrapEmojiText(context.messageMedia.description);
                    }
                    messageDiv.prepend(...[titleDiv, richText].filter(Boolean));
                    if(priceEl && !innerMedia) {
                        messageDiv.append(priceEl);
                    } else if(context.attachmentDiv) {
                        context.attachmentDiv.append(...[!isInvoice && priceEl].filter(Boolean));
                    }
                    if(!isInvoice) { }
                    else if(!richText)
                        context.canHaveTail = false;
                    else
                        context.mediaRequiresMessageDiv = true;
                    bubble.classList.add('is-invoice');
                    break;
                }
                case MediaKind.GEO_LIVE:
                case MediaKind.VENUE:
                case MediaKind.GEO: {
                    bubble.classList.add('photo');
                    const geoMessage = message;
                    const result = wrapGeo({
                        attachmentDiv: context.attachmentDiv,
                        loadPromises,
                        messageMedia: context.messageMedia,
                        middleware,
                        wrapOptions,
                        peerId: backend.model.message.senderPeerId(geoMessage),
                        date: backend.model.message.date(geoMessage),
                        editDate: backend.model.message.editDate(geoMessage),
                        onLiveExpire: (footer) => {
                            bubble.classList.add('is-message-empty');
                            timeSpan.classList.remove('hide');
                            footer.replaceWith(timeSpan);
                            this.updateLocalOnEdit.delete(bubble);
                        }
                    });
                    if(result.footer) {
                        bubble.classList.remove('is-message-empty');
                        messageDiv.append(result.footer);
                    }
                    if(result.isLive && !result.isLiveExpired) {
                        timeSpan.classList.add('hide');
                    }
                    if(result.address) {
                        result.address.append(timeSpan);
                    }
                    if(result.update) {
                        const updateGeo = result.update;
                        this.updateLocalOnEdit.set(bubble, (newMessage) => {
                            updateGeo({
                                messageMedia: newMessage.media,
                                date: backend.model.message.date(newMessage),
                                editDate: backend.model.message.editDate(newMessage)
                            });
                        });
                        middleware.onClean(() => {
                            this.updateLocalOnEdit.delete(bubble);
                        });
                    }
                    context.canHaveTail = (_t = result.canHaveTail) !== null && _t !== void 0 ? _t : context.canHaveTail;
                    context.mediaRequiresMessageDiv = (_u = result.mediaRequiresMessageDiv) !== null && _u !== void 0 ? _u : context.mediaRequiresMessageDiv;
                    break;
                }
                case MediaKind.STORY: {
                    const storyRender = await renderMessageMediaStoryBranch({
                        messageMedia: context.messageMedia,
                        attachment: context.attachmentDiv,
                        bubble,
                        bubbleContainer,
                        messageDiv,
                        storySize: mediaSizes.active.story,
                        withReplies,
                        isMessageEmpty,
                        invertMedia,
                        getStoryReplyIfExpired: (...args) => this.getStoryReplyIfExpired(...args),
                        renderPreview: ({attachment, storyId, storyPeerId}) => this.wrapStory({
                            message: message,
                            bubble,
                            storyPeerId,
                            storyId,
                            container: attachment,
                            middleware,
                            loadPromises
                        })
                    });
                    storyFromPeerId = storyRender.storyPeerId;
                    if(storyRender.canHaveTail !== undefined) {
                        context.canHaveTail = storyRender.canHaveTail;
                    }
                    context.mediaRequiresMessageDiv = storyRender.mediaRequiresMessageDiv;
                    attachmentInserted = storyRender.attachmentInserted;
                    attachmentLayoutWidthSet = storyRender.attachmentLayoutWidthSet;
                    break;
                }
                case MediaKind.GIVEAWAY_RESULTS:
                case MediaKind.GIVEAWAY: {
                    const giveaway = context.messageMedia;
                    if(mediaKind === MediaKind.GIVEAWAY_RESULTS) {
                        replyTo = undefined;
                    }
                    context.mediaRequiresMessageDiv = true;
                    bubble.classList.add('is-giveaway');
                    noAttachmentDivNeeded = true;
                    const button = this.makeViewButton({text: 'BoostingHowItWork'});
                    const container = document.createElement('div');
                    messageDiv.before(container, button);
                    attachClickEvent(button, () => {
                        onGiveawayClick(message);
                    });
                    container.append(createGiveaway({
                        giveaway,
                        loadPromises,
                        middleware
                    }));
                    break;
                }
                case MediaKind.DICE: {
                    wrapDice(context);
                    const outcome = mediaModel.gameOutcome(context.messageMedia);
                    if(outcome) {
                        bubble.classList.add('has-fake-service', 'is-forced-rounded');
                        const fakeServiceMessage = document.createElement('div');
                        fakeServiceMessage.classList.add('service-msg');
                        const won = outcome.tonAmount > 0;
                        const s = document.createElement('span');
                        s.append(Icon('ton', 'inline-icon', 'text-text-bottom'), formatNanoton(won ? outcome.tonAmount : outcome.stakeTonAmount));
                        let content;
                        let fromPeerId, fromName;
                        const fwdInfo = backend.model.message.forwardInfo(message);
                        if(fwdInfo) {
                            if(fwdInfo.postAuthor)
                                fromName = fwdInfo.postAuthor;
                            else if(fwdInfo.fromPeerId)
                                fromPeerId = fwdInfo.fromPeerId;
                            else if(fwdInfo.fromName)
                                fromName = fwdInfo.fromName;
                        }
                        else if(backend.model.message.postAuthor(message)) {
                            fromName = backend.model.message.postAuthor(message);
                            fromPeerId = backend.model.message.senderPeerId(message);
                        }
                        else {
                            fromPeerId = backend.model.message.senderPeerId(message);
                        }
                        if(fromPeerId === backend.session.peekMyId()) {
                            content = i18n(won ? 'Dice.WonYou' : 'Dice.LostYou', [s]);
                        }
                        else {
                            content = i18n(won ? 'Dice.Won' : 'Dice.Lost', [
                                await wrapPeerTitle({
                                    peerId: fromPeerId,
                                    fromName
                                }),
                                s
                            ]);
                        }
                        fakeServiceMessage.append(content);
                        bubble.append(fakeServiceMessage);
                    }
                    break;
                }
                default:
                    if(richMessagePage) {
                        context.attachmentDiv = undefined;
                        context.mediaRequiresMessageDiv = true;
                        noAttachmentDivNeeded = true;
                        this.log.warn('unrecognized media type with rich_message:', mediaKind, message);
                        break;
                    }
                    context.attachmentDiv = undefined;
                    context.mediaRequiresMessageDiv = true;
                    noAttachmentDivNeeded = true;
                    messageDiv.replaceChildren(i18n(UNSUPPORTED_LANG_PACK_KEY));
                    bubble.timeAppenders[0].callback();
                    this.log.warn('unrecognized media type:', mediaKind, message);
                    break;
    }
    state.attachmentInserted = attachmentInserted;
    state.attachmentLayoutWidthSet = attachmentLayoutWidthSet;
    state.canHavePlainMediaTail = canHavePlainMediaTail;
    state.noAttachmentDivNeeded = noAttachmentDivNeeded;
    state.replyTo = replyTo;
    state.storyFromPeerId = storyFromPeerId;
    state.totalEntities = totalEntities;
  }
};
