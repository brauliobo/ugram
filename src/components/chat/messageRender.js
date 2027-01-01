import { formatDate, formatTime } from '@helpers/date';
import { getFullDate } from '@helpers/date/getFullDate';
import setInnerHTML from '@helpers/dom/setInnerHTML';
import formatNumber from '@helpers/number/formatNumber';
import {getPeerDisplayName} from '@helpers/peerDisplayName';
import I18n, { i18n, _i18n } from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import fromLocalThenFetch from '@helpers/fromLocalThenFetch';
import {availableEffectsStore, getCachedAvailableEffect, getCachedStory, requestStory} from '@stores/uiQueries';
import Icon from '@components/icon';
import PeerTitle from '@components/peerTitle';
import wrapReply from '@components/wrappers/reply';
import {ChatType, translatesMessage} from './chatType';
import RepliesElement from '@components/chat/replies';
import deferredPromise from '@helpers/cancellablePromise';
import wrapSticker from '@components/wrappers/sticker';
import {ignoreMiddlewareError} from '@helpers/middleware';
import cancelEvent from '@helpers/dom/cancelEvent';
import wrapStickerAnimation from '@components/wrappers/stickerAnimation';
import appDownloadManager from '@lib/appDownloadManager';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import numberThousandSplitter, { numberThousandSplitterForStars } from '@helpers/number/numberThousandSplitter';
import { makeTime } from '@components/chat/utils';
import { useAvailability } from '@stores/sessionConfig';
import { formatNanoton } from '@helpers/paymentsWrapCurrencyAmount';
import backend from '@backend';
import {MediaKind, ReplyHeaderKind} from '@backend/model';
const NBSP = '&nbsp;';
const DAY = 86400;
const SCHEDULE_REPEAT_MAP = [
    { period: DAY, key: 'Schedule.Repeated.Daily' },
    { period: 7 * DAY, key: 'Schedule.Repeated.Weekly' },
    { period: 14 * DAY, key: 'Schedule.Repeated.Biweekly' },
    { period: 30 * DAY, key: 'Schedule.Repeated.Monthly' },
    { period: 91 * DAY, key: 'Schedule.Repeated.EveryMonth', args: [3] },
    { period: 182 * DAY, key: 'Schedule.Repeated.EveryMonth', args: [6] },
    { period: 365 * DAY, key: 'Schedule.Repeated.Yearly' }
];
const makeScheduleRepeatPeriod = (period) => {
    var _a;
    const entry = (_a = SCHEDULE_REPEAT_MAP.find((e) => e.period >= period)) !== null && _a !== void 0 ? _a : SCHEDULE_REPEAT_MAP[SCHEDULE_REPEAT_MAP.length - 1];
    const span = document.createElement('span');
    span.classList.add('time-repeat', 'time-part');
    span.append(i18n(entry.key, entry.args));
    return span;
};
const makeEdited = () => {
    const edited = document.createElement('i');
    edited.classList.add('time-edited', 'time-part');
    _i18n(edited, 'EditedMessage');
    return edited;
};
// * when the `message_primary_edited_date` app config flag is on, the edited badge is
// * replaced by the actual edit time ("edited at HH:MM" / "edited on <date> at HH:MM")
// * shown in place of the sent time — matches tdesktop's EditedPrimary behaviour.
const isSameDay = (a, b) => {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
};
const makeEditedTime = (sentDate, editDate) => {
    const timeEl = formatTime(editDate);
    const now = new Date();
    if (isSameDay(sentDate, now) && isSameDay(editDate, now)) {
        return i18n('EditedMessage.At', [timeEl]);
    }
    const dateEl = formatDate(editDate, { shortMonth: true });
    return i18n('EditedMessage.On', [dateEl, timeEl]);
};
const makeEffect = (props) => {
    var _a;
    const span = document.createElement('span');
    span.classList.add('time-effect');
    if (props.onlyElement) {
        return span;
    }
    const deferred = deferredPromise();
    span.dataset.effectId = '' + props.docId;
    const painted = fromLocalThenFetch(getCachedAvailableEffect(props.docId), () => availableEffectsStore.request().then(() => getCachedAvailableEffect(props.docId)));
    if (!painted.cached) {
        deferred.resolve();
    }
    painted.result.then(async(availableEffect) => {
        if (!availableEffect) {
            deferred.resolve();
            return;
        }
        const loadPromises = [];
        const {staticIconDocId} = backend.model.message.effectDetails(availableEffect);
        wrapSticker({
            doc: await backend.files.getDocument(staticIconDocId),
            div: span,
            middleware: props.middleware,
            loadPromises,
            width: 12,
            height: 12
        });
        Promise.all(loadPromises).then(async() => {
            if (painted.cached) {
                deferred.resolve();
            }
            // * preload effect
            const { doc, thumb } = await getDocForEffect(availableEffect);
            appDownloadManager.downloadMedia({
                media: doc,
                thumb
            });
        });
    });
    (_a = props.loadPromises) === null || _a === void 0 ? void 0 : _a.push(deferred);
    return span;
};
const getDocForEffect = async(availableEffect) => {
    const {stickerDocId, animationDocId} = backend.model.message.effectDetails(availableEffect);
    const isPremiumEffect = !animationDocId;
    const doc = await backend.files.getDocument(isPremiumEffect ? stickerDocId : animationDocId);
    return { isPremiumEffect, doc, thumb: backend.model.media.stickerEffectThumb(doc) };
};
export const fireMessageEffect = ({ e, isOut, element, middleware, scrollable, effectId }) => {
    if (element.dataset.playing) {
        e && cancelEvent(e);
        return;
    }
    element.dataset.playing = '1';
    backend.reactions.getAvailableEffect(effectId).then(async(availableEffect) => {
        const { doc, thumb: fullThumb } = await getDocForEffect(availableEffect);
        if (!middleware())
            return;
        const {animationDiv, stickerPromise} = wrapStickerAnimation({
            doc,
            middleware,
            side: isOut ? 'right' : 'left',
            size: 240,
            target: element,
            play: true,
            scrollable,
            fullThumb,
            addOffsetX: 40,
            onUnmount: () => {
                delete element.dataset.playing;
            }
        });
        if (isOut === false) {
            animationDiv.classList.add('reflect-x');
        }
        await stickerPromise.catch(ignoreMiddlewareError);
    });
    e && cancelEvent(e);
};
export const fireMessageEffectByBubble = ({ timeEffect, bubble, e, scrollable }) => {
    const effectId = timeEffect.dataset.effectId;
    return fireMessageEffect({
        element: timeEffect,
        isOut: bubble.classList.contains('is-out'),
        e,
        scrollable,
        effectId,
        middleware: bubble.middlewareHelper.get()
    });
};
const buildTimeTooltipTitle = ({isMessage, message, fwdInfo, editDate}) => {
    let title = getFullDate(new Date(backend.model.message.date(message) * 1000));
    if(isMessage) {
        title += (editDate && !backend.model.message.isEditHide(message) ? `\nEdited: ${getFullDate(new Date(editDate * 1000))}` : '') +
            (fwdInfo ? `\nOriginal: ${getFullDate(new Date(fwdInfo.savedDate || fwdInfo.date * 1000))}` : '');
        if(message.views) {
            title += '\n' + I18n.format('ViewsTooltip', true, [numberThousandSplitter(message.views)]);
            if(message.forwards) {
                title += '\n' + I18n.format('SharesTooltip', true, [numberThousandSplitter(message.forwards)]);
            }
        }
    }
    return title;
};
// const makeSponsored = () => i18n('SponsoredMessage');
export var MessageRender;
(function (MessageRender) {
    /* export const setText = () => {
  
    }; */
    MessageRender.setTime = (options) => {
        const { chatType, message, groupedMessagesCount } = options;
        const msgModel = backend.model.message;
        const isMessage = !('action' in message) /*  && !isSponsored */;
        const includeDate = message.peerId === backend.session.peekMyId() && (!options.isOut /*  || !!options.chat.threadId */);
        const args = [];
        const fwdInfo = isMessage && msgModel.isForwarded(message) ? msgModel.forwardInfo(message) : undefined;
        let timestamp = backend.model.message.date(message);
        if (includeDate && fwdInfo) {
            const fwdTime = fwdInfo.savedDate || fwdInfo.date;
            timestamp = fwdTime || timestamp;
        }
        const date = new Date(timestamp * 1000);
        let editedSpan, effectSpan;
        // sponsoredSpan: HTMLElement;
        // reactionsElement: ReactionsElement,
        // reactionsMessage: Message.message;
        // const isSponsored = !!(message as Message.message).pFlags.sponsored;
        // let hasReactions: boolean;
        // * when enabled by app config, an edited message shows its actual edit time in place of the
        // * sent time (and drops the separate "edited" badge) — but not when the footer is already
        // * showing a forwarded/saved date (matches tdesktop's EditedPrimary && !ForwardedDate).
        const editDate = isMessage && msgModel.editDate(message);
        const editedPrimary = Boolean(
            isMessage &&
            editDate &&
            useAvailability()().primaryEditedDate &&
            chatType !== ChatType.Scheduled &&
            !msgModel.isEditHide(message) &&
            !(includeDate && !!fwdInfo)
        );
        const time = /* isSponsored ? undefined :  */ editedPrimary ?
            makeEditedTime(date, new Date(editDate * 1000)) :
            makeTime(date, includeDate);
        if(isMessage) {
            const messageMedia = message.media;
            const gameOutcome = backend.model.media.kind(messageMedia) === MediaKind.DICE ? backend.model.media.gameOutcome(messageMedia) : undefined;
            if(gameOutcome) {
                const span = document.createElement('span');
                span.classList.add('time-dice');
                span.textContent = formatNanoton(gameOutcome.stakeTonAmount);
                const icon = Icon('ton', 'time-icon', 'time-part');
                args.push(span, icon);
            }
            if(message.views) {
                const postViewsSpan = document.createElement('span');
                postViewsSpan.classList.add('post-views');
                postViewsSpan.textContent = formatNumber(message.views, 1);
                const channelViews = Icon('channelviews', 'time-icon', 'time-part', 'time-icon-views');
                args.push(postViewsSpan, channelViews);
            }
            const postAuthor = options.chat.getPostAuthor(message);
            if (postAuthor) {
                const span = document.createElement('span');
                span.classList.add('time-post-author');
                setInnerHTML(span, wrapEmojiText(postAuthor));
                span.insertAdjacentHTML('beforeend', '<span class="time-post-author-comma">,' + NBSP + '</span>');
                args.push(span);
            }
            const viaBusinessBotPeerId = msgModel.viaBusinessBotPeerId(message);
            if (viaBusinessBotPeerId) {
                const bot = backend.peers.peek(viaBusinessBotPeerId);
                const botName = getPeerDisplayName(bot, {fallback: 'Bot'});
                const span = document.createElement('span');
                span.classList.add('time-post-author', 'time-business-bot');
                span.title = I18n.format('ChatAutomation.ViaBotTooltip', true);
                span.append(wrapEmojiText(botName));
                span.insertAdjacentHTML('beforeend', '<span class="time-post-author-comma">,' + NBSP + '</span>');
                args.push(span);
            }
            if (!editedPrimary && editDate && chatType !== ChatType.Scheduled && !msgModel.isEditHide(message)) {
                args.unshift(editedSpan = makeEdited());
            }
            if (chatType !== ChatType.Pinned && msgModel.isPinned(message)) {
                const i = Icon('pinnedchat_filled', 'time-icon', 'time-pinned', 'time-part');
                args.unshift(i);
            }
            if (message.effect) {
                effectSpan = makeEffect({ onlyElement: true });
                args.push(effectSpan);
            }
            const paidStars = msgModel.paidStars(message);
            if (paidStars && options.chat.isAnyGroup) {
                const inlineStars = document.createElement('span');
                inlineStars.classList.add('inline-stars', 'bubble-meta-inline-stars');
                inlineStars.append(numberThousandSplitterForStars(+paidStars * Math.max(groupedMessagesCount || 0, 1)), Icon('star', 'inline-stars-icon'));
                args.push(inlineStars);
            }
            // if(USER_REACTIONS_INLINE && message.peer_id._ === 'peerUser'/*  && message.reactions?.results?.length */) {
            //   hasReactions = true;
            //   reactionsMessage = options.reactionsMessage;
            //   reactionsElement = new ReactionsElement();
            //   reactionsElement.init(reactionsMessage, 'inline', true);
            //   reactionsElement.render();
            //   args.unshift(reactionsElement);
            // }
        } /*  else if(isSponsored) {
          args.push(sponsoredSpan = makeSponsored());
        } */
        let repeatSpan;
        const repeatPeriod = isMessage ? msgModel.scheduleRepeatPeriod(message) : undefined;
        if (repeatPeriod) {
            repeatSpan = makeScheduleRepeatPeriod(repeatPeriod);
            args.push(repeatSpan);
        }
        if (time) {
            args.push(time);
        }
        const timeSpan = document.createElement('span');
        timeSpan.classList.add('time');
        // if(title) timeSpan.title = title;
        timeSpan.append(...args);
        const inner = document.createElement('div');
        inner.classList.add('time-inner');
        inner.addEventListener('mouseenter', () => {
            if(!inner.title) {
                inner.title = buildTimeTooltipTitle({isMessage, message, fwdInfo, editDate});
            }
        }, {once: true});
        let clonedArgs = args;
        if (editedSpan) {
            clonedArgs[clonedArgs.indexOf(editedSpan)] = makeEdited();
        }
        // if(sponsoredSpan) {
        //   clonedArgs[clonedArgs.indexOf(sponsoredSpan)] = makeSponsored();
        // }
        // if(reactionsElement) {
        //   const _reactionsElement = clonedArgs[clonedArgs.indexOf(reactionsElement)] = new ReactionsElement();
        //   _reactionsElement.init(reactionsMessage, 'inline');
        //   _reactionsElement.render();
        // }
        if (repeatSpan) {
            clonedArgs[clonedArgs.indexOf(repeatSpan)] = makeScheduleRepeatPeriod(repeatPeriod);
        }
        if (effectSpan) {
            clonedArgs[clonedArgs.indexOf(effectSpan)] = makeEffect({
                docId: message.effect,
                middleware: options.middleware,
                loadPromises: options.loadPromises
            });
        }
        clonedArgs = clonedArgs.map((a) => {
            return a instanceof HTMLElement &&
                !a.classList.contains('i18n') &&
                !a.classList.contains('reactions') &&
                !a.classList.contains('time-effect') ?
                a.cloneNode(true) :
                a;
        });
        if (time) {
            clonedArgs[clonedArgs.length - 1] = editedPrimary ? // clone time
                makeEditedTime(date, new Date(editDate * 1000)) :
                makeTime(date, includeDate);
        }
        inner.append(...clonedArgs);
        timeSpan.append(inner);
        return timeSpan;
    };
    MessageRender.renderReplies = ({ bubble, bubbleContainer, message, messageDiv, loadPromises, lazyLoadQueue, middleware }) => {
        const isFooter = !bubble.classList.contains('sticker') &&
            !bubble.classList.contains('emoji-big') &&
            !bubble.classList.contains('round');
        const repliesFooter = new RepliesElement();
        repliesFooter.message = message;
        repliesFooter.type = isFooter ? 'footer' : 'beside';
        repliesFooter.loadPromises = loadPromises;
        repliesFooter.lazyLoadQueue = lazyLoadQueue;
        repliesFooter.middlewareHelper = middleware.create();
        repliesFooter.init();
        bubbleContainer.append(repliesFooter);
        return isFooter;
    };
    MessageRender.setReply = async({ chat, bubble, bubbleContainer, message, logId, appendCallback, middleware, lazyLoadQueue, needUpdate, isStandaloneMedia, isOut, fromUpdate }) => {
        var _b;
        const isReplacing = !bubbleContainer;
        if (isReplacing) {
            bubbleContainer = bubble.querySelector('.bubble-content');
        }
        const currentReplyDiv = isReplacing ? bubbleContainer.querySelector('.reply') : null;
        const msgModel = backend.model.message;
        const replyInfo = msgModel.replyInfo(message);
        if (!replyInfo) {
            currentReplyDiv === null || currentReplyDiv === void 0 ? void 0 : currentReplyDiv.remove();
            bubble.classList.remove('is-reply');
            return;
        }
        const isStoryReply = msgModel.replyHeaderKind(message) === ReplyHeaderKind.STORY;
        const replyToPeerId = isStoryReply ?
            replyInfo.storyPeerId :
            (replyInfo.peerId ?? message.peerId);
        const originalMessage = !isStoryReply && backend.messages.peek(replyToPeerId, message.reply_to_mid);
        const originalStory = isStoryReply && fromLocalThenFetch(getCachedStory(replyToPeerId, replyInfo.storyId), () => requestStory(replyToPeerId, replyInfo.storyId));
        let originalPeerTitle;
        let isReplyFromAnotherPeer = false;
        let titlePeerId, setColorPeerId, forUpdate;
        if (!fromUpdate) {
            if (isStoryReply) {
                needUpdate.push(forUpdate = { replyToPeerId, replyStoryId: replyInfo.storyId, mid: backend.model.message.id(message), peerId: message.peerId, logId });
            }
            else {
                needUpdate.push(forUpdate = { replyToPeerId, replyMid: message.reply_to_mid, mid: backend.model.message.id(message), peerId: message.peerId, logId });
            }
            middleware.onClean(() => {
                indexOfAndSplice(needUpdate, forUpdate);
            });
        }
        if (isStoryReply) {
            if (!originalStory.cached) {
                backend.messages.getReplyTarget(message);
                // needUpdate.push(forUpdate = {replyToPeerId, replyStoryId: replyInfo.storyId, mid: message.mid, peerId: message.peerId});
                originalPeerTitle = i18n('Loading');
            }
            else {
                titlePeerId = replyToPeerId;
                originalPeerTitle = new PeerTitle({
                    peerId: titlePeerId,
                    dialog: false,
                    onlyFirstName: false,
                    plainText: false
                }).element;
            }
        }
        else if (!originalMessage) {
            // from different peer
            if (replyInfo.forwardInfo) {
                isReplyFromAnotherPeer = true;
                titlePeerId = replyInfo.forwardInfo.fromPeerId || replyInfo.peerId;
                originalPeerTitle = new PeerTitle({
                    peerId: titlePeerId || undefined,
                    dialog: false,
                    onlyFirstName: false,
                    plainText: false,
                    fromName: replyInfo.forwardInfo.savedSenderName || replyInfo.forwardInfo.fromName
                }).element;
            }
            else if (replyInfo.deleted) {
                originalPeerTitle = i18n('DeletedMessage');
            }
            else {
                // needUpdate.push(forUpdate = {replyToPeerId, replyMid: message.reply_to_mid, mid: message.mid, peerId: message.peerId});
                backend.messages.getReplyTarget(message);
                originalPeerTitle = i18n('Loading');
            }
        }
        else {
            isReplyFromAnotherPeer = !!replyInfo.forwardInfo;
            const originalMessageFwdFromId = originalMessage.fwdFromId;
            titlePeerId = message.fwdFromId && message.fwdFromId === originalMessageFwdFromId ?
                message.fwdFromId :
                originalMessageFwdFromId || backend.model.message.senderPeerId(originalMessage);
            setColorPeerId = message.fwdFromId && message.fwdFromId === originalMessageFwdFromId ?
                undefined :
                backend.model.message.senderPeerId(originalMessage);
            originalPeerTitle = new PeerTitle({
                peerId: titlePeerId,
                dialog: false,
                onlyFirstName: false,
                plainText: false,
                fromName: !titlePeerId ? msgModel.fwdFromName(originalMessage) : undefined
            }).element;
        }
        if (!isStoryReply && replyInfo.forwardInfo) {
            const fragment = document.createDocumentFragment();
            let icon;
            if (replyInfo.forwardInfo.channelPostId) {
                fragment.append(icon = Icon('newchannel_filled', 'with-margin'), originalPeerTitle);
            }
            else if (replyInfo.peerId) {
                const groupPeerTitle = new PeerTitle({
                    peerId: replyInfo.peerId,
                    dialog: false,
                    onlyFirstName: false,
                    plainText: false
                }).element;
                fragment.append(originalPeerTitle, ' ', icon = Icon('group_filled'), ' ', groupPeerTitle);
            }
            else {
                fragment.append(icon = Icon('newprivate_filled', 'with-margin'), originalPeerTitle);
            }
            if (icon) {
                icon.classList.add('inline-icon', 'reply-title-icon');
                originalPeerTitle = fragment;
            }
        }
        const isStoryExpired = isStoryReply && originalStory.cached && !(await originalStory.result);
        const { container, fillPromise } = wrapReply({
            title: originalPeerTitle,
            animationGroup: chat.animationGroup,
            message: originalMessage || (isReplyFromAnotherPeer ? msgModel.createReplyMediaStub(replyInfo.media) : undefined),
            isStoryExpired,
            storyItem: (originalStory === null || originalStory === void 0 ? void 0 : originalStory.cached) && (await originalStory.result),
            setColorPeerId: setColorPeerId || titlePeerId,
            textColor: 'primary-text-color',
            isQuote: !isStoryReply ? (msgModel.isQuoteReply(message) || undefined) : undefined,
            middleware,
            lazyLoadQueue,
            replyHeader: message,
            useHighlightingColor: isStandaloneMedia,
            colorAsOut: isOut,
            canTranslate: !!originalMessage && !isReplyFromAnotherPeer &&
                translatesMessage(chat.type, originalMessage)
        });
        await fillPromise;
        if (currentReplyDiv) {
            const saveClassNames = ['floating-part', 'mb-shorter'];
            const classList = currentReplyDiv.classList;
            saveClassNames.forEach((className) => {
                if (classList.contains(className)) {
                    container.classList.add(className);
                }
            });
            currentReplyDiv.replaceWith(container);
        }
        else {
            appendCallback(container);
        }
        // bubbleContainer.insertBefore(, nameContainer);
        bubble.classList.add('is-reply');
        return container;
    };
})(MessageRender || (MessageRender = {}));
