var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import ButtonMenu from '@components/buttonMenu';
import ButtonIcon from '@components/buttonIcon';
import PeerTitle from '@components/peerTitle';
import PopupElement from '@components/popups';
import PopupReactedList from '@components/popups/reactedList';
import { formatFullSentTime } from '@helpers/date';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import reactionsEqual from '@appManagers/utils/reactions/reactionsEqual';
import { i18n } from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import showStickersPopup from '@components/popups/stickers';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import { attachContextMenuListener } from '@helpers/dom/attachContextMenuListener';
import cancelEvent from '@helpers/dom/cancelEvent';
import contextMenuController from '@helpers/contextMenuController';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import deleteParticipantReaction from '@components/chat/deleteParticipantReaction';
import replaceContent from '@helpers/dom/replaceContent';
import rootScope from '@lib/rootScope';
const MAX_VISIBLE_REACTORS = 6;
function getReactionPack(managers, reaction) {
    return __awaiter(this, void 0, void 0, function* () {
        if (reaction._ !== 'reactionCustomEmoji') {
            return;
        }
        const [cachedDocument] = yield managers.appEmojiManager.getCachedCustomEmojiDocuments([reaction.document_id]);
        const document = cachedDocument !== null && cachedDocument !== void 0 ? cachedDocument : (yield managers.appEmojiManager.getCustomEmojiDocuments([reaction.document_id]))[0];
        const input = document === null || document === void 0 ? void 0 : document.stickerSetInput;
        if (!input || input._ !== 'inputStickerSetID') {
            return;
        }
        const stickerSet = yield managers.appStickersManager.getStickerSet(input);
        return {
            input,
            title: stickerSet.set.title
        };
    });
}
function createPeerText(peerId, date) {
    const container = document.createElement('span');
    container.classList.add('reaction-context-menu-peer');
    const title = new PeerTitle({
        peerId,
        dialog: false
    }).element;
    title.classList.add('reaction-context-menu-peer-title');
    const subtitle = document.createElement('span');
    subtitle.classList.add('reaction-context-menu-peer-date');
    subtitle.append(formatFullSentTime(date, false));
    container.append(title, subtitle);
    return container;
}
export default function createReactionContextMenu(_a) {
    return __awaiter(this, arguments, void 0, function* ({ chat, managers, reactionElement, reactionsElement, middleware, listenerSetter }) {
        var _b, _c, _d;
        const context = reactionsElement.getContext();
        const reaction = reactionElement.reactionCount.reaction;
        const message = yield managers.appMessagesManager.getMessageByPeer(context.peerId, context.mid);
        if (!middleware() || !message) {
            return;
        }
        const canViewList = !!((_b = message.reactions) === null || _b === void 0 ? void 0 : _b.pFlags.can_see_list) || message.peerId.isUser();
        const reactionPackPromise = getReactionPack(managers, reaction).catch(() => undefined);
        const [reactionsList, canDelete] = yield Promise.all([
            canViewList ? managers.appReactionsManager.getMessageReactionsList(message.peerId, message.mid, 50, reaction).catch(() => undefined) : undefined,
            canViewList ? managers.appReactionsManager.canDeleteParticipantReactions(message.peerId) : false
        ]);
        if (!middleware() || !reactionElement.isConnected) {
            return;
        }
        const seenPeerIds = new Set();
        const sourceReactions = reactionsList ?
            reactionsList.reactions :
            (canViewList ? (_d = (_c = message.reactions) === null || _c === void 0 ? void 0 : _c.recent_reactions) !== null && _d !== void 0 ? _d : [] : []);
        const peerReactions = sourceReactions.filter((peerReaction) => {
            const peerId = getPeerId(peerReaction.peer_id);
            if (seenPeerIds.has(peerId) ||
                !reactionsEqual(peerReaction.reaction, reaction)) {
                return false;
            }
            seenPeerIds.add(peerId);
            return true;
        });
        const visiblePeerReactions = peerReactions.slice(0, MAX_VISIBLE_REACTORS);
        const buttons = [];
        const participantButtons = [];
        visiblePeerReactions.forEach((peerReaction) => {
            const peerId = getPeerId(peerReaction.peer_id);
            const button = {
                avatarInfo: { peerId },
                className: 'reaction-context-menu-participant with-subtitle',
                textElement: createPeerText(peerId, peerReaction.date),
                onClick: undefined
            };
            buttons.push(button);
            participantButtons.push({ button, peerReaction, peerId });
        });
        if ((reactionsList === null || reactionsList === void 0 ? void 0 : reactionsList.count) > visiblePeerReactions.length) {
            buttons.push({
                icon: 'reactions',
                text: 'ShowAllReactions',
                separator: !!buttons.length,
                onClick: () => {
                    PopupElement.createPopup(PopupReactedList, message, reaction);
                }
            });
        }
        let reactionPackButton;
        let resolveReactionPackButton = false;
        if (reaction._ === 'reactionCustomEmoji') {
            if (buttons.length) {
                resolveReactionPackButton = true;
                reactionPackButton = {
                    text: 'Loading',
                    multiline: true,
                    separator: true,
                    keepOpen: true,
                    onClick: () => {
                        void reactionPackPromise.then((reactionPack) => {
                            if (middleware() && reactionPack) {
                                contextMenuController.close();
                                showStickersPopup(reactionPack.input, true, chat.input);
                            }
                        });
                    }
                };
            }
            else {
                const reactionPack = yield reactionPackPromise;
                if (!middleware() || !reactionPack) {
                    return;
                }
                reactionPackButton = {
                    textElement: i18n('MessageContainsReactionPack', [wrapEmojiText(reactionPack.title)]),
                    multiline: true,
                    onClick: () => {
                        showStickersPopup(reactionPack.input, true, chat.input);
                    }
                };
            }
            buttons.push(reactionPackButton);
        }
        const hasDeletableParticipant = canDelete && participantButtons.some(({ peerReaction, peerId }) => !peerReaction.pFlags.my && peerId !== rootScope.myId);
        if (IS_TOUCH_SUPPORTED && hasDeletableParticipant) {
            const hint = document.createElement('div');
            hint.classList.add('reaction-context-menu-hint');
            hint.append(i18n('TapAndHoldToDeleteReaction'));
            buttons.push({
                element: hint,
                separator: document.createElement('hr'),
                onClick: undefined
            });
        }
        if (!buttons.length) {
            return;
        }
        const element = yield ButtonMenu({ buttons, listenerSetter });
        element.classList.add('contextmenu', 'reaction-context-menu');
        element.setAttribute('role', 'menu');
        if (resolveReactionPackButton) {
            void reactionPackPromise.then((reactionPack) => {
                if (!middleware()) {
                    return;
                }
                if (!reactionPack) {
                    reactionPackButton.element.remove();
                    reactionPackButton.separator.remove();
                    return;
                }
                replaceContent(reactionPackButton.textElement, i18n('MessageContainsReactionPack', [wrapEmojiText(reactionPack.title)]));
            });
        }
        participantButtons.forEach(({ button, peerReaction, peerId }) => {
            const openPeer = (e) => {
                cancelEvent(e);
                contextMenuController.close();
                chat.appImManager.setInnerPeer({
                    peerId,
                    stack: chat.appImManager.getStackFromElement(reactionElement)
                });
            };
            listenerSetter.add(button.element)('click', openPeer);
            button.element.tabIndex = 0;
            button.element.setAttribute('role', 'menuitem');
            listenerSetter.add(button.element)('keydown', (e) => {
                if (e.target === button.element && (e.key === 'Enter' || e.key === ' ')) {
                    openPeer(e);
                }
            });
            const isMyReaction = !!peerReaction.pFlags.my;
            if (!canDelete || isMyReaction || peerId === rootScope.myId) {
                return;
            }
            const onDelete = (e) => {
                cancelEvent(e);
                void deleteParticipantReaction({
                    message,
                    participantPeerId: peerId,
                    knownReaction: peerReaction.reaction,
                    isMyReaction,
                    managers
                });
                // Keep the current menu alive until attachContextMenuListener installs
                // its touchend guard, then close it behind the confirmation popup.
                setTimeout(() => contextMenuController.close(), 0);
            };
            attachContextMenuListener({
                element: button.element,
                callback: onDelete,
                listenerSetter
            });
            if (!IS_TOUCH_SUPPORTED) {
                const deleteButton = ButtonIcon('close', { noRipple: true });
                deleteButton.classList.add('reaction-context-menu-delete');
                deleteButton.setAttribute('aria-label', i18n('DeleteReaction').textContent);
                attachClickEvent(deleteButton, onDelete, { listenerSetter });
                button.element.append(deleteButton);
            }
        });
        return {
            element,
            destroy: () => {
                buttons.forEach((button) => { var _a; return (_a = button.dispose) === null || _a === void 0 ? void 0 : _a.call(button); });
                element.remove();
            }
        };
    });
}
