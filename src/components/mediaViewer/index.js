var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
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
import canSaveMessageMedia from '@appManagers/utils/messages/canSaveMessageMedia';
import getMediaFromMessage from '@appManagers/utils/messages/getMediaFromMessage';
import AppMediaViewerBase, { MEDIA_VIEWER_CLASSNAME } from '@components/mediaViewer/base';
import overlayAvatarVideoOnMover from '@components/mediaViewer/avatarVideo';
import PopupDeleteMessages from '@components/popups/deleteMessages';
import showForwardPopup from '@components/popups/forward';
import Scrollable from '@components/scrollable';
import appSidebarRight from '@components/sidebarRight';
import AppSharedMediaTab from '@components/sidebarRight/tabs/sharedMediaTab';
import PopupElement from '@components/popups';
import { ChatType } from '@components/chat/chatType';
import getFwdFromName from '@appManagers/utils/messages/getFwdFromName';
import TranslatableMessage from '@components/translatableMessage';
import { MAX_FILE_SAVE_SIZE } from '@appManagers/constants';
import { i18n } from '@lib/langPack';
import wrapEmojiText from '@richTextProcessor/wrapEmojiText';
import wrapWebPageDescription from '@components/wrappers/webPageDescription';
import Button from '@components/button';
import onQuoteClick from '@helpers/dom/onQuoteClick';
import { canCopyMediaToClipboard } from '@helpers/copyMediaToClipboard';
import { setButtonLoader } from '@components/putPreloader';
import copyMessageMediaWithFeedback from '@components/copyMessageMediaWithFeedback';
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
                const isForDocument = this.searchContext.inputFilter._ === 'inputMessagesFilterDocument';
                const { mid, peerId } = item;
                const media = getMediaFromMessage(item, true);
                if (!media)
                    return;
                if (isForDocument && !AppMediaViewer.isMediaCompatibleForDocumentViewer(media)) {
                    return;
                }
                return { element: null, mid, peerId };
            }
        }), ['delete', 'forward', 'copy'], sponsored ? 60 : 0);
        this.local = local;
        this.deleteAsChatPhoto = false;
        this.onPrevClick = (target) => __awaiter(this, void 0, void 0, function* () {
            this.openMedia({
                message: this.local ? target.message : yield this.getMessageByPeer(target.peerId, target.mid),
                index: target.index,
                target: target.element,
                fromRight: -1
            });
        });
        this.onNextClick = (target) => __awaiter(this, void 0, void 0, function* () {
            this.openMedia({
                message: this.local ? target.message : yield this.getMessageByPeer(target.peerId, target.mid),
                index: target.index,
                target: target.element,
                fromRight: 1
            });
        });
        this.onDeleteClick = () => __awaiter(this, void 0, void 0, function* () {
            const target = this.target;
            if (this.deleteAsChatPhoto) {
                try {
                    yield confirmationPopup({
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
                yield this.managers.appChatsManager.editPhoto(target.peerId.toChatId());
                this.target = { element: this.content.media };
                this.close();
                return;
            }
            PopupElement.createPopup(PopupDeleteMessages, target.peerId, [target.mid], ChatType.Chat, () => {
                this.target = { element: this.content.media };
                this.close();
            });
        });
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
        this.onAuthorClick = (e) => __awaiter(this, void 0, void 0, function* () {
            let { mid, peerId, message } = this.target;
            if (mid && mid !== Number.MAX_SAFE_INTEGER) {
                const threadId = this.searchContext.threadId;
                message || (message = yield this.getMessageByPeer(peerId, mid));
                this.close(e)
                    // .then(() => mediaSizes.isMobile ? appSidebarRight.sharedMediaTab.closeBtn.click() : Promise.resolve())
                    .then(() => __awaiter(this, void 0, void 0, function* () {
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
                }));
            }
        });
        this.onDownloadClick = (_, docId) => __awaiter(this, void 0, void 0, function* () {
            if (docId) {
                const doc = yield this.managers.appDocsManager.getDoc(docId);
                appDownloadManager.downloadToDisc({ media: doc, queueId: appImManager.chat.bubbles.lazyLoadQueue.queueId });
                return;
            }
            const { message, index } = this.target;
            const media = getMediaFromMessage(message, true, index);
            if (!media)
                return;
            appDownloadManager.downloadToDisc({ media, queueId: appImManager.chat.bubbles.lazyLoadQueue.queueId });
        });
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
        // this.content.main.append(this.content.caption);
        this.wholeDiv.append(this.content.caption);
        attachClickEvent(this.buttons.delete, this.onDeleteClick);
        attachClickEvent(this.buttons.copy, this.onCopyMediaClick);
        const buttons = [this.btnMenuForward = {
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
        return this.searchContext.isScheduled ? this.managers.appMessagesManager.getScheduledMessageByPeer(peerId, mid) : this.managers.appMessagesManager.getMessageByPeer(peerId, mid);
    }
    setCaption(message) {
        const isSponsored = !!message.pFlags.sponsored;
        if (isSponsored) {
            this.author.nameEl.append(i18n('SponsoredMessageAd'));
        }
        const media = getMediaFromMessage(message, true);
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
            button.append(wrapEmojiText(sponsoredMessage.button_text));
            this.content.caption.append(button);
            this.content.caption.classList.add('has-button');
            attachClickEvent(button, () => {
                this.close().then(() => {
                    appImManager.onSponsoredBoxClick(message);
                });
            });
        }
        else if (hasCaption = !!message.message) {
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
    saveTimestamps(messageContent, loadPromises) {
        return __awaiter(this, void 0, void 0, function* () {
            loadPromises && (yield Promise.all(loadPromises));
            const timestampElements = Array.from(messageContent.querySelectorAll('.timestamp[data-timestamp]'));
            this.videoTimestamps = timestampElements.map((element) => ({
                time: +element.dataset.timestamp,
                text: this.extractTimestampText(element)
            }));
        });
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
    setMessageActionVisibility(options) {
        const actions = [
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
        var _a, _b;
        if (this.setMoverPromise)
            return this.setMoverPromise;
        const mid = message.mid;
        const fromId = message.fwd_from && !message.fromId ? getFwdFromName(message.fwd_from) : message.fromId;
        const media = getMediaFromMessage(message, true, index);
        const isSponsored = !!message.pFlags.sponsored || !message.fromId;
        const noAuthor = isSponsored;
        const isServiceMessage = message._ === 'messageService';
        const action = isServiceMessage ? message.action : undefined;
        const isChatPhotoEdit = !!action &&
            (action._ === 'messageActionChannelEditPhoto' || action._ === 'messageActionChatEditPhoto') &&
            message.peerId.isAnyChat();
        // Start with a conservative state, but do not put worker-proxy permission checks
        // in front of the first animation frame. The controls reconcile as soon as all
        // three independent checks settle.
        this.deleteAsChatPhoto = false;
        this.setMessageActionVisibility({ cantForward: true, cantCopy: true, cantDownload: true, cantDelete: true });
        const permissionsPromise = Promise.all([
            this.managers.appPeersManager.noForwards(message.peerId),
            isServiceMessage || noAuthor ? Promise.resolve(false) : this.managers.appMessagesManager.canForward(message),
            isChatPhotoEdit ?
                this.managers.appChatsManager.hasRights(message.peerId.toChatId(), 'change_info') :
                this.managers.appMessagesManager.canDeleteMessage(message)
        ]);
        this.removeTimestamps();
        this.setCaption(message);
        const promise = super._openMedia({
            media: media,
            timestamp: message.date,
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
        void permissionsPromise.then(([noForwards, canForward, canDelete]) => {
            var _a;
            if (((_a = this.target) === null || _a === void 0 ? void 0 : _a.message) !== message)
                return;
            const cantForward = !canForward;
            const cantDownload = (isServiceMessage ? noForwards : cantForward && !isSponsored) || !canSaveMessageMedia(message, noForwards);
            const cantCopy = cantDownload || !canCopyMediaToClipboard(media);
            const cantDelete = !canDelete;
            this.deleteAsChatPhoto = isChatPhotoEdit && !cantDelete;
            this.setMessageActionVisibility({ cantForward, cantCopy, cantDownload, cantDelete });
        }).catch((error) => {
            this.log.warn('failed to resolve media viewer actions', error);
        });
        // Animated avatar (a profile/chat photo with video_sizes — e.g. a group /
        // channel avatar-change service message): overlay the looping video on the
        // still image once the open/move animation settles, like the avatar viewer.
        (_a = this.videoAvatarCleanup) === null || _a === void 0 ? void 0 : _a.call(this);
        this.videoAvatarCleanup = undefined;
        if ((media === null || media === void 0 ? void 0 : media._) === 'photo' && ((_b = media.video_sizes) === null || _b === void 0 ? void 0 : _b.length)) {
            const photo = media;
            Promise.resolve(promise).then(() => {
                var _a;
                if (((_a = this.target) === null || _a === void 0 ? void 0 : _a.message) !== message || !this.content.mover)
                    return;
                this.videoAvatarCleanup = overlayAvatarVideoOnMover(this.content.mover, photo);
            });
        }
        return promise;
    }
    close(e) {
        var _a;
        (_a = this.videoAvatarCleanup) === null || _a === void 0 ? void 0 : _a.call(this);
        this.videoAvatarCleanup = undefined;
        return super.close(e);
    }
    static isMediaCompatibleForDocumentViewer(media) {
        return (media._ === 'photo' || MEDIA_MIME_TYPES_SUPPORTED.has(media.mime_type) && media.size <= MAX_FILE_SAVE_SIZE);
    }
}
