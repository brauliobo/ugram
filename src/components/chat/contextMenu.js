import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import ButtonMenu from '@components/buttonMenu';
import PopupDeleteMessages from '@components/popups/deleteMessages';
import showForwardPopup from '@components/popups/forward';
import PopupPinMessage from '@components/popups/unpinMessage';
import { copyTextToClipboard } from '@helpers/clipboard';
import PopupSendNow from '@components/popups/sendNow';
import { toastNew } from '@components/toast';
import {favedStickersStore, getCachedFavedStickers, getCachedSavedGifs, savedGifsStore} from '@stores/uiQueries';
import I18n, { i18n } from '@lib/langPack';
import findUpClassName from '@helpers/dom/findUpClassName';
import cancelEvent from '@helpers/dom/cancelEvent';
import { attachClickEvent, simulateClickEvent } from '@helpers/dom/clickEvent';
import isSelectionEmpty from '@helpers/dom/isSelectionEmpty';
import assumeType from '@helpers/assumeType';
import PopupSponsored from '@components/popups/sponsored';
import ListenerSetter from '@helpers/listenerSetter';
import { getMiddleware } from '@helpers/middleware';
import PeerTitle from '@components/peerTitle';
import StackedAvatars from '@components/stackedAvatars';
import { IS_APPLE, IS_MOBILE } from '@environment/userAgent';
import PopupReactedList from '@components/popups/reactedList';
import { ChatReactionsMenu, REACTION_CONTAINER_SIZE } from '@components/chat/reactionsMenu';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import positionMenu, { positionFloatingMenu } from '@helpers/positionMenu';
import { getAppWindow, getOverlayRoot } from '@helpers/appWindow';
import contextMenuController from '@helpers/contextMenuController';
import { attachContextMenuListener } from '@helpers/dom/attachContextMenuListener';
import filterAsync from '@helpers/array/filterAsync';
import appDownloadManager from '@lib/appDownloadManager';
import { SERVICE_PEER_ID } from '@appManagers/constants';
import replaceContent from '@helpers/dom/replaceContent';
import wrapEmojiText, { wrapEmojiTextWithEntities } from '@lib/richTextProcessor/wrapEmojiText';
import deferredPromise from '@helpers/cancellablePromise';
import showStickersPopup from '@components/popups/stickers';
import getMediaFromMessage from '@appManagers/utils/messages/getMediaFromMessage';
import canSaveMessageMedia from '@appManagers/utils/messages/canSaveMessageMedia';
import getGroupedText from '@appManagers/utils/messages/getGroupedText';
import PopupElement from '@components/popups';
import confirmationPopup from '@components/confirmationPopup';
import Icon from '@components/icon';
import cloneDOMRect from '@helpers/dom/cloneDOMRect';
import PopupPremium from '@components/popups/premium';
import { makeFullMid } from '@components/chat/bubbles';
import AppStatisticsTab from '@components/sidebarRight/tabs/statistics';
import { ChatType } from './chatType';
import { formatFullSentTime } from '@helpers/date';
import PopupToggleReadDate from '@components/popups/toggleReadDate';
import rootScope from '@lib/rootScope';
import createReactionContextMenu from '@components/chat/reactionContextMenu';
import InputField from '@components/inputField';
import getMainGroupedMessage from '@appManagers/utils/messages/getMainGroupedMessage';
import getRichSelection from '@helpers/dom/getRichSelection';
import detectLanguageForTranslation from '@helpers/detectLanguageForTranslation';
import { showAdReport, showMessageReport } from '@components/popups/reportAd';
import showAboutAdPopup from '@components/popups/aboutAd';
import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import deepEqual from '@helpers/object/deepEqual';
import wrapDraftText from '@lib/richTextProcessor/wrapDraftText';
import PopupStarReaction from '@components/popups/starReaction';
import getUniqueCustomEmojisFromMessage from '@appManagers/utils/messages/getUniqueCustomEmojisFromMessage';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import { getFullDate } from '@helpers/date/getFullDate';
import { PAYMENT_REJECTED } from '@components/chat/paidMessagesInterceptor';
import showChecklistPopup from '@components/popups/checklist';
import createSubmenuTrigger from '@components/createSubmenuTrigger';
import noop from '@helpers/noop';
import { isSensitive } from '@helpers/restrictions';
import { hasSensitiveSpoiler } from '@components/wrappers/mediaSpoiler';
import { canEditMessageMediaWithEditor, getEditMediaLangKey } from './editMessageMedia';
import { shareTelegramMessageTo } from '@/ugram/multimodal/telegramBridge';
import { useIsFrozen } from '@stores/appState';
import prepareTextWithEntitiesForCopying from '@helpers/prepareTextWithEntitiesForCopying';
import {ContextMenuDeleteOptionText} from '@components/chat/contextMenuDeleteOptionText';
import getMarkupInSelection from '@helpers/dom/getMarkupInSelection';
import isNodeFullyInsideRange from '@helpers/dom/isNodeFullyInsideRange';
import parseEntities from '@lib/richTextProcessor/parseEntities';
import { concatTextsWithEntities } from '@lib/richTextProcessor/concatTextsWithEntities';
import { shouldShufflePollOptions, shufflePollOptions } from './bubbleParts/pollMessageContent/shuffle';
import { truncateTextWithEntities } from '@lib/richTextProcessor/truncateTextWithEntities';
import { pollOptionToLink } from './bubbleParts/pollMessageContent/pollToOptionLink';
import { getPollVoteRestrictionPeerId } from '@appManagers/utils/polls/pollVoteRestriction';
import { getPollVoteRestrictionText } from './bubbleParts/pollMessageContent/pollVoteRestriction';
import { canViewPollStatistics as canViewPollStatisticsForMessage } from './bubbleParts/pollMessageContent/pollStatistics';
import { canCopyMediaToClipboard } from '@helpers/copyMediaToClipboard';
import copyMessageMediaWithFeedback from '@components/copyMessageMediaWithFeedback';
import isEphemeralMessage from '@appManagers/utils/messages/isEphemeralMessage';
import { showUgramMessageHistoryPopup } from './ugramHistory';
import { buildMessageShotFilename, copyMessageShot, downloadMessageShot } from '@/ugram/features/messageShot';
export function getSponsoredMessageButtons(options) {
    const { message, extraVerify = () => true, handleReportAd, handleCopy } = options;
    if (!message)
        return [];
    const canReport = message._ === 'sponsoredPeer' ? true : message.pFlags.can_report;
    return [
        {
            icon: 'info',
            text: 'Chat.Message.Sponsored.What',
            onClick: () => {
                PopupElement.createPopup(PopupSponsored);
            },
            verify: () => extraVerify() && !canReport,
            isSponsored: true
        }, {
            icon: 'info',
            text: 'AboutRevenueSharingAds',
            onClick: () => {
                showAboutAdPopup();
            },
            verify: () => extraVerify() && !!canReport,
            isSponsored: true
        }, {
            icon: 'hand',
            text: 'HideAd',
            onClick: () => {
                PopupPremium.show({ feature: 'no_ads' });
            },
            verify: () => extraVerify() && !canReport,
            isSponsored: true
        }, {
            icon: 'hand',
            text: 'ReportAd',
            onClick: handleReportAd,
            verify: () => extraVerify() && !!canReport,
            isSponsored: true
        }, {
            icon: 'crossround',
            text: 'RemoveAds',
            onClick: () => {
                PopupPremium.show({ feature: 'no_ads' });
            },
            verify: () => extraVerify() && !!canReport,
            isSponsored: true
        }, {
            icon: 'copy',
            text: 'Copy',
            onClick: handleCopy,
            verify: () => handleCopy != null && extraVerify(),
            isSponsored: true
        }, {
            regularText: message.sponsor_info ? wrapEmojiText(message.sponsor_info) : undefined,
            separator: true,
            secondary: true,
            onClick: () => copyTextToClipboard(message.sponsor_info),
            verify: () => extraVerify() && !!message.sponsor_info,
            isSponsored: true
        }, {
            regularText: message.additional_info ? wrapEmojiText(message.additional_info) : undefined,
            separator: true,
            secondary: true,
            onClick: () => copyTextToClipboard(message.additional_info),
            verify: () => extraVerify() && !!message.additional_info,
            isSponsored: true
        }
    ];
}
export default class ChatContextMenu {
    constructor(chat, managers) {
        this.chat = chat;
        this.managers = managers;
        this.onContextMenu = (e) => {
            var _a;
            if (this.chat.type === ChatType.Static)
                return;
            let bubble, contentWrapper, avatar;
            try {
                contentWrapper = findUpClassName(e.target, 'bubble-content-wrapper');
                bubble = contentWrapper ? contentWrapper.parentElement : findUpClassName(e.target, 'bubble');
                avatar = findUpClassName(e.target, 'bubbles-group-avatar') || undefined;
            }
            catch (e) { }
            // ! context menu click by date bubble (there is no pointer-events)
            if ((!bubble || bubble.classList.contains('bubble-first')) && !avatar)
                return;
            let element = this.element;
            // `!('touches' in e)` is the cross-realm-safe equivalent of `instanceof MouseEvent`: it stays true
            // for a Document PiP window's mouse event (whose constructor is a different realm, so `instanceof`
            // the main realm's MouseEvent is false) while still excluding TouchEvent/Touch — otherwise the
            // native browser context menu wasn't suppressed on right-click inside the popped-out client.
            if (!('touches' in e) && 'preventDefault' in e)
                e.preventDefault();
            if (element && element.classList.contains('active')) {
                return false;
            }
            if (!('touches' in e) && 'cancelBubble' in e)
                e.cancelBubble = true;
            let mid = avatar ? 0 : +bubble.dataset.mid;
            if (!mid && mid !== 0) {
                return;
            }
            if (avatar && !avatar.dataset.peerId) {
                toastNew({ langPackKey: 'HidAccount' });
                return;
            }
            const paidReactionElement = e.target.closest('.reaction.is-paid');
            if (paidReactionElement) {
                PopupElement.createPopup(PopupStarReaction, bubble.dataset.peerId.toPeerId(), mid, this.chat);
                return;
            }
            const reactionElement = e.target.closest('reaction-element');
            const tagReactionElement = (reactionElement === null || reactionElement === void 0 ? void 0 : reactionElement.classList.contains('reaction-tag')) ? reactionElement : undefined;
            if (reactionElement &&
                !tagReactionElement &&
                !this.chat.selection.isSelecting &&
                !findUpClassName(e.target, 'tooltip')) {
                const reactionsElement = reactionElement.parentElement;
                if (reactionsElement === null || reactionsElement === void 0 ? void 0 : reactionsElement.getContext) {
                    const context = reactionsElement.getContext();
                    const reaction = reactionElement.reactionCount.reaction;
                    const canOpenReactionMenu = reaction._ === 'reactionCustomEmoji' ||
                        !!((_a = context.reactions) === null || _a === void 0 ? void 0 : _a.pFlags.can_see_list) ||
                        context.peerId.isUser();
                    if (canOpenReactionMenu) {
                        void this.openReactionContextMenu(reactionElement, reactionsElement);
                        return;
                    }
                }
            }
            let checklistItemId;
            const checklistItemElement = e.target.closest('[data-checklist-item-id]');
            if (checklistItemElement) {
                checklistItemId = +checklistItemElement.dataset.checklistItemId;
            }
            let pollOptionIdx;
            const pollOptionElement = e.target.closest('[data-poll-option-idx]');
            if (pollOptionElement) {
                pollOptionIdx = +pollOptionElement.dataset.pollOptionIdx;
            }
            const prepareForMessage = async() => {
                var _a, _b, _c, _d, _e;
                const isSponsored = this.isSponsored = mid < 0;
                this.isSelectable = this.chat.selection.canSelectBubble(bubble);
                this.messagePeerId = bubble ? bubble.dataset.peerId.toPeerId() : undefined;
                this.peerId = (_a = this.messagePeerId) !== null && _a !== void 0 ? _a : this.chat.peerId;
                this.target = e.target;
                this.isTextSelected = !isSelectionEmpty();
                this.isAnchorTarget = this.target.tagName === 'A' && (this.target.target === '_blank' ||
                    this.target.classList.contains('anchor-url'));
                this.isEmailTarget = this.isAnchorTarget && this.target.href.startsWith('mailto:');
                this.isUsernameTarget = this.target.tagName === 'A' && this.target.classList.contains('mention');
                this.isTag = !!tagReactionElement;
                this.reactionElement = tagReactionElement;
                if (this.isTag && !rootScope.premium) {
                    PopupPremium.show({ feature: 'saved_tags' });
                    return;
                }
                if (this.isTextSelected) {
                    const range = getAppWindow().getSelection().getRangeAt(0);
                    this.isTextFromMultipleMessagesSelected = findUpClassName(range.startContainer.parentElement, 'spoilers-container') !== findUpClassName(range.endContainer.parentElement, 'spoilers-container');
                }
                else {
                    this.isTextFromMultipleMessagesSelected = false;
                }
                this.sponsoredMessage = isSponsored ? bubble.message.sponsoredMessage : undefined;
                const mids = avatar ? [] : await this.chat.getMidsByMid(this.messagePeerId, mid);
                // * если открыть контекстное меню для альбома не по бабблу, и последний элемент не выбран, чтобы показать остальные пункты
                if (this.chat.selection.isSelecting && !contentWrapper && mid) {
                    if (isSponsored) {
                        return;
                    }
                    if (mids.length > 1) {
                        const selectedMid = this.chat.selection.isMidSelected(this.messagePeerId, mid) ?
                            mid :
                            mids.find((mid) => this.chat.selection.isMidSelected(this.messagePeerId, mid));
                        if (selectedMid) {
                            mid = selectedMid;
                        }
                    }
                }
                this.isOverBubble = !!contentWrapper;
                this.avatarPeerId = avatar && avatar.dataset.peerId.toPeerId();
                const groupedItem = findUpClassName(this.target, 'grouped-item');
                this.isTargetAGroupedItem = !!groupedItem;
                if (groupedItem) {
                    this.mid = +groupedItem.dataset.mid;
                }
                else {
                    this.mid = mid;
                }
                this.isLegacy = this.messagePeerId && this.messagePeerId !== this.peerId;
                this.isSelected = this.chat.selection.isMidSelected(this.messagePeerId, this.mid);
                this.message = avatar ? undefined : bubble.message || this.chat.getMessageByPeer(this.messagePeerId, this.mid);
                this.groupedMessages = ((_b = this.message) === null || _b === void 0 ? void 0 : _b.grouped_id) ? await this.managers.appMessagesManager.getMessagesByGroupedId(this.message.grouped_id) : undefined;
                if (!groupedItem && this.groupedMessages)
                    this.message = getMainGroupedMessage(this.groupedMessages);
                this.mainMessage = this.groupedMessages ? getMainGroupedMessage(this.groupedMessages) : this.message;
                this.selectedMessages = this.chat.selection.isSelecting && !avatar ? await this.chat.selection.getSelectedMessages() : undefined;
                this.noForwards = this.message && !isSponsored && !(await Promise.all((this.selectedMessages || [this.message]).map((message) => this.managers.appMessagesManager.canForward(message)))).every(Boolean);
                this.viewerPeerId = undefined;
                this.canOpenReactedList = undefined;
                this.linkToMessage = await this.getUrlToMessage();
                this.selectedMessagesText = await this.getSelectedMessagesText();
                this.messageLanguage = await this.getMessageLanguage();
                this.bubble = findUpClassName(e.target, 'bubble');
                if (checklistItemId) {
                    const media = this.message.media;
                    this.checklistItem = {
                        item: media.todo.list.find((item) => item.id === checklistItemId),
                        completion: (_c = media.completions) === null || _c === void 0 ? void 0 : _c.find((completion) => completion.id === checklistItemId)
                    };
                }
                else {
                    this.checklistItem = undefined;
                }
                if (pollOptionIdx !== undefined) {
                    const media = this.message.media;
                    const answer = (_e = (_d = media === null || media === void 0 ? void 0 : media.poll) === null || _d === void 0 ? void 0 : _d.answers) === null || _e === void 0 ? void 0 : _e[pollOptionIdx];
                    this.pollAnswer = (answer === null || answer === void 0 ? void 0 : answer._) === 'pollAnswer' ? { idx: pollOptionIdx, value: answer } : undefined;
                }
                else {
                    this.pollAnswer = undefined;
                }
            };
            const prepareForLog = async() => {
                const log = this.chat.bubbles.logsByBubble.get(bubble);
                try {
                    const entry = await this.chat.bubbles.resolveAdminLog({
                        log,
                        noJsx: true
                    });
                    this.selectedMessagesText = await entry.getCopyText();
                    this.messageFromLog = entry.type === 'default' ? entry.message : undefined;
                }
                catch (_a) { }
            };
            const openMenu = async() => {
                if (this.chat.type === ChatType.Logs) {
                    await prepareForLog();
                }
                else {
                    await prepareForMessage();
                }
                const initResult = await this.init();
                if (!initResult) {
                    return;
                }
                element = initResult.element;
                const { cleanup, destroy, menuPadding, reactionsMenu, reactionsMenuPosition } = initResult;
                const reactionsCallbacks = reactionsMenu && ChatContextMenu.appendReactionsMenu({ element, reactionsMenu, reactionsMenuPosition });
                const side = !bubble || bubble.classList.contains('is-in') ? 'left' : 'right';
                // bubble.parentElement.append(element);
                // appImManager.log('contextmenu', e, bubble, side);
                positionMenu(e.touches ? e.touches[0] : e, element, side, menuPadding);
                const cleanupHighlight = this.highlightPollAnswer();
                // if(reactionsMenu) {
                //   reactionsMenu.widthContainer.style.top = element.style.top;
                //   reactionsMenu.widthContainer.style.left = element.style.left;
                //   reactionsMenu.widthContainer.style.setProperty('--menu-width', element[reactionsMenuPosition === 'vertical' ? 'offsetHeight' : 'offsetWidth'] + 'px');
                //   element.parentElement.append(reactionsMenu.widthContainer);
                //   if(isReactionsMenuVisible) void reactionsMenu.container.offsetLeft; // reflow
                // }
                contextMenuController.openBtnMenu(element, () => {
                    reactionsCallbacks === null || reactionsCallbacks === void 0 ? void 0 : reactionsCallbacks.onClose();
                    cleanupHighlight === null || cleanupHighlight === void 0 ? void 0 : cleanupHighlight();
                    this.mid = 0;
                    this.peerId = undefined;
                    this.target = null;
                    this.viewerPeerId = undefined;
                    this.canOpenReactedList = undefined;
                    cleanup();
                    setTimeout(() => {
                        destroy();
                    }, 300);
                });
                reactionsCallbacks === null || reactionsCallbacks === void 0 ? void 0 : reactionsCallbacks.onAfterInit();
            };
            openMenu();
        };
        this.createChecklistItemSubmenu = async({ middleware }) => {
            const { item, completion } = this.checklistItem;
            const message = this.message;
            const canEdit = await this.managers.appMessagesManager.canEditMessage(message, 'text');
            const buttons = [
                {
                    icon: 'check',
                    regularText: completion ? formatFullSentTime(completion.date) : undefined,
                    separatorDown: true,
                    verify: () => !!completion,
                    onClick: noop
                },
                {
                    icon: completion ? 'checklist_undone' : 'checklist_done',
                    text: completion ? 'ChecklistUncheck' : 'ChecklistCheck',
                    verify: () => message.media.todo.pFlags.others_can_complete || message.fromId === this.managers.rootScope.myId,
                    onClick: () => {
                        this.managers.appMessagesManager.updateTodo({
                            peerId: message.peerId,
                            mid: message.mid,
                            taskId: item.id,
                            action: completion ? 'uncomplete' : 'complete'
                        });
                    }
                },
                {
                    icon: 'copy',
                    text: 'Copy',
                    onClick: () => copyTextToClipboard(item.title.text)
                },
                {
                    icon: 'edit',
                    text: 'ChecklistEditItem',
                    verify: () => canEdit,
                    onClick: () => {
                        showChecklistPopup({
                            chat: this.chat,
                            editMessage: message,
                            focusItemId: item.id
                        });
                    }
                },
                {
                    icon: 'delete',
                    text: 'ChecklistDeleteItem',
                    verify: () => canEdit,
                    separator: true,
                    danger: true,
                    onClick: async() => {
                        await this.managers.appMessagesManager.editMessage(message, message.message, {
                            newMedia: {
                                _: 'inputMediaTodo',
                                todo: Object.assign(Object.assign({}, message.media.todo), { list: message.media.todo.list.filter((v) => v.id !== item.id) })
                            }
                        });
                    }
                }
            ];
            const filteredButtons = await filterAsync(buttons, (button) => { var _a, _b; return (_b = (_a = button.verify) === null || _a === void 0 ? void 0 : _a.call(button)) !== null && _b !== void 0 ? _b : true; });
            if (!middleware())
                return;
            return ButtonMenu({
                buttons: filteredButtons
            });
        };
        this.createPollAnswerSubmenu = async({ middleware }) => {
            var _b;
            const pollAnswer = (_b = this.pollAnswer) === null || _b === void 0 ? void 0 : _b.value;
            const message = this.message;
            const canReply = !this.isLegacy &&
                !message.pFlags.is_outgoing &&
                !!this.chat.input.messageInput &&
                this.chat.type !== ChatType.Scheduled &&
                (this.chat.bubbles.canForward(message) || (await this.chat.canSend()));
            const canCopyLink = !!this.linkToMessage;
            const buttons = [
                {
                    icon: 'reply',
                    text: 'Chat.Poll.ReplyToOption',
                    verify: () => canReply,
                    onClick: () => this.onReplyToPollOptionClick(pollAnswer)
                },
                {
                    icon: 'copy',
                    text: 'Chat.Poll.CopyOption',
                    onClick: () => copyTextToClipboard(pollAnswer.text.text)
                },
                {
                    icon: 'link',
                    text: 'Chat.Poll.CopyOptionLink',
                    verify: () => canCopyLink,
                    onClick: () => {
                        const { url, isPrivate } = this.linkToMessage;
                        const optionParam = pollOptionToLink(pollAnswer.option);
                        const fullUrl = url + (url.includes('?') ? '&' : '?') + 'option=' + optionParam;
                        const key = isPrivate ? 'LinkCopiedPrivateInfo' : 'LinkCopied';
                        toastNew({ langPackKey: key });
                        copyTextToClipboard(fullUrl);
                    }
                }
            ];
            const filteredButtons = await filterAsync(buttons, (button) => { var _a, _b; return (_b = (_a = button.verify) === null || _a === void 0 ? void 0 : _a.call(button)) !== null && _b !== void 0 ? _b : true; });
            if (!middleware())
                return;
            return ButtonMenu({
                buttons: filteredButtons
            });
        };
        this.onSendScheduledClick = async() => {
            if (this.chat.selection.isSelecting) {
                simulateClickEvent(this.chat.selection.selectionSendNowBtn);
            }
            else {
                PopupElement.createPopup(PopupSendNow, this.peerId, await this.chat.getMidsByMid(this.messagePeerId, this.mid));
            }
        };
        this.onReplyClick = async() => {
            const { peerId, message } = this;
            const replyTo = this.chat.input.getChatInputReplyToFromMessage(message);
            if (!(await this.chat.canSend())) {
                replyTo.replyToPeerId = peerId;
                this.chat.input.createReplyPicker(replyTo);
                return;
            }
            this.chat.input.initMessageReply(replyTo);
        };
        this.onReplyToPollOptionClick = async(pollAnswer) => {
            const { peerId, message } = this;
            const replyTo = this.chat.input.getChatInputReplyToFromMessage(message);
            replyTo.replyToPollOption = pollAnswer.option;
            if (!(await this.chat.canSend())) {
                replyTo.replyToPeerId = peerId;
                this.chat.input.createReplyPicker(replyTo);
                return;
            }
            this.chat.input.initMessageReply(replyTo);
        };
        this.onFaveStickerClick = (unfave) => {
            const document = this.message.media.document;
            const docId = document.id;
            if (document.type === 'gif') {
                this.managers.appGifsManager.saveGif(docId, unfave);
            }
            else {
                this.managers.appStickersManager.faveSticker(docId, unfave);
            }
        };
        this.onEditClick = () => {
            var _a;
            const message = this.getMessageWithText();
            if (message._ === 'message' && ((_a = message.media) === null || _a === void 0 ? void 0 : _a._) === 'messageMediaToDo') {
                showChecklistPopup({
                    chat: this.chat,
                    editMessage: message
                });
                return;
            }
            if ((message === null || message === void 0 ? void 0 : message._) === 'message' && message.suggested_post) {
                this.chat.input.initSuggestPostChange(message.mid);
                return;
            }
            this.chat.input.initMessageEditing(this.isTargetAGroupedItem ? this.mid : message.mid);
        };
        this.onEditMediaClick = () => {
            this.chat.input.initMessageMediaEditing(this.message.mid);
        };
        this.onEditFactCheckClick = async() => {
            const { mainMessage: message } = this;
            const factCheck = message.factcheck;
            const buttonTextElement = new I18n.IntlElement({ key: 'Done' });
            const buttonOptions = {
                text: buttonTextElement.element
            };
            const inputField = new InputField({
                placeholder: 'FactCheckPlaceholder',
                withLinebreaks: true,
                onRawInput: factCheck ? (value) => {
                    buttonTextElement.compareAndUpdate({ key: value ? 'Done' : 'Remove' });
                    if (!buttonOptions.element) {
                        return;
                    }
                    buttonOptions.element.classList.toggle('primary', !!value);
                    buttonOptions.element.classList.toggle('danger', !value);
                } : undefined,
                canHaveFormatting: ['bold', 'italic', 'link']
            });
            if (factCheck) {
                inputField.setValueSilently(wrapDraftText(factCheck.text.text, { entities: factCheck.text.entities }));
            }
            try {
                await confirmationPopup({
                    titleLangKey: 'FactCheckDialog',
                    inputField,
                    button: buttonOptions,
                    confirmShortcutIsSendShortcut: true
                });
            }
            catch (err) {
                return;
            }
            const { value: text, entities } = getRichValueWithCaret(inputField.input, true, false);
            const newTextWithEntities = text ? { _: 'textWithEntities', text, entities } : undefined;
            if (factCheck && deepEqual(factCheck.text, newTextWithEntities)) {
                return;
            }
            this.managers.appMessagesManager.updateFactCheck(message.peerId, message.mid, newTextWithEntities).then(() => {
                toastNew({
                    langPackKey: text ? 'FactCheckEdited' : 'FactCheckDeleted'
                });
            });
        };
        this.createTranscriptionRatingSubmenu = async({middleware}) => {
            const buttons = [
                {
                    icon: 'up',
                    text: 'Chat.AudioTranscription.Good',
                    onClick: () => this.rateTranscription(true)
                },
                {
                    icon: 'down',
                    text: 'Chat.AudioTranscription.Bad',
                    onClick: () => this.rateTranscription(false)
                }
            ];
            if (!middleware()) {
                return ButtonMenu({buttons: []});
            }
            return ButtonMenu({buttons});
        };
        this.rateTranscription = (good) => {
            const message = this.message;
            this.managers.appMessagesManager.rateTranscribedAudio(message, good).then((rated) => {
                if (rated) {
                    toastNew({langPackKey: 'Chat.AudioTranscription.FeedbackTip'});
                }
            }).catch(noop);
        };
        this.onCopyClick = async() => {
            if (isSelectionEmpty()) {
                const { text, html } = this.selectedMessagesText;
                copyTextToClipboard(text, html);
            }
            else {
                getAppWindow().document.execCommand('copy');
                // cancelSelection();
            }
        };
        this.onCopyMediaClick = () => {
            copyMessageMediaWithFeedback({
                message: this.message,
                button: this.copyMediaButton
            });
        };
        this.onCopyAnchorLinkClick = () => {
            let href = this.target.href;
            href = href.replace(/^mailto:/, '');
            copyTextToClipboard(href);
        };
        this.onCopyLinkClick = () => {
            const { url, isPrivate } = this.linkToMessage;
            const key = isPrivate ? 'LinkCopiedPrivateInfo' : 'LinkCopied';
            toastNew({ langPackKey: key });
            copyTextToClipboard(url);
        };
        this.onMessageAuthorClick = async() => {
            const message = this.message;
            if(!message) return;
            try {
                const author = await this.managers.appMessagesManager.getMessageAuthor(message.peerId.toChatId(), message.mid);
                if(author) {
                    this.chat.appImManager.setInnerPeer({peerId: author.id.toPeerId(false)});
                }
            }
            catch(error) {
                toastNew({langPackKey: 'Error.AnError'});
            }
        };
        this.onPinClick = () => {
            PopupElement.createPopup(PopupPinMessage, this.messagePeerId, this.mid);
        };
        this.onUnpinClick = () => {
            PopupElement.createPopup(PopupPinMessage, this.messagePeerId, this.mid, true);
        };
        this.onRetractVote = () => {
            this.managers.appPollsManager.sendVote(this.message, []);
        };
        this.onStopPoll = () => {
            this.managers.appPollsManager.stopPoll(this.message);
        };
        this.onAddTaskClick = async() => {
            if (!rootScope.premium) {
                PopupPremium.show();
                return;
            }
            showChecklistPopup({
                chat: this.chat,
                editMessage: this.message,
                appending: true
            });
        };
        this.onForwardClick = async() => {
            if (this.chat.selection.isSelecting) {
                simulateClickEvent(this.chat.selection.selectionForwardBtn);
            }
            else {
                const peerId = this.messagePeerId;
                const mids = this.isTargetAGroupedItem ? [this.mid] : await this.chat.getMidsByMid(peerId, this.mid);
                showForwardPopup({
                    [peerId]: mids
                });
            }
        };
        this.onUgramHistoryClick = () => {
            showUgramMessageHistoryPopup({
                managers: this.managers,
                peerId: this.messagePeerId,
                mid: this.isTargetAGroupedItem ? this.mid : this.message.mid
            });
        };
        this.onCopyMessageShotClick = async() => {
            try {
                await copyMessageShot(this.bubble);
                toastNew({ langPackKey: 'Ugram.MessageShot.Copied' });
            }
            catch (error) {
                toastNew({ langPackKey: 'Ugram.MessageShot.Failed' });
                return false;
            }
        };
        this.onSaveMessageShotClick = async() => {
            try {
                await downloadMessageShot(this.bubble, buildMessageShotFilename(this.messagePeerId, this.isTargetAGroupedItem ? this.mid : this.message.mid));
            }
            catch (error) {
                toastNew({ langPackKey: 'Ugram.MessageShot.Failed' });
                return false;
            }
        };
        this.onShareToBridgeTargetClick = async(target) => {
            try {
                await shareTelegramMessageTo(target, {
                    message: this.message,
                    peerId: this.messagePeerId,
                    selectedText: this.isTextSelected ? (window.getSelection?.()?.toString?.() || '') : '',
                    linkUrl: this.isAnchorTarget ? this.target?.href : undefined
                });
            }
            catch (error) {
                console.warn('Failed to share Telegram message via bridge:', error);
            }
        };
        this.onSelectClick = () => {
            this.chat.selection.toggleByElement(findUpClassName(this.target, 'grouped-item') || findUpClassName(this.target, 'bubble'));
        };
        this.onClearSelectionClick = () => {
            this.chat.selection.cancelSelection();
        };
        this.onDeleteClick = async() => {
            if (this.chat.selection.isSelecting) {
                simulateClickEvent(this.chat.selection.selectionDeleteBtn);
                return;
            }
            const { message } = this;
            const { peerId, mid } = message;
            // if(TEST_BUBBLES_DELETION) {
            //   return this.chat.bubbles.deleteMessagesByIds(await this.chat.getMidsByMid(mid), true);
            // }
            PopupElement.createPopup(PopupDeleteMessages, peerId, this.isTargetAGroupedItem ? [mid] : await this.chat.getMidsByMid(peerId, mid), this.chat.type);
        };
        this.onQuoteClick = async() => {
            var _a;
            const messageWithText = this.getMessageWithText();
            const { peerId } = messageWithText;
            let { text: value, entities = [], offset: startIndex } = this.getQuotedText();
            const appConfig = await this.managers.apiManager.getAppConfig();
            let maxLength = (_a = appConfig.quote_length_max) !== null && _a !== void 0 ? _a : 1024;
            const whitespaceLength = value.length - value.trimEnd().length;
            if (whitespaceLength) { // * fix whitespace
                maxLength = Math.min(value.length - whitespaceLength, maxLength);
            }
            if (value.length > maxLength) { // * fix overflow
                value = value.slice(0, maxLength);
                entities = entities // * fix length for entities
                    .filter((entity) => entity.offset < maxLength)
                    .map((entity) => {
                    if ((entity.offset + entity.length) > maxLength) {
                        entity.length = maxLength - entity.offset;
                    }
                    return entity;
                });
            }
            const quote = {
                text: value,
                entities: entities.length ? entities : undefined,
                offset: startIndex
            };
            const replyTo = this.chat.input.getChatInputReplyToFromMessage(messageWithText, quote);
            if (!(await this.chat.canSend())) {
                replyTo.replyToPeerId = peerId;
                this.chat.input.createReplyPicker(replyTo);
                return;
            }
            this.chat.input.initMessageReply(replyTo);
        };
        this.onStatisticsClick = () => {
            this.chat.topbar.appSidebarRight.createTab(AppStatisticsTab).open(this.messagePeerId.toChatId(), this.mid);
            this.chat.topbar.appSidebarRight.toggleSidebar(true);
        };
        this.canViewMessageStatistics = async() => {
            return (await this.managers.appPeersManager.isBroadcast(this.messagePeerId)) &&
                (await this.managers.appProfileManager.canViewStatistics(this.messagePeerId)) &&
                !this.message.pFlags.is_outgoing;
        };
        this.getPollVoteRestrictionsText = async() => {
            var _a, _b;
            const media = ((_a = this.message) === null || _a === void 0 ? void 0 : _a._) === 'message' && this.message.media;
            if (!media || media._ !== 'messageMediaPoll' || media.poll.pFlags.closed)
                return;
            const poll = media.poll;
            const result = document.createElement('span');
            const appendRestriction = (restriction) => {
                if (result.childNodes.length)
                    result.append('\n');
                result.append(i18n(restriction.langPackKey, restriction.langPackArguments));
            };
            if (poll.pFlags.subscribers_only) {
                const sourcePeerId = getPollVoteRestrictionPeerId(this.message);
                const isBroadcast = sourcePeerId.isAnyChat() && (await this.managers.appPeersManager.isBroadcast(sourcePeerId));
                const peerName = isBroadcast ? await getPeerTitle({
                    peerId: sourcePeerId,
                    plainText: true,
                    managers: this.managers,
                    useManagers: true
                }) : undefined;
                appendRestriction(getPollVoteRestrictionText(poll, peerName ? 'subscribersOnly' : 'subscribersJoinedTooRecently', peerName));
            }
            if ((_b = poll.countries_iso2) === null || _b === void 0 ? void 0 : _b.length) {
                appendRestriction(getPollVoteRestrictionText(poll, 'countries'));
            }
            return result.childNodes.length ? result : undefined;
        };
        this.canViewPollStatistics = () => {
            return canViewPollStatisticsForMessage(this.message, ![ChatType.Logs, ChatType.Static, ChatType.Scheduled].includes(this.chat.type));
        };
        this.onPollStatisticsClick = () => {
            this.chat.topbar.appSidebarRight.createTab(AppStatisticsTab).open(this.messagePeerId, this.mid, undefined, 'poll');
            this.chat.topbar.appSidebarRight.toggleSidebar(true);
        };
        this.listenerSetter = new ListenerSetter();
        this.attachListenerSetter = new ListenerSetter();
        this.middleware = getMiddleware();
    }
    attachTo(element) {
        this.attachListenerSetter.removeAll();
        if (IS_TOUCH_SUPPORTED /*  && false */) {
            // Reaction taps are handled by the inner bubbles delegate, which stops
            // the synthetic mousedown before it reaches this container. Listen to
            // touchstart in capture phase so a real hold can still open the same
            // reaction-specific menu without changing the normal tap behavior.
            attachContextMenuListener({
                element,
                callback: (e) => {
                    if (!this.chat.selection.isSelecting &&
                        e.target.closest('reaction-element')) {
                        this.onContextMenu(e);
                        const options = {
                            capture: true,
                            once: true
                        };
                        const listenerSetter = this.attachListenerSetter;
                        function onTouchEnd(e) {
                            listenerSetter.removeManual(element, 'touchcancel', onTouchCancel, options);
                            cancelEvent(e);
                        }
                        function onTouchCancel() {
                            listenerSetter.removeManual(element, 'touchend', onTouchEnd, options);
                        }
                        listenerSetter.add(element)('touchend', onTouchEnd, options);
                        listenerSetter.add(element)('touchcancel', onTouchCancel, options);
                    }
                },
                listenerSetter: this.attachListenerSetter,
                listenerOptions: { capture: true }
            });
            attachClickEvent(element, (e) => {
                if (this.chat.selection.isSelecting) {
                    return;
                }
                this.chat.log('touchend', e);
                const badSelectors = [
                    '.name',
                    '.peer-title',
                    '.reply',
                    '.document',
                    'audio-element',
                    // 'avatar-element',
                    'a',
                    '.bubble-beside-button',
                    'replies-element',
                    '[data-saved-from]:not(.bubble)',
                    'poll-element',
                    '.attachment',
                    '.reply-markup-button',
                    '.bubble-view-button',
                    '.webpage',
                    '.bubbles-group-avatar',
                    '.bubble-service-button'
                ];
                const good = !e.target.closest(badSelectors.join(', '));
                if (good) {
                    cancelEvent(e);
                    // onContextMenu((e as TouchEvent).changedTouches[0]);
                    // onContextMenu((e as TouchEvent).changedTouches ? (e as TouchEvent).changedTouches[0] : e as MouseEvent);
                    this.onContextMenu(e);
                }
            }, { listenerSetter: this.attachListenerSetter });
        }
        else
            attachContextMenuListener({
                element,
                callback: this.onContextMenu,
                listenerSetter: this.attachListenerSetter
            });
        // * handle message deletion
        this.attachListenerSetter.add(rootScope)('history_delete', ({ peerId, msgs }) => {
            if (peerId !== this.chat.peerId) {
                return;
            }
            if (this.mid && msgs.has(this.mid)) {
                contextMenuController.close();
                return;
            }
            if (this.chat.selection.isSelecting && this.selectedMessages) {
                const hasDeletedSelectedMessage = this.selectedMessages.some((message) => msgs.has(message.mid));
                if (hasDeletedSelectedMessage) {
                    contextMenuController.close();
                    return;
                }
            }
            if (this.groupedMessages) {
                const hasDeletedGroupedMessage = this.groupedMessages.some((message) => msgs.has(message.mid));
                if (hasDeletedGroupedMessage) {
                    contextMenuController.close();
                }
            }
        });
        this.attachListenerSetter.add(rootScope)('ephemeral_history_delete', ({ peerId, msgs }) => {
            var _a;
            if (peerId !== this.chat.peerId) {
                return;
            }
            if (this.mid && msgs.has(this.mid)) {
                contextMenuController.close();
                return;
            }
            if ((_a = this.groupedMessages) === null || _a === void 0 ? void 0 : _a.some((message) => msgs.has(message.mid))) {
                contextMenuController.close();
            }
        });
    }
    async openReactionContextMenu(reactionElement, reactionsElement) {
        this.cleanup();
        const middleware = this.middleware.get();
        const reactionListenerSetter = new ListenerSetter();
        const context = reactionsElement.getContext();
        const appDocument = getAppWindow().document;
        let pending = true;
        const cancelPending = () => {
            if (pending && middleware()) {
                this.middleware.clean();
            }
        };
        const removePendingListeners = () => {
            appDocument.removeEventListener('pointerdown', cancelPending, true);
            appDocument.removeEventListener('keydown', cancelPending, true);
        };
        appDocument.addEventListener('pointerdown', cancelPending, { capture: true, once: true });
        appDocument.addEventListener('keydown', cancelPending, { capture: true, once: true });
        middleware.onClean(removePendingListeners);
        reactionListenerSetter.add(rootScope)('history_delete', ({ peerId, msgs }) => {
            if (peerId !== context.peerId || !msgs.has(context.mid)) {
                return;
            }
            if (pending) {
                this.middleware.clean();
            }
            else {
                contextMenuController.close();
            }
        });
        let result;
        try {
            result = await createReactionContextMenu({
                chat: this.chat,
                managers: this.managers,
                reactionElement,
                reactionsElement,
                middleware,
                listenerSetter: reactionListenerSetter
            });
        }
        catch (err) {
            reactionListenerSetter.removeAll();
            if (middleware()) {
                this.middleware.clean();
            }
            return;
        }
        finally {
            pending = false;
            removePendingListeners();
        }
        if (!middleware() || !result || contextMenuController.isOpened()) {
            result === null || result === void 0 ? void 0 : result.destroy();
            reactionListenerSetter.removeAll();
            return;
        }
        const { element, destroy } = result;
        this.element = element;
        element.id = 'reaction-contextmenu';
        getOverlayRoot().append(element);
        const bubble = reactionElement.closest('.bubble');
        const alignment = (bubble === null || bubble === void 0 ? void 0 : bubble.classList.contains('is-in')) ? 'start' : 'end';
        positionFloatingMenu(reactionElement.getBoundingClientRect(), element, `top-${alignment}`, [0, 8]);
        contextMenuController.openBtnMenu(element, () => {
            this.element = undefined;
            reactionListenerSetter.removeAll();
            this.middleware.clean();
            setTimeout(destroy, 300);
        }, reactionElement);
    }
    highlightPollAnswer() {
        var _a, _b;
        if (!this.pollAnswer || !this.bubble)
            return;
        const bubbleContext = this.chat.bubbles.contexts.get(this.bubble);
        if (!(bubbleContext === null || bubbleContext === void 0 ? void 0 : bubbleContext.pollMessageContentControls))
            return;
        (_b = (_a = bubbleContext.pollMessageContentControls).highlightAnswer) === null || _b === void 0 ? void 0 : _b.call(_a, this.pollAnswer.idx);
        return () => {
            var _a, _b;
            (_b = (_a = bubbleContext.pollMessageContentControls).highlightAnswer) === null || _b === void 0 ? void 0 : _b.call(_a, null);
        };
    }
    cleanup() {
        this.listenerSetter.removeAll();
        this.reactionsMenu && this.reactionsMenu.cleanup();
        this.middleware.clean();
    }
    destroy() {
        this.cleanup();
        this.attachListenerSetter.removeAll();
    }
    async filterButtons(buttons) {
        return filterAsync(buttons, async(button) => {
            let good;
            if ((this.isSponsored && !button.isSponsored) || (!this.isSponsored && button.isSponsored)) {
                return false;
            }
            // if((appImManager.chatSelection.isSelecting && !button.withSelection) || (button.withSelection && !appImManager.chatSelection.isSelecting)) {
            if (this.chat.selection.isSelecting && !button.withSelection) {
                good = false;
            }
            else {
                good = this.isOverBubble || IS_TOUCH_SUPPORTED || true ?
                    await button.verify() :
                    button.notDirect && (await button.verify()) && button.notDirect();
            }
            return !!good;
        });
    }
    setButtons() {
        var _a, _b, _c;
        if (this.chat.type === ChatType.Logs) {
            this.buttons = [
                {
                    icon: 'copy',
                    text: 'Copy',
                    onClick: this.onCopyClick,
                    verify: () => !!this.selectedMessagesText
                },
                {
                    icon: 'download',
                    text: 'DownloadMedia',
                    onClick: () => {
                        const media = getMediaFromMessage(this.messageFromLog, true);
                        if (!media)
                            return;
                        appDownloadManager.downloadToDisc({ media, queueId: this.chat.bubbles.lazyLoadQueue.queueId });
                    },
                    verify: () => this.messageFromLog && !!getMediaFromMessage(this.messageFromLog)
                }
            ];
            return;
        }
        if (this.isTag) {
            const tagTitle = this.reactionElement.findTitle();
            const reactionCount = this.reactionElement.reactionCount;
            const renameTitle = tagTitle ? 'SavedTagRenameTag' : 'SavedTagLabelTag';
            this.buttons = [{
                    icon: 'tag_filter',
                    text: 'SavedTagFilterByTag',
                    onClick: () => {
                        this.chat.initSearch({ reaction: reactionCount.reaction });
                    },
                    verify: () => true
                }, {
                    icon: 'tag_name',
                    text: renameTitle,
                    onClick: async() => {
                        const inputField = new InputField({
                            maxLength: 12,
                            label: 'SavedTagLabelPlaceholder'
                        });
                        tagTitle && inputField.setOriginalValue(tagTitle);
                        await confirmationPopup({
                            titleLangKey: renameTitle,
                            descriptionLangKey: 'SavedTagLabelTagText',
                            button: {
                                langKey: 'Save'
                            },
                            inputField
                        });
                        this.managers.appReactionsManager.updateSavedReactionTag(reactionCount.reaction, inputField.value);
                    },
                    verify: () => true
                }, {
                    icon: 'tag_crossed',
                    text: 'SavedTagRemoveTag',
                    onClick: () => {
                        this.chat.sendReaction({ message: this.message, reaction: reactionCount.reaction });
                    },
                    verify: () => true,
                    danger: true
                }, {
                    // icon: 'smile',
                    text: 'Loading',
                    onClick: () => {
                        this.emojiInputsPromise.then((inputs) => {
                            showStickersPopup(inputs, true, this.chat.input);
                        });
                    },
                    verify: () => reactionCount.reaction._ === 'reactionCustomEmoji',
                    localName: 'emojis'
                }];
            return;
        }
        if (this.avatarPeerId !== undefined) {
            const openPeer = () => {
                this.chat.appImManager.setInnerPeer({
                    peerId: this.avatarPeerId,
                    stack: this.chat.appImManager.getStackFromElement(this.target)
                });
            };
            this.buttons = [{
                    icon: 'message',
                    text: 'SendMessage',
                    onClick: openPeer,
                    verify: () => this.chat.peerId !== this.avatarPeerId && this.avatarPeerId.isUser()
                }, {
                    icon: 'newgroup',
                    text: 'OpenGroup2',
                    onClick: openPeer,
                    verify: () => this.chat.peerId !== this.avatarPeerId && this.managers.appPeersManager.isAnyGroup(this.avatarPeerId)
                }, {
                    icon: 'newchannel',
                    text: 'OpenChannel2',
                    onClick: openPeer,
                    verify: () => this.chat.peerId !== this.avatarPeerId && this.managers.appPeersManager.isBroadcast(this.avatarPeerId)
                }, {
                    icon: 'mention',
                    text: 'Mention',
                    onClick: () => {
                        this.chat.input.mentionUser(this.avatarPeerId, false);
                    },
                    verify: () => /* this.avatarPeerId.isUser() &&  */ this.chat.canSend('send_plain')
                }, {
                    icon: 'search',
                    text: 'Search',
                    onClick: () => {
                        this.chat.initSearch({ filterPeerId: this.avatarPeerId });
                    },
                    verify: () => this.chat.isAnyGroup
                }];
            return;
        }
        const isGif = (() => {
            var _a;
            const doc = (_a = this.message.media) === null || _a === void 0 ? void 0 : _a.document;
            const isGif = (doc === null || doc === void 0 ? void 0 : doc.type) === 'gif';
            return isGif;
        })();
        const verifyFavoriteSticker = async(toAdd) => {
            var _a;
            const doc = (_a = this.message.media) === null || _a === void 0 ? void 0 : _a.document;
            if (!(doc === null || doc === void 0 ? void 0 : doc.sticker) && !isGif) {
                return false;
            }
            const favedStickers = isGif ? getCachedSavedGifs() : getCachedFavedStickers();
            if (!favedStickers) {
                void (isGif ? savedGifsStore.request() : favedStickersStore.request());
                return false;
            }
            const found = favedStickers.some((_doc) => _doc.id === doc.id);
            return toAdd ? !found : found;
        };
        const self = this;
        const pollVoteRestrictionsButton = {
            onClick: noop,
            keepOpen: true,
            secondary: true,
            separatorDown: true,
            className: 'is-static',
            verify: async() => {
                const textElement = await this.getPollVoteRestrictionsText();
                if (!textElement)
                    return false;
                pollVoteRestrictionsButton.textElement = textElement;
                return true;
            }
        };
        this.buttons = [pollVoteRestrictionsButton, {
                // secondary: true,
                onClick: () => {
                    if (this.canViewReadTime === false) {
                        PopupElement.createPopup(PopupToggleReadDate, this.peerId, 'readTime');
                    }
                },
                verify: () => this.peerId.isUser() && this.managers.appMessagesManager.canViewMessageReadParticipants(this.message),
                notDirect: () => true,
                localName: 'views',
                checkForClose: () => {
                    return this.canViewReadTime !== undefined;
                }
            }, createSubmenuTrigger({
                options: {
                    icon: 'more',
                    get regularText() { return self.checklistItem ? wrapEmojiTextWithEntities(self.checklistItem.item.title) : undefined; },
                    verify: () => this.checklistItem !== undefined,
                    separatorDown: true
                },
                createSubmenu: this.createChecklistItemSubmenu
            }), createSubmenuTrigger({
                options: {
                    icon: 'more',
                    get regularText() {
                        if (!self.pollAnswer)
                            return undefined;
                        const truncated = truncateTextWithEntities(self.pollAnswer.value.text.text, self.pollAnswer.value.text.entities, 24);
                        return wrapEmojiTextWithEntities(Object.assign({ _: 'textWithEntities' }, truncated));
                    },
                    verify: () => this.pollAnswer !== undefined,
                    separatorDown: true
                },
                createSubmenu: this.createPollAnswerSubmenu
            }), {
                icon: 'send2',
                text: 'MessageScheduleSend',
                onClick: this.onSendScheduledClick,
                verify: () => this.chat.type === ChatType.Scheduled && !this.message.pFlags.is_outgoing
            }, {
                icon: 'send2',
                text: 'Message.Context.Selection.SendNow',
                onClick: this.onSendScheduledClick,
                verify: () => this.chat.type === ChatType.Scheduled &&
                    this.isSelected &&
                    !this.chat.selection.selectionSendNowBtn.hasAttribute('disabled'),
                notDirect: () => true,
                withSelection: true
            }, {
                icon: 'schedule',
                text: 'MessageScheduleEditTime',
                onClick: () => {
                    this.chat.input.scheduleSending(() => {
                        assumeType(this.message);
                        this.managers.appMessagesManager.editMessage(this.message, this.message.message, {
                            scheduleDate: this.chat.input.scheduleDate,
                            scheduleRepeatPeriod: this.chat.input.scheduleRepeatPeriod,
                            entities: this.message.entities
                        });
                        this.chat.input.onMessageSent(false, false);
                    }, new Date(this.message.date * 1000), this.message.schedule_repeat_period);
                },
                verify: () => this.chat.type === ChatType.Scheduled
            }, {
                icon: 'message_quote',
                text: 'Quote',
                onClick: this.onQuoteClick,
                verify: async() => {
                    return !isEphemeralMessage(this.message) &&
                        !this.message.pFlags.is_outgoing &&
                        !!this.chat.input.messageInput &&
                        !!this.message.message &&
                        this.isTextSelected &&
                        !this.isTextFromMultipleMessagesSelected &&
                        (!this.chat.peerTranslation.enabled() || this.message.pFlags.out) &&
                        (this.chat.bubbles.canForward(this.message) || this.chat.canSend()) &&
                        (() => {
                            const { date } = getMarkupInSelection(['date'], true);
                            return !date.elements[0] || isNodeFullyInsideRange(getAppWindow().getSelection().getRangeAt(0), date.elements[0].firstChild);
                        })();
                }
            }, {
                icon: 'reply',
                text: 'Reply',
                onClick: this.onReplyClick,
                verify: async() => {
                    return !this.isLegacy &&
                        !(isEphemeralMessage(this.message) && this.message.pFlags.out) &&
                        // await this.chat.canSend() &&
                        !this.message.pFlags.is_outgoing &&
                        !!this.chat.input.messageInput &&
                        this.chat.type !== ChatType.Scheduled &&
                        (this.chat.bubbles.canForward(this.message) || this.chat.canSend());
                } /* ,
              cancelEvent: true */
            }, {
                icon: 'bubblereply',
                text: 'ViewReplies',
                textArgs: [(_b = (_a = this.message) === null || _a === void 0 ? void 0 : _a.replies) === null || _b === void 0 ? void 0 : _b.replies],
                onClick: () => {
                    this.chat.appImManager.openThread({
                        peerId: this.message.peerId,
                        threadId: this.message.mid,
                        lastMsgId: 0
                    });
                },
                verify: () => {
                    var _a;
                    if (this.chat.threadId)
                        return false;
                    const replies = (_a = this.message) === null || _a === void 0 ? void 0 : _a.replies;
                    return !!(replies && !replies.pFlags.comments && replies.replies);
                }
            }, {
                icon: 'bubblereply',
                text: 'ViewAllReplies',
                onClick: () => {
                    this.chat.appImManager.openThread({
                        peerId: this.message.peerId,
                        threadId: this.message.reply_to.reply_to_top_id,
                        lastMsgId: this.message.mid
                    });
                },
                verify: () => {
                    var _a, _b;
                    if (this.chat.threadId)
                        return false;
                    const replies = (_a = this.message) === null || _a === void 0 ? void 0 : _a.replies;
                    const replyTo = (_b = this.message) === null || _b === void 0 ? void 0 : _b.reply_to;
                    return !!(!replies && (replyTo === null || replyTo === void 0 ? void 0 : replyTo.reply_to_top_id));
                }
            }, {
                icon: isGif ? 'gifs' : 'favourites',
                text: isGif ? 'SaveToGIFs' : 'AddToFavorites',
                onClick: this.onFaveStickerClick.bind(this, false),
                verify: () => verifyFavoriteSticker(true)
            }, {
                icon: isGif ? 'crossgif' : 'crossstar',
                text: isGif ? 'Message.Context.RemoveGif' : 'DeleteFromFavorites',
                onClick: this.onFaveStickerClick.bind(this, true),
                verify: () => verifyFavoriteSticker(false)
            }, {
                icon: 'edit',
                text: 'Edit',
                onClick: this.onEditClick,
                verify: async() => {
                    var _a, _b, _c;
                    return (await this.managers.appMessagesManager.canEditMessage(this.message, 'text')) &&
                        !!this.chat.input.messageInput ||
                        (this.message._ === 'message' && ((_a = this.message.pFlags) === null || _a === void 0 ? void 0 : _a.out) && this.message.suggested_post && !((_b = this.message.suggested_post.pFlags) === null || _b === void 0 ? void 0 : _b.accepted) && !((_c = this.message.suggested_post.pFlags) === null || _c === void 0 ? void 0 : _c.rejected));
                }
            }, {
                icon: 'brush',
                text: getEditMediaLangKey(this.message),
                onClick: this.onEditMediaClick,
                verify: async() => canEditMessageMediaWithEditor(this.message) &&
                    !!this.chat.input.messageInput &&
                    await this.managers.appMessagesManager.canEditMessage(this.message, 'text')
            }, {
                icon: 'plusround',
                text: 'ChecklistAddTasks',
                onClick: this.onAddTaskClick,
                verify: async() => {
                    var _a;
                    if (this.message._ !== 'message' || ((_a = this.message.media) === null || _a === void 0 ? void 0 : _a._) !== 'messageMediaToDo')
                        return false;
                    if (this.message.pFlags.is_outgoing)
                        return false;
                    return this.message.pFlags.out || this.message.media.todo.pFlags.others_can_append;
                } /* ,
                cancelEvent: true */
            }, {
                icon: 'factcheck',
                text: ((_c = this.mainMessage) === null || _c === void 0 ? void 0 : _c.factcheck) ? 'EditFactCheck' : 'AddFactCheck',
                onClick: this.onEditFactCheckClick,
                verify: () => this.mainMessage && this.managers.appMessagesManager.canUpdateFactCheck(this.mainMessage.peerId, this.mainMessage.mid)
            }, {
                icon: 'copy',
                text: 'Copy',
                onClick: this.onCopyClick,
                verify: () => (isEphemeralMessage(this.message) || !this.noForwards) &&
                    !!this.message.message &&
                    !this.isTextSelected &&
                    (!this.isAnchorTarget || this.message.message !== this.target.innerText)
            }, {
                icon: 'copy',
                text: 'Ugram.MessageShot.Copy',
                onClick: this.onCopyMessageShotClick,
                verify: () => !this.noForwards && !!this.bubble && !this.isTextSelected
            }, {
                icon: 'download',
                text: 'Ugram.MessageShot.Save',
                onClick: this.onSaveMessageShotClick,
                verify: () => !this.noForwards && !!this.bubble && !this.isTextSelected
            }, {
                icon: 'forward',
                text: 'Ugram.Bridge.ShareToX',
                onClick: () => this.onShareToBridgeTargetClick('x'),
                verify: () => !this.noForwards && !!this.message
            }, {
                icon: 'forward',
                text: 'Ugram.Bridge.ShareToWhatsApp',
                onClick: () => this.onShareToBridgeTargetClick('whatsapp'),
                verify: () => !this.noForwards && !!this.message
            }, {
                icon: 'forward',
                text: 'Ugram.Bridge.ShareToReddit',
                onClick: () => this.onShareToBridgeTargetClick('reddit'),
                verify: () => !this.noForwards && !!this.message
            }, {
                icon: 'copy',
                text: 'Chat.CopySelectedText',
                onClick: this.onCopyClick,
                verify: () => (isEphemeralMessage(this.message) || !this.noForwards) &&
                    !!this.message.message &&
                    this.isTextSelected
            }, this.copyMediaButton = {
                icon: 'copy',
                text: 'MediaViewer.Context.Copy',
                onClick: this.onCopyMediaClick,
                verify: () => ChatContextMenu.canCopyMedia(this.message, this.target, this.noForwards, this.chat.container),
                keepOpen: true
            }, {
                icon: 'search',
                text: 'Chat.SearchSelected',
                onClick: () => {
                    const selection = getAppWindow().getSelection();
                    this.chat.initSearch({ query: selection.toString() });
                },
                verify: () => !!this.message.message && this.isTextSelected
            }, {
                icon: 'copy',
                text: 'Message.Context.Selection.Copy',
                onClick: this.onCopyClick,
                verify: async() => {
                    var _a;
                    if (!this.isSelected ||
                        (this.noForwards && !((_a = this.selectedMessages) === null || _a === void 0 ? void 0 : _a.every(isEphemeralMessage)))) {
                        return false;
                    }
                    for (const [peerId, mids] of this.chat.selection.selectedMids) {
                        const storageKey = `${peerId}_${this.chat.type === ChatType.Scheduled ? 'scheduled' : 'history'}`;
                        for (const mid of mids) {
                            const message = (await this.managers.appMessagesManager.getMessageFromStorage(storageKey, mid));
                            if (!!message.message) {
                                return true;
                            }
                        }
                    }
                    return false;
                },
                notDirect: () => true,
                withSelection: true
            }, {
                icon: 'copy',
                text: this.isEmailTarget ? 'Text.Context.Copy.Email' : 'CopyLink',
                onClick: this.onCopyAnchorLinkClick,
                verify: () => this.isAnchorTarget,
                withSelection: true
            }, {
                icon: 'copy',
                text: 'Text.Context.Copy.Username',
                onClick: () => {
                    copyTextToClipboard(this.target.textContent);
                },
                verify: () => this.isUsernameTarget,
                withSelection: true
            }, {
                icon: 'copy',
                text: 'Text.Context.Copy.Hashtag',
                onClick: () => {
                    copyTextToClipboard(this.target.textContent);
                },
                verify: () => this.target.classList.contains('anchor-hashtag'),
                withSelection: true
            }, createSubmenuTrigger({
                options: {
                    icon: 'transcribe',
                    text: 'Chat.AudioTranscription.Rate',
                    verify: () => {
                        const state = this.managers.appMessagesManager.getTranscriptionState(this.message);
                        return !!state && !state.rated;
                    },
                    separatorDown: true
                },
                createSubmenu: this.createTranscriptionRatingSubmenu
            }), {
                icon: 'premium_translate',
                text: 'TranslateMessage',
                onClick: async() => {
                    var _a;
                    // save values as they're removed immediately (while the promise is awaited)
                    const peerId = this.peerId;
                    const message = this.message;
                    const messageLanguage = this.messageLanguage;
                    const isTextSelected = this.isTextSelected;
                    if (!this.chat.peerTranslation.canTranslate(true)) {
                        PopupPremium.show({ feature: 'translations' });
                    }
                    else {
                        let textWithEntities;
                        if (isTextSelected) {
                            const { text, entities } = this.getQuotedText();
                            textWithEntities = { _: 'textWithEntities', text, entities };
                        }
                        if ((message === null || message === void 0 ? void 0 : message._) === 'message' && ((_a = message.media) === null || _a === void 0 ? void 0 : _a._) === 'messageMediaPoll') {
                            textWithEntities = await this.getPollTextWithEntities(message);
                        }
                        const { openTranslatePopup } = await import('@components/popups/translate');
                        openTranslatePopup({
                            peerId: textWithEntities ? peerId : message.peerId,
                            textWithEntities,
                            message: textWithEntities ? undefined : message,
                            detectedLanguage: messageLanguage
                        });
                    }
                },
                verify: () => !!this.messageLanguage
            }, {
                icon: 'link',
                text: 'MessageContext.CopyMessageLink1',
                onClick: this.onCopyLinkClick,
                verify: async() => {
                    return !isEphemeralMessage(this.message) &&
                        !this.isLegacy &&
                        (await this.managers.appPeersManager.isChannel(this.peerId)) &&
                        !this.chat.isMonoforum &&
                        !this.message.pFlags.is_outgoing;
                }
            }, {
                icon: 'pin',
                text: 'Message.Context.Pin',
                onClick: this.onPinClick,
                verify: async() => {
                    return !isEphemeralMessage(this.message) &&
                        !this.isLegacy &&
                        !this.chat.isMonoforum &&
                        !this.message.pFlags.is_outgoing &&
                        this.message._ !== 'messageService' &&
                        !this.message.pFlags.pinned &&
                        (await this.managers.appPeersManager.canPinMessage(this.message.peerId)) &&
                        this.chat.type !== ChatType.Scheduled &&
                        !useIsFrozen();
                }
            }, {
                icon: 'unpin',
                text: 'Message.Context.Unpin',
                onClick: this.onUnpinClick,
                verify: async() => {
                    return !isEphemeralMessage(this.message) &&
                        this.message.pFlags.pinned &&
                        (await this.managers.appPeersManager.canPinMessage(this.message.peerId)) &&
                        !useIsFrozen();
                }
            }, {
                icon: 'download',
                text: 'MediaViewer.Context.Download',
                onClick: () => ChatContextMenu.onDownloadClick(this.message, isEphemeralMessage(this.message) ? false : this.noForwards, this.chat.container),
                verify: () => ChatContextMenu.canDownload(this.message, this.target, isEphemeralMessage(this.message) ? false : this.noForwards, this.chat.container)
            }, {
                icon: 'checkretract',
                text: 'Chat.Poll.Unvote',
                onClick: this.onRetractVote,
                verify: () => {
                    var _a, _b;
                    const poll = (_a = this.message.media) === null || _a === void 0 ? void 0 : _a.poll;
                    if ((poll === null || poll === void 0 ? void 0 : poll.pFlags.closed) || !((_b = poll === null || poll === void 0 ? void 0 : poll.chosenIndexes) === null || _b === void 0 ? void 0 : _b.length))
                        return false;
                    return !poll.pFlags.revoting_disabled;
                } /* ,
                cancelEvent: true */
            }, {
                icon: 'stop',
                text: 'Chat.Poll.Stop',
                onClick: this.onStopPoll,
                verify: async() => {
                    var _a;
                    const poll = (_a = this.message.media) === null || _a === void 0 ? void 0 : _a.poll;
                    return (await this.managers.appMessagesManager.canEditMessage(this.message, 'poll')) &&
                        poll &&
                        !poll.pFlags.closed &&
                        !this.message.pFlags.is_outgoing;
                } /* ,
                cancelEvent: true */
            }, {
                icon: 'statistics',
                text: 'ViewStatistics',
                onClick: this.onStatisticsClick,
                verify: this.canViewMessageStatistics
            }, {
                icon: 'statistics',
                text: 'PollStats.View',
                onClick: this.onPollStatisticsClick,
                verify: async() => { return this.canViewPollStatistics() && !(await this.canViewMessageStatistics()); }
            }, {
                icon: 'forward',
                text: 'Forward',
                onClick: this.onForwardClick, // let forward the message if it's outgoing but not ours (like a changelog)
                verify: () => !isEphemeralMessage(this.message) &&
                    !this.noForwards &&
                    this.chat.type !== ChatType.Scheduled &&
                    (!this.message.pFlags.is_outgoing || this.message.fromId === SERVICE_PEER_ID) &&
                    this.message._ !== 'messageService'
            }, {
                icon: 'recent',
                text: 'Ugram.History.Show',
                onClick: this.onUgramHistoryClick,
                verify: () => this.managers.appUgramManager.hasMessageHistory(this.messagePeerId, this.isTargetAGroupedItem ? this.mid : this.message.mid)
            }, {
                icon: 'user',
                text: 'ChatMessageAuthor',
                onClick: this.onMessageAuthorClick,
                verify: async() => {
                    const message = this.message;
                    return !!this.chat.isMonoforum &&
                        !!this.chat.canManageDirectMessages &&
                        message?._ === 'message' &&
                        !!message.fromId?.isAnyChat() &&
                        await this.managers.appPeersManager.isChannel(message.fromId);
                }
            }, {
                icon: 'forward',
                text: 'Message.Context.Selection.Forward',
                onClick: this.onForwardClick,
                verify: () => this.chat.selection.selectionForwardBtn &&
                    this.isSelected &&
                    !this.chat.selection.selectionForwardBtn.hasAttribute('disabled'),
                notDirect: () => true,
                withSelection: true
            }, {
                icon: 'download',
                text: 'Message.Context.Selection.Download',
                onClick: () => {
                    var _a;
                    return ChatContextMenu.onDownloadClick(this.selectedMessages, ((_a = this.selectedMessages) === null || _a === void 0 ? void 0 : _a.every(isEphemeralMessage)) ? false : this.noForwards, this.chat.container);
                },
                verify: () => this.selectedMessages && ChatContextMenu.canDownload(this.selectedMessages, undefined, this.selectedMessages.every(isEphemeralMessage) ? false : this.noForwards, this.chat.container),
                withSelection: true
            }, {
                icon: 'flag',
                text: 'ReportChat',
                onClick: () => {
                    const { selection } = this.chat;
                    const selectedMids = selection.isSelecting && this.isSelected ? selection.selectedMids.get(this.messagePeerId) : undefined;
                    showMessageReport(this.messagePeerId, (selectedMids === null || selectedMids === void 0 ? void 0 : selectedMids.size) ? [...selectedMids] : [this.mid], (selectedMids === null || selectedMids === void 0 ? void 0 : selectedMids.size) ? () => selection.cancelSelection() : undefined);
                },
                verify: () => !this.message.pFlags.out &&
                    this.message._ === 'message' &&
                    !this.message.pFlags.is_outgoing &&
                    (isEphemeralMessage(this.message) ?
                        !this.chat.selection.isSelecting :
                        this.managers.appPeersManager.isChannel(this.messagePeerId)),
                notDirect: () => true,
                withSelection: true
            }, {
                icon: 'select',
                text: 'Message.Context.Select',
                onClick: this.onSelectClick,
                verify: () => !this.message.action && !this.isSelected && this.isSelectable,
                notDirect: () => true,
                withSelection: true
            }, {
                icon: 'select',
                text: 'Message.Context.Selection.Clear',
                onClick: this.onClearSelectionClick,
                verify: () => this.isSelected,
                notDirect: () => true,
                withSelection: true
            }, {
                onClick: () => {
                    if (this.viewerPeerId && false) {
                        this.chat.appImManager.setInnerPeer({
                            peerId: this.viewerPeerId
                        });
                    }
                    else if (this.canOpenReactedList) {
                        PopupElement.createPopup(PopupReactedList, this.message);
                    }
                    else {
                        return false;
                    }
                },
                verify: () => {
                    var _a, _b;
                    return !this.peerId.isUser() &&
                        !isEphemeralMessage(this.message) &&
                        (!!((_b = (_a = this.message.reactions) === null || _a === void 0 ? void 0 : _a.recent_reactions) === null || _b === void 0 ? void 0 : _b.length) || this.managers.appMessagesManager.canViewMessageReadParticipants(this.message));
                },
                notDirect: () => true,
                localName: 'views'
            }, {
                icon: 'rotate_right',
                text: 'Resend',
                onClick: () => this.handleRepay(),
                verify: () => 'repayRequest' in this.message && !!this.message.repayRequest
            }, {
                icon: 'delete',
                get className() {
                    var _a;
                    if ((_a = self.message) === null || _a === void 0 ? void 0 : _a.ttl_period)
                        return 'danger with-subtitle';
                    return 'danger';
                },
                get regularText() {
                    const content = new ContextMenuDeleteOptionText;
                    content.feedProps({
                        dateTimestamp: self.message.date,
                        ttlPeriod: self.message.ttl_period || 0
                    });
                    return content;
                },
                onClick: this.onDeleteClick,
                verify: async() => { return this.managers.appMessagesManager.canDeleteMessage(this.message); }
            }, {
                regularText: i18n('Ephemeral.About'),
                className: 'ephemeral-context-about',
                separator: true,
                secondary: true,
                onClick: noop,
                verify: () => isEphemeralMessage(this.message)
            }, {
                icon: 'delete',
                className: 'danger',
                text: 'Message.Context.Selection.Delete',
                onClick: this.onDeleteClick,
                verify: () => !!this.chat.selection.selectionDeleteBtn &&
                    this.isSelected &&
                    !this.chat.selection.selectionDeleteBtn.hasAttribute('disabled'),
                notDirect: () => true,
                withSelection: true
            },
            ...getSponsoredMessageButtons({
                message: this.sponsoredMessage,
                extraVerify: () => this.isSponsored,
                handleReportAd: () => {
                    const { peerId, mid } = this.message;
                    showAdReport(this.sponsoredMessage, () => {
                        this.chat.bubbles.deleteMessagesByIds([makeFullMid(peerId, mid)], true);
                    });
                },
                handleCopy: this.onCopyClick
            }),
            {
                // icon: 'smile',
                text: 'Loading',
                onClick: () => {
                    this.emojiInputsPromise.then((inputs) => {
                        showStickersPopup(inputs, true, this.chat.input);
                    });
                },
                verify: () => !!this.getUniqueCustomEmojisFromMessage().length,
                notDirect: () => true,
                localName: 'emojis'
            }];
    }
    static canDownload(message, withTarget, noForwards, container) {
        var _a, _b;
        if (Array.isArray(message)) {
            return message.some((message) => ChatContextMenu.canDownload(message, withTarget, noForwards, container));
        }
        if (!canSaveMessageMedia(message, noForwards)) {
            return false;
        }
        const photo = (_a = message.media) === null || _a === void 0 ? void 0 : _a.photo;
        const document = (_b = message.media) === null || _b === void 0 ? void 0 : _b.document;
        const isPhoto = !!photo;
        let isGoodType = false;
        if (isPhoto) {
            isGoodType = true;
        }
        else {
            if (!document) {
                return false;
            }
            // isGoodType = doc.type && (['gif', 'video', 'audio', 'voice', 'sticker'] as MyDocument['type'][]).includes(doc.type)
            isGoodType = true;
        }
        let hasTarget = !withTarget || !!IS_TOUCH_SUPPORTED;
        if (isGoodType && withTarget) {
            hasTarget || (hasTarget = !!(findUpClassName(withTarget, 'document') ||
                findUpClassName(withTarget, 'audio') ||
                findUpClassName(withTarget, 'media-sticker-wrapper') ||
                findUpClassName(withTarget, 'media-photo') ||
                findUpClassName(withTarget, 'media-video')));
        }
        if (container && message.restriction_reason && isSensitive(message.restriction_reason)) {
            const item = container.querySelector(`[data-peer-id="${message.peerId}"][data-mid="${message.mid}"]`) || container.querySelector(`[data-mid="${message.mid}"]:not([data-peer-id])`);
            return isGoodType && hasTarget && !!item && !hasSensitiveSpoiler(item);
        }
        return isGoodType && hasTarget;
    }
    static canCopyMedia(message, withTarget, noForwards, container) {
        return ChatContextMenu.canDownload(message, withTarget, noForwards, container) &&
            canCopyMediaToClipboard(getMediaFromMessage(message, true));
    }
    getMessageWithText() {
        return (this.groupedMessages && getGroupedText(this.groupedMessages)) || this.message;
    }
    getUniqueCustomEmojisFromMessage() {
        return getUniqueCustomEmojisFromMessage(this.getMessageWithText());
    }
    async init() {
        this.cleanup();
        this.setButtons();
        const filteredButtons = await this.filterButtons(this.buttons);
        if (!filteredButtons.length) {
            return;
        }
        const element = this.element = await ButtonMenu({
            buttons: filteredButtons,
            listenerSetter: this.listenerSetter
        });
        element.id = 'bubble-contextmenu';
        element.classList.add('contextmenu');
        const viewsButton = filteredButtons.find((button) => button.localName === 'views');
        if (viewsButton && this.peerId.isUser()) {
            viewsButton.element.prepend(Icon('checks', 'btn-menu-item-icon'));
            const loader = document.createElement('div');
            loader.classList.add('btn-menu-item-loader', 'shimmer');
            viewsButton.textElement.append(loader);
            // viewsButton.element.classList.add('is-smaller');
            viewsButton.element.after(document.createElement('hr'));
            const delimiter = viewsButton.element.nextElementSibling;
            const middleware = this.middleware.get();
            this.managers.appMessagesManager.getOutboxReadDate(this.message.peerId, this.message.mid).then((outboxReadDate) => {
                if (!middleware()) {
                    return;
                }
                this.canViewReadTime = true;
                // loader.replaceWith(i18n('PmRead'), ' ', formatFullSentTime(outboxReadDate.date, false, false));
                // loader.replaceWith(i18n('Chat.ContextMenu.Read'), ' ', formatFullSentTime(outboxReadDate.date, false, false));
                loader.replaceWith(formatFullSentTime(outboxReadDate.date, true, false));
            }, (err) => {
                if (!middleware()) {
                    return;
                }
                if (err.type !== 'YOUR_PRIVACY_RESTRICTED') {
                    delimiter.remove();
                    viewsButton.element.remove();
                    return;
                }
                this.canViewReadTime = false;
                const when = i18n('PmReadShowWhen');
                when.classList.add('show-when');
                loader.replaceWith(i18n('Chat.ContextMenu.Read'), ' ', when);
            });
        }
        else if (viewsButton) {
            const reactions = this.message.reactions;
            const recentReactions = reactions === null || reactions === void 0 ? void 0 : reactions.recent_reactions;
            const isViewingReactions = !!(recentReactions === null || recentReactions === void 0 ? void 0 : recentReactions.length);
            const participantsCount = (await this.managers.appMessagesManager.canViewMessageReadParticipants(this.message)) ?
                (await this.managers.appPeersManager.getPeer(this.peerId)).participants_count :
                undefined;
            const reactedLength = reactions ? reactions.results.reduce((acc, r) => acc + r.count, 0) : undefined;
            viewsButton.element.prepend(Icon(isViewingReactions ? 'reactions' : 'checks', 'btn-menu-item-icon'));
            const i18nElem = new I18n.IntlElement({
                key: isViewingReactions ? (participantsCount === undefined ? 'Chat.Context.ReactedFast' : 'Chat.Context.Reacted') : 'NobodyViewed',
                args: isViewingReactions ? (participantsCount === undefined ? [reactedLength] : [participantsCount, participantsCount]) : undefined,
                element: viewsButton.textElement
            });
            let fakeText;
            if (isViewingReactions) {
                if (participantsCount === undefined) {
                    fakeText = i18n('Chat.Context.ReactedFast', [reactedLength]);
                }
                else {
                    fakeText = i18n(recentReactions.length === participantsCount ? 'Chat.Context.ReactedFast' : 'Chat.Context.Reacted', [recentReactions.length, participantsCount]);
                }
            }
            else {
                fakeText = i18n('Loading');
            }
            fakeText.classList.add('btn-menu-item-text-fake');
            viewsButton.element.append(fakeText);
            const AVATAR_SIZE = 22;
            const MAX_AVATARS = 3;
            const PADDING_PER_AVATAR = 1.125;
            i18nElem.element.style.visibility = 'hidden';
            i18nElem.element.style.paddingRight = isViewingReactions ? PADDING_PER_AVATAR * Math.min(MAX_AVATARS, recentReactions.length) + 'rem' : '1rem';
            const middleware = this.middleware.get();
            this.managers.appMessagesManager.getMessageReactionsListAndReadParticipants(this.message).then((result) => {
                if (!middleware()) {
                    return;
                }
                fakeText === null || fakeText === void 0 ? void 0 : fakeText.remove();
                const reactions = result.combined;
                const reactedLength = participantsCount === undefined ?
                    result.reactionsCount :
                    (isViewingReactions ?
                        reactions.filter((reaction) => reaction.reaction).length :
                        reactions.length);
                let fakeElem;
                if (reactions.length === 1) {
                    fakeElem = new PeerTitle({
                        peerId: reactions[0].peerId,
                        onlyFirstName: true,
                        dialog: false
                    }).element;
                    if (!isViewingReactions || result.readParticipantDates.length <= 1) {
                        this.viewerPeerId = reactions[0].peerId;
                    }
                }
                else if (isViewingReactions) {
                    const isFull = reactedLength === reactions.length || participantsCount === undefined;
                    fakeElem = i18n(isFull ? 'Chat.Context.ReactedFast' : 'Chat.Context.Reacted', isFull ? [reactedLength] : [reactedLength, reactions.length]);
                }
                else {
                    if (!reactions.length) {
                        i18nElem.element.style.visibility = '';
                    }
                    else {
                        fakeElem = i18n('MessageSeen', [reactions.length]);
                    }
                }
                if (fakeElem) {
                    fakeElem.style.paddingRight = PADDING_PER_AVATAR * Math.min(MAX_AVATARS, reactedLength) + 'rem';
                    fakeElem.classList.add('btn-menu-item-text-fake');
                    viewsButton.element.append(fakeElem);
                }
                if (reactions.length) {
                    const avatars = new StackedAvatars({ avatarSize: AVATAR_SIZE, middleware });
                    avatars.render(recentReactions ? recentReactions.map((r) => getPeerId(r.peer_id)) : reactions.map((reaction) => reaction.peerId));
                    viewsButton.element.append(avatars.container);
                    // if(reactions.length > 1) {
                    // if(isViewingReactions) {
                    this.canOpenReactedList = true;
                    // }
                }
            });
        }
        let menuPadding;
        let reactionsMenu;
        let reactionsMenuPosition;
        if (this.chat.type !== ChatType.Logs &&
            this.message &&
            (this.message._ === 'message' || (this.message._ === 'messageService' && this.message.pFlags.reactions_are_possible)) &&
            !this.chat.selection.isSelecting &&
            !this.message.pFlags.is_outgoing &&
            !(this.message._ === 'message' && this.message.pFlags.is_scheduled) &&
            !this.message.pFlags.local &&
            !isEphemeralMessage(this.message) &&
            !this.reactionElement) {
            const reactions = this.message.reactions;
            const tags = this.message.peerId === rootScope.myId && (!reactions || reactions.pFlags.reactions_as_tags);
            const reactionsMessage = this.message._ === 'message' ?
                await this.managers.appMessagesManager.getGroupsFirstMessage(this.message) :
                this.message;
            reactionsMenuPosition = (IS_APPLE || IS_TOUCH_SUPPORTED) || true /*  && false */ ? 'horizontal' : 'vertical';
            reactionsMenu = this.reactionsMenu = new ChatReactionsMenu({
                managers: this.managers,
                type: reactionsMenuPosition,
                middleware: this.middleware.get(),
                onFinish: async(reaction) => {
                    contextMenuController.close();
                    reaction = await reaction;
                    if (!reaction) {
                        return;
                    }
                    if (reaction._ === 'reactionPaid') {
                        PopupElement.createPopup(PopupStarReaction, reactionsMessage.peerId, reactionsMessage.mid, this.chat);
                        return;
                    }
                    if (!rootScope.premium && tags) {
                        PopupPremium.show({ feature: 'saved_tags' });
                        return;
                    }
                    this.chat.sendReaction({ message: reactionsMessage, reaction });
                },
                getOpenPosition: (hasMenu) => ChatContextMenu.getReactionsOpenPosition(reactionsMenu, hasMenu),
                isTags: tags
            });
            await reactionsMenu.init(reactionsMessage);
            // element.prepend(reactionsMenu.widthContainer);
            menuPadding = ChatContextMenu.getReactionsMenuPadding(reactionsMenuPosition);
        }
        const emojisButton = filteredButtons.find((button) => button.localName === 'emojis');
        if (emojisButton) {
            emojisButton.element.classList.add('is-multiline');
            emojisButton.element.parentElement.insertBefore(document.createElement('hr'), emojisButton.element);
            const setPadding = () => {
                menuPadding !== null && menuPadding !== void 0 ? menuPadding : (menuPadding = {});
                menuPadding.bottom = 24;
            };
            const docIds = this.reactionElement ?
                [this.reactionElement.reactionCount.reaction.document_id] :
                this.getUniqueCustomEmojisFromMessage();
            const inputsPromise = this.emojiInputsPromise = deferredPromise();
            await this.managers.appEmojiManager.getCachedCustomEmojiDocuments(docIds).then(async(docs) => {
                const p = async(docs) => {
                    const s = new Map();
                    docs.forEach((doc) => {
                        if (!doc || s.has(doc.stickerSetInput.id)) {
                            return;
                        }
                        s.set(doc.stickerSetInput.id, doc.stickerSetInput);
                    });
                    const inputs = [...s.values()];
                    inputsPromise.resolve(inputs);
                    if (s.size === 1) {
                        const promise = this.managers.appStickersManager.getStickerSet(inputs[0]).then((set) => {
                            const el = i18n(this.isTag ? 'Reaction.Tag.From' : (this.reactionElement ? 'MessageContainsReactionPack' : 'MessageContainsEmojiPack'), [wrapEmojiText(set.set.title)]);
                            replaceContent(emojisButton.textElement, el);
                        });
                        return promise;
                    }
                    replaceContent(emojisButton.textElement, i18n('MessageContainsEmojiPacks', [s.size]));
                };
                if (docs.some((doc) => !doc)) {
                    setPadding();
                    this.managers.appEmojiManager.getCustomEmojiDocuments(docIds).then(p);
                }
                else {
                    return p(docs);
                }
            });
            // emojisButton.element.append(i18n('Loading'));
        }
        // Mount into the active window's body so a context menu opened while the client is popped out
        // lands in the Document PiP window (positionMenu + contextMenuController then follow its realm).
        getOverlayRoot().append(element);
        this.buttons.forEach((button) => { var _a; return (_a = button.onOpen) === null || _a === void 0 ? void 0 : _a.call(button); });
        return {
            element,
            cleanup: () => {
                this.cleanup();
                reactionsMenu && reactionsMenu.cleanup();
            },
            destroy: () => {
                element.remove();
                this.buttons.forEach((button) => { var _a; return (_a = button.onClose) === null || _a === void 0 ? void 0 : _a.call(button); });
                reactionsMenu && reactionsMenu.widthContainer.remove();
            },
            menuPadding,
            reactionsMenu,
            reactionsMenuPosition
        };
    }
    async getUrlToMessage() {
        var _a;
        if (!this.message || this.messagePeerId.isUser()) {
            return;
        }
        let threadMessage;
        const { peerId, mid } = this.message;
        const threadId = this.chat.threadId;
        if (this.chat.type === ChatType.Discussion) {
            threadMessage = (await this.managers.appMessagesManager.getMessageByPeer(peerId, threadId));
        }
        const isDiscussionFromChannel = !!(((_a = threadMessage === null || threadMessage === void 0 ? void 0 : threadMessage.fwd_from) === null || _a === void 0 ? void 0 : _a.channel_post) && threadMessage.fwd_from.saved_from_msg_id);
        const sourcePeerId = isDiscussionFromChannel ? threadMessage.fromId : peerId;
        const sourceMid = isDiscussionFromChannel ? threadMessage.fwd_from.channel_post : mid;
        const username = await this.managers.appPeersManager.getPeerUsername(sourcePeerId);
        const exportedLink = await this.managers.appMessagesManager.exportMessageLink({
            peerId: sourcePeerId,
            mid: sourceMid,
            isThread: !!threadId || isDiscussionFromChannel
        }).catch(() => undefined);
        if (exportedLink) {
            return { url: exportedLink, isPrivate: !username };
        }
        const msgId = getServerMessageId(mid);
        let url = 'https://t.me/';
        if (username) {
            url += username;
            if (isDiscussionFromChannel)
                url += `/${getServerMessageId(threadMessage.fwd_from.channel_post)}?comment=${msgId}`;
            else if (threadId)
                url += `/${getServerMessageId(threadId)}/${msgId}`;
            else
                url += '/' + msgId;
        }
        else {
            url += 'c/' + peerId.toChatId();
            if (threadMessage)
                url += `/${msgId}?thread=${getServerMessageId(threadMessage.mid)}`;
            else if (threadId)
                url += `/${getServerMessageId(threadId)}/${msgId}`;
            else
                url += '/' + msgId;
        }
        return { url, isPrivate: !username };
    }
    async getSelectedMessagesText() {
        if (this.avatarPeerId || !isSelectionEmpty()) {
            return;
        }
        let rawMessages;
        if (this.isSponsored) {
            rawMessages = [this.sponsoredMessage];
        }
        else if (!this.chat.selection.isSelecting) {
            const message = this.getMessageWithText();
            if (!message) {
                return;
            }
            rawMessages = [message];
        }
        else {
            // read selected messages from their own (scheduled vs history) storage; re-fetching by a
            // bare id resolves against history/global and can pull a same-id message from another peer
            // (e.g. copying in Scheduled would grab a message from a different chat)
            rawMessages = (await this.chat.selection.getSelectedMessages());
        }
        // sort by send time so the copied text follows the chronological order, not the selection order (#357)
        const messages = rawMessages.filter((message) => message === null || message === void 0 ? void 0 : message.message)
            .sort((a, b) => a.date - b.date || a.mid - b.mid);
        const meta = messages.length > 1 ? await Promise.all(messages.map(async(message) => {
            const peerTitle = await getPeerTitle({
                peerId: message.fromId,
                plainText: true
            });
            const date = getFullDate(new Date(message.date * 1000), {
                noSeconds: true,
                monthAsNumber: true,
                timeJoiner: ' ',
                leadingZero: true
            });
            return peerTitle + ', [' + date + ']';
        })) : [];
        return prepareTextWithEntitiesForCopying(messages.map((message) => {
            return {
                text: message.message,
                entities: message.totalEntities || message.entities
            };
        }), meta);
    }
    getQuotedText() {
        return getRichSelection(this.target);
    }
    async handleRepay() {
        if (!('repayRequest' in this.message) || !this.message.repayRequest)
            return;
        const preparedPaymentResult = await this.chat.input.paidMessageInterceptor.prepareStarsForPayment(this.message.repayRequest.messageCount);
        if (preparedPaymentResult === PAYMENT_REJECTED)
            return;
        this.managers.appMessagesManager.confirmRepayRequest(this.message.repayRequest.id, preparedPaymentResult);
    }
    static onDownloadClick(messages, noForwards, container) {
        if (Array.isArray(messages)) {
            return messages.map((message) => {
                return this.onDownloadClick(message, noForwards, container);
            });
        }
        if (!this.canDownload(messages, undefined, noForwards, container)) {
            return;
        }
        return appDownloadManager.downloadToDisc({ media: getMediaFromMessage(messages, true) });
    }
    ;
    static getReactionsMenuPadding(position) {
        const size = 36;
        const margin = 8;
        const totalSize = size + margin;
        let paddingLeft = 56;
        const paddingRight = 40;
        if (IS_TOUCH_SUPPORTED) {
            paddingLeft += 32;
        }
        let menuPadding;
        if (position === 'vertical') {
            menuPadding = {
                top: paddingLeft,
                // bottom: 36, // positionMenu will detect it itself somehow
                left: totalSize
            };
        }
        else {
            menuPadding = {
                top: totalSize,
                right: paddingRight,
                left: paddingLeft
            };
        }
        return menuPadding;
    }
    static getReactionsOpenPosition(reactionsMenu, hasMenu) {
        const rect = reactionsMenu.container.getBoundingClientRect();
        const newRect = cloneDOMRect(rect);
        newRect.left -= 21 / 2;
        newRect.top -= 121 / 2;
        if (!hasMenu)
            newRect.top += 37;
        return newRect;
    }
    static appendReactionsMenu({ element, reactionsMenu, reactionsMenuPosition }) {
        let isReactionsMenuVisible = false;
        if (reactionsMenu) {
            const className = 'is-visible';
            isReactionsMenuVisible = reactionsMenu.container.classList.contains(className);
            if (isReactionsMenuVisible)
                reactionsMenu.container.classList.remove(className);
            if (reactionsMenuPosition === 'horizontal') {
                const offsetSize = element[ /* reactionsMenuPosition === 'vertical' ? 'offsetHeight' :  */'offsetWidth'];
                // if(reactionsMenu.scrollable.container.scrollWidth > offsetWidth) {
                const INNER_CONTAINER_PADDING = 8;
                const visibleLength = (offsetSize - INNER_CONTAINER_PADDING) / REACTION_CONTAINER_SIZE;
                const nextVisiblePart = visibleLength % 1;
                const MIN_NEXT_VISIBLE_PART = 0.65;
                if (nextVisiblePart < MIN_NEXT_VISIBLE_PART) {
                    const minSize = (offsetSize + (MIN_NEXT_VISIBLE_PART - nextVisiblePart) * REACTION_CONTAINER_SIZE) | 0;
                    element.style[ /* reactionsMenuPosition === 'vertical' ? 'minHeight' :  */'minWidth'] = minSize + 'px';
                }
                // }
            }
        }
        if (reactionsMenu) {
            const container = reactionsMenu.widthContainer;
            if (!IS_MOBILE) {
                const i = document.createElement('div');
                i.classList.add('btn-menu-items', 'btn-menu-transition');
                i.append(...Array.from(element.childNodes));
                element.classList.add('has-items-wrapper');
                element.append(container, i);
            }
            else {
                element.prepend(container);
            }
            container.style.setProperty('--height', container.offsetHeight + 'px');
        }
        return {
            onAfterInit: () => {
                if (isReactionsMenuVisible) {
                    reactionsMenu.container.classList.add('is-visible');
                }
            },
            onClose: () => {
                if (reactionsMenu) {
                    reactionsMenu.container.classList.remove('is-visible');
                }
            }
        };
    }
    async getMessageLanguage() {
        var _a, _b;
        if (this.chat.appConfig.freeze_since_date || this.selectedMessages || !this.message)
            return;
        if (this.message._ === 'message' && ((_a = this.message.media) === null || _a === void 0 ? void 0 : _a._) === 'messageMediaPoll') {
            const text = (_b = (await this.getPollTextWithEntities(this.message))) === null || _b === void 0 ? void 0 : _b.text;
            if (!text)
                return;
            return detectLanguageForTranslation(text);
        }
        return detectLanguageForTranslation(this.message.message);
    }
    async getPollTextWithEntities(message) {
        var _a, _b;
        if ((message === null || message === void 0 ? void 0 : message._) !== 'message' || ((_a = message.media) === null || _a === void 0 ? void 0 : _a._) !== 'messageMediaPoll')
            return;
        const listDotText = '🔘 ';
        const listDotEntities = parseEntities(listDotText);
        const listDot = { _: 'textWithEntities', text: listDotText, entities: listDotEntities };
        const lineBreakText = '\n';
        const lineBreakEntities = parseEntities(lineBreakText);
        const lineBreak = { _: 'textWithEntities', text: lineBreakText, entities: lineBreakEntities };
        // Note: poll_update doesn't modify the message, so we're getting the poll and results separately
        const { poll, results } = await this.managers.appPollsManager.getPoll(message.media.poll.id);
        if (!poll)
            return;
        let answers = poll.answers.filter(answer => answer._ === 'pollAnswer');
        if (shouldShufflePollOptions(poll)) {
            answers = shufflePollOptions({
                options: answers,
                userId: rootScope.myId,
                pollId: poll.id
            });
        }
        const parts = [
            {
                _: 'textWithEntities',
                text: message.message,
                entities: message.entities
            },
            lineBreak,
            poll.question,
            lineBreak,
            ...answers.filter(answer => answer._ === 'pollAnswer').map(answer => concatTextsWithEntities([
                listDot,
                answer.text,
                lineBreak
            ])),
            ...((results === null || results === void 0 ? void 0 : results.solution) ? [
                {
                    _: 'textWithEntities',
                    text: results.solution,
                    entities: (_b = results.solution_entities) !== null && _b !== void 0 ? _b : []
                }
            ] : [])
        ];
        return concatTextsWithEntities(parts);
    }
}
