var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import choosePhotoSize from '@appManagers/utils/photos/choosePhotoSize';
import DivAndCaption from '@components/divAndCaption';
import wrapMessageForReply from '@components/wrappers/messageForReply';
import wrapPhoto from '@components/wrappers/photo';
import wrapSticker from '@components/wrappers/sticker';
import wrapVideo from '@components/wrappers/video';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import { i18n } from '@lib/langPack';
import Icon from '@components/icon';
import replaceContent from '@helpers/dom/replaceContent';
import limitSymbols from '@helpers/string/limitSymbols';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import wrapMediaSpoiler from '@components/wrappers/mediaSpoiler';
import { isMessageSensitive } from '@appManagers/utils/messages/isMessageRestricted';
import compareUint8Arrays from '@helpers/bytes/compareUint8Arrays';
const MEDIA_SIZE = 32;
/**
 * Render a small thumbnail of the media attached to a message (or story item)
 * into `mediaEl`. Handles photos, videos (via thumbs), stickers, gifs, and
 * round videos. Returns `{setMedia, isRound}` describing whether anything was
 * inserted and whether it should be drawn as a circle.
 *
 * Extracted from `wrapReplyDivAndCaption` so the same render can be reused
 * outside of reply-style previews (e.g. day cells in the date-picker calendar).
 */
