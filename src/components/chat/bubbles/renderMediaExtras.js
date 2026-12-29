import {STARS_CURRENCY} from '@appManagers/constants';
import getMediaFromMessage from '@appManagers/utils/messages/getMediaFromMessage';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import generatePhotoForExtendedMediaPreview from '@appManagers/utils/photos/generatePhotoForExtendedMediaPreview';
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
import rootScope from '@lib/rootScope';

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
    switch(context.messageMedia._) {
                case 'messageMediaPoll': {
                    if(message._ === 'message') {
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
                            uploadingFileNames: await this.managers.appPollsManager.getUploadingFileNamesForPoll(context.messageMedia.poll.id)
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
                case 'messageMediaToDo': {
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
                            isPremium: () => rootScope.premium,
                            showPremium: () => PopupPremium.show(),
                            toast: toastNew,
                            updateTodo: options => this.managers.appMessagesManager.updateTodo(options),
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
                case 'messageMediaPaidMedia':
                case 'messageMediaInvoice': {
                    const pFlags = context.messageMedia.pFlags || {};
                    const isTest = pFlags.test;
                    const isInvoice = context.messageMedia._ === 'messageMediaInvoice';
                    const extendedMedia = (Array.isArray(context.messageMedia.extended_media) ? context.messageMedia.extended_media : [context.messageMedia.extended_media]).filter(Boolean);
                    const isAlreadyPaid = ((_q = extendedMedia[0]) === null || _q === void 0 ? void 0 : _q._) === 'messageExtendedMedia';
                    const isNotPaid = ((_r = extendedMedia[0]) === null || _r === void 0 ? void 0 : _r._) === 'messageExtendedMediaPreview';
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
                            return getMediaFromMessage(media);
                        });
                    }
                    const wrappedPrice = isInvoice ?
                        paymentsWrapCurrencyAmount(context.messageMedia.total_amount, context.messageMedia.currency) :
                        paymentsWrapCurrencyAmount(context.messageMedia.stars_amount, STARS_CURRENCY);
                    let priceEl;
                    if(!extendedMedia.length || (!isInvoice && isAlreadyPaid)) {
                        priceEl = document.createElement(innerMedia ? 'span' : 'div');
                        const f = document.createDocumentFragment();
                        const l = i18n(context.messageMedia.receipt_msg_id ? 'PaymentReceipt' : (isTest ? 'PaymentTestInvoice' : 'PaymentInvoice'));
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
                        if(isTest && context.messageMedia.receipt_msg_id) {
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
                            const videoDuration = extendedMedia.video_duration;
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
                            return generatePhotoForExtendedMediaPreview(extendedMedia);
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
                                middleware: this.getMiddleware(),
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
                        else if(innerMedia._ === 'document') {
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
                    }
                    if(isNotPaid) {
                        const {mid} = message;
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
                    context.attachmentDiv.append(...[(!innerMedia || !isInvoice) && priceEl].filter(Boolean));
                    if(!isInvoice) { }
                    else if(!richText)
                        context.canHaveTail = false;
                    else
                        context.mediaRequiresMessageDiv = true;
                    bubble.classList.add('is-invoice');
                    break;
                }
                case 'messageMediaGeoLive':
                case 'messageMediaVenue':
                case 'messageMediaGeo': {
                    bubble.classList.add('photo');
                    const geoMessage = message;
                    const result = wrapGeo({
                        attachmentDiv: context.attachmentDiv,
                        loadPromises,
                        messageMedia: context.messageMedia,
                        middleware,
                        wrapOptions,
                        peerId: geoMessage.fromId,
                        date: geoMessage.date,
                        editDate: geoMessage.edit_date,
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
                                date: newMessage.date,
                                editDate: newMessage.edit_date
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
                case 'messageMediaStory': {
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
                case 'messageMediaGiveawayResults':
                case 'messageMediaGiveaway': {
                    const giveaway = context.messageMedia;
                    if(giveaway._ === 'messageMediaGiveawayResults') {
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
                case 'messageMediaDice': {
                    wrapDice(context);
                    const outcome = context.messageMedia.game_outcome;
                    if(outcome) {
                        bubble.classList.add('has-fake-service', 'is-forced-rounded');
                        const fakeServiceMessage = document.createElement('div');
                        fakeServiceMessage.classList.add('service-msg');
                        const won = +outcome.ton_amount > 0;
                        const s = document.createElement('span');
                        s.append(Icon('ton', 'inline-icon', 'text-text-bottom'), formatNanoton(won ? outcome.ton_amount : outcome.stake_ton_amount));
                        let content;
                        let fromPeerId, fromName;
                        const fwdFrom = message.fwd_from;
                        if(fwdFrom) {
                            if(fwdFrom.post_author)
                                fromName = fwdFrom.post_author;
                            else if(fwdFrom.from_id)
                                fromPeerId = getPeerId(fwdFrom.from_id);
                            else if(fwdFrom.from_name)
                                fromName = fwdFrom.from_name;
                        }
                        else if(message.post_author) {
                            fromName = message.post_author;
                            fromPeerId = message.fromId;
                        }
                        else {
                            fromPeerId = message.fromId;
                        }
                        if(fromPeerId === rootScope.myId) {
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
                        this.log.warn('unrecognized media type with rich_message:', context.messageMedia._, message);
                        break;
                    }
                    context.attachmentDiv = undefined;
                    context.mediaRequiresMessageDiv = true;
                    noAttachmentDivNeeded = true;
                    messageDiv.replaceChildren(i18n(UNSUPPORTED_LANG_PACK_KEY));
                    bubble.timeAppenders[0].callback();
                    this.log.warn('unrecognized media type:', context.messageMedia._, message);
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
