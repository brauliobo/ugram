import showStickersPopup from '@components/popups/stickers';
import {toastNew} from '@components/toast';
import {canDeleteMessage, canForwardMessage} from '@/ui/messages/permissions';
import MEDIA_MIME_TYPES_SUPPORTED from '@environment/mediaMimeTypesSupport';
import cancelEvent from '@helpers/dom/cancelEvent';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import findUpClassName from '@helpers/dom/findUpClassName';
import findUpTag from '@helpers/dom/findUpTag';
import setInnerHTML from '@helpers/dom/setInnerHTML';
import mediaSizes from '@helpers/mediaSizes';
import SearchListLoader from '@helpers/searchListLoader';
import confirmationPopup from '@components/confirmationPopup';
import appDownloadManager from '@lib/appDownloadManager';
import appImManager from '@lib/appImManager';
import AppMediaViewerBase, { MEDIA_VIEWER_CLASSNAME } from '@components/mediaViewer/base';
import PopupDeleteMessages from '@components/popups/deleteMessages';
import showForwardPopup from '@components/popups/forward';
import Scrollable from '@components/scrollable';
import appSidebarRight from '@components/sidebarRight';
import AppSharedMediaTab from '@components/sidebarRight/tabs/sharedMediaTab';
import PopupElement from '@components/popups';
import { ChatType } from '@components/chat/chatType';
import TranslatableMessage from '@components/translatableMessage';
import I18n, { i18n } from '@lib/langPack';
import wrapEmojiText from '@richTextProcessor/wrapEmojiText';
import wrapWebPageDescription from '@components/wrappers/webPageDescription';
import Button from '@components/button';
import onQuoteClick from '@helpers/dom/onQuoteClick';
import {ChatRight} from '@backend/model';
import { canCopyMediaToClipboard } from '@helpers/copyMediaToClipboard';
import { setButtonLoader } from '@components/putPreloader';
import copyMessageMediaWithFeedback from '@components/copyMessageMediaWithFeedback';
import { canEditMessageMediaWithEditor, getEditMediaLangKey } from '@components/chat/editMessageMedia';
import AlbumThumbs, { ALBUM_THUMBS_CLASSNAME, getAlbumThumbsHeight } from '@components/mediaViewer/albumThumbs';
import { createObservableSnapshot } from '@helpers/observableSnapshot';
import host from '@/host';
import {
  canAndroidSystemShare,
  isAndroidNativeFilesSupported,
  openMediaWithAndroidSystem,
  shareMediaWithAndroidSystem
} from '@/ugram/androidShare';
import backend from '@backend';
import {MessageActionKind, SearchFilterKind} from '@backend/model';
import {MAX_FILE_SAVE_SIZE} from '@backend/constants';