export function wrapReplyMedia(_a) {
    return __awaiter(this, arguments, void 0, function* ({ message, storyItem, replyHeader, mediaEl, size = MEDIA_SIZE, isSensitive, middleware, lazyLoadQueue, loadPromises, animationGroup }) {
        var _b, _c;
        loadPromises !== null && loadPromises !== void 0 ? loadPromises : (loadPromises = []);
        let messageMedia = (storyItem === null || storyItem === void 0 ? void 0 : storyItem.media) ||
            (message === null || message === void 0 ? void 0 : message.media) ||
            ((replyHeader === null || replyHeader === void 0 ? void 0 : replyHeader._) === 'messageReplyHeader' && replyHeader.reply_media);
        if ((messageMedia === null || messageMedia === void 0 ? void 0 : messageMedia._) === 'messageMediaStory') {
            storyItem = messageMedia.story;
            messageMedia = storyItem === null || storyItem === void 0 ? void 0 : storyItem.media;
        }
        let setMedia = false, isRound = false;
        if (!messageMedia || !mediaEl || messageMedia.ttl_seconds) {
            return { setMedia, isRound };
        }
        messageMedia = messageMedia.webpage || messageMedia;
        const photo = messageMedia.photo;
        const document = messageMedia.document;
        const spoiler = (_b = messageMedia === null || messageMedia === void 0 ? void 0 : messageMedia.pFlags) === null || _b === void 0 ? void 0 : _b.spoiler;
        if (!photo && !(document && ((_c = document.thumbs) === null || _c === void 0 ? void 0 : _c.length))) {
            return { setMedia, isRound };
        }
        if ((document === null || document === void 0 ? void 0 : document.type) === 'sticker') {
            yield wrapSticker({
                doc: document,
                div: mediaEl,
                lazyLoadQueue: lazyLoadQueue || undefined,
                group: animationGroup,
                width: size,
                height: size,
                middleware,
                loadPromises
            });
            setMedia = true;
        }
        else if ((document === null || document === void 0 ? void 0 : document.type) === 'gif' && document.video_thumbs) {
            setMedia = true;
            yield wrapVideo({
                doc: document,
                container: mediaEl,
                boxWidth: size,
                boxHeight: size,
                lazyLoadQueue: lazyLoadQueue || undefined,
                noPlayButton: true,
                noInfo: true,
                middleware,
                loadPromises,
                withoutPreloader: true,
                videoSize: document.video_thumbs[0],
                group: animationGroup
            });
        }
        else {
            const m = photo || document;
            isRound = (document === null || document === void 0 ? void 0 : document.type) === 'round';
            try {
                yield wrapPhoto({
                    photo: m,
                    container: mediaEl,
                    boxWidth: size,
                    boxHeight: size,
                    size: choosePhotoSize(m, size, size),
                    middleware,
                    lazyLoadQueue,
                    noBlur: true,
                    withoutPreloader: true,
                    loadPromises
                });
                if (spoiler || isSensitive) {
                    const spoilerEl = yield wrapMediaSpoiler({
                        media: m,
                        width: size,
                        height: size,
                        multiply: 0.1,
                        middleware,
                        animationGroup
                    });
                    mediaEl.append(spoilerEl);
                }
                setMedia = true;
            }
            catch (err) {
            }
        }
        return { setMedia, isRound };
    });
}
export function wrapReplyDivAndCaption(options) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        options.loadPromises || (options.loadPromises = []);
        const { titleEl, subtitleEl, mediaEl, message, loadPromises, animationGroup, middleware, lazyLoadQueue, replyHeader } = options;
        let { storyItem, quote } = options;
        let quoteIcon;
        let wrappedTitle = options.title;
        if (wrappedTitle !== undefined) {
            if (typeof (wrappedTitle) === 'string') {
                wrappedTitle = limitSymbols(wrappedTitle, 140);
                wrappedTitle = wrapEmojiText(wrappedTitle);
            }
            replaceContent(titleEl, wrappedTitle);
        }
        else if (options.isStoryExpired) {
            const icon = Icon('bomb', 'expired-story-icon');
            titleEl.append(icon, i18n('ExpiredStory'));
        }
        const isMessageReply = (replyHeader === null || replyHeader === void 0 ? void 0 : replyHeader._) === 'messageReplyHeader';
        if (isMessageReply && replyHeader.quote_text) {
            quote !== null && quote !== void 0 ? quote : (quote = {
                text: replyHeader.quote_text,
                entities: replyHeader.quote_entities
            });
        }
        if (isMessageReply && replyHeader.poll_option && (message === null || message === void 0 ? void 0 : message._) === 'message' && ((_a = message.media) === null || _a === void 0 ? void 0 : _a._) === 'messageMediaPoll') {
            const pollOption = message.media.poll.answers.find(answer => answer._ === 'pollAnswer' && compareUint8Arrays(replyHeader.poll_option, answer.option));
            if (pollOption) {
                quoteIcon = Icon('checkround_filled', 'inline-icon', 'inline-icon-left');
                quote !== null && quote !== void 0 ? quote : (quote = {
                    text: pollOption.text.text,
                    entities: pollOption.text.entities
                });
            }
        }
        const mediaChildren = mediaEl ? Array.from(mediaEl.children).slice() : [];
        const { setMedia, isRound } = yield wrapReplyMedia({
            message,
            storyItem,
            replyHeader,
            mediaEl,
            isSensitive: options.isSensitive,
            middleware,
            lazyLoadQueue,
            loadPromises,
            animationGroup
        });
        if (options.subtitle !== undefined) {
            let wrappedSubtitle = options.subtitle;
            if (typeof (wrappedSubtitle) === 'string') {
                wrappedSubtitle = limitSymbols(wrappedSubtitle, 140);
                wrappedSubtitle = wrapEmojiText(wrappedSubtitle);
            }
            replaceContent(subtitleEl, wrappedSubtitle || '');
        }
        else if (storyItem && options.storyItem) {
            subtitleEl.replaceChildren(i18n('Story'));
        }
        else if (options.isStoryExpired) {
            const icon = Icon('bomb', 'expired-story-icon');
            subtitleEl.replaceChildren(icon, i18n('ExpiredStory'));
        }
        else if (quote) {
            const fragment = wrapRichText(limitSymbols(quote.text, 200), Object.assign(Object.assign({}, options), { noLinebreaks: true, entities: quote.entities, noLinks: true }));
            subtitleEl.replaceChildren(...[quoteIcon, fragment].filter(Boolean));
        }
        else if (message) {
            const fragment = yield wrapMessageForReply(options);
            subtitleEl.replaceChildren(fragment);
        }
        // if(options.isStoryExpired) {
        //   setMedia = true;
        // }
        Promise.all(loadPromises).then(() => {
            if (middleware && !middleware())
                return;
            mediaChildren.forEach((child) => child.remove());
            if (mediaEl) {
                mediaEl.classList.toggle('is-round', isRound);
            }
        });
        return setMedia;
    });
}
export default class ReplyContainer extends DivAndCaption {
    constructor(className) {
        super(className, (options) => __awaiter(this, void 0, void 0, function* () {
            if (!this.mediaEl) {
                this.mediaEl = document.createElement('div');
                this.mediaEl.classList.add(this.className + '-media');
            }
            const isMediaSet = yield wrapReplyDivAndCaption(Object.assign(Object.assign({}, options), { isSensitive: options.isChatSensitive || (options.message && isMessageSensitive(options.message)), titleEl: this.title, subtitleEl: this.subtitle, mediaEl: this.mediaEl }));
            if (options.isStoryExpired) {
                // this.mediaEl.classList.add('is-expired-story', 'tgico-clock');
                this.container.classList.add('is-expired-story');
            }
            this.container.classList.toggle('is-media', isMediaSet);
            if (isMediaSet) {
                this.content.prepend(this.mediaEl);
            }
            else {
                this.mediaEl.remove();
            }
        }));
        this.className = className;
    }
}
