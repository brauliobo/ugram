var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import showStickersPopup from '@components/popups/stickers';
import rootScope from '@lib/rootScope';
import createContextMenu from '@helpers/dom/createContextMenu';
import findUpClassName from '@helpers/dom/findUpClassName';
import PopupElement from '@components/popups';
import PopupNewMedia from '@components/popups/newMedia';
import { copyTextToClipboard } from '@helpers/clipboard';
import { getEmojiFromElement } from '@components/emoticonsDropdown/tabs/emoji';
import tsNow from '@helpers/tsNow';
import { toastNew } from '@components/toast';
export default function createStickersContextMenu({ listenTo, chatInput, isPack, verifyRecent, appendTo, isEmojis, isGif, canHaveEmojiTimer, canViewPack, onContextMenu, onOpen, onClose, onSend }) {
    let target, doc;
    let contextMenuAddon;
    const verifyFavoriteSticker = (toAdd) => __awaiter(this, void 0, void 0, function* () {
        const favedStickers = yield (isGif ? rootScope.managers.acknowledged.appGifsManager.getGifs() : rootScope.managers.acknowledged.appStickersManager.getFavedStickersStickers());
        if (!favedStickers.cached) {
            return false;
        }
        const found = (yield favedStickers.result).some((_doc) => _doc.id === doc.id);
        return toAdd ? !found : found;
    });
    const updateEmojiStatus = (emojiStatus) => {
        rootScope.managers.appUsersManager.updateEmojiStatus(emojiStatus).then(() => {
            toastNew({ langPackKey: 'SetAsEmojiStatusInfo' });
        });
    };
    const updateEmojiStatusUntil = (duration) => __awaiter(this, void 0, void 0, function* () {
        updateEmojiStatus({
            _: 'emojiStatus',
            document_id: doc.id,
            until: tsNow(true) + duration
        });
    });
    let buttons = isEmojis ? [{
            icon: 'copy',
            text: 'Copy',
            onClick: () => {
                if (doc) {
                    copyTextToClipboard(doc.stickerEmojiRaw, target.outerHTML);
                }
                else {
                    copyTextToClipboard(getEmojiFromElement(target).emoji);
                }
            }
        }, {
            icon: 'stickers_face',
            text: 'ViewPackPreview',
            onClick: () => {
                const attribute = doc.attributes.find((attr) => attr._ === 'documentAttributeCustomEmoji');
                const inputStickerSet = attribute.stickerset;
                showStickersPopup(inputStickerSet, true, chatInput);
            },
            verify: () => !!(canViewPack && doc)
        }, {
            icon: 'smile',
            text: 'SetAsEmojiStatus',
            onClick: () => {
                updateEmojiStatus({
                    _: 'emojiStatus',
                    document_id: doc.id
                });
            },
            verify: () => !!(rootScope.premium && doc)
        }, {
            icon: 'delete',
            text: 'DeleteFromRecent',
            onClick: () => rootScope.managers.appEmojiManager.deleteRecentEmoji(getEmojiFromElement(target)),
            verify: () => { var _a; return (_a = verifyRecent === null || verifyRecent === void 0 ? void 0 : verifyRecent(target)) !== null && _a !== void 0 ? _a : false; }
        }] : [{
            icon: 'stickers',
            text: 'Context.ViewStickerSet',
            onClick: () => showStickersPopup(doc.stickerSetInput, false, chatInput),
            verify: () => !isPack && !isGif
        }, {
            icon: isGif ? 'gifs' : 'favourites',
            text: isGif ? 'SaveToGIFs' : 'AddToFavorites',
            onClick: () => isGif ? rootScope.managers.appGifsManager.saveGif(doc.id, false) : rootScope.managers.appStickersManager.faveSticker(doc.id, false),
            verify: () => verifyFavoriteSticker(true)
        }, {
            icon: isGif ? 'crossgif' : 'crossstar',
            text: isGif ? 'Message.Context.RemoveGif' : 'DeleteFromFavorites',
            onClick: () => isGif ? rootScope.managers.appGifsManager.saveGif(doc.id, true) : rootScope.managers.appStickersManager.faveSticker(doc.id, true),
            verify: () => verifyFavoriteSticker(false)
        }, {
            icon: 'delete',
            text: 'DeleteFromRecent',
            onClick: () => rootScope.managers.appStickersManager.saveRecentSticker(doc.id, true),
            verify: () => { var _a; return (_a = verifyRecent === null || verifyRecent === void 0 ? void 0 : verifyRecent(target)) !== null && _a !== void 0 ? _a : false; }
        }, {
            icon: 'edit',
            text: 'Chat.Send.WithCaption',
            onClick: () => {
                onSend === null || onSend === void 0 ? void 0 : onSend();
                PopupElement.createPopup(PopupNewMedia, chatInput.chat, [], 'media', false, doc);
            },
            verify: () => !!(isGif && chatInput && chatInput.chat.peerId)
        }, {
            icon: 'mute',
            text: 'Chat.Send.WithoutSound',
            onClick: () => {
                onSend === null || onSend === void 0 ? void 0 : onSend();
                return chatInput.emoticonsDropdown.sendDocId({
                    document: doc.id,
                    clearDraft: false,
                    silent: true,
                    target
                });
            },
            verify: () => !!(chatInput && chatInput.chat.peerId && chatInput.chat.peerId !== rootScope.myId)
        }, {
            icon: 'schedule',
            text: 'Chat.Send.ScheduledMessage',
            onClick: () => chatInput.scheduleSending(() => chatInput.sendMessageWithDocument({ document: doc, target })),
            verify: () => chatInput && !!chatInput.chat.peerId && !chatInput.chat.starsAmount
        }];
    if (canHaveEmojiTimer)
        buttons = [{
                text: 'SetEmojiStatusUntil1Hour',
                onClick: () => updateEmojiStatusUntil(3600),
                verify: () => canHaveEmojiTimer
            }, {
                text: 'SetEmojiStatusUntil2Hours',
                onClick: () => updateEmojiStatusUntil(3600 * 2),
                verify: () => canHaveEmojiTimer
            }, {
                text: 'SetEmojiStatusUntil8Hours',
                onClick: () => updateEmojiStatusUntil(3600 * 8),
                verify: () => canHaveEmojiTimer
            }, {
                text: 'SetEmojiStatusUntil2Days',
                onClick: () => updateEmojiStatusUntil(3600 * 24 * 2),
                verify: () => canHaveEmojiTimer
            }];
    return createContextMenu({
        listenTo: listenTo,
        appendTo,
        findElement: (e) => {
            contextMenuAddon === null || contextMenuAddon === void 0 ? void 0 : contextMenuAddon.cleanup();
            contextMenuAddon = (onContextMenu === null || onContextMenu === void 0 ? void 0 : onContextMenu(e)) || undefined;
            target = e.target;
            if (isEmojis) {
                const superEmoji = findUpClassName(target, 'super-emoji');
                if (superEmoji) {
                    target = superEmoji.firstElementChild;
                }
                else {
                    target = findUpClassName(target, 'emoji') || findUpClassName(target, 'custom-emoji');
                }
            }
            else if (isGif) {
                target = findUpClassName(e.target, 'gif');
            }
            else {
                target = findUpClassName(e.target, 'media-sticker-wrapper');
            }
            return target;
        },
        onOpen: () => __awaiter(this, void 0, void 0, function* () {
            doc = yield rootScope.managers.appDocsManager.getDoc(target.dataset.docId);
            return onOpen === null || onOpen === void 0 ? void 0 : onOpen();
        }),
        onClose: () => {
            contextMenuAddon === null || contextMenuAddon === void 0 ? void 0 : contextMenuAddon.cleanup();
            contextMenuAddon = undefined;
            onClose === null || onClose === void 0 ? void 0 : onClose();
        },
        onOpenAfter: (element) => {
            var _a;
            (_a = contextMenuAddon === null || contextMenuAddon === void 0 ? void 0 : contextMenuAddon.onMenuOpen) === null || _a === void 0 ? void 0 : _a.call(contextMenuAddon, element);
        },
        buttons
    });
}
