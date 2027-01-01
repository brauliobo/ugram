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
import compareUint8Arrays from '@helpers/bytes/compareUint8Arrays';
import backend from '@backend';
import {MediaKind, ReplyHeaderKind} from '@backend/model';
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
    const replyInfo = backend.model.message.replyInfo(replyHeader);
    let messageMedia = (storyItem === null || storyItem === void 0 ? void 0 : storyItem.media) ||
        (message === null || message === void 0 ? void 0 : message.media) ||
        (backend.model.message.replyHeaderKind(replyHeader) === ReplyHeaderKind.MESSAGE ? replyInfo.media : undefined);
    if (backend.model.media.kind(messageMedia) === MediaKind.STORY) {
        storyItem = messageMedia.story;
        messageMedia = storyItem === null || storyItem === void 0 ? void 0 : storyItem.media;
    }
    let setMedia = false, isRound = false;
    if (!messageMedia || !mediaEl || backend.model.media.selfDestructSeconds(messageMedia)) {
        return { setMedia, isRound };
    }
    messageMedia = messageMedia.webpage || messageMedia;
    const photo = messageMedia.photo;
    const document = messageMedia.document;
    const spoiler = backend.model.media.isSpoiler(messageMedia);
    if (!photo && !(document && ((_c = document.thumbs) === null || _c === void 0 ? void 0 : _c.length))) {
        return { setMedia, isRound };
    }
    const videoThumbs = (document === null || document === void 0 ? void 0 : document.type) === 'gif' ? backend.model.media.videoThumbs(document) : undefined;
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
    else if (videoThumbs && videoThumbs.length) {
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
            videoSize: videoThumbs[0],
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
                size: backend.model.media.choosePhotoSize(m, size, size),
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
    const isMessageReply = backend.model.message.replyHeaderKind(replyHeader) === ReplyHeaderKind.MESSAGE;
    const replyInfo = isMessageReply ? backend.model.message.replyInfo(replyHeader) : undefined;
    if (replyInfo && replyInfo.quoteText) {
        quote !== null && quote !== void 0 ? quote : (quote = {
            text: replyInfo.quoteText,
            entities: replyInfo.quoteEntities
        });
    }
    if (replyInfo && replyInfo.pollOption && backend.model.message.isRegular(message) && backend.model.media.kind(message.media) === MediaKind.POLL) {
        const pollOption = message.media.poll.answers.find(answer => backend.model.poll.isPollAnswer(answer) && compareUint8Arrays(replyInfo.pollOption, answer.option));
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
                isSensitive: options.isChatSensitive || (options.message && backend.model.message.isSensitive(options.message)),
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
