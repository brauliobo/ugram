var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import PopupElement from '.';
import ReactionsElement from '@components/chat/reactions';
import { horizontalMenu } from '@components/horizontalMenu';
import Scrollable from '@components/scrollable';
import ScrollableLoader from '@helpers/scrollableLoader';
import appDialogsManager from '@lib/appDialogsManager';
import replaceContent from '@helpers/dom/replaceContent';
import wrapSticker from '@components/wrappers/sticker';
import ReactionElement, { ReactionLayoutType } from '@components/chat/reaction';
import getUserStatusString from '@components/wrappers/getUserStatusString';
import { makeMediaSize } from '@helpers/mediaSize';
import wrapCustomEmoji from '@components/wrappers/customEmoji';
import { formatFullSentTime } from '@helpers/date';
import rootScope from '@lib/rootScope';
import Icon from '@components/icon';
import reactionsEqual from '@appManagers/utils/reactions/reactionsEqual';
import { ButtonMenuSync } from '@components/buttonMenu';
import ListenerSetter from '@helpers/listenerSetter';
import { attachContextMenuListener } from '@helpers/dom/attachContextMenuListener';
import cancelEvent from '@helpers/dom/cancelEvent';
import contextMenuController from '@helpers/contextMenuController';
import positionMenu from '@helpers/positionMenu';
import { getOverlayRoot } from '@helpers/appWindow';
import deleteParticipantReaction from '@components/chat/deleteParticipantReaction';
const size = 24;
const _mediaSize = makeMediaSize(size, size);
export function processDialogElementForReaction(_a) {
    return __awaiter(this, arguments, void 0, function* ({ peerId, dialogElement, reaction, middleware, isMine, date, mediaSize = _mediaSize }) {
        const { dom } = dialogElement;
        if (reaction) {
            const stickerContainer = document.createElement('div');
            stickerContainer.classList.add('reacted-list-reaction-icon');
            if (reaction._ === 'reactionEmoji') {
                const availableReaction = yield rootScope.managers.appReactionsManager.getReaction(reaction.emoticon);
                wrapSticker({
                    doc: availableReaction.static_icon,
                    div: stickerContainer,
                    width: 24,
                    height: 24,
                    middleware
                });
            }
            else if (reaction._ === 'reactionCustomEmoji') {
                stickerContainer.append(wrapCustomEmoji({
                    docIds: [reaction.document_id],
                    customEmojiSize: mediaSize,
                    middleware
                }));
            }
            dom.listEl.append(stickerContainer);
        }
        if (date && isMine) {
            const c = document.createElement('span');
            dom.lastMessageSpan.style.cssText = `display: flex !important; align-items: center;`;
            const span = Icon(reaction ? 'reactions' : 'checks', 'reacted-list-checks');
            const fragment = document.createDocumentFragment();
            c.append(formatFullSentTime(date, false));
            fragment.append(span, c);
            replaceContent(dom.lastMessageSpan, fragment);
        }
        else if (peerId.isUser()) {
            const user = yield rootScope.managers.appUsersManager.getUser(peerId.toUserId());
            replaceContent(dom.lastMessageSpan, getUserStatusString(user));
        }
        else if (date) {
            replaceContent(dom.lastMessageSpan, formatFullSentTime(date, false));
        }
    });
}
export default class PopupReactedList extends PopupElement {
    constructor(message, initialReaction) {
        super('popup-reacted-list', { closable: true, overlayClosable: true, body: true });
        this.message = message;
        this.initialReaction = initialReaction;
        this.init();
    }
    init() {
        return __awaiter(this, void 0, void 0, function* () {
            const middleware = this.middlewareHelper.get();
            const message = yield this.managers.appMessagesManager.getGroupsFirstMessage(this.message);
            if (!middleware())
                return;
            const [canViewReadParticipants, canDeleteReactions] = yield Promise.all([
                this.managers.appMessagesManager.canViewMessageReadParticipants(message),
                this.managers.appReactionsManager.canDeleteParticipantReactions(message.peerId)
            ]);
            if (!middleware())
                return;
            // this.body.append(generateDelimiter());
            const reactionsElement = new ReactionsElement();
            const newMessage = Object.assign(Object.assign({}, message), { mid: 0, id: 0, reactions: Object.assign(Object.assign({ _: 'messageReactions', results: [] }, message.reactions), { pFlags: {}, recent_reactions: [] }) });
            newMessage.reactions.results = newMessage.reactions.results.map((reactionCount) => {
                const _reactionCount = Object.assign(Object.assign({}, reactionCount), { chosen_order: undefined });
                return _reactionCount;
            });
            reactionsElement.init({
                context: newMessage,
                type: ReactionLayoutType.Block,
                middleware: this.middlewareHelper.get()
            });
            reactionsElement.render();
            reactionsElement.classList.add('no-stripe');
            reactionsElement.classList.remove('has-no-reactions');
            reactionsElement.append(this.btnClose);
            this.header.append(reactionsElement);
            const tabsContainer = document.createElement('div');
            tabsContainer.classList.add('tabs-container');
            tabsContainer.dataset.animation = 'tabs';
            const loaders = new Map();
            let hasAllReactions = false;
            if (newMessage.reactions.results.length) {
                const reaction = this.createFakeReaction('reactions', newMessage.reactions.results.reduce((acc, r) => acc + r.count, 0));
                reactionsElement.prepend(reaction);
                newMessage.reactions.results.unshift(reaction.reactionCount);
                hasAllReactions = true;
            }
            let hasReadParticipants = false;
            if (canViewReadParticipants) {
                try {
                    const readUserIds = yield this.managers.appMessagesManager.getMessageReadParticipants(message.peerId, message.mid);
                    if (!middleware())
                        return;
                    if (!readUserIds.length) {
                        throw '';
                    }
                    const reaction = this.createFakeReaction('checks', readUserIds.length);
                    reactionsElement.prepend(reaction);
                    newMessage.reactions.results.unshift(reaction.reactionCount);
                    hasReadParticipants = true;
                }
                catch (err) {
                }
            }
            if (reactionsElement.customEmojiRenderer) {
                reactionsElement.append(reactionsElement.customEmojiRenderer);
            }
            const initialTabIndex = this.initialReaction ? newMessage.reactions.results.findIndex((reactionCount) => {
                return reactionsEqual(reactionCount.reaction, this.initialReaction);
            }) : 0;
            newMessage.reactions.results.forEach((reactionCount) => {
                const scrollable = new Scrollable(undefined);
                scrollable.container.classList.add('tabs-tab');
                const chatlist = appDialogsManager.createChatList({
                    dialogSize: 72
                });
                appDialogsManager.setListClickListener({
                    list: chatlist,
                    onFound: () => {
                        this.hide();
                    },
                    withContext: undefined,
                    autonomous: false,
                    openInner: true
                });
                scrollable.append(chatlist);
                const skipReadParticipants = reactionCount.reaction !== 'checks';
                const skipReactionsList = reactionCount.reaction === 'checks';
                if (['checks', 'reactions'].includes(reactionCount.reaction)) {
                    reactionCount.reaction = undefined;
                }
                let nextOffset;
                const loader = new ScrollableLoader({
                    scrollable,
                    getPromise: () => __awaiter(this, void 0, void 0, function* () {
                        const result = yield this.managers.appMessagesManager.getMessageReactionsListAndReadParticipants(message, undefined, reactionCount.reaction, nextOffset, skipReadParticipants, skipReactionsList);
                        nextOffset = result.nextOffset;
                        yield Promise.all(result.combined.map((_a) => __awaiter(this, [_a], void 0, function* ({ peerId, reaction, date, isMyReaction }) {
                            const dialogElement = appDialogsManager.addDialogNew({
                                peerId: peerId,
                                autonomous: true,
                                container: chatlist,
                                avatarSize: 'abitbigger',
                                rippleEnabled: false,
                                meAsSaved: false,
                                wrapOptions: {
                                    middleware: this.middlewareHelper.get()
                                }
                            });
                            yield processDialogElementForReaction({
                                dialogElement,
                                date,
                                isMine: message.pFlags.out,
                                middleware,
                                peerId,
                                reaction
                            });
                            if (!middleware())
                                return;
                            if (canDeleteReactions && reaction && !isMyReaction && peerId !== rootScope.myId) {
                                attachContextMenuListener({
                                    element: dialogElement.dom.listEl,
                                    callback: (e) => this.openDeleteReactionMenu({
                                        e,
                                        element: dialogElement.dom.listEl,
                                        message,
                                        participantPeerId: peerId,
                                        reaction,
                                        isMyReaction
                                    }),
                                    listenerSetter: this.listenerSetter
                                });
                            }
                        })));
                        return !nextOffset;
                    })
                });
                loaders.set(scrollable.container, loader);
                tabsContainer.append(scrollable.container);
            });
            this.body.append(tabsContainer);
            const selectTab = horizontalMenu(reactionsElement, tabsContainer, (id, tabContent) => {
                if (id >= (reactionsElement.childElementCount - (reactionsElement.customEmojiRenderer ? 2 : 1))) {
                    return false;
                }
                const reaction = reactionsElement.children[id];
                const prevId = selectTab.prevId();
                if (prevId !== -1) {
                    reactionsElement.children[prevId].setIsChosen(false);
                }
                reaction.setIsChosen(true);
                const loader = loaders.get(tabContent);
                loader.load();
            }, undefined, undefined, undefined, this.listenerSetter);
            // selectTab(hasAllReactions && hasReadParticipants ? 1 : 0, false);
            selectTab(initialTabIndex === -1 ? 0 : initialTabIndex, false);
            this.show();
        });
    }
    openDeleteReactionMenu({ e, element, message, participantPeerId, reaction, isMyReaction }) {
        cancelEvent(e);
        const listenerSetter = new ListenerSetter();
        const menu = ButtonMenuSync({
            buttons: [{
                    icon: 'delete',
                    text: 'DeleteReaction',
                    danger: true,
                    onClick: () => {
                        void deleteParticipantReaction({
                            message,
                            participantPeerId,
                            knownReaction: reaction,
                            isMyReaction,
                            managers: this.managers,
                            onConfirm: () => {
                                this.hide();
                            }
                        });
                    }
                }],
            listenerSetter
        });
        menu.classList.add('contextmenu');
        getOverlayRoot().append(menu);
        positionMenu(e, menu);
        contextMenuController.openBtnMenu(menu, () => {
            listenerSetter.removeAll();
            setTimeout(() => menu.remove(), 300);
        }, element);
    }
    createFakeReaction(icon, count) {
        const reaction = new ReactionElement();
        reaction.init(ReactionLayoutType.Block, this.middlewareHelper.get());
        reaction.reactionCount = {
            _: 'reactionCount',
            count: count,
            reaction: icon
        };
        reaction.setCanRenderAvatars(false);
        reaction.renderCounter();
        const allReactionsSticker = document.createElement('div');
        allReactionsSticker.classList.add('reaction-counter', 'reaction-sticker-icon');
        allReactionsSticker.append(Icon(icon));
        reaction.prepend(allReactionsSticker);
        return reaction;
    }
}