const isItemIndex = (index) => typeof(index) === 'number' && index >= 0;
export const onMediaCaptionClick = (caption, e) => {
    const a = findUpTag(e.target, 'A');
    const spoiler = findUpClassName(e.target, 'spoiler');
    const quoteDiv = findUpClassName(e.target, 'quote-like-collapsable');
    const isSpoilerVisible = caption.classList.contains('is-spoiler-visible');
    if (quoteDiv && !a && (!spoiler || isSpoilerVisible)) {
        if (onQuoteClick(e, quoteDiv)) {
            return;
        }
    }
    if (!a || a.classList.contains('timestamp')) {
        return;
    }
    if (a instanceof HTMLAnchorElement && (!spoiler || isSpoilerVisible)) { // close viewer if it's t.me/ redirect
        const onclick = a.getAttribute('onclick');
        if (!onclick || onclick.includes('showMaskedAlert')) {
            return;
        }
        cancelEvent(e);
        return () => {
            a.click();
        };
    }
};
export default class AppMediaViewer extends AppMediaViewerBase {
    get searchContext() {
        return this.listLoader.searchContext;
    }
    constructor(local, sponsored) {
        super(new SearchListLoader({
            processItem: (item) => {
                const isForDocument = backend.model.message.searchFilterKind(this.searchContext.inputFilter) === SearchFilterKind.DOCUMENT;
                const { mid, peerId } = item;
                const media = backend.model.message.media(item, true);
                if (!media)
                    return;
                if (isForDocument && !AppMediaViewer.isMediaCompatibleForDocumentViewer(media)) {
                    return;
                }
                return { element: null, mid, peerId };
            }
        }), ['edit', 'delete', 'forward', 'copy'], sponsored ? 60 : 0);
        this.local = local;
        this.deleteAsChatPhoto = false;
        this.btnMenuEditText = new I18n.IntlElement({key: 'EditThisPhoto'});
        const albumThumbItemsSnapshot = createObservableSnapshot([]);
        const albumThumbItemsGetter = () => albumThumbItemsSnapshot.getSnapshot();
        albumThumbItemsGetter.subscribe = albumThumbItemsSnapshot.subscribe;
        this.albumThumbItems = [albumThumbItemsGetter, albumThumbItemsSnapshot.setSnapshot];
        const albumThumbIndexSnapshot = createObservableSnapshot(0);
        const albumThumbIndexGetter = () => albumThumbIndexSnapshot.getSnapshot();
        albumThumbIndexGetter.subscribe = albumThumbIndexSnapshot.subscribe;
        this.albumThumbIndex = [albumThumbIndexGetter, albumThumbIndexSnapshot.setSnapshot];
        this.albumThumbCache = new Map();
        this.onPrevClick = async(target) => {
            const msg = target.message || (this.local ? target.message : await this.getMessageByPeer(target.peerId, target.mid));
            if(!msg) return;
            this.openMedia({
                message: msg,
                index: target.index,
                target: target.element,
                fromRight: -1
            });
        };
        this.onNextClick = async(target) => {
            const msg = target.message || (this.local ? target.message : await this.getMessageByPeer(target.peerId, target.mid));
            if(!msg) return;
            this.openMedia({
                message: msg,
                index: target.index,
                target: target.element,
                fromRight: 1
            });
        };
        this.onDeleteClick = async() => {
            const target = this.target;
            if (this.deleteAsChatPhoto) {
                try {
                    await confirmationPopup({
                        titleLangKey: 'Delete',
                        descriptionLangKey: 'AreYouSureDeletePhoto',
                        button: {
                            langKey: 'Delete',
                            isDanger: true
                        }
                    });
                }
                catch (_a) {
                    return;
                }
                await backend.chats.editPhoto(target.peerId);
                this.target = { element: this.content.media };
                this.close();
                return;
            }
            PopupElement.createPopup(PopupDeleteMessages, target.peerId, [target.mid], ChatType.Chat, () => {
                this.target = { element: this.content.media };
                this.close();
            });
        };
        this.onEditClick = async() => {
            const {peerId, mid} = this.target;
            const chat = appImManager.chat;
            if(chat?.peerId !== peerId) {
                return;
            }
            try {
                await this.close();
            } catch{
                return;
            }
            chat.input.initMessageMediaEditing(mid);
        };
        this.onAlbumThumbSelect = (index) => {
            if(this.setMoverPromise) {
                return;
            }
            const key = this.albumThumbItems[0]()[index]?.key;
            const {previous, next} = this.listLoader;
            const previousIndex = previous.findIndex((target) => this.getTargetKey(target) === key);
            if(previousIndex !== -1) {
                this.listLoader.go(previousIndex - previous.length);
                return;
            }
            const nextIndex = next.findIndex((target) => this.getTargetKey(target) === key);
            if(nextIndex !== -1) {
                this.listLoader.go(nextIndex + 1);
            }
        };
        this.onForwardClick = () => {
            const target = this.target;
            if (target.mid) {
                // appSidebarRight.forwardTab.open([target.mid]);
                showForwardPopup({
                    [target.peerId]: [target.mid]
                }, () => {
                    return this.close();
                });
            }
        };
        this.onAuthorClick = async(e) => {
            let { mid, peerId, message } = this.target;
            if (mid && mid !== Number.MAX_SAFE_INTEGER) {
                const threadId = this.searchContext.threadId;
                message || (message = await this.getMessageByPeer(peerId, mid));
                this.close(e)
                    // .then(() => mediaSizes.isMobile ? appSidebarRight.sharedMediaTab.closeBtn.click() : Promise.resolve())
                    .then(async() => {
                    if (mediaSizes.isMobile) {
                        const tab = appSidebarRight.getTab(AppSharedMediaTab);
                        if (tab) {
                            tab.close();
                        }
                    }
                    appImManager.setInnerPeer({
                        peerId: message.peerId,
                        lastMsgId: mid,
                        threadId
                    });
                });
            }
        };
        this.onDownloadClick = async(_, docId) => {
            if (docId) {
                const doc = await backend.files.getDocument(docId);
                appDownloadManager.downloadToDisc({ media: doc, queueId: appImManager.chat.bubbles.lazyLoadQueue.queueId });
                return;
            }
            const { message, index } = this.target;
            const media = backend.model.message.media(message, true, index);
            if (!media)
                return;
            appDownloadManager.downloadToDisc({ media, queueId: appImManager.chat.bubbles.lazyLoadQueue.queueId });
        };
        this.onCopyMediaClick = () => {
            const { message, index } = this.target;
            copyMessageMediaWithFeedback({
                message,
                index,
                button: this.btnMenuCopy,
                cleanup: setButtonLoader(this.buttons.copy)
            });
        };
        this.buttons.copy.classList.add('media-viewer-copy-button');
        this.buttons.copy.setAttribute('aria-label', i18n('MediaViewer.Context.Copy').textContent);
        this.listLoader.onEmptied = () => {
            this.close();
        };
        /* const stub = document.createElement('div');
        stub.classList.add(MEDIA_VIEWER_CLASSNAME + '-stub');
        this.content.main.prepend(stub); */
        this.content.caption = document.createElement('div');
        this.content.caption.classList.add(MEDIA_VIEWER_CLASSNAME + '-caption', 'spoilers-container' /* , 'media-viewer-stub' */);
        let captionTimeout;
        const setCaptionTimeout = () => {
            if (captionTimeout) {
                clearTimeout(captionTimeout);
            }
            captionTimeout = window.setTimeout(() => {
                captionTimeout = undefined;
                this.content.caption.classList.remove('is-focused');
            }, 800);
        };
        this.content.caption.addEventListener('touchstart', () => {
            if (!mediaSizes.isMobile)
                return;
            this.content.caption.classList.add('is-focused');
            if (captionTimeout) {
                clearTimeout(captionTimeout);
                captionTimeout = undefined;
            }
            document.addEventListener('touchend', setCaptionTimeout, { once: true });
        });
        const captionScrollable = new Scrollable(this.content.caption);
        captionScrollable.onAdditionalScroll = setCaptionTimeout;
        const albumThumbs = document.createElement('div');
        albumThumbs.classList.add(ALBUM_THUMBS_CLASSNAME, MEDIA_VIEWER_CLASSNAME + '-appear');
        const albumThumbsView = AlbumThumbs({
            items: this.albumThumbItems[0],
            current: this.albumThumbIndex[0],
            onSelect: this.onAlbumThumbSelect
        });
        albumThumbs.append(albumThumbsView);
        this.middlewareHelper.get().onDestroy(() => albumThumbsView.dispose?.());
        // this.content.main.append(this.content.caption);
        this.wholeDiv.append(albumThumbs, this.content.caption);
        const onLoadedMore = this.listLoader.onLoadedMore;
        this.listLoader.onLoadedMore = () => {
            onLoadedMore?.();
            const {message, index} = this.target || {};
            if(message) {
                this.setAlbumThumbs(message, index, this.listLoader.previous, this.listLoader.next, true);
            }
        };
        attachClickEvent(this.buttons.delete, this.onDeleteClick);
        attachClickEvent(this.buttons.copy, this.onCopyMediaClick);
        attachClickEvent(this.buttons.edit, this.onEditClick);
        const buttons = [this.btnMenuEdit = {
                icon: 'brush',
                textElement: this.btnMenuEditText.element,
                onClick: this.onEditClick,
                verify: () => false
            }, this.btnMenuForward = {
                icon: 'forward',
                text: 'Forward',
                onClick: this.onForwardClick
            }, this.btnMenuCopy = {
                icon: 'copy',
                text: 'MediaViewer.Context.Copy',
                onClick: this.onCopyMediaClick,
                keepOpen: true,
                verify: () => false
            }, this.btnMenuDownload = {
                icon: 'download',
                text: 'MediaViewer.Context.Download',
                onClick: this.onDownloadClick
            }, {
                icon: 'stickers_face',
                text: 'Context.ViewStickerSet',
                verify: () => backend.model.media.hasAttachedPacks(
                    backend.model.message.media(this.target?.message, true, this.target?.index)
                ),
                onClick: async() => {
                    const {message, index} = this.target;
                    try {
                        const packs = await backend.stickers.getAttachedPacks(backend.model.message.media(message, true, index));
                        if(message !== this.target?.message || index !== this.target.index) return;
                        if(!packs.length) return toastNew({langPackKey: 'NoStickersFound'});
                        showStickersPopup(packs.map(({set}) => backend.model.input.stickerSetBySet(set)));
                    } catch {
                        toastNew({langPackKey: 'Error.AnError'});
                    }
                }
            }, this.btnMenuAndroidOpen = {
                icon: 'newtab',
                regularText: 'Open with...',
                onClick: () => {
                    const {message, index} = this.target || {};
                    const media = backend.model.message.media(message, true, index);
                    if(media) {
                        void openMediaWithAndroidSystem(media, {queueId: appImManager.chat?.bubbles?.lazyLoadQueue?.queueId});
                    }
                },
                verify: () => isAndroidNativeFilesSupported() &&
                    !backend.model.message.isNoForwards(this.target?.message) &&
                    Boolean(backend.model.message.media(this.target?.message, true, this.target?.index))
            }, this.btnMenuAndroidShare = {
                icon: 'forward',
                regularText: 'Share...',
                onClick: () => {
                    const {message, index} = this.target || {};
                    const media = backend.model.message.media(message, true, index);
                    if(media) {
                        void shareMediaWithAndroidSystem({
                            media,
                            text: backend.model.message.text(message) || '',
                            queueId: appImManager.chat?.bubbles?.lazyLoadQueue?.queueId
                        });
                    }
                },
                verify: () => canAndroidSystemShare() &&
                    !backend.model.message.isNoForwards(this.target?.message) &&
                    Boolean(backend.model.message.media(this.target?.message, true, this.target?.index))
            }, this.btnMenuDelete = {
                icon: 'delete',
                className: 'danger',
                text: 'Delete',
                onClick: this.onDeleteClick
            }];
        this.setBtnMenuToggle(buttons);
        // * constructing html end
        this.setListeners();
    }
    setListeners() {
        super.setListeners();
        attachClickEvent(this.buttons.forward, this.onForwardClick);
        attachClickEvent(this.author.container, this.onAuthorClick);
        const onClick = (e) => {
            const callback = onMediaCaptionClick(this.content.caption, e);
            if (callback) {
                this.close().then(() => {
                    this.content.caption.removeEventListener('click', onClick, { capture: true });
                    callback();
                });
                return false;
            }
        };
        this.content.caption.addEventListener('click', onClick, { capture: true });
    }
    /* public close(e?: MouseEvent) {
      const good = !this.setMoverAnimationPromise;
      const promise = super.close(e);
  
      if(good) { // clear
        this.currentMessageId = 0;
        this.peerId = 0;
      }
  
      return promise;
    } */
    getMessageByPeer(peerId, mid) {
        return this.searchContext.isScheduled ?
            backend.messages.getScheduled({peerId, messageIds: [mid]}).then(([message]) => message) :
            backend.messages.get({peerId, messageId: mid});
    }
    setCaption(message) {
        const isSponsored = backend.model.message.isSponsored(message);
        if (isSponsored) {
            this.author.nameEl.append(i18n('SponsoredMessageAd'));
        }
        const media = backend.model.message.media(message, true);
        const loadPromises = [];
        const richTextOptions = {
            maxMediaTimestamp: ((media === null || media === void 0 ? void 0 : media.type) === 'video' && media.duration) || undefined,
            textColor: 'white',
            loadPromises
        };
        let hasCaption;
        let html;
        if (isSponsored) {
            const sponsoredMessage = message.sponsoredMessage;
            const webPage = message.media.webpage;
            html = document.createElement('div');
            hasCaption = true;
            const b = document.createElement('b');
            b.append(wrapEmojiText(sponsoredMessage.title));
            html.append(b, '\n', wrapWebPageDescription(webPage, Object.assign(Object.assign({}, richTextOptions), { entities: webPage.entities }), true));
            const button = Button('btn-primary media-viewer-caption-button', { noRipple: true });
            button.append(wrapEmojiText(backend.model.message.sponsoredDetails(sponsoredMessage)?.buttonText));
            this.content.caption.append(button);
            this.content.caption.classList.add('has-button');
            attachClickEvent(button, () => {
                this.close().then(() => {
                    appImManager.onSponsoredBoxClick(message);
                });
            });
        }
        else if (hasCaption = !!backend.model.message.text(message)) {
            html = TranslatableMessage({
                peerId: message.peerId,
                message: message,
                middleware: this.content.mover.middlewareHelper.get(),
                richTextOptions
            });
            this.saveTimestamps(html, loadPromises);
        }
        setInnerHTML(this.content.caption.firstElementChild, html);
        this.content.caption.classList.toggle('hide', !hasCaption);
        // this.content.container.classList.toggle('with-caption', !!caption);
    }
    removeTimestamps() {
        this.videoTimestamps = [];
    }
    async saveTimestamps(messageContent, loadPromises) {
            loadPromises && (await Promise.all(loadPromises));
            const timestampElements = Array.from(messageContent.querySelectorAll('.timestamp[data-timestamp]'));
            this.videoTimestamps = timestampElements.map((element) => ({
                time: +element.dataset.timestamp,
                text: this.extractTimestampText(element)
            }));
        }
    extractTimestampText(element) {
        const result = [];
        let current = element.nextSibling;
        while (current) {
            if (current instanceof HTMLElement && current.classList.contains('timestamp'))
                break;
            const text = current.textContent;
            const shouldBreak = text.includes('\n');
            result.push(text.split('\n')[0].trim());
            if (shouldBreak)
                break;
            current = current.nextSibling;
        }
        return result.filter(Boolean).join(' ');
    }
    setSearchContext(context) {
        this.listLoader.setSearchContext(context);
        return this;
    }
    getBottomChromeHeight() {
        return this.albumThumbItems[0]().length > 1 ? getAlbumThumbsHeight() : 0;
    }
    getTargetMessage(target) {
        if(target.message) {
            return target.message;
        }
        return this.searchContext?.isScheduled ?
            host.history.peekMessageFromStorage(`${target.peerId}_scheduled`, target.mid) :
            backend.messages.peek(target.peerId, target.mid);
    }
    getAlbumKey(target) {
        const groupedId = backend.model.message.groupedId(this.getTargetMessage(target));
        if(groupedId) {
            return `${target.peerId}_${groupedId}`;
        }
        if(isItemIndex(target.index)) {
            return `${target.peerId}_${target.mid}_items`;
        }
    }
    getTargetKey(target) {
        return `${target.peerId}_${target.mid}_${isItemIndex(target.index) ? target.index : ''}`;
    }
    setAlbumThumbs(message, index, previous, next, relayout) {
        const current = {element: undefined, peerId: message.peerId, mid: backend.model.message.id(message), message, index};
        const key = this.getAlbumKey(current);
        const run = [current];
        if(key) {
            for(let i = previous.length - 1; i >= 0 && this.getAlbumKey(previous[i]) === key; --i) {
                run.unshift(previous[i]);
            }
            for(let i = 0; i < next.length && this.getAlbumKey(next[i]) === key; ++i) {
                run.push(next[i]);
            }
        }
        const cache = this.albumThumbCache;
        const items = [];
        for(const target of run) {
            const thumbKey = this.getTargetKey(target);
            let item = cache.get(thumbKey);
            if(!item) {
                const targetMessage = this.getTargetMessage(target);
                const media = targetMessage && backend.model.message.media(targetMessage, true, target.index);
                if(!media) {
                    break;
                }
                item = {key: thumbKey, media, message: targetMessage};
            }
            items.push(item);
        }
        const heightBefore = this.getBottomChromeHeight();
        cache.clear();
        items.forEach((item) => cache.set(item.key, item));
        this.albumThumbIndex[1](Math.max(0, items.indexOf(cache.get(this.getTargetKey(current)))));
        this.albumThumbItems[1](items.length > 1 ? items : []);
        if(relayout && heightBefore !== this.getBottomChromeHeight()) {
            this.applyLayoutVariables();
        }
    }
    applyLayoutPadding() {
        super.applyLayoutPadding();
        this.wholeDiv.style.setProperty('--media-viewer-album-height', this.getBottomChromeHeight() + 'px');
    }
    setPositionCounter() {
        const target = this.target;
        const renderPosition = ({position, count}) => {
            this.setDateExtra(count > 1 ? i18n('Of', [position, count]) : undefined);
        };
        if(this.local || this.searchContext?.useSearch === false) {
            const {previous, next} = this.listLoader;
            renderPosition({position: previous.length + 1, count: previous.length + 1 + next.length});
            return;
        }
        const position = this.listLoader.getPosition(target);
        if(position) {
            renderPosition(position);
            return;
        }
        this.listLoader.loadPosition(target).then((result) => {
            if(result && this.target === target) {
                renderPosition(result);
            }
        });
    }
    setMessageActionVisibility(options) {
        if(options.editLangKey) {
            this.btnMenuEditText.compareAndUpdate({key: options.editLangKey});
            this.buttons.edit.setAttribute('aria-label', I18n.format(options.editLangKey, true));
        }
        const actions = [
            [[this.buttons.edit, this.btnMenuEdit], options.cantEdit],
            [[this.buttons.forward, this.btnMenuForward], options.cantForward],
            [[this.buttons.copy, this.btnMenuCopy], options.cantCopy],
            [[this.buttons.download, this.btnMenuDownload], options.cantDownload],
            [[this.buttons.delete, this.btnMenuDelete], options.cantDelete]
        ];
        actions.forEach(([buttons, hide]) => {
            buttons.forEach((button) => {
                if (button instanceof HTMLElement) {
                    button.classList.toggle('hide', hide);
                }
                else {
                    button.verify = () => !hide;
                }
            });
        });
        this.wholeDiv.classList.toggle('no-forwards', options.cantDownload);
    }
    openMedia({ message, index, target, fromRight = 0, reverse = false, prevTargets = [], nextTargets = [], mediaTimestamp }) {
        if (this.setMoverPromise)
            return this.setMoverPromise;
        const mid = backend.model.message.id(message);
        const fromId = backend.model.message.isForwarded(message) && !backend.model.message.senderPeerId(message) ? backend.model.message.fwdFromName(message) : backend.model.message.senderPeerId(message);
        const media = backend.model.message.media(message, true, index);
        const isSponsored = backend.model.message.isSponsored(message) || !backend.model.message.senderPeerId(message);
        const noAuthor = isSponsored;
        const isServiceMessage = backend.model.message.isService(message);
        const action = isServiceMessage ? message.action : undefined;
        const actionKind = action ? backend.model.message.actionKind(action) : undefined;
        const isChatPhotoEdit = (actionKind === MessageActionKind.CHANNEL_EDIT_PHOTO || actionKind === MessageActionKind.CHAT_EDIT_PHOTO) &&
            message.peerId.isAnyChat();
        const canOpenEditor = !this.local &&
            !isSponsored &&
            canEditMessageMediaWithEditor(message) &&
            appImManager.chat?.peerId === message.peerId &&
            !!appImManager.chat.input?.messageInput;
        // Start with a conservative state, but do not put worker-proxy permission checks
        // in front of the first animation frame. The controls reconcile as soon as all
        // independent checks settle.
        this.deleteAsChatPhoto = false;
        this.setMessageActionVisibility({ cantForward: true, cantCopy: true, cantDownload: true, cantDelete: true, cantEdit: true });
        const permissionsPromise = Promise.all([
            (async() => {
                const [peer, fullPeer] = await Promise.all([
                    backend.peers.get(message.peerId),
                    message.peerId.isUser() ? backend.profile.peekFull(message.peerId) : undefined
                ]);
                return backend.model.peer.hasNoForwards(peer, fullPeer);
            })(),
            !isServiceMessage && !noAuthor && canForwardMessage(message),
            isChatPhotoEdit ?
                backend.peers.get(message.peerId).then((chat) => backend.model.peer.hasRights(chat, ChatRight.CHANGE_INFO)) :
                canDeleteMessage(message),
            canOpenEditor ? backend.messages.canEdit(message, 'text') : Promise.resolve(false)
        ]);
        this.removeTimestamps();
        this.setCaption(message);
        this.setAlbumThumbs(
            message,
            index,
            this.isFirstOpen ? prevTargets : this.listLoader.previous,
            this.isFirstOpen ? nextTargets : this.listLoader.next
        );
        const promise = super._openMedia({
            media: media,
            timestamp: backend.model.message.date(message),
            fromId,
            fromRight,
            target,
            reverse,
            prevTargets,
            nextTargets,
            message,
            mediaTimestamp,
            noAuthor
            /* , needLoadMore */
        });
        this.target.mid = mid;
        this.target.peerId = message.peerId;
        this.target.message = message;
        this.target.index = index;
        if(!noAuthor) {
            this.setPositionCounter();
        }
        void permissionsPromise.then(([noForwards, canForward, canDelete, canEdit]) => {
            var _a;
            if (((_a = this.target) === null || _a === void 0 ? void 0 : _a.message) !== message)
                return;
            const cantForward = this.local || !canForward;
            const cantDownload = (isServiceMessage || this.local ? noForwards : cantForward && !isSponsored) || !backend.model.message.canSaveMedia(message, noForwards);
            const cantCopy = cantDownload || !canCopyMediaToClipboard(media);
            const cantDelete = this.local || !canDelete;
            this.deleteAsChatPhoto = isChatPhotoEdit && !cantDelete;
            this.setMessageActionVisibility({
                cantForward,
                cantCopy,
                cantDownload,
                cantDelete,
                cantEdit: !canEdit,
                editLangKey: getEditMediaLangKey(message)
            });
        }).catch((error) => {
            this.log.warn('failed to resolve media viewer actions', error);
        });
        // Animated avatar (a profile/chat photo with video_sizes — e.g. a group /
        // channel avatar-change service message): overlay the looping video on the
        // still image once the open/move animation settles, like the avatar viewer.
        this.attachVideoAvatarOverlay(media, promise, () => this.target?.message === message);
        return promise;
    }
    static isMediaCompatibleForDocumentViewer(media) {
        return (backend.model.media.isPhoto(media) || MEDIA_MIME_TYPES_SUPPORTED.has(backend.model.media.mimeType(media)) && media.size <= MAX_FILE_SAVE_SIZE);
    }
}
