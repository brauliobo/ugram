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
import appDownloadManager from '@lib/appDownloadManager';
import wrapPhoto from '@components/wrappers/photo';
import { i18n } from '@lib/langPack';
import { POSTING_NOT_ALLOWED_MAP } from '@components/chat/input';
import liteMode from '@helpers/liteMode';
import backend from '@backend';
import {ChatRight, InlineResultKind, WebFileKind} from '@backend/model';
const ANIMATION_GROUP = 'INLINE-HELPER';
// const GRID_ITEMS = 5;
export default class InlineHelper extends AutocompleteHelper {
    constructor(appendTo, controller, chat) {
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
                    const queryAndResultIds = backend.model.keyboard.inlineQueryId(queryId, target.dataset.resultId);
                    backend.bots.sendInlineResult({peerId: peerId.toPeerId(), botId, queryAndResultIds, options: Object.assign(Object.assign({}, this.chat.getMessageSendingParams()), { clearDraft: true })});
                    this.chat.input.onMessageSent(true, true);
                });
            }
        });
        this.chat = chat;
        this._checkQuery = async(peerId, username, query, canSendInline, allowGuestChat) => {
            const controllerMiddleware = this.controller.getMiddleware();
            const middleware = this.getMiddleware();
            const isCurrent = () => controllerMiddleware() && middleware();
            const peer = await backend.usernames.resolve({username});
            if(!isCurrent()) {
                throw 'PEER_CHANGED';
            }
            if(!backend.model.peer.isUser(peer) || !backend.model.peer.isBot(peer)) {
                throw 'NOT_A_BOT';
            }
            // * a guest bot (bot_guestchat) is not an inline bot — a leading @guestbot is a plain, sendable
            // * guest-chat message, so hide the inline panel and let the composer send the text as-is
            if(allowGuestChat && backend.model.peer.isBotGuestChat(peer)) {
                this.toggle(false);
                return {user: peer, renderPromise: Promise.resolve(), guestChat: true};
            }
            if(!canSendInline) {
                if(!isCurrent()) {
                    throw 'PEER_CHANGED';
                }
                if(this.init) {
                    this.init();
                    this.init = null;
                }
                this.container.classList.add('cant-send');
                this.toggle(false);
                throw 'NO_INLINES';
            }
            const botId = peer.id;
            const renderPromise = backend.bots.getInlineResults({peerId, botId, query}).then((botResults) => {
                if(!isCurrent()) {
                    throw 'PEER_CHANGED';
                }
                if(this.init) {
                    this.init();
                    this.init = null;
                }
                const resultsDetails = backend.model.keyboard.inlineResultsDetails(botResults);
                const list = this.list.cloneNode();
                list.dataset.peerId = '' + peerId;
                list.dataset.botId = '' + botId;
                list.dataset.queryId = '' + resultsDetails.queryId;
                const lazyLoadQueue = new LazyLoadQueue();
                const superStickerRenderer = new SuperStickerRenderer({
                    regularLazyLoadQueue: lazyLoadQueue,
                    group: ANIMATION_GROUP
                });
                const gifsMasonry = new GifsMasonry(null, ANIMATION_GROUP, this.scrollable, false);
                middleware.onClean(() => {
                    lazyLoadQueue.clear();
                    superStickerRenderer.destroy();
                    if(this.gifsMasonry === gifsMasonry) {
                        gifsMasonry.detach();
                        this.gifsMasonry = undefined;
                    }
                    gifsMasonry.clear();
                });
                const loadPromises = [];
                const isGallery = backend.model.keyboard.isInlineGallery(botResults);
                // botResults.results.length = 3;
                for(const item of botResults.results) {
                    const container = document.createElement('div');
                    container.classList.add('inline-helper-result');
                    container.dataset.resultId = item.id;
                    const preview = isGallery ? undefined : document.createElement('div');
                    if(preview) {
                        preview.classList.add('inline-helper-result-preview');
                        container.append(preview);
                    }
                    list.append(container);
                    if(!isGallery) {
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
                    if(backend.model.keyboard.inlineResultKind(item) === InlineResultKind.ARTICLE) {
                        // (preview || container).style.backgroundColor = '#ff00ff';
                        if(item.thumb && backend.model.media.mimeType(item.thumb).indexOf('image/') === 0) {
                            let mediaContainer;
                            if(preview) {
                                mediaContainer = document.createElement('div');
                                preview.append(mediaContainer);
                            }
                            else {
                                mediaContainer = container;
                            }
                            mediaContainer.classList.add('media-container');
                            isGallery && mediaContainer.classList.add('no-border-radius');
                            lazyLoadQueue.push({
                                div: container,
                                load: () => {
                                    if(!middleware()) {
                                        return Promise.resolve();
                                    }
                                    return appDownloadManager.download({
                                        dcId: 4,
                                        location: backend.model.input.webFileLocation({
                                            kind: WebFileKind.URL,
                                            webDocument: item.thumb
                                        }),
                                        size: item.thumb.size,
                                        mimeType: backend.model.media.mimeType(item.thumb)
                                    }).then((blob) => {
                                        if(!middleware()) {
                                            return;
                                        }
                                        const image = new Image();
                                        image.classList.add('media-photo');
                                        return readBlobAsDataURL(blob).then((dataURL) => {
                                            if(!middleware()) {
                                                return;
                                            }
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
                        if(['sticker', 'gif'].includes(media === null || media === void 0 ? void 0 : media.type) && isGallery) {
                            assumeType(media);
                            if(media.type === 'gif') {
                                gifsMasonry.add(media, container);
                            }
                            else if(media.type === 'sticker') {
                                container.classList.add('super-sticker');
                                superStickerRenderer.renderSticker(media, container, loadPromises);
                                if(media.animated) {
                                    superStickerRenderer.observeAnimated(container);
                                }
                            }
                        }
                        else if(media) {
                            const size = isGallery ? 48 : undefined;
                            isGallery && container.classList.add('no-border-radius');
                            wrapPhoto({
                                photo: media,
                                container: isGallery ? container : preview,
                                boxWidth: size,
                                boxHeight: size,
                                middleware,
                                lazyLoadQueue,
                                loadPromises
                            });
                        }
                    }
                }
                return Promise.all(loadPromises).then(() => {
                    if(!isCurrent()) {
                        gifsMasonry.clear();
                        return;
                    }
                    list.classList.toggle('is-gallery', isGallery);
                    list.classList.toggle('super-stickers', isGallery);
                    this.container.classList.toggle('is-gallery', isGallery);
                    const parent = this.list.parentElement;
                    const nextChildren = [];
                    const switchTo = resultsDetails.switchPm || resultsDetails.switchWebview;
                    if(switchTo) {
                        const btnSwitchTo = Button('btn-primary btn-secondary btn-primary-transparent primary');
                        setInnerHTML(btnSwitchTo, wrapEmojiText(switchTo.text));
                        attachClickEvent(btnSwitchTo, async(e) => {
                            if(backend.model.keyboard.isInlineSwitchPm(switchTo)) {
                                await this.chat.appImManager.setInnerPeer({peerId});
                                backend.bots.switchToPM({fromPeerId: peerId, botId, startParam: backend.model.keyboard.inlineSwitchDetails(switchTo).startParam});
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
                        });
                        nextChildren.push(btnSwitchTo);
                    }
                    nextChildren.push(list);
                    this.list = list;
                    parent.replaceChildren(...nextChildren);
                    this.container.classList.remove('cant-send');
                    this.gifsMasonry?.detach();
                    this.gifsMasonry = gifsMasonry;
                    gifsMasonry.attach();
                    this.commitMiddleware();
                    if(!this.onChangeScreen) {
                        this.onChangeScreen = () => {
                            if(this.list.classList.contains('is-gallery')) {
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
            return {user: peer, renderPromise, guestChat: false};
        };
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
        const span = i18n(POSTING_NOT_ALLOWED_MAP[ChatRight.SEND_INLINE]);
        span.classList.add('inline-helper-cant-send');
        this.container.append(span);
    }
}
