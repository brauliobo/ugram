import choosePhotoSize from '@appManagers/utils/photos/choosePhotoSize';
import { mountVueRegion, VueRegionMode } from '@/vue';
import ReplyPreview from '@/vue/chat/ReplyPreview.vue';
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
export async function wrapReplyMedia({ message, storyItem, replyHeader, mediaEl, size = MEDIA_SIZE, isSensitive, middleware, lazyLoadQueue, loadPromises, animationGroup }) {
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
        await wrapSticker({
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
        await wrapVideo({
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
            await wrapPhoto({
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
                const spoilerEl = await wrapMediaSpoiler({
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
}
export async function wrapReplyDivAndCaption(options) {
    var _a;
    options.loadPromises || (options.loadPromises = []);
    const { titleEl, subtitleEl, mediaEl, message, loadPromises, animationGroup, middleware, lazyLoadQueue, replyHeader } = options;
    let { storyItem, quote } = options;
    let quoteIcon;
    let wrappedTitle = options.title;
    if(wrappedTitle !== undefined && typeof wrappedTitle === 'string') {
        wrappedTitle = limitSymbols(wrappedTitle, 140);
        wrappedTitle = wrapEmojiText(wrappedTitle);
    }
    const applyTitle = () => {
        if(!titleEl) {
            return;
        }
        if(wrappedTitle !== undefined) {
            replaceContent(titleEl, wrappedTitle);
        } else if(options.isStoryExpired) {
            const icon = Icon('bomb', 'expired-story-icon');
            titleEl.replaceChildren(icon, i18n('ExpiredStory'));
        }
    };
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
    const {setMedia, isRound} = await wrapReplyMedia({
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
    if(middleware && !middleware()) {
        return false;
    }
    if(options.subtitle !== undefined) {
        let wrappedSubtitle = options.subtitle;
        if(typeof wrappedSubtitle === 'string') {
            wrappedSubtitle = limitSymbols(wrappedSubtitle, 140);
            wrappedSubtitle = wrapEmojiText(wrappedSubtitle);
        }
        applyTitle();
        replaceContent(subtitleEl, wrappedSubtitle || '');
    }
    else if(storyItem && options.storyItem) {
        applyTitle();
        subtitleEl.replaceChildren(i18n('Story'));
    }
    else if(options.isStoryExpired) {
        const icon = Icon('bomb', 'expired-story-icon');
        applyTitle();
        subtitleEl.replaceChildren(icon, i18n('ExpiredStory'));
    }
    else if(quote) {
        const fragment = wrapRichText(limitSymbols(quote.text, 200), Object.assign(Object.assign({}, options), {noLinebreaks: true, entities: quote.entities, noLinks: true}));
        applyTitle();
        subtitleEl.replaceChildren(...[quoteIcon, fragment].filter(Boolean));
    }
    else if(message) {
        const fragment = await wrapMessageForReply(options);
        if(middleware && !middleware()) {
            return false;
        }
        applyTitle();
        subtitleEl.replaceChildren(fragment);
    }
    else {
        applyTitle();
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
}
export default class ReplyContainer {
    constructor(className) {
        this.className = className;
        this.host = document.createElement('div');
        this.region = mountVueRegion({
            component: ReplyPreview,
            mode: VueRegionMode.PURE_VAPOR,
            target: this.host,
            props: { className }
        });
        const elements = this.region.instance.getElements();
        this.container = elements.container;
        this.border = elements.border;
        this.content = elements.content;
        this.mediaEl = elements.mediaEl;
        this.title = elements.title;
        this.subtitle = elements.subtitle;
        this.mediaEl.remove();
        this.fill = async(options) => {
            const middleware = options.middleware;
            const isMediaSet = await wrapReplyDivAndCaption(Object.assign(Object.assign({}, options), {
                isSensitive: options.isChatSensitive || (options.message && isMessageSensitive(options.message)),
                titleEl: this.title,
                subtitleEl: this.subtitle,
                mediaEl: this.mediaEl
            }));
            if(middleware && !middleware()) {
                return false;
            }
            if(!this.region) {
                return false;
            }
            if(options.isStoryExpired) {
                this.region.instance.setStoryExpired(true);
            }
            this.region.instance.setMediaVisible(isMediaSet);
            return isMediaSet;
        };
    }
    destroy() {
        if (!this.region) {
            return;
        }
        if (this.border && this.border.parentNode === null) {
            this.container.prepend(this.border);
        }
        if (this.mediaEl && this.mediaEl.parentNode === null) {
            this.content.prepend(this.mediaEl);
        }
        if (this.subtitle && this.subtitle.parentNode === null) {
            this.content.append(this.subtitle);
        }
        if (this.container && this.container.parentNode !== this.host) {
            this.host.append(this.container);
        }
        this.region.unmount();
        this.host.remove();
        this.region = undefined;
    }
}
