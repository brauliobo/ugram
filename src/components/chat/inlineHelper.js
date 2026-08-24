var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import debounce from '@helpers/schedulers/debounce';
import LazyLoadQueue from '@components/lazyLoadQueue';
import Scrollable from '@components/scrollable';
import AutocompleteHelper from '@components/chat/autocompleteHelper';
import Button from '@components/button';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import assumeType from '@helpers/assumeType';
import GifsMasonry from '@components/gifsMasonry';
import SuperStickerRenderer from '@components/emoticonsDropdown/tabs/SuperStickerRenderer';
import mediaSizes from '@helpers/mediaSizes';
import readBlobAsDataURL from '@helpers/blob/readBlobAsDataURL';
import setInnerHTML from '@helpers/dom/setInnerHTML';
import renderMediaWithFadeIn from '@helpers/dom/renderMediaWithFadeIn';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import generateQId from '@appManagers/utils/inlineBots/generateQId';
import appDownloadManager from '@lib/appDownloadManager';
import wrapPhoto from '@components/wrappers/photo';
import { i18n } from '@lib/langPack';
import { POSTING_NOT_ALLOWED_MAP } from '@components/chat/input';
import liteMode from '@helpers/liteMode';
const ANIMATION_GROUP = 'INLINE-HELPER';
// const GRID_ITEMS = 5;
export default class InlineHelper extends AutocompleteHelper {
    constructor(appendTo, controller, chat, managers) {
        super({
            appendTo,
            controller,
            listType: 'xy',
            waitForKey: ['ArrowUp', 'ArrowDown'],
            onSelect: (target) => {
                if (!target)
                    return false; // can happen when there is only button
                if (this.chat.input.isEphemeralComposerMode())
                    return false;
                const { peerId, botId, queryId } = this.list.dataset;
                return this.chat.input.getReadyToSend(() => {
                    const queryAndResultIds = generateQId(queryId, target.dataset.resultId);
                    this.managers.appInlineBotsManager.sendInlineResult(peerId.toPeerId(), botId, queryAndResultIds, Object.assign(Object.assign({}, this.chat.getMessageSendingParams()), { clearDraft: true }));
                    this.chat.input.onMessageSent(true, true);
                });
            }
        });
        this.chat = chat;
        this.managers = managers;
        this._checkQuery = (peerId, username, query, canSendInline, allowGuestChat) => __awaiter(this, void 0, void 0, function* () {
            const middleware = this.controller.getMiddleware();
            const peer = yield this.managers.appUsersManager.resolveUsername(username);
            if (!middleware()) {
                throw 'PEER_CHANGED';
            }
            if (peer._ !== 'user' || !peer.pFlags.bot) {
                throw 'NOT_A_BOT';
            }
            // * a guest bot (bot_guestchat) is not an inline bot — a leading @guestbot is a plain, sendable
            // * guest-chat message, so hide the inline panel and let the composer send the text as-is
            if (allowGuestChat && peer.pFlags.bot_guestchat) {
                this.toggle(false);
                return { user: peer, renderPromise: Promise.resolve(), guestChat: true };
            }
            if (!canSendInline) {
                if (!middleware()) {
                    throw 'PEER_CHANGED';
                }
                if (this.init) {
                    this.init();
                    this.init = null;
                }
                this.container.classList.add('cant-send');
                this.toggle(false);
                throw 'NO_INLINES';
            }
            const botId = peer.id;
            const renderPromise = this.managers.appInlineBotsManager.getInlineResults(peerId, botId, query).then((botResults) => {
                if (!middleware()) {
                    throw 'PEER_CHANGED';
                }
                if (this.init) {
                    this.init();
                    this.init = null;
                }
                const list = this.list.cloneNode();
                list.dataset.peerId = '' + peerId;
                list.dataset.botId = '' + botId;
                list.dataset.queryId = '' + botResults.query_id;
                const gifsMasonry = new GifsMasonry(null, ANIMATION_GROUP, this.scrollable, false);
                this.lazyLoadQueue.clear();
                this.superStickerRenderer.clear();
                const loadPromises = [];
                const isGallery = !!botResults.pFlags.gallery;
                // botResults.results.length = 3;
                for (const item of botResults.results) {
                    const container = document.createElement('div');
                    container.classList.add('inline-helper-result');
                    container.dataset.resultId = item.id;
                    const preview = isGallery ? undefined : document.createElement('div');
                    if (preview) {
                        preview.classList.add('inline-helper-result-preview');
                        container.append(preview);
                    }
                    list.append(container);
                    if (!isGallery) {
                        preview.classList.add('empty');
                        setInnerHTML(preview, wrapEmojiText([...item.title.trim()][0]));
                        const title = document.createElement('div');
                        title.classList.add('inline-helper-result-title');
                        setInnerHTML(title, wrapEmojiText(item.title));
                        const description = document.createElement('div');
                        description.classList.add('inline-helper-result-description');
                        setInnerHTML(description, wrapRichText(item.description, {
                            noCommands: true,
                            noLinks: true
                        }));
                        container.append(title, description);
                        const separator = document.createElement('div');
                        separator.classList.add('inline-helper-separator');
                        list.append(separator);
                    }
                    else {
                        container.classList.add('grid-item');
                    }
                    if (item._ === 'botInlineResult') {
                        // (preview || container).style.backgroundColor = '#ff00ff';
                        if (item.thumb && item.thumb.mime_type.indexOf('image/') === 0) {
                            let mediaContainer;
                            if (preview) {
                                mediaContainer = document.createElement('div');
                                preview.append(mediaContainer);
                            }
                            else {
                                mediaContainer = container;
                            }
                            mediaContainer.classList.add('media-container');
                            isGallery && mediaContainer.classList.add('no-border-radius');
                            this.lazyLoadQueue.push({
                                div: container,
                                load: () => {
                                    return appDownloadManager.download({
                                        dcId: 4,
                                        location: {
                                            _: 'inputWebFileLocation',
                                            access_hash: item.thumb.access_hash,
                                            url: item.thumb.url
                                        },
                                        size: item.thumb.size,
                                        mimeType: item.thumb.mime_type
                                    }).then((blob) => {
                                        const image = new Image();
                                        image.classList.add('media-photo');
                                        readBlobAsDataURL(blob).then((dataURL) => {
                                            renderMediaWithFadeIn({
                                                container: mediaContainer,
                                                media: image,
                                                url: dataURL,
                                                needFadeIn: liteMode.isAvailable('animations')
                                            });
                                        });
                                    });
                                }
                            });
                        }
                    }
                    else {
                        const media = item.document || item.photo;
                        if (['sticker', 'gif'].includes(media === null || media === void 0 ? void 0 : media.type) && isGallery) {
                            assumeType(media);
                            if (media.type === 'gif') {
                                gifsMasonry.add(media, container);
                            }
                            else if (media.type === 'sticker') {
                                container.classList.add('super-sticker');
                                this.superStickerRenderer.renderSticker(media, container, loadPromises);
                                if (media.animated) {
                                    this.superStickerRenderer.observeAnimated(container);
                                }
                            }
                        }
                        else if (media) {
                            const size = isGallery ? 48 : undefined;
                            isGallery && container.classList.add('no-border-radius');
                            wrapPhoto({
                                photo: media,
                                container: isGallery ? container : preview,
                                boxWidth: size,
                                boxHeight: size,
                                middleware,
                                lazyLoadQueue: this.lazyLoadQueue,
                                loadPromises
                            });
                        }
                    }
                }
                return Promise.all(loadPromises).then(() => {
                    var _a;
                    if (!middleware()) {
                        gifsMasonry.clear();
                        return;
                    }
                    list.classList.toggle('is-gallery', isGallery);
                    list.classList.toggle('super-stickers', isGallery);
                    this.container.classList.toggle('is-gallery', isGallery);
                    /* if(isGallery) {
                      list.style.gridTemplateColumns = `repeat(${Math.min(botResults.results.length, 4)}, 1fr)`;
                    }
            
                    this.container.style.setProperty('width', isGallery ? `${Math.min(botResults.results.length, 4) * 25}%` : '', 'important'); */
                    const parent = this.list.parentElement;
                    parent.textContent = '';
                    const switchTo = botResults.switch_pm || botResults.switch_webview;
                    if (switchTo) {
                        const btnSwitchTo = Button('btn-primary btn-secondary btn-primary-transparent primary');
                        setInnerHTML(btnSwitchTo, wrapEmojiText(switchTo.text));
                        attachClickEvent(btnSwitchTo, (e) => __awaiter(this, void 0, void 0, function* () {
                            if (switchTo._ === 'inlineBotSwitchPM') {
                                yield this.chat.appImManager.setInnerPeer({ peerId });
                                this.managers.appInlineBotsManager.switchToPM(peerId, botId, switchTo.start_param);
                            }
                            else {
                                this.chat.openWebApp({
                                    botId,
                                    url: switchTo.url,
                                    isSimpleWebView: true,
                                    buttonText: switchTo.text,
                                    fromSwitchWebView: true
                                });
                            }
                        }));
                        parent.append(btnSwitchTo);
                    }
                    parent.append(this.list = list);
                    this.container.classList.remove('cant-send');
                    (_a = this.gifsMasonry) === null || _a === void 0 ? void 0 : _a.detach();
                    this.gifsMasonry = gifsMasonry;
                    gifsMasonry.attach();
                    if (!this.onChangeScreen) {
                        this.onChangeScreen = () => {
                            if (this.list.classList.contains('is-gallery')) {
                                const width = (this.list.childElementCount * mediaSizes.active.popupSticker.width) + (this.list.childElementCount - 1 * 1);
                                this.list.style.width = width + 'px';
                            }
                            else {
                                this.list.style.width = '';
                            }
                        };
                        mediaSizes.addEventListener('changeScreen', this.onChangeScreen);
                    }
                    this.onChangeScreen();
                    this.toggle(!botResults.results.length && !switchTo);
                    this.scrollable.scrollPosition = 0;
                });
            });
            return { user: peer, renderPromise, guestChat: false };
        });
        this.container.classList.add('inline-helper');
        this.addEventListener('visible', () => {
            setTimeout(() => {
                this.scrollable.scrollPosition = 0;
            }, 0);
        });
        this.checkQuery = debounce(this._checkQuery, 200, true, true);
        this.addEventListener('hidden', () => {
            if (this.onChangeScreen) {
                mediaSizes.removeEventListener('changeScreen', this.onChangeScreen);
                this.onChangeScreen = undefined;
            }
        });
    }
    init() {
        this.list = document.createElement('div');
        this.list.classList.add('inline-helper-results');
        this.container.append(this.list);
        this.scrollable = new Scrollable(this.container);
        this.lazyLoadQueue = new LazyLoadQueue();
        this.superStickerRenderer = new SuperStickerRenderer({
            regularLazyLoadQueue: this.lazyLoadQueue,
            group: ANIMATION_GROUP,
            managers: this.managers
        });
        const span = i18n(POSTING_NOT_ALLOWED_MAP['send_inline']);
        span.classList.add('inline-helper-cant-send');
        this.container.append(span);
    }
}
