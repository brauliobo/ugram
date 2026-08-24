var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { formatDate, formatTime } from '@helpers/date';
import { getFullDate } from '@helpers/date/getFullDate';
import setInnerHTML from '@helpers/dom/setInnerHTML';
import formatNumber from '@helpers/number/formatNumber';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import I18n, { i18n, _i18n } from '@lib/langPack';
import apiManagerProxy from '@lib/apiManagerProxy';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import rootScope from '@lib/rootScope';
import Icon from '@components/icon';
import PeerTitle from '@components/peerTitle';
import wrapReply from '@components/wrappers/reply';
import { ChatType } from './chatType';
import RepliesElement from '@components/chat/replies';
import getFwdFromName from '@appManagers/utils/messages/getFwdFromName';
import deferredPromise from '@helpers/cancellablePromise';
import wrapSticker from '@components/wrappers/sticker';
import cancelEvent from '@helpers/dom/cancelEvent';
import getStickerEffectThumb from '@appManagers/utils/stickers/getStickerEffectThumb';
import wrapStickerAnimation from '@components/wrappers/stickerAnimation';
import appDownloadManager from '@lib/appDownloadManager';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import numberThousandSplitter, { numberThousandSplitterForStars } from '@helpers/number/numberThousandSplitter';
import { makeTime } from '@components/chat/utils';
import { useAppConfig } from '@stores/appState';
import { formatNanoton } from '@helpers/paymentsWrapCurrencyAmount';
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
    rootScope.managers.acknowledged.appReactionsManager.getAvailableEffect(props.docId)
        .then((result) => __awaiter(void 0, void 0, void 0, function* () {
        if (!result.cached) {
            deferred.resolve();
        }
        const availableEffect = yield result.result;
        if (!availableEffect) {
            deferred.resolve();
            return;
        }
        const loadPromises = [];
        wrapSticker({
            doc: yield rootScope.managers.appDocsManager.getDoc(availableEffect.static_icon_id),
            div: span,
            middleware: props.middleware,
            loadPromises,
            width: 12,
            height: 12
        });
        Promise.all(loadPromises).then(() => __awaiter(void 0, void 0, void 0, function* () {
            if (result.cached) {
                deferred.resolve();
            }
            // * preload effect
            const { doc, thumb } = yield getDocForEffect(availableEffect);
            appDownloadManager.downloadMedia({
                media: doc,
                thumb
            });
        }));
    }));
    (_a = props.loadPromises) === null || _a === void 0 ? void 0 : _a.push(deferred);
    return span;
};
const getDocForEffect = (availableEffect) => __awaiter(void 0, void 0, void 0, function* () {
    const isPremiumEffect = !availableEffect.effect_animation_id;
    const doc = yield rootScope.managers.appDocsManager.getDoc(isPremiumEffect ? availableEffect.effect_sticker_id : availableEffect.effect_animation_id);
    return { isPremiumEffect, doc, thumb: getStickerEffectThumb(doc) };
});
export const fireMessageEffect = ({ e, isOut, element, middleware, scrollable, effectId }) => {
    if (element.dataset.playing) {
        e && cancelEvent(e);
        return;
    }
    element.dataset.playing = '1';
    rootScope.managers.appReactionsManager.getAvailableEffect(effectId).then((availableEffect) => __awaiter(void 0, void 0, void 0, function* () {
        const { doc, thumb: fullThumb } = yield getDocForEffect(availableEffect);
        if (!middleware())
            return;
        const { animationDiv } = wrapStickerAnimation({
            doc,
            middleware,
            side: isOut ? 'right' : 'left',
            size: 240,
            target: element,
            play: true,
            scrollable,
            fullThumb: getStickerEffectThumb(doc),
            addOffsetX: 40,
            onUnmount: () => {
                delete element.dataset.playing;
            }
        });
        if (isOut === false) {
            animationDiv.classList.add('reflect-x');
        }
    }));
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
// const makeSponsored = () => i18n('SponsoredMessage');
export var MessageRender;
(function (MessageRender) {
    /* export const setText = () => {
  
    }; */
    MessageRender.setTime = (options) => {
        const { chatType, message, groupedMessagesCount } = options;
        const isMessage = !('action' in message) /*  && !isSponsored */;
        const includeDate = message.peerId === rootScope.myId && (!options.isOut /*  || !!options.chat.threadId */);
        const args = [];
        let timestamp = message.date;
        if (includeDate && isMessage && message.fwd_from) {
            const fwdTime = message.fwd_from.saved_date || message.fwd_from.date;
            timestamp = fwdTime || timestamp;
        }
        const date = new Date(timestamp * 1000);
        let editedSpan, effectSpan;
        // sponsoredSpan: HTMLElement;
        // reactionsElement: ReactionsElement,
        // reactionsMessage: Message.message;
        // const isSponsored = !!(message as Message.message).pFlags.sponsored;
        // let hasReactions: boolean;
        const fwdFrom = isMessage && message.fwd_from;
        // * when enabled by app config, an edited message shows its actual edit time in place of the
        // * sent time (and drops the separate "edited" badge) — but not when the footer is already
        // * showing a forwarded/saved date (matches tdesktop's EditedPrimary && !ForwardedDate).
        const editDate = isMessage && message.edit_date;
        const editedPrimary = isMessage &&
            !!useAppConfig().message_primary_edited_date &&
            !!editDate &&
            chatType !== ChatType.Scheduled &&
            !message.pFlags.edit_hide &&
            !(includeDate && !!fwdFrom);
        const time = /* isSponsored ? undefined :  */ editedPrimary ?
            makeEditedTime(date, new Date(editDate * 1000)) :
            makeTime(date, includeDate);
        let title = /* isSponsored ? undefined :  */ getFullDate(new Date(message.date * 1000));
        if (isMessage) {
            title += (message.edit_date && !message.pFlags.edit_hide ? `\nEdited: ${getFullDate(new Date(message.edit_date * 1000))}` : '') +
                (fwdFrom ? `\nOriginal: ${getFullDate(new Date(fwdFrom.saved_date || fwdFrom.date * 1000))}` : '');
            const messageMedia = message.media;
            if ((messageMedia === null || messageMedia === void 0 ? void 0 : messageMedia._) === 'messageMediaDice' && messageMedia.game_outcome) {
                const span = document.createElement('span');
                span.classList.add('time-dice');
                span.textContent = formatNanoton(messageMedia.game_outcome.stake_ton_amount);
                const icon = Icon('ton', 'time-icon', 'time-part');
                args.push(span, icon);
            }
            if (message.views) {
                const postViewsSpan = document.createElement('span');
                postViewsSpan.classList.add('post-views');
                postViewsSpan.textContent = formatNumber(message.views, 1);
                const channelViews = Icon('channelviews', 'time-icon', 'time-part', 'time-icon-views');
                title += '\n' + I18n.format('ViewsTooltip', true, [numberThousandSplitter(message.views)]);
                if (message.forwards) {
                    title += '\n' + I18n.format('SharesTooltip', true, [numberThousandSplitter(message.forwards)]);
                }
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
            if (message.via_business_bot_id) {
                const bot = apiManagerProxy.getUser(message.via_business_bot_id);
                const botName = [bot === null || bot === void 0 ? void 0 : bot.first_name, bot === null || bot === void 0 ? void 0 : bot.last_name].filter(Boolean).join(' ') || (bot === null || bot === void 0 ? void 0 : bot.username) || 'Bot';
                const span = document.createElement('span');
                span.classList.add('time-post-author', 'time-business-bot');
                span.title = I18n.format('ChatAutomation.ViaBotTooltip', true);
                span.append(wrapEmojiText(botName));
                span.insertAdjacentHTML('beforeend', '<span class="time-post-author-comma">,' + NBSP + '</span>');
                args.push(span);
            }
            if (!editedPrimary && message.edit_date && chatType !== ChatType.Scheduled && !message.pFlags.edit_hide) {
                args.unshift(editedSpan = makeEdited());
            }
            if (chatType !== ChatType.Pinned && message.pFlags.pinned) {
                const i = Icon('pinnedchat_filled', 'time-icon', 'time-pinned', 'time-part');
                args.unshift(i);
            }
            if (message.effect) {
                effectSpan = makeEffect({ onlyElement: true });
                args.push(effectSpan);
            }
            if (message.paid_message_stars && options.chat.isAnyGroup) {
                const inlineStars = document.createElement('span');
                inlineStars.classList.add('inline-stars', 'bubble-meta-inline-stars');
                inlineStars.append(numberThousandSplitterForStars(+message.paid_message_stars * Math.max(groupedMessagesCount || 0, 1)), Icon('star', 'inline-stars-icon'));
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
        if (isMessage && message.schedule_repeat_period) {
            repeatSpan = makeScheduleRepeatPeriod(message.schedule_repeat_period);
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
        if (title)
            inner.title = title;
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
            clonedArgs[clonedArgs.indexOf(repeatSpan)] = makeScheduleRepeatPeriod(message.schedule_repeat_period);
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
    MessageRender.setReply = (_a) => __awaiter(this, [_a], void 0, function* ({ chat, bubble, bubbleContainer, message, logId, appendCallback, middleware, lazyLoadQueue, needUpdate, isStandaloneMedia, isOut, fromUpdate }) {
        var _b;
        const isReplacing = !bubbleContainer;
        if (isReplacing) {
            bubbleContainer = bubble.querySelector('.bubble-content');
        }
        const currentReplyDiv = isReplacing ? bubbleContainer.querySelector('.reply') : null;
        const replyTo = message.reply_to;
        if (!replyTo) {
            currentReplyDiv === null || currentReplyDiv === void 0 ? void 0 : currentReplyDiv.remove();
            bubble.classList.remove('is-reply');
            return;
        }
        const isStoryReply = replyTo._ === 'messageReplyStoryHeader';
        const replyToPeerId = isStoryReply ?
            getPeerId(replyTo.peer) :
            (replyTo.reply_to_peer_id ?
                getPeerId(replyTo.reply_to_peer_id) :
                message.peerId);
        const originalMessage = !isStoryReply && apiManagerProxy.getMessageByPeer(replyToPeerId, message.reply_to_mid);
        const originalStory = isStoryReply && (yield rootScope.managers.acknowledged.appStoriesManager.getStoryById(replyToPeerId, replyTo.story_id));
        let originalPeerTitle;
        let isReplyFromAnotherPeer = false;
        let titlePeerId, setColorPeerId, forUpdate;
        if (!fromUpdate) {
            if (isStoryReply) {
                needUpdate.push(forUpdate = { replyToPeerId, replyStoryId: replyTo.story_id, mid: message.mid, peerId: message.peerId, logId });
            }
            else {
                needUpdate.push(forUpdate = { replyToPeerId, replyMid: message.reply_to_mid, mid: message.mid, peerId: message.peerId, logId });
            }
            middleware.onClean(() => {
                indexOfAndSplice(needUpdate, forUpdate);
            });
        }
        if (isStoryReply) {
            if (!originalStory.cached) {
                rootScope.managers.appMessagesManager.fetchMessageReplyTo(message);
                // needUpdate.push(forUpdate = {replyToPeerId, replyStoryId: replyTo.story_id, mid: message.mid, peerId: message.peerId});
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
            if (replyTo.reply_from) {
                isReplyFromAnotherPeer = true;
                titlePeerId = getPeerId(((_b = replyTo.reply_from) === null || _b === void 0 ? void 0 : _b.from_id) || replyTo.reply_to_peer_id);
                originalPeerTitle = new PeerTitle({
                    peerId: titlePeerId || undefined,
                    dialog: false,
                    onlyFirstName: false,
                    plainText: false,
                    fromName: getFwdFromName(replyTo.reply_from)
                }).element;
            }
            else if (replyTo.reply_to_msg_deleted) {
                originalPeerTitle = i18n('DeletedMessage');
            }
            else {
                // needUpdate.push(forUpdate = {replyToPeerId, replyMid: message.reply_to_mid, mid: message.mid, peerId: message.peerId});
                rootScope.managers.appMessagesManager.fetchMessageReplyTo(message);
                originalPeerTitle = i18n('Loading');
            }
        }
        else {
            isReplyFromAnotherPeer = !!replyTo.reply_from;
            const originalMessageFwdFromId = originalMessage.fwdFromId;
            titlePeerId = message.fwdFromId && message.fwdFromId === originalMessageFwdFromId ?
                message.fwdFromId :
                originalMessageFwdFromId || originalMessage.fromId;
            setColorPeerId = message.fwdFromId && message.fwdFromId === originalMessageFwdFromId ?
                undefined :
                originalMessage.fromId;
            originalPeerTitle = new PeerTitle({
                peerId: titlePeerId,
                dialog: false,
                onlyFirstName: false,
                plainText: false,
                fromName: !titlePeerId ? getFwdFromName(originalMessage.fwd_from) : undefined
            }).element;
        }
        if (!isStoryReply && replyTo.reply_from) {
            const fragment = document.createDocumentFragment();
            let icon;
            if (replyTo.reply_from.channel_post) {
                fragment.append(icon = Icon('newchannel_filled', 'with-margin'), originalPeerTitle);
            }
            else if (replyTo.reply_to_peer_id) {
                const groupPeerTitle = new PeerTitle({
                    peerId: getPeerId(replyTo.reply_to_peer_id),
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
        const isStoryExpired = isStoryReply && originalStory.cached && !(yield originalStory.result);
        const { container, fillPromise } = wrapReply({
            title: originalPeerTitle,
            animationGroup: chat.animationGroup,
            message: originalMessage || (isReplyFromAnotherPeer ? {
                _: 'message',
                pFlags: {},
                id: 0,
                date: 0,
                message: '',
                peer_id: undefined,
                media: replyTo.reply_media
            } : undefined),
            isStoryExpired,
            storyItem: (originalStory === null || originalStory === void 0 ? void 0 : originalStory.cached) && (yield originalStory.result),
            setColorPeerId: setColorPeerId || titlePeerId,
            textColor: 'primary-text-color',
            isQuote: !isStoryReply ? replyTo.pFlags.quote : undefined,
            middleware,
            lazyLoadQueue,
            replyHeader: replyTo,
            useHighlightingColor: isStandaloneMedia,
            colorAsOut: isOut,
            canTranslate: originalMessage && !isReplyFromAnotherPeer ? !originalMessage.pFlags.out : undefined
        });
        yield fillPromise;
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
    });
})(MessageRender || (MessageRender = {}));
