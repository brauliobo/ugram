import getDocumentInput from '@appManagers/utils/docs/getDocumentInput';
import { APP_TABS } from '@lib/appImManager';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import ChatRecording from '@components/chat/recording/chatRecording';
import { ButtonMenuSync } from '@components/buttonMenu';
import emoticonsDropdown from '@components/emoticonsDropdown';
import showForwardPopup from '@components/popups/forward';
import { createAppSettingsContract } from '@lib/appSettingsContract';
import {getTargetActionPrefs, saveTargetActionPrefs} from '@helpers/perTargetActionPrefs';
import { getForwardFlags } from '@/ugram/features/messageTools';
import PopupNewMedia, { getCurrentNewMediaPopup } from '@components/popups/newMedia';
import { toastNew } from '@components/toast';
import StickersHelper from '@components/chat/stickersHelper';
import ChatInputPlate from '@components/chat/controlPlate.js';
import PopupSendGift from '@components/popups/sendGift';
import ButtonIcon from '@components/buttonIcon';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import ListenerSetter from '@helpers/listenerSetter';
import Button from '@components/button';
import showScheduleSendingPopup from '@components/popups/scheduleSendingPopup';
import SendMenu from '@components/chat/sendContextMenu';
import rootScope from '@lib/rootScope';
import PopupPinMessage from '@components/popups/unpinMessage';
import tsNow from '@helpers/tsNow';
import appNavigationController from '@components/appNavigationController';
import { IS_MOBILE, IS_MOBILE_SAFARI } from '@environment/userAgent';
import I18n, { i18n, join } from '@lib/langPack';
import { canUploadAsWhenEditing, getMediaTypeForMessage, slowModeTimer } from '@components/chat/utils';
import findUpClassName from '@helpers/dom/findUpClassName';
import ButtonCorner from '@components/buttonCorner';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import cancelEvent from '@helpers/dom/cancelEvent';
import cancelSelection from '@helpers/dom/cancelSelection';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import isInputEmpty from '@helpers/dom/isInputEmpty';
import isSendShortcutPressed from '@helpers/dom/isSendShortcutPressed';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import classifyInputKeyup from '@helpers/dom/classifyInputKeyup';
import isPlausibleEmojiQuery from '@components/chat/isPlausibleEmojiQuery';
import EmojiHelper from '@components/chat/emojiHelper';
import CommandsHelper from '@components/chat/commandsHelper';
import AutocompleteHelperController from '@components/chat/autocompleteHelperController';
import MentionsHelper from '@components/chat/mentionsHelper';
import fixSafariStickyInput from '@helpers/dom/fixSafariStickyInput';
import ReplyKeyboard from '@components/chat/replyKeyboard.js';
import InlineHelper from '@components/chat/inlineHelper';
import debounce from '@helpers/schedulers/debounce';
import { putPreloader } from '@components/putPreloader';
import SetTransition from '@components/singleTransition';
import PeerTitle from '@components/peerTitle';
import { fastRaf } from '@helpers/schedulers';
import PopupDeleteMessages from '@components/popups/deleteMessages';
import fixSafariStickyInputFocusing, { IS_STICKY_INPUT_BUGGED } from '@helpers/dom/fixSafariStickyInputFocusing';
import PopupPeer from '@components/popups/peer';
import { BOT_START_PARAM, GENERAL_TOPIC_ID, HIDDEN_PEER_ID, NULL_PEER_ID, REPLIES_PEER_ID, SEND_WHEN_ONLINE_TIMESTAMP, SERVICE_PEER_ID } from '@appManagers/constants';
import DropdownHover from '@helpers/dropdownHover';
import { positionMenuTrigger } from '@helpers/positionMenu';
import { getAppWindow, getOverlayRoot } from '@helpers/appWindow';
import findUpTag from '@helpers/dom/findUpTag';
import toggleDisability from '@helpers/dom/toggleDisability';
import callbackify from '@helpers/callbackify';
import ChatBotCommands from '@components/chat/botCommands';
import copy from '@helpers/object/copy';
import PopupElement from '@components/popups';
import getEmojiEntityFromEmoji from '@lib/richTextProcessor/getEmojiEntityFromEmoji';
import mergeEntities from '@lib/richTextProcessor/mergeEntities';
import parseEntities from '@lib/richTextProcessor/parseEntities';
import parseMarkdown from '@lib/richTextProcessor/parseMarkdown';
import wrapDraftText from '@lib/richTextProcessor/wrapDraftText';
import wrapDraft from '@components/wrappers/draft';
import wrapMessageForReply from '@components/wrappers/messageForReply';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import contextMenuController from '@helpers/contextMenuController';
import { emojiFromCodePoints } from '@vendor/emoji';
import {bindChatChrome, createCoalescedCallback, readChatChromeSnapshot} from '@components/chat/chatChrome';
import {getDialog} from '@stores/dialogs';
import ChatSendAs from '@components/chat/sendAs';
import filterAsync from '@helpers/array/filterAsync';
import InputFieldAnimated from '@components/inputFieldAnimated';
import getStickerEffectThumb from '@appManagers/utils/stickers/getStickerEffectThumb';
import { hideStickersPopups } from '@components/popups/stickers';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import wrapReply from '@components/wrappers/reply';
import RichInputHandler from '@helpers/dom/richInputHandler';
import { insertRichTextAsHTML } from '@components/inputField';
import draftsAreEqual from '@appManagers/utils/drafts/draftsAreEqual';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import { ObjectURLScope } from '@helpers/objectUrl';
import getAttachMenuBotIcon from '@appManagers/utils/attachMenuBots/getAttachMenuBotIcon';
import forEachReverse from '@helpers/array/forEachReverse';
import { MARKDOWN_ENTITIES } from '@lib/richTextProcessor';
import IMAGE_MIME_TYPES_SUPPORTED from '@environment/imageMimeTypesSupport';
import VIDEO_MIME_TYPES_SUPPORTED from '@environment/videoMimeTypesSupport';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import replaceContent from '@helpers/dom/replaceContent';
import getTextWidth from '@helpers/canvas/getTextWidth';
import { FontFull } from '@config/font';
import { ChatType } from './chatType';
import deferredPromise from '@helpers/cancellablePromise';
import idleController from '@helpers/idleController';
import Icon from '@components/icon';
import setBadgeContent from '@helpers/setBadgeContent';
import createBadge from '@helpers/createBadge';
import deepEqual from '@helpers/object/deepEqual';
import { clearMarkdownExecutions, createMarkdownCache, handleMarkdownShortcut, maybeClearUndoHistory, processCurrentFormatting } from '@helpers/dom/markdown';
import MarkupTooltip from '@components/chat/markupTooltip';
import PopupPremium from '@components/popups/premium';
import { showReplyPickerPopup } from '@components/popups/pickUser';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import { isSavedDialog } from '@appManagers/utils/dialogs/isDialog';
import getFwdFromName from '@appManagers/utils/messages/getFwdFromName';
import apiManagerProxy from '@lib/apiManagerProxy';
import showTooltip from '@components/tooltip';
import createContextMenu from '@helpers/dom/createContextMenu';
import mediaSizes from '@helpers/mediaSizes';
import { numberThousandSplitterForStars } from '@helpers/number/numberThousandSplitter';
import accumulate from '@helpers/array/accumulate';
import splitStringByLength from '@helpers/string/splitStringByLength';
import PaidMessagesInterceptor, { PAYMENT_REJECTED } from '@components/chat/paidMessagesInterceptor';
import asyncThrottle from '@helpers/schedulers/asyncThrottle';
import focusInput from '@helpers/dom/focusInput';
import showChecklistPopup from '@components/popups/checklist';
import assumeType from '@helpers/assumeType';
import { formatFullSentTime } from '@helpers/date';
import { makeMessageMediaInputForSuggestedPost } from '@appManagers/utils/messages/makeMessageMediaInput';
import showFrozenPopup from '@components/popups/frozen';
import { wrapAsyncClickHandler } from '@helpers/wrapAsyncClickHandler';
import { setPeerColorToElement } from '@components/peerColors';
import getMainGroupedMessage from '@lib/appManagers/utils/messages/getMainGroupedMessage';
import appDownloadManager from '@lib/appDownloadManager';
import {canEditMessageMediaWithEditor, getEditMediaLangKey, getOpenMediaPayload, getSourceSize} from './editMessageMedia';
import { renderImageFromUrlPromise } from '@helpers/dom/renderImageFromUrl';
import mountChatComposerControls from './composerControlsVue';
import pause from '@helpers/schedulers/pause';
import onMediaLoad from '@helpers/onMediaLoad';
import createVideo from '@helpers/dom/createVideo';
import { MAX_EDITABLE_VIDEO_SIZE } from '@components/mediaEditor/support';
import getDocumentDownloadOptions from '@lib/appManagers/utils/docs/getDocumentDownloadOptions';
import getPhotoDownloadOptions from '@lib/appManagers/utils/photos/getPhotoDownloadOptions';
import { getFileNameByLocation } from '@helpers/fileName';
import { getMiddleware } from '@helpers/middleware';
import { createAutoDeleteIcon } from '@components/autoDeleteIcon';
import { wrapFormattedDuration } from '@components/wrappers/wrapDuration';
import formatDuration from '@helpers/formatDuration';
import compareUint8Arrays from '@helpers/bytes/compareUint8Arrays';
import createChatInputState from './inputState';
import openComposerAiEditor from './composerAiEditor';
import isEphemeralMessage from '@appManagers/utils/messages/isEphemeralMessage';
import resolveEphemeralCommand from '@appManagers/utils/bots/resolveEphemeralCommand';
import noop from '@helpers/noop';
const appSettingsContract = createAppSettingsContract();
const HOT_CHAT_INPUTS = import.meta.hot ? [] : null;
if (import.meta.hot) {
    import.meta.hot.accept('./inputState', (newModule) => {
        if (!newModule)
            return;
        const create = newModule.default;
        HOT_CHAT_INPUTS.forEach((input) => input.reloadInputState(create));
    });
}
const REPLY_IN_TOPIC = false;
export const POSTING_NOT_ALLOWED_MAP = {
    send_voices: 'GlobalAttachVoiceRestricted',
    send_stickers: 'GlobalAttachStickersRestricted',
    send_gifs: 'GlobalAttachGifRestricted',
    send_media: 'GlobalAttachMediaRestricted',
    send_plain: 'GlobalSendMessageRestricted',
    send_polls: 'ErrorSendRestrictedPollsAll',
    send_inline: 'GlobalAttachInlineRestricted'
};
const CLASS_NAME = 'chat-input';
const PEER_EXCEPTIONS = new Set([ChatType.Scheduled, ChatType.Stories, ChatType.Saved]);
class ChatInput {
    constructor(chat, appImManager, 
    /** @internal — used by ChatRecording */
    managers, className) {
        this.chat = chat;
        this.appImManager = appImManager;
        this.managers = managers;
        this.className = className;
        this.Class = ChatInput;
        this.inputHeightDelta = 0;
        this.helperVisible = false;
        this.lastUrl = '';
        this.lastTimeType = 0;
        this.replyElements = {};
        this.willSendWebPage = null;
        this.webPageOptions = {};
        // * lowercased usernames known to be guest bots (bot_guestchat). a leading @guestbot in the
        // * composer is a plain, sendable message, not an inline query — this cache keeps typing flicker-free
        this.knownGuestBots = new Set();
        this.replyIsEphemeral = false;
        this.ephemeralComposer = false;
        this.ephemeralCommandResolution = { state: 'none' };
        this.onAttachClick = async(documents, photos, videos) => {
            var _a;
            const initialEphemeralSnapshot = this.getEphemeralSendingSnapshot();
            if (!initialEphemeralSnapshot && !this.editMessage && (await this.showSlowModeTooltipIfNeeded({
                element: this.attachMenu,
                container: this.btnSendContainer.parentElement
            }))) {
                return;
            }
            const promise = this.fileSelectionPromise = deferredPromise();
            this.fileInput.value = '';
            promise.finally(() => {
                idleController.removeEventListener('change', onIdleChange);
                if (promise !== this.fileSelectionPromise) {
                    return;
                }
            });
            const onIdleChange = (idle) => {
                if (promise !== this.fileSelectionPromise) {
                    promise.reject();
                    return;
                }
                if (!idle) {
                    setTimeout(() => {
                        promise.reject();
                    }, 1000);
                }
            };
            idleController.addEventListener('change', onIdleChange);
            if (documents) {
                this.fileInput.removeAttribute('accept');
                this.willAttachType = 'document';
            }
            else {
                const accept = [...new Set([
                        ...(photos ? IMAGE_MIME_TYPES_SUPPORTED : []),
                        // * .mov is selectable even when not natively playable — the send popup converts it to mp4
                        ...(videos ? [...VIDEO_MIME_TYPES_SUPPORTED, 'video/quicktime'] : [])
                    ])].join(', ');
                this.fileInput.setAttribute('accept', accept || '*/*');
                this.willAttachType = 'media';
            }
            this.fileSelectionEphemeralSnapshot = initialEphemeralSnapshot || this.getEphemeralSendingSnapshot();
            this.fileInput.click();
            (_a = this.onFileSelection) === null || _a === void 0 ? void 0 : _a.call(this, this.fileSelectionPromise);
        };
        this.unblockUser = () => {
            const toggle = this.toggleControlButtonDisability = toggleDisability([this.unblockBtn], true);
            const peerId = this.chat.peerId;
            const middleware = this.getMiddleware(() => {
                return this.chat.peerId === peerId && this.toggleControlButtonDisability === toggle;
            });
            this.managers.appUsersManager.toggleBlock(peerId, false).then(() => {
                if (middleware()) {
                    toggle();
                    this.toggleControlButtonDisability = undefined;
                }
            });
        };
        this.startBot = () => {
            const { startParam } = this;
            const toggle = this.toggleControlButtonDisability = toggleDisability([this.botStartBtn], true);
            const peerId = this.chat.peerId;
            const middleware = this.getMiddleware(() => {
                return this.chat.peerId === peerId &&
                    this.startParam === startParam &&
                    this.toggleControlButtonDisability === toggle;
            });
            this.managers.appMessagesManager.startBot(peerId.toUserId(), undefined, startParam).then(() => {
                if (middleware()) {
                    toggle();
                    this.toggleControlButtonDisability = undefined;
                    this.setStartParam();
                }
            });
        };
        // public getActiveContainer() {
        //   if(this.chat.selection.isSelecting) {
        //     return this.chat
        //   }
        //   return this.startParam !== undefined ? this.botStartContainer : this.rowsWrapper;
        // }
        // public setActiveContainer() {
        //   const container = this.activeContainer;
        //   const newContainer = this.getActiveContainer();
        //   if(newContainer === container) {
        //     return;
        //   }
        // }
        this.onEmoticonsToggle = (open) => {
            if (!this.btnToggleEmoticons) {
                return;
            }
            this.composerControls.setEmojiOpen(open);
        };
        this.onEmoticonsOpen = () => {
            this.onEmoticonsToggle(true);
        };
        this.onEmoticonsClose = () => {
            this.onEmoticonsToggle(false);
        };
        this.canSendWhenOnline = async() => {
            var _a;
            const peerId = this.chat.peerId;
            if (rootScope.myId === peerId || !peerId.isUser()) {
                return false;
            }
            if (!(await this.managers.appUsersManager.isUserOnlineVisible(peerId))) {
                return false;
            }
            const user = this.chat.peer;
            return ((_a = user.status) === null || _a === void 0 ? void 0 : _a._) !== 'userStatusOnline';
        };
        this.scheduleSending = async(callback = this.sendMessage.bind(this, true), initDate, initRepeatPeriod) => {
            if (this.ephemeralComposer) {
                toastNew({ langPackKey: 'Ephemeral.CantSchedule' });
                return;
            }
            const middleware = this.getMiddleware();
            const canSendWhenOnline = await this.canSendWhenOnline();
            if (!middleware()) {
                return;
            }
            showScheduleSendingPopup({
                initDate,
                onPick: (timestamp, repeatPeriod) => {
                    if (!middleware()) {
                        return;
                    }
                    this.setScheduleTimestamp(timestamp, callback, repeatPeriod);
                },
                canSendWhenOnline,
                initRepeatPeriod
            });
        };
        this.syncMessageInputMaxHeight = () => {
            var _a;
            (_a = this.messageInputField) === null || _a === void 0 ? void 0 : _a.setMaxHeight(this.computeMessageInputMaxHeight());
        };
        this.onMessageInput = (e) => {
            // * validate due to manual formatting through browser's context menu
            /* const inputType = (e as InputEvent).inputType;
            console.log('message input event', e);
            if(inputType === 'formatBold') {
              console.log('message input format', this.messageInput.innerHTML);
              cancelEvent(e);
            }
        
            if(!isSelectionSingle()) {
              alert('not single');
            } */
            var _a;
            // console.log('messageInput input', this.messageInput.innerText);
            // const value = this.messageInput.innerText;
            const { value: richValue, entities: markdownEntities1, caretPos } = getRichValueWithCaret(this.messageInputField.input);
            // const entities = parseEntities(value);
            const [value, markdownEntities] = parseMarkdown(richValue, markdownEntities1, true);
            const entities = mergeEntities(markdownEntities, parseEntities(value));
            this.updateEphemeralComposer(richValue);
            this.throttledSetMessageCountToBadgeState(richValue);
            maybeClearUndoHistory(this.messageInput);
            this.processWebPage(richValue, entities);
            const isEmpty = !richValue.trim();
            if (isEmpty) {
                if (this.lastTimeType) {
                    this.managers.appMessagesManager.setTyping(this.chat.peerId, { _: 'sendMessageCancelAction' }, undefined, this.chat.threadId);
                }
                MarkupTooltip.getInstance().hide();
                // * Chrome has a bug - it will preserve the formatting if the input with monospace text is cleared
                // * so have to reset formatting
                if (document.activeElement === this.messageInput && !IS_MOBILE) {
                    setTimeout(() => {
                        // * re-check emptiness: a replace-style IME (e.g. Vietnamese Telex 'dd' -> 'đ') emits the
                        // * delete (empty input) and the insert in the same task, so the input is filled again by
                        // * the time this fires. wiping it here would eat the just-composed character
                        if (document.activeElement === this.messageInput && this.isInputEmpty()) {
                            this.messageInput.textContent = '1';
                            placeCaretAtEnd(this.messageInput);
                            this.messageInput.textContent = '';
                        }
                    }, 0);
                }
            }
            else {
                const time = Date.now();
                if (!this.ephemeralComposer && (time - this.lastTimeType) >= 6000 && (e === null || e === void 0 ? void 0 : e.isTrusted)) {
                    this.lastTimeType = time;
                    this.managers.appMessagesManager.setTyping(this.chat.peerId, { _: 'sendMessageTypingAction' }, undefined, this.chat.threadId);
                }
                (_a = this.botCommands) === null || _a === void 0 ? void 0 : _a.toggle(true);
            }
            if (this.botCommands) {
                this.updateBotCommandsToggle();
            }
            if (!this.editMsgId && !this.processingDraftMessage) {
                this.saveDraftDebounced();
            }
            this.checkAutocomplete(richValue, caretPos, entities);
            processCurrentFormatting(this.messageInput, undefined, e === null || e === void 0 ? void 0 : e.inputType);
            this.updateSendBtn();
        };
        this.onEmojiSelected = (emoji, autocomplete, replaceText) => {
            const entity = emoji.docId ? {
                _: 'messageEntityCustomEmoji',
                document_id: emoji.docId,
                length: emoji.emoji.length,
                offset: 0
            } : getEmojiEntityFromEmoji(emoji.emoji);
            // * inserting a custom emoji can leave the rich text identical (same character, different
            // * entity type) — clear previousQuery so checkAutocomplete re-evaluates the new entities
            this.previousQuery = undefined;
            this.insertAtCaret(emoji.emoji, entity, autocomplete, replaceText);
            return true;
        };
        this.onBtnSendClick = async(e) => {
            var _a, _b;
            cancelEvent(e);
            // This click is the release of a long-press that already opened the
            // record-mode menu — swallow it so it doesn't also start a recording.
            if (this.recordingController.consumeLongPressSuppression()) {
                return;
            }
            const isInputEmpty = this.isInputEmpty();
            const hasAnyRecorder = this.recordingController.hasAnyRecorder();
            if (this.chat.type === ChatType.Stories && isInputEmpty && !this.freezedFocused && this.canForwardStory) {
                (_a = this.forwardStoryCallback) === null || _a === void 0 ? void 0 : _a.call(this, e);
                return;
            }
            else if (!hasAnyRecorder || this.recording || !isInputEmpty || this.forwarding || this.editMsgId || ((_b = this.suggestedPost) === null || _b === void 0 ? void 0 : _b.hasMedia)) {
                if (this.recording) {
                    this.recordingController.handleSendButtonClick();
                }
                else {
                    this.sendMessage();
                }
            }
            else {
                // Empty input + not recording: match tdesktop — short click toggles
                // voice ↔ round video (with tip toast), hold starts recording.
                this.recordingController.toggleOrStartRecording();
            }
        };
        this.onHelperCancel = async(e, force) => {
            var _a, _b, _c, _d, _e, _f;
            if (e) {
                cancelEvent(e);
            }
            if (this.willSendWebPage) {
                const lastUrl = this.lastUrl;
                let needReturn = false;
                if (this.helperType) {
                    // if(this.helperFunc) {
                    await this.helperFunc();
                    // }
                    needReturn = true;
                }
                // * restore values
                this.lastUrl = lastUrl;
                this.noWebPage = true;
                this.willSendWebPage = null;
                if (needReturn)
                    return;
            }
            if (this.helperType === 'edit' && !force) {
                const message = this.editMessage;
                const draft = this.getCurrentInputAsDraft(true);
                if (draft) {
                    delete draft.pFlags.no_webpage;
                }
                const replyTo = ((_a = message.reply_to) === null || _a === void 0 ? void 0 : _a._) === 'messageReplyHeader' ? message.reply_to : undefined;
                const messageMedia = ((_b = message === null || message === void 0 ? void 0 : message.media) === null || _b === void 0 ? void 0 : _b._) === 'messageMediaWebPage' ? message.media : undefined;
                const hasLargeMedia = (_d = (_c = messageMedia === null || messageMedia === void 0 ? void 0 : messageMedia.webpage) === null || _c === void 0 ? void 0 : _c.pFlags) === null || _d === void 0 ? void 0 : _d.has_large_media;
                const originalDraft = {
                    _: 'draftMessage',
                    date: draft === null || draft === void 0 ? void 0 : draft.date,
                    message: message.message,
                    entities: message.entities,
                    pFlags: {
                        invert_media: message.pFlags.invert_media
                    },
                    media: messageMedia && {
                        _: 'inputMediaWebPage',
                        pFlags: {
                            force_large_media: hasLargeMedia && messageMedia.pFlags.force_large_media || undefined,
                            force_small_media: hasLargeMedia && messageMedia.pFlags.force_small_media || undefined,
                            optional: true
                        },
                        url: messageMedia.webpage.url
                    },
                    reply_to: replyTo && {
                        _: 'inputReplyToMessage',
                        reply_to_msg_id: replyTo.reply_to_msg_id
                    }
                };
                if (((_e = originalDraft.entities) === null || _e === void 0 ? void 0 : _e.length) || ((_f = draft === null || draft === void 0 ? void 0 : draft.entities) === null || _f === void 0 ? void 0 : _f.length)) {
                    const canPassEntitiesTypes = new Set(Object.values(MARKDOWN_ENTITIES));
                    canPassEntitiesTypes.add('messageEntityCustomEmoji');
                    if (originalDraft === null || originalDraft === void 0 ? void 0 : originalDraft.entities) {
                        originalDraft.entities = originalDraft.entities.slice();
                    }
                    [originalDraft, draft].forEach((draft) => {
                        if (!(draft === null || draft === void 0 ? void 0 : draft.entities)) {
                            return;
                        }
                        forEachReverse(draft.entities, (entity, idx, arr) => {
                            if (!canPassEntitiesTypes.has(entity._)) {
                                arr.splice(idx, 1);
                            }
                        });
                        if (!draft.entities.length) {
                            delete draft.entities;
                        }
                    });
                }
                if (!draftsAreEqual(draft, originalDraft)) {
                    PopupElement.createPopup(PopupPeer, 'discard-editing', {
                        buttons: [{
                                langKey: 'Alert.Confirm.Discard',
                                callback: () => {
                                    this.onHelperCancel(undefined, true);
                                }
                            }],
                        descriptionLangKey: 'Chat.Edit.Cancel.Text'
                    }).show();
                    return;
                }
            }
            else if (this.helperType === 'reply') {
                this.saveDraftDebounced();
            }
            this.clearHelper();
            this.updateSendBtn();
        };
        this.onHelperClick = (e) => {
            var _a, _b, _c;
            e && cancelEvent(e);
            if (e && !findUpClassName(e.target, 'reply'))
                return;
            let possibleBtnMenuContainer;
            if (this.helperType === 'forward') {
                possibleBtnMenuContainer = (_a = this.forwardElements) === null || _a === void 0 ? void 0 : _a.container;
            }
            else if (this.helperType === 'reply') {
                this.chat.setMessageId({ lastMsgId: this.replyToMsgId, pollOption: this.replyToPollOption });
                possibleBtnMenuContainer = (_b = this.replyElements) === null || _b === void 0 ? void 0 : _b.menuContainer;
            }
            else if (this.helperType === 'edit') {
                this.chat.setMessageId({ lastMsgId: this.editMsgId });
            }
            else if (this.helperType === 'suggested') {
                this.openSuggestPostPopup(this.suggestedPost);
            }
            else if (!this.helperType) {
                possibleBtnMenuContainer = (_c = this.webPageElements) === null || _c === void 0 ? void 0 : _c.container;
            }
            if (IS_TOUCH_SUPPORTED && possibleBtnMenuContainer && !possibleBtnMenuContainer.classList.contains('active')) {
                this.openReplyLineMenuTouch(possibleBtnMenuContainer);
            }
        };
        this.throttledSetMessageCountToBadgeState = asyncThrottle(async(value) => {
            if (!(value === null || value === void 0 ? void 0 : value.trim())) {
                this.inputState.set({ messageCount: 0 });
                return;
            }
            const config = await this.managers.apiManager.getConfig();
            const splitted = splitStringByLength(value, config.message_length_max);
            this.inputState.set({ messageCount: splitted.length });
        }, 120);
        this.listenerSetter = new ListenerSetter();
        this.hoverListenerSetter = new ListenerSetter();
        this.middlewareHelper = getMiddleware();
        this.excludeParts = {};
        this.isFocused = false;
        this.emoticonsDropdown = emoticonsDropdown;
    }
    // Public because selection.ts and appImManager.ts read `chat.input.recording`.
    get recording() {
        var _a, _b;
        return (_b = (_a = this.recordingController) === null || _a === void 0 ? void 0 : _a.active) !== null && _b !== void 0 ? _b : false;
    }
    construct() {
        var _a;
        const className2 = this.className;
        this.chatInput = document.createElement('div');
        this.chatInput.classList.add(CLASS_NAME, className2, 'hide');
        this.inputContainer = document.createElement('div');
        this.inputContainer.classList.add(`${CLASS_NAME}-container`, `${className2}-container`);
        this.rowsWrapperWrapper = document.createElement('div');
        this.rowsWrapperWrapper.classList.add('rows-wrapper-wrapper');
        this.rowsWrapper = document.createElement('div');
        this.rowsWrapper.classList.add(...[
            'rows-wrapper',
            `${CLASS_NAME}-wrapper`,
            `${className2}-wrapper`,
            this.chat.type !== ChatType.Stories && 'chat-rows-wrapper'
        ].filter(Boolean));
        this.rowsWrapperWrapper.append(this.rowsWrapper);
        const fakeRowsWrapper = this.fakeRowsWrapper = document.createElement('div');
        fakeRowsWrapper.classList.add('fake-wrapper', 'fake-rows-wrapper');
        const fakeSelectionWrapper = this.fakeSelectionWrapper = document.createElement('div');
        fakeSelectionWrapper.classList.add('fake-wrapper', 'fake-selection-wrapper');
        this.inputContainer.append(this.rowsWrapperWrapper, fakeRowsWrapper, fakeSelectionWrapper);
        this.chatInput.append(this.inputContainer);
        if (!this.excludeParts.downButton) {
            this.constructGoDownButton();
        }
        this.placeholderParamsMiddlewareHelper = getMiddleware();
        // * constructor end
        /* let setScrollTopTimeout: number;
        // @ts-ignore
        let height = window.visualViewport.height; */
        // @ts-ignore
        // this.listenerSetter.add(window.visualViewport)('resize', () => {
        //   const scrollable = this.chat.bubbles.scrollable;
        //   const wasScrolledDown = scrollable.isScrolledDown;
        //   /* if(wasScrolledDown) {
        //     this.saveScroll();
        //   } */
        //   // @ts-ignore
        //   let newHeight = window.visualViewport.height;
        //   const diff = height - newHeight;
        //   const scrollTop = scrollable.scrollTop;
        //   const needScrollTop = wasScrolledDown ? scrollable.scrollHeight : scrollTop + diff; // * wasScrolledDown это проверка для десктоп хрома, когда пропадает панель загрузок снизу
        //   console.log('resize before', scrollable.scrollTop, scrollable.container.clientHeight, scrollable.scrollHeight, wasScrolledDown, scrollable.lastScrollTop, diff, needScrollTop);
        //   scrollable.scrollTop = needScrollTop;
        //   if(setScrollTopTimeout) clearTimeout(setScrollTopTimeout);
        //   setScrollTopTimeout = window.setTimeout(() => {
        //     const diff = height - newHeight;
        //     const isScrolledDown = scrollable.scrollHeight - Math.round(scrollable.scrollTop + scrollable.container.offsetHeight + diff) <= 1;
        //     height = newHeight;
        //     scrollable.scrollTop = needScrollTop;
        //     console.log('resize after', scrollable.scrollTop, scrollable.container.clientHeight, scrollable.scrollHeight, scrollable.isScrolledDown, scrollable.lastScrollTop, isScrolledDown);
        //     /* if(isScrolledDown) {
        //       scrollable.scrollTop = scrollable.scrollHeight;
        //     } */
        //     //scrollable.scrollTop += diff;
        //     setScrollTopTimeout = 0;
        //   }, 0);
        // });
        // ! Can't use it with resizeObserver
        /* this.listenerSetter.add(window.visualViewport)('resize', () => {
          const scrollable = this.chat.bubbles.scrollable;
          const wasScrolledDown = scrollable.isScrolledDown;
    
          // @ts-ignore
          let newHeight = window.visualViewport.height;
          const diff = height - newHeight;
          const needScrollTop = wasScrolledDown ? scrollable.scrollHeight : scrollable.scrollTop + diff; // * wasScrolledDown это проверка для десктоп хрома, когда пропадает панель загрузок снизу
    
          //console.log('resize before', scrollable.scrollTop, scrollable.container.clientHeight, scrollable.scrollHeight, wasScrolledDown, scrollable.lastScrollTop, diff, needScrollTop);
    
          scrollable.scrollTop = needScrollTop;
          height = newHeight;
    
          if(setScrollTopTimeout) clearTimeout(setScrollTopTimeout);
          setScrollTopTimeout = window.setTimeout(() => { // * try again for scrolled down Android Chrome
            scrollable.scrollTop = needScrollTop;
    
            //console.log('resize after', scrollable.scrollTop, scrollable.container.clientHeight, scrollable.scrollHeight, scrollable.isScrolledDown, scrollable.lastScrollTop, isScrolledDown);
            setScrollTopTimeout = 0;
          }, 0);
        }); */
        const c = this.controlContainer = document.createElement('div');
        c.classList.add('chat-input-control', 'chat-input-wrapper');
        this.inputContainer.append(c);
        this.paidMessageInterceptor = new PaidMessagesInterceptor(this.chat, this.managers);
        this.getMiddleware().onDestroy(() => {
            this.paidMessageInterceptor.dispose();
        });
        this.inputState = createChatInputState(this);
        if (HOT_CHAT_INPUTS) {
            HOT_CHAT_INPUTS.push(this);
            (_a = this.getMiddleware()) === null || _a === void 0 ? void 0 : _a.onDestroy(() => {
                const idx = HOT_CHAT_INPUTS.indexOf(this);
                if (idx !== -1)
                    HOT_CHAT_INPUTS.splice(idx, 1);
            });
        }
    }
    /** @internal — used to hot-reload the input state with freshly evaluated code */
    reloadInputState(create) {
        if (!this.inputState)
            return;
        const carried = Object.assign({}, this.inputState.store);
        this.inputState.dispose();
        this.inputState = create(this, carried);
    }
    applyAiEditorText(text) {
        const node = wrapDraftText(text.text, {
            entities: text.entities,
            middleware: this.getMiddleware(),
            wrappingForPeerId: this.chat.peerId
        });
        this.setInputValue(node, false, true);
    }
    freezeFocused(focused) {
        if (this.freezedFocused === focused) {
            return;
        }
        this.freezedFocused = focused;
        this.updateSendBtn();
    }
    createButtonIcon(...args) {
        var _a;
        if (this.noRipple) {
            (_a = args[1]) !== null && _a !== void 0 ? _a : (args[1] = {});
            args[1].noRipple = true;
        }
        const button = ButtonIcon(...args);
        button.tabIndex = -1;
        return button;
    }
    constructGoDownButton() {
        this.goDownBtn = ButtonCorner({ icon: 'arrow_down', className: 'bubbles-corner-button chat-secondary-button bubbles-go-down hide' });
        this.inputContainer.append(this.goDownBtn);
        attachClickEvent(this.goDownBtn, (e) => {
            cancelEvent(e);
            this.chat.bubbles.onGoDownClick();
        }, { listenerSetter: this.listenerSetter });
    }
    constructReplyElements() {
        this.replyElements.container = document.createElement('div');
        this.replyElements.container.classList.add('reply-wrapper', 'rows-wrapper-row');
        this.replyElements.content = document.createElement('div');
        this.replyElements.content.classList.add('reply-wrapper-content');
        this.replyElements.iconBtn = this.createButtonIcon('');
        this.replyElements.cancelBtn = this.createButtonIcon('close reply-cancel', { noRipple: true });
        this.replyElements.content.append(this.replyElements.iconBtn, this.replyElements.cancelBtn);
        this.replyElements.container.append(this.replyElements.content);
        attachClickEvent(this.replyElements.cancelBtn, this.onHelperCancel, { listenerSetter: this.listenerSetter });
        attachClickEvent(this.replyElements.content, this.onHelperClick, { listenerSetter: this.listenerSetter });
        const buttons = [{
                icon: 'message_jump',
                text: 'ShowMessage',
                onClick: () => {
                    this.onHelperClick();
                    this.replyHover.toggle(false);
                }
            }, this.replyElements.replyInAnother = {
                icon: 'replace',
                text: 'ReplyToAnotherChat',
                onClick: () => this.changeReplyRecipient()
            }, this.replyElements.doNotReply = {
                icon: 'delete',
                text: 'DoNotReply',
                onClick: this.onHelperCancel,
                danger: true /* ,
                separator: true */
            }, this.replyElements.doNotQuote = {
                icon: 'delete',
                text: 'DoNotQuote',
                onClick: this.onHelperCancel,
                danger: true
            }];
        const btnMenu = this.replyElements.menuContainer = ButtonMenuSync({
            buttons,
            listenerSetter: this.listenerSetter
        });
        btnMenu.classList.add('reply-line-menu', 'top-right');
        if (!IS_TOUCH_SUPPORTED) {
            this.replyHover = this.createReplyLineHover(btnMenu);
        }
    }
    constructForwardElements() {
        const onHideAuthorClick = () => {
            isChangingAuthor = true;
        };
        const onHideCaptionClick = () => {
            isChangingAuthor = false;
        };
        const forwardElements = this.forwardElements = {};
        let isChangingAuthor = false;
        const forwardButtons = [
            forwardElements.showSender = {
                text: 'Chat.Alert.Forward.Action.Show1',
                onClick: onHideAuthorClick,
                checkForClose: () => this.canToggleHideAuthor(),
                radioGroup: 'author'
            },
            forwardElements.hideSender = {
                text: 'Chat.Alert.Forward.Action.Hide1',
                onClick: onHideAuthorClick,
                checkForClose: () => this.canToggleHideAuthor(),
                radioGroup: 'author'
            },
            forwardElements.showCaption = {
                text: 'Chat.Alert.Forward.Action.ShowCaption',
                onClick: onHideCaptionClick,
                radioGroup: 'caption'
            },
            forwardElements.hideCaption = {
                text: 'Chat.Alert.Forward.Action.HideCaption',
                onClick: onHideCaptionClick,
                radioGroup: 'caption'
            },
            forwardElements.changePeer = {
                text: 'Chat.Alert.Forward.Action.Another',
                onClick: () => {
                    this.changeForwardRecipient();
                },
                icon: 'replace'
            },
            {
                icon: 'delete',
                text: 'DoNotForward',
                onClick: this.onHelperCancel,
                danger: true
            }
        ];
        const forwardBtnMenu = forwardElements.container = ButtonMenuSync({
            buttons: forwardButtons,
            radioGroups: [{
                    name: 'author',
                    onChange: (value) => {
                        const checked = !!+value;
                        if (isChangingAuthor) {
                            this.forwardWasDroppingAuthor = !checked;
                        }
                        const replyTitle = this.replyElements.content.querySelector('.reply-title');
                        if (replyTitle) {
                            const el = replyTitle.firstElementChild;
                            const i = I18n.weakMap.get(el);
                            const langPackKey = forwardElements.showSender.checkboxField.checked ? 'Chat.Accessory.Forward' : 'Chat.Accessory.Hidden';
                            i.key = langPackKey;
                            i.update();
                        }
                    },
                    checked: 0
                }, {
                    name: 'caption',
                    onChange: (value) => {
                        const checked = !!+value;
                        let b;
                        if (checked && this.forwardWasDroppingAuthor !== undefined) {
                            b = this.forwardWasDroppingAuthor ? forwardElements.hideSender : forwardElements.showSender;
                        }
                        else {
                            b = checked ? forwardElements.showSender : forwardElements.hideSender;
                        }
                        b.checkboxField.checked = true;
                    },
                    checked: 0
                }],
            listenerSetter: this.listenerSetter
        });
        forwardBtnMenu.classList.add('reply-line-menu', 'top-right');
        if (!IS_TOUCH_SUPPORTED) {
            this.forwardHover = this.createReplyLineHover(forwardBtnMenu);
        }
        forwardElements.modifyArgs = forwardButtons.slice(0, -2);
    }
    constructWebPageElements() {
        this.webPageElements = {};
        const buttons = [this.webPageElements.above = {
                text: 'AboveMessage',
                onClick: () => { },
                radioGroup: 'position'
            }, this.webPageElements.below = {
                text: 'BelowMessage',
                onClick: () => { },
                radioGroup: 'position'
            }, this.webPageElements.larger = {
                text: 'LargerMedia',
                onClick: () => { },
                radioGroup: 'size'
            }, this.webPageElements.smaller = {
                text: 'SmallerMedia',
                onClick: () => { },
                radioGroup: 'size'
            }, {
                text: 'WebPage.RemovePreview',
                onClick: () => {
                    this.onHelperCancel();
                },
                icon: 'delete',
                danger: true
            }];
        const btnMenu = this.webPageElements.container = ButtonMenuSync({
            buttons,
            radioGroups: [{
                    name: 'position',
                    onChange: (value) => {
                        var _a;
                        this.invertMedia = !!+value;
                        (_a = this.saveDraftDebounced) === null || _a === void 0 ? void 0 : _a.call(this);
                    },
                    checked: 0
                }, {
                    name: 'size',
                    onChange: (value) => {
                        var _a;
                        this.webPageOptions.largeMedia = !!+value;
                        this.webPageOptions.smallMedia = !+value;
                        (_a = this.saveDraftDebounced) === null || _a === void 0 ? void 0 : _a.call(this);
                    },
                    checked: 0
                }],
            listenerSetter: this.listenerSetter
        });
        btnMenu.classList.add('reply-line-menu', 'top-right');
        if (!IS_TOUCH_SUPPORTED) {
            this.webPageHover = this.createReplyLineHover(btnMenu);
        }
    }
    constructMentionButton(kind = 'mention') {
        const isReaction = kind === 'reaction';
        const isPollVote = kind === 'pollVote';
        const icon = isPollVote ? 'poll' : (isReaction ? 'reactions' : 'mention');
        const btn = ButtonCorner({ icon, className: 'bubbles-corner-button chat-secondary-button bubbles-go-mention bubbles-go-reaction' });
        const badge = createBadge('span', 24, 'primary');
        btn.append(badge);
        this.inputContainer.append(btn);
        attachClickEvent(btn, (e) => {
            cancelEvent(e);
            const middleware = this.getMiddleware();
            const peerId = this.chat.peerId;
            this.managers.appMessagesManager.goToNextMention({ peerId, threadId: this.chat.threadId, isReaction, isPollVote }).then(async(mid) => {
                var _a;
                if (!middleware() || !mid) {
                    return;
                }
                // Wait for the message to actually be focused — rendered AND scrolled
                // into view — then re-arm the intersection observer so it reads the
                // mention/reaction only if the bubble is genuinely on screen. Without
                // this, a target that was already visible never triggers a fresh
                // intersection callback and stays unread (the badge would never clear).
                // Poll votes have their own read flow inside goToNextMention, so they're
                // excluded. setMessageId resolves before render/scroll finish — that's
                // the inner `promise` field, which we await (swallowing middleware
                // cancellation) so the bubble exists and is positioned before re-arming.
                const result = await this.chat.setMessageId({ lastMsgId: mid });
                await ((_a = result === null || result === void 0 ? void 0 : result.promise) === null || _a === void 0 ? void 0 : _a.catch(() => { }));
                if (!middleware()) {
                    return;
                }
                if (!isPollVote) {
                    this.chat.bubbles.reobserveUnreadContent(peerId, mid);
                }
            });
        }, { listenerSetter: this.listenerSetter });
        createContextMenu({
            buttons: [{
                    icon: 'readchats',
                    text: isPollVote ? 'ReadAllPollVotes' : (isReaction ? 'ReadAllReactions' : 'ReadAllMentions'),
                    onClick: () => {
                        this.managers.appMessagesManager.readMentions(this.chat.peerId, this.chat.threadId, isReaction, isPollVote);
                    }
                }],
            listenTo: btn,
            listenerSetter: this.listenerSetter
        });
        if (isPollVote) {
            this.goPollVoteUnreadBadge = badge;
            this.goPollVoteBtn = btn;
        }
        else if (isReaction) {
            this.goReactionUnreadBadge = badge;
            this.goReactionBtn = btn;
        }
        else {
            this.goMentionUnreadBadge = badge;
            this.goMentionBtn = btn;
        }
    }
    constructScheduledButton() {
        this.btnScheduled = this.createButtonIcon('scheduled btn-scheduled float hide', { noRipple: true });
        attachClickEvent(this.btnScheduled, (e) => {
            this.appImManager.openScheduled(this.chat.peerId);
        }, { listenerSetter: this.listenerSetter });
        this.listenerSetter.add(rootScope)('scheduled_new', ({ peerId }) => {
            if (this.chat.peerId !== peerId) {
                return;
            }
            this.btnScheduled.classList.remove('hide');
        });
        this.listenerSetter.add(rootScope)('scheduled_delete', ({ peerId }) => {
            if (this.chat.peerId !== peerId) {
                return;
            }
            this.managers.appMessagesManager.getScheduledMessages(this.chat.peerId).then((value) => {
                this.btnScheduled.classList.toggle('hide', !value.length);
            });
        });
    }
    constructReplyMarkup() {
        this.btnToggleReplyMarkup = this.createButtonIcon('botcom toggle-reply-markup float hide', { noRipple: true });
        this.replyKeyboard = new ReplyKeyboard({
            appendTo: this.rowsWrapper,
            listenerSetter: this.listenerSetter,
            managers: this.managers,
            btnHover: this.btnToggleReplyMarkup,
            chatInput: this,
            middleware: this.middlewareHelper.get()
        });
        this.listenerSetter.add(this.replyKeyboard)('open', () => this.btnToggleReplyMarkup.classList.add('active'));
        this.listenerSetter.add(this.replyKeyboard)('close', () => this.btnToggleReplyMarkup.classList.remove('active'));
    }
    constructBotCommands() {
        this.botCommands = new ChatBotCommands(this.rowsWrapper, this, this.managers);
        this.botCommandsToggle = document.createElement('div');
        this.botCommandsToggle.classList.add('new-message-bot-commands');
        this.botCommandsToggle.append(Icon('webview', 'new-message-bot-commands-view-icon'));
        const scaler = document.createElement('div');
        scaler.classList.add('new-message-bot-commands-icon-scale');
        const icon = this.botCommandsIcon = document.createElement('div');
        icon.classList.add('animated-menu-icon', 'animated-menu-close-icon');
        scaler.append(icon);
        this.botCommandsView = document.createElement('div');
        this.botCommandsView.classList.add('new-message-bot-commands-view');
        this.botCommandsToggle.append(scaler, this.botCommandsView);
        let webViewTempId = 0, waitingForWebView = false;
        attachClickEvent(this.botCommandsToggle, (e) => {
            var _a;
            cancelEvent(e);
            if (((_a = this.hasOffset) === null || _a === void 0 ? void 0 : _a.type) !== 'commands' || !this.hasOffset.forwards) {
                return;
            }
            const botId = this.chat.peerId.toUserId();
            const { botMenuButton } = this;
            if (botMenuButton) {
                if (waitingForWebView) {
                    return;
                }
                const tempId = ++webViewTempId;
                waitingForWebView = true;
                Promise.resolve().then(() => {
                    if (webViewTempId !== tempId) {
                        return;
                    }
                    return this.chat.openWebApp({
                        botId,
                        url: botMenuButton.url,
                        buttonText: botMenuButton.text,
                        fromBotMenu: true
                    });
                }).finally(() => {
                    if (webViewTempId === tempId) {
                        waitingForWebView = false;
                    }
                });
                return;
            }
            const middleware = this.getMiddleware();
            const isShown = icon.classList.contains('state-back');
            if (isShown) {
                this.botCommands.toggle(true);
                // icon.classList.remove('state-back');
            }
            else {
                this.botCommands.setUserId(botId, middleware);
                // icon.classList.add('state-back');
            }
        }, { listenerSetter: this.listenerSetter });
        this.botCommands.addEventListener('visible', () => {
            icon.classList.add('state-back');
        });
        this.botCommands.addEventListener('hiding', () => {
            icon.classList.remove('state-back');
        });
    }
    constructRecorder() {
        // All recording state + behaviour lives in ChatRecording now; constructing
        // it wires the recorders, mounts the voice + video panels, and installs the
        // record-mode switch menu (the same work this method used to do inline).
        this.recordingController = new ChatRecording(this);
    }
    constructPeerHelpers() {
        var _a;
        if (!this.excludeParts.reply) {
            this.constructReplyElements();
            if (!this.excludeParts.forwardOptions) {
                this.constructForwardElements();
                this.constructWebPageElements();
            }
        }
        this.composerControls = mountChatComposerControls({
            showEmoji: !this.excludeParts.emoticons,
            noRipple: this.noRipple
        });
        this.getMiddleware().onDestroy(() => this.composerControls.unmount());
        this.newMessageWrapper = this.composerControls.root;
        this.attachMenu = this.composerControls.attach;
        this.btnToggleEmoticons = this.composerControls.emoji;
        this.btnSendContainer = this.composerControls.sendContainer;
        this.btnSend = this.composerControls.send;
        if (REPLY_IN_TOPIC) {
            this.replyInTopicOverlay = document.createElement('div');
            this.replyInTopicOverlay.classList.add('reply-in-topic-overlay', 'hide');
            this.replyInTopicOverlay.append(i18n('Chat.Input.ReplyToAnswer'));
        }
        this.btnSendGift = this.createButtonIcon('gift toggle-send-gift float hide', { noRipple: true });
        attachClickEvent(this.btnSendGift, () => {
            PopupElement.createPopup(PopupSendGift, { peerId: this.chat.peerId });
        }, { listenerSetter: this.listenerSetter });
        this.inputMessageContainer = document.createElement('div');
        this.inputMessageContainer.classList.add('input-message-container');
        this.composerControls.configureAiEditor({
            container: this.inputMessageContainer,
            onClick: () => openComposerAiEditor({
                instance: this,
                inputField: this.messageInputField,
                onApply: (text) => this.applyAiEditorText(text),
                canSend: true
            })
        });
        this.inputState.set({ inputMessageContainerInited: true });
        if (this.goDownBtn) {
            this.goDownUnreadBadge = createBadge('span', 24, 'primary');
            this.goDownBtn.append(this.goDownUnreadBadge);
        }
        if (!this.excludeParts.mentionButton) {
            this.constructMentionButton();
            this.constructMentionButton('reaction');
            this.constructMentionButton('pollVote');
        }
        if (!this.excludeParts.scheduled) {
            this.constructScheduledButton();
        }
        if (!this.excludeParts.replyMarkup) {
            this.constructReplyMarkup();
        }
        if (!this.excludeParts.botCommands) {
            this.constructBotCommands();
        }
        this.sendCurrentLocation = async(live = false) => {
            if (!navigator.geolocation) {
                toastNew({ langPackKey: 'Error.AnError' });
                return;
            }
            let position;
            try {
                position = await new Promise((resolve, reject) => {
                    navigator.geolocation.getCurrentPosition(resolve, reject, {
                        enableHighAccuracy: true,
                        maximumAge: 30000,
                        timeout: 15000
                    });
                });
            }
            catch (error) {
                toastNew({ langPackKey: 'Error.AnError' });
                return;
            }
            const { latitude, longitude, accuracy } = position.coords;
            const sendingParams = this.chat.getMessageSendingParams();
            const locationOptions = Object.assign(Object.assign({}, sendingParams), {
                latitude,
                longitude,
                accuracyRadius: Number.isFinite(accuracy) ? Math.round(accuracy) : undefined
            });
            try {
                if (live) {
                    await this.managers.appMessagesManager.sendLiveLocation(locationOptions);
                }
                else {
                    await this.managers.appMessagesManager.sendLocation(locationOptions);
                }
            }
            catch (error) {
                toastNew({ langPackKey: 'Error.AnError' });
            }
        };
        // const getSendMediaRights = () => Promise.all([this.chat.canSend('send_photos'), this.chat.canSend('send_videos')]).then(([photos, videos]) => ({photos, videos}));
        const inputThis = this;
        this.attachMenuButtons = [{
                icon: 'image',
                text: 'Chat.Input.Attach.PhotoOrVideo',
                onClick: () => this.onAttachClick(false, true, true),
                verify: () => canUploadAsWhenEditing({ asWhat: 'media', message: this.editMessage })
                // verify: () => getSendMediaRights().then(({photos, videos}) => photos && videos)
            }, /* {
              icon: 'image',
              text: 'AttachPhoto',
              onClick: () => onAttachMediaClick(true, false),
              verify: () => getSendMediaRights().then(({photos, videos}) => photos && !videos)
            }, {
              icon: 'image',
              text: 'AttachVideo',
              onClick: () => onAttachMediaClick(false, true),
              verify: () => getSendMediaRights().then(({photos, videos}) => !photos && videos)
            }, */
            {
                icon: 'document',
                text: 'Chat.Input.Attach.Document',
                onClick: () => this.onAttachClick(true),
                verify: () => canUploadAsWhenEditing({ asWhat: 'document', message: this.editMessage })
                // verify: () => this.chat.canSend('send_docs')
            }, {
                icon: 'location',
                text: 'AttachLocation',
                onClick: () => this.sendCurrentLocation(),
                verify: () => !this.editMsgId && !this.ephemeralComposer && !!navigator.geolocation
            }, {
                icon: 'livelocation',
                text: 'AttachLiveLocation',
                onClick: () => this.sendCurrentLocation(true),
                verify: () => !this.editMsgId && !this.ephemeralComposer && !!navigator.geolocation
            }, {
                icon: 'brush',
                get text() {
                    return getEditMediaLangKey(inputThis.editMessage);
                },
                onClick: () => this.editMediaWithEditor(),
                verify: () => canEditMessageMediaWithEditor(this.editMessage)
            }, {
                icon: 'gift',
                text: 'GiftPremium',
                onClick: () => this.chat.appImManager.giftPremium(this.chat.peerId),
                verify: () => {
                    if (this.editMsgId)
                        return;
                    return this.chat && Promise.all([
                        this.chat.canGiftPremium(),
                        this.managers.apiManager.getAppConfig()
                    ]).then(([canGift, { premium_gift_attach_menu_icon }]) => canGift && premium_gift_attach_menu_icon);
                }
            }, {
                icon: 'poll',
                text: 'Poll',
                onClick: async() => {
                    if (this.ephemeralComposer) {
                        return;
                    }
                    const pollsAction = 'send_polls';
                    if (!(await this.chat.canSend(pollsAction))) {
                        toastNew({ langPackKey: POSTING_NOT_ALLOWED_MAP[pollsAction] });
                        return;
                    }
                    const { default: openComposerPollPopup } = await import('./composerPollPopup');
                    const supportedMediaTypes = ['link'];
                    const supportedPromises = [
                        [this.chat.canSend('send_photos'), 'photo'],
                        [this.chat.canSend('send_stickers'), 'sticker'],
                        [this.chat.canSend('send_videos'), 'video'],
                        [this.chat.canSend('send_gifs'), 'gif']
                    ];
                    for (const [canSendPromise, type] of supportedPromises) {
                        if (await canSendPromise)
                            supportedMediaTypes.push(type);
                    }
                    if (this.ephemeralComposer) {
                        return;
                    }
                    openComposerPollPopup({
                        isBroadcast: this.chat.isBroadcast,
                        supportedMediaTypes: supportedMediaTypes,
                        onSubmit: async(payload) => {
                            if (this.ephemeralComposer) {
                                return;
                            }
                            const attachments = [
                                payload.descriptionAttachment,
                                payload.explanationAttachment,
                                ...payload.pollOptions.map((option) => option.attachment)
                            ];
                            const requiredRights = new Set();
                            for (const attachment of attachments) {
                                if (!attachment)
                                    continue;
                                switch (attachment.type) {
                                    case 'photo':
                                        requiredRights.add('send_photos');
                                        break;
                                    case 'sticker':
                                        requiredRights.add('send_stickers');
                                        break;
                                    case 'video':
                                        requiredRights.add(attachment.isAnimated ? 'send_gifs' : 'send_videos');
                                        break;
                                }
                            }
                            for (const right of requiredRights) {
                                if (!(await this.chat.canSend(right))) {
                                    toastNew({ langPackKey: POSTING_NOT_ALLOWED_MAP[right] });
                                    return;
                                }
                            }
                            if (this.ephemeralComposer) {
                                return;
                            }
                            const sendingParams = this.chat.getMessageSendingParams();
                            const preparedPaymentResult = await this.chat.input.paidMessageInterceptor.prepareStarsForPayment(1);
                            if (preparedPaymentResult === PAYMENT_REJECTED)
                                return;
                            sendingParams.confirmedPaymentResult = preparedPaymentResult;
                            await this.managers.appPollsManager.sendPollMessage(sendingParams, payload);
                        }
                    });
                    // PopupElement.createPopup(PopupCreatePoll, this.chat).show();
                },
                verify: () => {
                    if (this.editMsgId || this.ephemeralComposer)
                        return;
                    return (!this.chat.isMonoforum && this.chat.peerId.isAnyChat()) || this.chat.isBot || this.chat.peerId === rootScope.myId;
                }
            }, {
                icon: 'checkround',
                text: 'Checklist',
                onClick: async() => {
                    if (this.ephemeralComposer) {
                        return;
                    }
                    if (this.chat.peerId.isAnyChat()) {
                        const action = 'send_polls';
                        if (!(await this.chat.canSend(action))) {
                            toastNew({ langPackKey: POSTING_NOT_ALLOWED_MAP[action] });
                            return;
                        }
                    }
                    if (!rootScope.premium) {
                        PopupPremium.show();
                        return;
                    }
                    if (this.ephemeralComposer) {
                        return;
                    }
                    showChecklistPopup({ chat: this.chat });
                },
                verify: () => !this.editMsgId && !this.chat.isMonoforum && !this.ephemeralComposer
            }];
        const attachMenuButtons = this.attachMenuButtons.slice();
        ButtonMenuToggle({
            container: this.attachMenu,
            buttonOptions: { noRipple: true },
            listenerSetter: this.listenerSetter,
            direction: 'top-right',
            buttons: this.attachMenuButtons,
            onOpenBefore: this.excludeParts.attachMenu ? undefined : async() => {
                const attachMenuBots = (this.chat.isMonoforum || this.editMsgId) ? [] : await this.managers.appAttachMenuBotsManager.getAttachMenuBots();
                const buttons = attachMenuButtons.slice();
                const attachMenuBotsButtons = attachMenuBots.filter((attachMenuBot) => {
                    return attachMenuBot.pFlags.show_in_attach_menu;
                }).map((attachMenuBot) => {
                    const icon = getAttachMenuBotIcon(attachMenuBot);
                    const button = {
                        regularText: wrapEmojiText(attachMenuBot.short_name),
                        onClick: () => {
                            this.chat.openWebApp({ attachMenuBot, fromAttachMenu: true });
                        },
                        iconDoc: icon === null || icon === void 0 ? void 0 : icon.icon,
                        verify: async() => {
                            let found = false;
                            const verifyMap = {
                                attachMenuPeerTypeSameBotPM: () => this.chat.peerId.toUserId() === attachMenuBot.bot_id,
                                attachMenuPeerTypeBotPM: () => this.chat.isBot,
                                attachMenuPeerTypePM: () => this.chat.peerId.isUser(),
                                attachMenuPeerTypeChat: () => this.chat.isAnyGroup,
                                attachMenuPeerTypeBroadcast: () => this.chat.isBroadcast
                            };
                            for (const peerType of attachMenuBot.peer_types) {
                                const verify = verifyMap[peerType._];
                                found = await verify();
                                if (found) {
                                    break;
                                }
                            }
                            return found;
                        }
                    };
                    return button;
                });
                buttons.splice(buttons.length, 0, ...attachMenuBotsButtons);
                this.attachMenuButtons.splice(0, this.attachMenuButtons.length, ...buttons);
            },
            onOpen: () => {
                var _a, _b;
                (_a = this.emoticonsDropdown) === null || _a === void 0 ? void 0 : _a.toggle(false);
                (_b = this.onMenuToggle) === null || _b === void 0 ? void 0 : _b.call(this, true);
            },
            onClose: () => {
                var _a;
                (_a = this.onMenuToggle) === null || _a === void 0 ? void 0 : _a.call(this, false);
            }
        });
        this.attachMenu.classList.add('attach-file');
        this.btnSuggestPost = ButtonIcon('suggested hide');
        attachClickEvent(this.btnSuggestPost, wrapAsyncClickHandler(async() => {
            await this.openSuggestPostPopup();
        }));
        this.btnAutoDeletePeriod = ButtonIcon('auto_delete_circle_clock hide');
        attachClickEvent(this.btnAutoDeletePeriod, wrapAsyncClickHandler(async() => {
            if (await this.chat.canManageAutoDelete()) {
                await this.chat.openAutoDeleteMessagesCustomTimePopup();
                return;
            }
            const period = await this.managers.appMessagesManager.getAutoDeletePeriod(this.chat.peerId);
            if (period) {
                toastNew({
                    langPackKey: 'AutoDeleteAfter',
                    langPackArguments: [wrapFormattedDuration(formatDuration(period, 1))]
                });
            }
        }));
        this.fileInput = document.createElement('input');
        this.fileInput.type = 'file';
        this.fileInput.multiple = true;
        this.fileInput.style.display = 'none';
        this.composerControls.content.append(...[
            this.botCommandsToggle,
            this.inputMessageContainer,
            this.btnScheduled,
            this.btnToggleReplyMarkup,
            this.btnSuggestPost,
            this.btnAutoDeletePeriod,
            this.btnSendGift,
            this.fileInput
        ].filter(Boolean));
        this.inputState.refresh();
        if ((_a = this.replyElements) === null || _a === void 0 ? void 0 : _a.container)
            this.rowsWrapper.append(this.replyElements.container);
        this.autocompleteHelperController = new AutocompleteHelperController();
        this.stickersHelper = new StickersHelper(this.rowsWrapper, this.autocompleteHelperController, this.chat, this.managers);
        this.emojiHelper = new EmojiHelper(this.rowsWrapper, this.autocompleteHelperController, this, this.managers);
        // * stickers + custom-emoji-by-emoji suggestions can be visible at the same time;
        // * emoji helper positions itself above the stickers panel and hides on stickers scroll
        this.emojiHelper.addSibling(this.stickersHelper);
        this.emojiHelper.attachStickersHelper(this.stickersHelper);
        if (!this.excludeParts.commandsHelper)
            this.commandsHelper = new CommandsHelper(this.rowsWrapper, this.autocompleteHelperController, this, this.managers);
        this.mentionsHelper = new MentionsHelper(this.rowsWrapper, this.autocompleteHelperController, this, this.managers);
        this.inlineHelper = new InlineHelper(this.rowsWrapper, this.autocompleteHelperController, this.chat, this.managers);
        this.rowsWrapper.append(this.composerControls.host);
        this.btnCancelRecord = this.createButtonIcon('binfilled btn-circle btn-record-cancel chat-input-secondary-button chat-secondary-button');
        this.addStarsBadge();
        this.effect = this.composerControls.getSelectedEffect;
        this.setEffect = this.composerControls.setSelectedEffect;
        this.sendMenu = new SendMenu({
            onSilentClick: () => {
                this.sendSilent = true;
                if (this.recording)
                    this.recordingController.finishRecordingFromMenu();
                else
                    this.sendMessage();
            },
            onScheduleClick: () => {
                if (this.recording)
                    this.scheduleSending(() => this.recordingController.finishRecordingFromMenu());
                else
                    this.scheduleSending(undefined);
            },
            onSendWhenOnlineClick: () => {
                if (this.recording)
                    this.setScheduleTimestamp(SEND_WHEN_ONLINE_TIMESTAMP, () => this.recordingController.finishRecordingFromMenu());
                else
                    this.setScheduleTimestamp(SEND_WHEN_ONLINE_TIMESTAMP, this.sendMessage.bind(this, true));
            },
            middleware: this.chat.destroyMiddlewareHelper.get(),
            openSide: 'top-left',
            onContextElement: this.btnSend,
            onOpen: () => {
                var _a;
                const good = !this.ephemeralComposer &&
                    this.chat.type !== ChatType.Scheduled &&
                    (this.recording || !this.isInputEmpty() || !!(this.forwarding && Object.keys(this.forwarding).length)) &&
                    !this.editMsgId;
                if (good) {
                    (_a = this.emoticonsDropdown) === null || _a === void 0 ? void 0 : _a.toggle(false);
                }
                return good;
            },
            // While recording, the send button is the only visible original control —
            // the trash / pause-toggle / play buttons of the recording panel are also
            // live. Without this guard, a left-click on any of them while the
            // schedule/silent menu is open would close the menu AND trigger that
            // button's action (cancel recording, pause, etc.). Capturing clicks at
            // the document level keeps the behaviour consistent: any click anywhere
            // outside the menu just dismisses the menu, no action fires.
            onToggle: (open) => this.recordingController.setVoiceRecordingMenuGuard(open),
            canSendWhenOnline: this.canSendWhenOnline,
            onRef: (element) => {
                this.btnSendContainer.append(element);
            },
            withEffects: () => this.chat.peerId.isUser() && this.chat.peerId !== rootScope.myId,
            effect: this.effect,
            onEffect: this.setEffect
        });
        // btnCancelRecord is built above but intentionally not appended to the DOM.
        this.inputContainer.append(...[this.btnReaction].filter(Boolean));
        // The voice + round-video recording panels are constructed and mounted by
        // ChatRecording (built in constructRecorder below): the voice panel is
        // inserted into newMessageWrapper before btnSendContainer, the round-video
        // preview overlay onto <body>.
        if (this.btnToggleEmoticons) {
            this.emoticonsDropdown.attachButtonListener(this.btnToggleEmoticons, this.listenerSetter);
            this.listenerSetter.add(this.emoticonsDropdown)('open', this.onEmoticonsOpen);
            this.listenerSetter.add(this.emoticonsDropdown)('close', this.onEmoticonsClose);
            if (emoticonsDropdown === this.emoticonsDropdown) {
                this.composerControls.setResponsiveTarget(this.emoticonsDropdown.getElement());
            }
        }
        this.attachMessageInputField();
        /* this.attachMenu.addEventListener('mousedown', (e) => {
          const hidden = this.attachMenu.querySelectorAll('.hide');
          if(hidden.length === this.attachMenuButtons.length) {
            toast(POSTING_MEDIA_NOT_ALLOWED);
            cancelEvent(e);
            return false;
          }
        }, {passive: false, capture: true}); */
        this.listenerSetter.add(rootScope)('settings_updated', () => {
            var _a;
            if (this.stickersHelper || this.emojiHelper) {
                // this.previousQuery = undefined;
                this.previousQuery = '';
                this.checkAutocomplete();
                /* if(!rootScope.settings.stickers.suggest) {
                  this.stickersHelper.checkEmoticon('');
                } else {
                  this.onMessageInput();
                } */
            }
            (_a = this.messageInputField) === null || _a === void 0 ? void 0 : _a.onFakeInput();
        });
        if (this.chat) {
            this.setChatListeners();
        }
        // Builds the ChatRecording controller, which wires the recorders, mounts the
        // voice + round-video panels, and installs the record-mode switch menu.
        this.constructRecorder();
        this.updateSendBtn();
        this.listenerSetter.add(this.fileInput)('change', (e) => {
            const fileList = e.target.files;
            const selectedFiles = Array.from(fileList);
            const ephemeralSnapshot = this.fileSelectionEphemeralSnapshot;
            this.fileSelectionEphemeralSnapshot = undefined;
            const isEphemeral = !!ephemeralSnapshot || this.ephemeralComposer;
            const files = isEphemeral ? selectedFiles.slice(0, 1) : selectedFiles;
            if (files.length !== selectedFiles.length) {
                toastNew({ langPackKey: 'Ephemeral.SingleAttachment' });
            }
            this.fileSelectionPromise.resolve(files);
            if (!files.length) {
                return;
            }
            const newMediaPopup = getCurrentNewMediaPopup();
            if (newMediaPopup) {
                newMediaPopup.addFiles(files);
            }
            else {
                PopupElement.createPopup(PopupNewMedia, this.chat, files, this.willAttachType, undefined, undefined, ephemeralSnapshot);
            }
            this.fileInput.value = '';
        }, false);
        attachClickEvent(this.btnSend, this.onBtnSendClick, { listenerSetter: this.listenerSetter, touchMouseDown: true });
        this.saveDraftDebounced = debounce(() => this.saveDraft(), 2500, false, true);
        const makeControlButton = (langKey, filled) => {
            const button = Button(`btn-primary ${filled ? 'btn-color-primary' : 'btn-transparent'} text-bold chat-input-control-button chat-input-plate-button`);
            button.append(langKey instanceof HTMLElement ? langKey : i18n(langKey));
            return button;
        };
        this.botStartBtn = makeControlButton('BotStart');
        this.unblockBtn = makeControlButton('Unblock');
        this.joinBtn = this.chat.topbar && makeControlButton('ChannelJoin', true);
        this.channelMuteBtn = makeControlButton('ChatList.Context.Mute');
        this.channelMuteBtn.classList.add('hide');
        this.onlyPremiumBtnText = new I18n.IntlElement({ key: 'Chat.Input.PremiumRequiredButton', args: [0, document.createElement('a')] });
        this.onlyPremiumBtn = makeControlButton(this.onlyPremiumBtnText.element);
        const frozenText = document.createElement('span');
        frozenText.classList.add('chat-input-frozen-text');
        const frozenText1 = i18n('Chat.Input.FrozenButton1');
        frozenText1.classList.add('danger');
        const frozenText2 = i18n('Chat.Input.FrozenButton2');
        frozenText2.classList.add('secondary', 'chat-input-frozen-text-subtitle');
        frozenText.append(frozenText1, frozenText2);
        this.frozenBtn = makeControlButton(frozenText);
        attachClickEvent(this.botStartBtn, this.startBot, { listenerSetter: this.listenerSetter });
        attachClickEvent(this.unblockBtn, this.unblockUser, { listenerSetter: this.listenerSetter });
        attachClickEvent(this.onlyPremiumBtn, () => {
            PopupPremium.show();
        }, { listenerSetter: this.listenerSetter });
        attachClickEvent(this.frozenBtn, () => {
            showFrozenPopup();
        }, { listenerSetter: this.listenerSetter });
        this.joinBtn && attachClickEvent(this.joinBtn, this.chat.topbar.onJoinClick.bind(this.chat.topbar, this.joinBtn), { listenerSetter: this.listenerSetter });
        attachClickEvent(this.channelMuteBtn, () => {
            this.managers.appMessagesManager.togglePeerMute({ peerId: this.chat.peerId });
        }, { listenerSetter: this.listenerSetter });
        // * pinned part start
        this.pinnedControlBtn = Button('btn-primary btn-transparent text-bold chat-input-control-button chat-input-plate-button', { icon: 'unpin' });
        this.listenerSetter.add(this.pinnedControlBtn)('click', () => {
            const peerId = this.chat.peerId;
            PopupElement.createPopup(PopupPinMessage, peerId, 0, true, () => {
                this.chat.appImManager.setPeer({ isDeleting: true }); // * close tab
                // ! костыль, это скроет закреплённые сообщения сразу, вместо того, чтобы ждать пока анимация перехода закончится
                const originalChat = this.chat.appImManager.chat;
                if (originalChat.topbar.pinnedMessage) {
                    originalChat.topbar.pinnedMessage.setHidden(true);
                }
            });
        });
        // * pinned part end
        this.openChatBtn = makeControlButton('OpenChat');
        attachClickEvent(this.openChatBtn, () => {
            this.chat.appImManager.setInnerPeer({
                peerId: this.chat.threadId
            });
        }, { listenerSetter: this.listenerSetter });
        // Channel "can't write" plate side buttons: write-in-direct (shown only
        // when the channel has a linked direct-messages chat) and gift.
        this.directControlBtn = this.createButtonIcon('comments hide');
        attachClickEvent(this.directControlBtn, () => {
            const channel = this.chat.peer;
            const monoforumId = channel === null || channel === void 0 ? void 0 : channel.linked_monoforum_id;
            if (monoforumId) {
                this.chat.appImManager.setInnerPeer({ peerId: monoforumId.toPeerId(true) });
            }
        }, { listenerSetter: this.listenerSetter });
        this.giftControlBtn = this.createButtonIcon('gift hide');
        attachClickEvent(this.giftControlBtn, () => {
            PopupElement.createPopup(PopupSendGift, { peerId: this.chat.peerId });
        }, { listenerSetter: this.listenerSetter });
        // The control container is now a single uniform-width plate:
        // Button.Icon + Button + Button.Icon (see controlPlate.tsx). All the
        // single-button states share the centre slot — only one is ever visible.
        const controlPlate = ChatInputPlate({
            left: this.directControlBtn,
            right: this.giftControlBtn,
            center: [
                this.botStartBtn,
                this.unblockBtn,
                this.joinBtn,
                this.channelMuteBtn,
                this.onlyPremiumBtn,
                this.frozenBtn,
                this.pinnedControlBtn,
                this.openChatBtn
            ].filter(Boolean)
        });
        this.controlContainer.append(...[
            controlPlate,
            this.replyInTopicOverlay
        ].filter(Boolean));
    }
    setChatListeners() {
        this.listenerSetter.add(rootScope)('global_privacy_update', () => {
            this.updateGiftButtonVisibility();
        });
        this.listenerSetter.add(rootScope)('peer_full_update', (peerId) => {
            var _a, _b;
            if (peerId === ((_a = this.chat) === null || _a === void 0 ? void 0 : _a.peerId)) {
                this.updateGiftButtonVisibility();
                this.updateEphemeralComposer();
                if ((_b = this.previousQuery) === null || _b === void 0 ? void 0 : _b.startsWith('/')) {
                    this.previousQuery = undefined;
                    this.checkAutocomplete();
                }
            }
        });
        this.listenerSetter.add(rootScope)('draft_updated', ({ peerId, threadId, monoforumThreadId, draft, force }) => {
            // We don't have draft functionality when in the global monoforum chat, but we still need to clear the input right after sending the message
            if (!draft && force && this.chat.peerId === peerId && this.chat.isMonoforum) {
                this.setDraft(draft, true, force);
                return;
            }
            if (this.chat.threadId !== threadId || this.chat.monoforumThreadId !== monoforumThreadId || this.chat.peerId !== peerId || PEER_EXCEPTIONS.has(this.chat.type))
                return;
            if (!draft) {
                // a pending local save means the user is actively typing newer content —
                // let it win and sync normally instead of clobbering it with the remote clear.
                // but a forced clear is our OWN send completing (clearDraft: true), so always
                // honour it — otherwise the input never clears after sending while typing.
                if (!force && this.saveDraftDebounced.isDebounced())
                    return;
                this.saveDraftDebounced.clearTimeout();
            }
            this.setDraft(draft, true, force);
        });
        this.listenerSetter.add(this.appImManager)('peer_changing', (chat) => {
            if (this.chat === chat && (this.chat.type === ChatType.Chat || this.chat.type === ChatType.Discussion)) {
                this.saveDraft();
            }
        });
        this.listenerSetter.add(this.appImManager)('chat_changing', ({ from, to }) => {
            if (this.chat === from) {
                this.autocompleteHelperController.toggleListNavigation(false);
            }
            else if (this.chat === to) {
                this.autocompleteHelperController.toggleListNavigation(true);
            }
        });
        this.listenerSetter.add(rootScope)('scheduled_delete', ({ peerId, mids }) => {
            if (this.chat.type === ChatType.Scheduled && this.chat.peerId === peerId && mids.includes(this.editMsgId)) {
                this.onMessageSent();
            }
        });
        this.listenerSetter.add(rootScope)('history_delete', ({ peerId, msgs }) => {
            if (this.chat.peerId === peerId && !PEER_EXCEPTIONS.has(this.chat.type)) {
                if (msgs.has(this.editMsgId)) {
                    this.onMessageSent();
                }
                if (this.replyToMsgId && msgs.has(this.replyToMsgId)) {
                    this.clearHelper();
                }
                /* if(this.chat.isStartButtonNeeded()) {
                  this.setStartParam(BOT_START_PARAM);
                } */
            }
        });
        this.listenerSetter.add(rootScope)('ephemeral_history_delete', ({ peerId, msgs }) => {
            if (this.chat.peerId === peerId && this.replyToMsgId && msgs.has(this.replyToMsgId)) {
                this.clearHelper();
            }
        });
        this.listenerSetter.add(rootScope)('dialogs_multiupdate', (dialogs) => {
            if (dialogs.has(this.chat.peerId) && (this.chat.type === ChatType.Chat || this.chat.type === ChatType.Discussion)) {
                if (this.startParam === BOT_START_PARAM) {
                    this.setStartParam();
                }
                else { // updateNewMessage comes earlier than dialog appers
                    this.center(true);
                }
            }
        });
        this.listenerSetter.add(rootScope)('auto_delete_period_update', ({ peerId, period }) => {
            if (this.chat.peerId !== peerId)
                return;
            if (period) {
                this.btnAutoDeletePeriod.replaceChildren(createAutoDeleteIcon(period));
                this.btnAutoDeletePeriod.classList.remove('hide');
            }
            else {
                this.btnAutoDeletePeriod.classList.add('hide');
            }
        });
        // Keep the channel "can't write" plate's Mute/Unmute label in sync.
        this.listenerSetter.add(rootScope)('dialog_notify_settings', (dialog) => {
            if (this.chat.peerId === dialog.peerId) {
                this.updateChannelMuteButton();
            }
        });
    }
    _center(neededFakeContainer, animate) {
        if (!neededFakeContainer && !this.inputContainer.classList.contains('is-centering')) {
            return;
        }
        if (neededFakeContainer === this.fakeWrapperTo) {
            return;
        }
        /* if(neededFakeContainer === this.botStartContainer && this.fakeWrapperTo === this.fakeSelectionWrapper) {
          this.inputContainer.classList.remove('is-centering');
          void this.rowsWrapper.offsetLeft; // reflow
          // this.inputContainer.classList.add('is-centering');
          // void this.rowsWrapper.offsetLeft; // reflow
        } */
        const fakeSelectionWrapper = neededFakeContainer || this.fakeWrapperTo;
        const forwards = !!neededFakeContainer;
        const oldFakeWrapperTo = this.fakeWrapperTo;
        let transform = '', borderRadius = '', needTranslateX;
        // if(forwards) {]
        const fakeSelectionRect = fakeSelectionWrapper.getBoundingClientRect();
        const fakeRowsRect = this.fakeRowsWrapper.getBoundingClientRect();
        const widthFrom = fakeRowsRect.width;
        const widthTo = fakeSelectionRect.width;
        if (widthFrom !== widthTo) {
            const scale = (widthTo /*  - 8 */) / widthFrom;
            const initTranslateX = (widthFrom - widthTo) / 2;
            needTranslateX = fakeSelectionRect.left - fakeRowsRect.left - initTranslateX;
            if (forwards) {
                transform = `translateX(${needTranslateX}px) scaleX(${scale})`;
                // transform = `translateX(0px) scaleX(${scale})`;
                if (scale < 1) {
                    const br = 16;
                    borderRadius = '' + (br + br * (1 - scale)) + 'px';
                }
            }
            // scale = widthTo / widthFrom;
        }
        // }
        this.fakeWrapperTo = neededFakeContainer;
        const duration = animate ? 200 : 0;
        SetTransition({
            element: this.inputContainer,
            className: 'is-centering',
            forwards,
            duration
        });
        SetTransition({
            element: this.rowsWrapperWrapper,
            className: 'is-centering-to-control',
            forwards: !!(forwards && neededFakeContainer && neededFakeContainer.classList.contains('chat-input-control')),
            duration
        });
        this.rowsWrapper.style.transform = transform;
        this.rowsWrapper.style.borderRadius = borderRadius;
        return {
            transform,
            borderRadius,
            needTranslateX: oldFakeWrapperTo && ((neededFakeContainer &&
                neededFakeContainer.classList.contains('chat-input-control') &&
                oldFakeWrapperTo === this.fakeSelectionWrapper) || oldFakeWrapperTo.classList.contains('chat-input-control')) ? needTranslateX * -.5 : needTranslateX,
            widthFrom,
            widthTo
        };
    }
    async center(animate = false) {
            // While a peer change is in progress the plate must switch instantly —
            // otherwise an animated centering (e.g. from `dialogs_multiupdate`) races
            // `finishPeerChange` and the control plate flickers on chat switch.
            // Captured before the await so it reflects the moment `center` was called.
            const animated = animate && !this.peerChanging;
            return this._center(await this.getNeededFakeContainer(), animated);
    }
    setStartParam(startParam) {
        if (this.startParam === startParam) {
            return;
        }
        this.startParam = startParam;
        this.center(true);
    }
    isReplyInTopicOverlayNeeded() {
        return REPLY_IN_TOPIC &&
            this.chat.isForum &&
            !this.chat.isForumTopic &&
            !this.replyToMsgId &&
            this.chat.type === ChatType.Chat;
    }
    getJoinButtonType() {
        const { peerId, threadId, isMonoforum } = this.chat;
        if (peerId.isUser() || isMonoforum) {
            return;
        }
        const chat = this.chat.peer;
        if (!chat || !chat.pFlags.left || chat.pFlags.broadcast) {
            return;
        }
        if (chat.pFlags.join_request) {
            return 'request';
        }
        if (chat.pFlags.join_to_send || !threadId) {
            return 'join';
        }
    }
    /**
     * A broadcast channel the user can't post in — whether a plain subscriber or
     * not subscribed at all. Drives the "can't write" plate (join / mute + gift).
     */
    async isChannelControlNeeded() {
            var _a, _b;
            if (!this.joinBtn || this.chat.type !== ChatType.Chat || this.chat.peerId.isUser() || this.chat.isMonoforum) {
                return false;
            }
            if (!((_b = (_a = this.chat.peer) === null || _a === void 0 ? void 0 : _a.pFlags) === null || _b === void 0 ? void 0 : _b.broadcast)) {
                return false;
            }
            return !(await this.chat.canSend('send_messages'));
    }
    // Nobody can write to the Replies chat — official clients replace the
    // composer with the same Mute/Unmute plate as for channels.
    isRepliesChat(peerId = this.chat.peerId) {
        return peerId === REPLIES_PEER_ID && this.chat.type === ChatType.Chat;
    }
    // Keeps the channel "can't write" plate's centre button labelled Mute/Unmute.
    updateChannelMuteButton() {
        if (!this.channelMuteBtn) {
            return;
        }
        const peerId = this.chat.peerId;
        this.managers.appNotificationsManager.isPeerLocalMuted({ peerId, respectType: false }).then((muted) => {
            if (this.chat.peerId !== peerId) {
                return;
            }
            this.channelMuteBtn.replaceChildren(i18n(muted ? 'ChatList.Context.Unmute' : 'ChatList.Context.Mute'));
        });
    }
    async getNeededFakeContainer(startParam = this.startParam) {
            var _a;
            if ((_a = this.chat.selection) === null || _a === void 0 ? void 0 : _a.isSelecting) {
                return this.fakeSelectionWrapper;
            }
            else if (
            // startParam !== undefined || // * startParam isn't always should force control container, so it's commented
            // !(await this.chat.canSend()) || // ! WARNING, TEMPORARILY COMMENTED
            this.chat.type === ChatType.Pinned ||
                (this.chat.type === ChatType.Saved && this.chat.threadId !== this.chat.peerId) ||
                (await this.chat.isStartButtonNeeded()) ||
                this.isReplyInTopicOverlayNeeded() ||
                (this.chat.peerId.isUser() && (this.chat.isUserBlocked || this.chat.isPremiumRequired)) ||
                this.getJoinButtonType() ||
                (await this.isChannelControlNeeded()) ||
                this.isRepliesChat() ||
                (this.frozenBtn && this.chat.appConfig.freeze_since_date && !(await this.chat.canSend()))) {
                return this.controlContainer;
            }
    }
    getReadyToSend(callback) {
        return this.chat.type === ChatType.Scheduled ? (this.scheduleSending(callback), true) : (callback(), false);
    }
    setScheduleTimestamp(timestamp, callback, repeatPeriod) {
        const middleware = this.getMiddleware();
        const minTimestamp = (Date.now() / 1000 | 0) + 10;
        if (timestamp <= minTimestamp) {
            timestamp = undefined;
        }
        this.scheduleDate = timestamp;
        this.scheduleRepeatPeriod = repeatPeriod;
        callback();
        if (this.chat.type !== ChatType.Scheduled && this.chat.type !== ChatType.Stories && timestamp) {
            setTimeout(() => {
                if (!middleware()) {
                    return;
                }
                hideStickersPopups();
                this.appImManager.openScheduled(this.chat.peerId);
            }, 0);
        }
    }
    getMiddleware(...args) {
        return this.chat.bubbles.getMiddleware(...args);
    }
    async setUnreadCount() {
            if (!this.goDownUnreadBadge) {
                return;
            }
            const threadId = this.chat.type === ChatType.Discussion ? undefined : this.chat.threadId;
            const dialog = this.chat.monoforumThreadId ?
                await this.managers.monoforumDialogsStorage.getDialogByParent(this.chat.peerId, this.chat.monoforumThreadId) :
                (!threadId && getDialog(this.chat.peerId)) ||
                await this.managers.dialogsStorage.getAnyDialog(this.chat.peerId, threadId);
            if (isSavedDialog(dialog)) {
                return;
            }
            assumeType(dialog);
            const count = dialog === null || dialog === void 0 ? void 0 : dialog.unread_count;
            setBadgeContent(this.goDownUnreadBadge, '' + (count || ''));
            const isPeerLocalMuted = await this.managers.appNotificationsManager.isPeerLocalMuted({
                peerId: this.chat.peerId,
                respectType: true,
                threadId: this.chat.threadId
            });
            this.goDownUnreadBadge.classList.toggle('badge-gray', isPeerLocalMuted);
            if (this.goMentionUnreadBadge && this.chat.type === ChatType.Chat) {
                const hasMentions = !!((dialog === null || dialog === void 0 ? void 0 : dialog.unread_mentions_count) && dialog.unread_count);
                setBadgeContent(this.goMentionUnreadBadge, hasMentions ? '' + (dialog.unread_mentions_count) : '');
                this.goMentionBtn.classList.toggle('is-visible', hasMentions);
            }
            if (this.goReactionUnreadBadge && this.chat.type === ChatType.Chat) {
                const hasReactions = !!(dialog === null || dialog === void 0 ? void 0 : dialog.unread_reactions_count);
                setBadgeContent(this.goReactionUnreadBadge, hasReactions ? '' + (dialog.unread_reactions_count) : '');
                this.goReactionBtn.classList.toggle('is-visible', hasReactions);
            }
            if (this.goPollVoteUnreadBadge && this.chat.type === ChatType.Chat) {
                const hasPollVotes = !!(dialog === null || dialog === void 0 ? void 0 : dialog.unread_poll_votes_count);
                setBadgeContent(this.goPollVoteUnreadBadge, hasPollVotes ? '' + (dialog.unread_poll_votes_count) : '');
                this.goPollVoteBtn.classList.toggle('is-visible', hasPollVotes);
            }
    }
    getCurrentInputAsDraft(ignoreEmptyValue) {
        var _a;
        const { value, entities } = getRichValueWithCaret(this.messageInputField.input, true, false);
        let draft;
        if ((value.length || ignoreEmptyValue) || this.replyToMsgId || this.willSendWebPage) {
            const webPage = this.willSendWebPage;
            const webPageOptions = this.webPageOptions;
            const hasLargeMedia = !!((_a = webPage === null || webPage === void 0 ? void 0 : webPage.pFlags) === null || _a === void 0 ? void 0 : _a.has_large_media);
            const replyTo = this.getReplyTo();
            const isBotforumAllChats = this.chat.isBotforum && !this.chat.threadId;
            draft = {
                _: 'draftMessage',
                date: tsNow(true),
                message: value.trim(),
                entities: entities.length ? entities : undefined,
                pFlags: {
                    no_webpage: this.noWebPage,
                    invert_media: this.invertMedia || undefined
                },
                reply_to: !isBotforumAllChats && replyTo ? Object.assign({ _: 'inputReplyToMessage', reply_to_msg_id: replyTo.replyToMsgId, top_msg_id: this.chat.threadId, reply_to_peer_id: replyTo.replyToPeerId, monoforum_peer_id: replyTo.replyToMonoforumPeerId, poll_option: replyTo.replyToPollOption }, (replyTo.replyToQuote && {
                    quote_text: replyTo.replyToQuote.text,
                    quote_entities: replyTo.replyToQuote.entities,
                    quote_offset: replyTo.replyToQuote.offset
                })) : undefined,
                media: webPage ? {
                    _: 'inputMediaWebPage',
                    pFlags: {
                        force_large_media: hasLargeMedia && (webPageOptions === null || webPageOptions === void 0 ? void 0 : webPageOptions.largeMedia) || undefined,
                        force_small_media: hasLargeMedia && (webPageOptions === null || webPageOptions === void 0 ? void 0 : webPageOptions.smallMedia) || undefined,
                        optional: true
                    },
                    url: webPage.url
                } : undefined,
                effect: this.effect()
            };
        }
        return draft;
    }
    saveDraft() {
        const isMonoforumParent = this.chat.isMonoforum && !this.chat.monoforumThreadId;
        if (!this.chat.peerId ||
            this.editMsgId ||
            PEER_EXCEPTIONS.has(this.chat.type) ||
            isMonoforumParent) {
            return;
        }
        const draft = this.getCurrentInputAsDraft();
        this.managers.appDraftsManager.syncDraft({ peerId: this.chat.peerId, threadId: this.chat.threadId, monoforumThreadId: this.chat.monoforumThreadId, localDraft: draft });
    }
    mentionUser(peerId, isHelper) {
        Promise.resolve(this.managers.appPeersManager.getPeer(peerId)).then((peer) => {
            var _a;
            let str = '', entity;
            const usernames = getPeerActiveUsernames(peer);
            if (usernames[0]) {
                str = '@' + usernames[0];
                // * remember guest bots picked from the mention list so the composer treats the inserted
                // * @guestbot as a plain guest-chat message right away, with no inline-preloader flicker
                if ((_a = peer.pFlags) === null || _a === void 0 ? void 0 : _a.bot_guestchat) {
                    this.knownGuestBots.add(usernames[0].toLowerCase());
                }
            }
            else {
                if (peerId.isUser()) {
                    str = peer.first_name || peer.last_name;
                }
                else {
                    str = peer.title;
                }
                entity = {
                    _: 'messageEntityMentionName',
                    length: str.length,
                    offset: 0,
                    user_id: peer.id
                };
            }
            str += ' ';
            this.insertAtCaret(str, entity, isHelper);
        });
    }
    destroy() {
        // this.chat.log.error('Input destroying');
        var _a, _b, _c, _d;
        clearTimeout(this.deferredChromeTimer);
        this.deferredChromeTimer = undefined;
        this.unbindChatChrome?.();
        this.unbindChatChrome = undefined;
        this.autocompleteHelperController.destroy();
        this.placeholderParamsMiddlewareHelper.destroy();
        appNavigationController.removeItem(this.inputHelperNavigationItem);
        this.listenerSetter.removeAll();
        this.middlewareHelper.destroy();
        // Tears down the round-video waveform/playback, releases the camera, drops
        // any in-flight recording navigation item, and removes the body-mounted
        // round-preview element.
        (_a = this.recordingController) === null || _a === void 0 ? void 0 : _a.destroy();
        this.setCurrentHover();
        [
            (_b = this.replyElements) === null || _b === void 0 ? void 0 : _b.menuContainer,
            (_c = this.forwardElements) === null || _c === void 0 ? void 0 : _c.container,
            (_d = this.webPageElements) === null || _d === void 0 ? void 0 : _d.container
        ].forEach((menu) => {
            var _a;
            // matches('body') instead of `=== document.body` so a menu floated into the Document PiP
            // window's body (getOverlayRoot) is still torn down — its parent is the PiP body, not the tab's.
            if ((_a = menu === null || menu === void 0 ? void 0 : menu.parentElement) === null || _a === void 0 ? void 0 : _a.matches('body'))
                menu.remove();
        });
    }
    cleanup(helperToo = true) {
        if (this.chat && !this.chat.peerId) {
            this.chatInput.classList.add('hide');
            this.goDownBtn.classList.add('hide');
        }
        cancelSelection();
        this.lastTimeType = 0;
        this.startParam = undefined;
        if (this.toggleControlButtonDisability) {
            this.toggleControlButtonDisability();
            this.toggleControlButtonDisability = undefined;
        }
        if (this.messageInput) {
            this.clearInput();
            helperToo && this.clearHelper();
        }
    }
    async setDraft(draft, fromUpdate = true, force = false) {
            if ((!force && draft && !isInputEmpty(this.messageInput)) ||
                PEER_EXCEPTIONS.has(this.chat.type)) {
                return false;
            }
            if (!draft) {
                const isMonoforumParent = this.chat.isMonoforum && !this.chat.monoforumThreadId;
                draft = !isMonoforumParent ?
                    await this.managers.appDraftsManager.getDraft(this.chat.peerId, this.chat.threadId || this.chat.monoforumThreadId) :
                    undefined;
                if (!draft) {
                    if (force) { // this situation can only happen when sending message with clearDraft
                        /* const height = this.chatInput.getBoundingClientRect().height;
                        const willChangeHeight = 78 - height;
                        this.willChangeHeight = willChangeHeight; */
                        if (this.chat.container.classList.contains('is-helper-active')) {
                            this.t();
                        }
                        this.messageInputField.inputFake.textContent = '';
                        this.messageInputField.onFakeInput(false);
                        (this.chat.bubbles.messagesQueuePromise || Promise.resolve()).then(() => {
                            fastRaf(() => {
                                this.onMessageSent(true, undefined, true);
                            });
                        });
                    }
                    else if (fromUpdate && !this.saveDraftDebounced.isDebounced()) {
                        this.clearInput();
                        this.clearHelper();
                    }
                    return fromUpdate;
                }
            }
            const wrappedDraft = wrapDraft(draft, { wrappingForPeerId: this.chat.peerId });
            const currentDraft = this.getCurrentInputAsDraft();
            const replyTo = draft.reply_to;
            const draftReplyToMsgId = replyTo === null || replyTo === void 0 ? void 0 : replyTo.reply_to_msg_id;
            if (draftsAreEqual(draft, currentDraft)) {
                return false;
            }
            if (fromUpdate) {
                this.clearHelper();
            }
            this.noWebPage = draft.pFlags.no_webpage;
            if (draftReplyToMsgId) {
                this.initMessageReply({
                    replyToMsgId: draftReplyToMsgId,
                    replyToPeerId: replyTo.reply_to_peer_id && getPeerId(replyTo.reply_to_peer_id),
                    replyToQuote: replyTo.quote_text && {
                        text: replyTo.quote_text,
                        entities: replyTo.quote_entities,
                        offset: replyTo.quote_offset
                    },
                    replyToPollOption: replyTo.poll_option,
                    replyToMonoforumPeerId: replyTo.monoforum_peer_id && getPeerId(replyTo.monoforum_peer_id)
                });
            }
            this.setInputValue(wrappedDraft, fromUpdate, fromUpdate, draft);
            return true;
    }
    createSendAs() {
        this.sendAsPeerId = undefined;
        if (this.chat && (this.chat.type === ChatType.Chat || this.chat.type === ChatType.Discussion)) {
            let firstChange = true;
            this.sendAs = new ChatSendAs({
                managers: this.managers,
                onReady: (container, skipAnimation) => {
                    let useRafs = 0;
                    if (!container.parentElement) {
                        this.newMessageWrapper.prepend(container);
                        useRafs = 2;
                    }
                    this.updateOffset('as', true, skipAnimation, useRafs);
                },
                onChange: (sendAsPeerId) => {
                    this.sendAsPeerId = sendAsPeerId;
                    // do not change placeholder earlier than finishPeerChange does
                    if (firstChange) {
                        firstChange = false;
                        return;
                    }
                    this.getPlaceholderParams().then((params) => {
                        this.updateMessageInputPlaceholder(params);
                    });
                }
            });
        }
        else {
            this.sendAs = undefined;
        }
        return this.sendAs;
    }
    finishPeerChange(options) {
            const { peerId, startParam, middleware } = options;
            this.peerChanging = true;
            const { forwardElements, btnScheduled, replyKeyboard, sendMenu, goDownBtn, chatInput, botCommandsToggle, attachMenu } = this;
            const previousSendAs = this.sendAs;
            const sendAs = this.createSendAs();
            const filteredAttachMenuButtons = this.filterAttachMenuButtons();
            sendAs && (sendAs.setPeerId(peerId), sendAs.updateManual(true));
            this.swrInputExtras = {
                canManageAutoDelete: false,
                neededFakeContainer: undefined,
                peerTitleShort: '',
                placeholderParams: undefined
            };
            let didInitialApply = false;
            let lastJoinKey;
            let lastMuteKey;
            let lastPinnedKey;
            let lastAutoDeletePeriod;
            let lastBotUserFull;
            let lastUpdateInput;
            let lastCenteredFakeContainer;
            let lastStarsAmount;
            let lastInputState;
            let lastSendMenuIsPaid;
            const apply = () => {
            const isInitialApply = !didInitialApply;
            const snapshot = readChatChromeSnapshot(peerId, { getAppConfig: () => { var _a; return ((_a = this.chat) === null || _a === void 0 ? void 0 : _a.appConfig) || {}; } });
            const extras = this.swrInputExtras || {};
            const isBroadcast = snapshot.isBroadcast;
            const isBroadcastGroup = snapshot.isBroadcastGroup;
            const canPinMessage = snapshot.canPinMessage;
            const isBot = snapshot.isBot;
            const canSend = snapshot.canSend;
            const canSendPlain = snapshot.canSendPlain;
            const neededFakeContainer = extras.neededFakeContainer;
            const ackedPeerFull = { result: snapshot.fullPeer };
            const ackedScheduledMids = btnScheduled && !this.chat.threadId ? { result: snapshot.scheduledMids || [] } : undefined;
            const setSendAsCallback = undefined;
            const peerTitleShort = extras.peerTitleShort || (snapshot.peer && (snapshot.peer.first_name || snapshot.peer.title)) || '';
            const isPremiumRequired = this.chat.isPremiumRequired;
            const appConfig = snapshot.appConfig;
            const autoDeletePeriod = { result: snapshot.autoDeletePeriod };
            const canManageAutoDelete = extras.canManageAutoDelete;
            const peerMuted = snapshot.peerMuted;
            const ackedGlobalPrivacy = { result: snapshot.globalPrivacy };
            const placeholderParams = extras.placeholderParams;
                var _a, _b, _c, _d, _e;
                const { isMonoforum, canManageDirectMessages, monoforumThreadId } = this.chat;
                // console.warn('[input] finishpeerchange start');
                chatInput.classList.toggle('hide', this.chat.noInput);
                if (goDownBtn) {
                    goDownBtn.classList.toggle('is-broadcast', isBroadcast);
                    goDownBtn.classList.remove('hide');
                }
                if (this.goDownUnreadBadge && isInitialApply) {
                    this.setUnreadCount();
                }
                if (((_a = this.chat) === null || _a === void 0 ? void 0 : _a.type) === ChatType.Pinned) {
                    chatInput.classList.toggle('can-pin', canPinMessage);
                } /*  else if(this.chat.type === 'chat') {
                } */
                if (forwardElements && isInitialApply) {
                    this.forwardWasDroppingAuthor = false;
                    forwardElements.showCaption.checkboxField.setValueSilently(true);
                    forwardElements.showSender.checkboxField.setValueSilently(true);
                }
                if (btnScheduled && ackedScheduledMids) {
                    const scheduledList = ackedScheduledMids.result;
                    if (isInitialApply && (!scheduledList || scheduledList instanceof Promise)) {
                        btnScheduled.classList.add('hide');
                    }
                    callbackify(scheduledList, (mids) => {
                        if (!middleware() || !mids)
                            return;
                        btnScheduled.classList.toggle('hide', !mids.length);
                    });
                }
                if (this.newMessageWrapper && isInitialApply) {
                    this.updateOffset(null, false, true);
                }
                if (botCommandsToggle) {
                    if (isInitialApply) {
                        this.hasBotCommands = undefined;
                        this.botMenuButton = undefined;
                        this.botCommands.toggle(true, undefined, true);
                        this.updateBotCommandsToggle(true);
                        botCommandsToggle.remove();
                    }
                    if (isBot) {
                        const result = ackedPeerFull.result;
                        callbackify(result, (userFull) => {
                            if (!middleware() || !userFull || userFull === lastBotUserFull)
                                return;
                            lastBotUserFull = userFull;
                            this.updateBotCommands(userFull, !(result instanceof Promise));
                        });
                    }
                }
                if (isInitialApply) {
                    previousSendAs === null || previousSendAs === void 0 ? void 0 : previousSendAs.destroy();
                    setSendAsCallback === null || setSendAsCallback === void 0 ? void 0 : setSendAsCallback();
                    replyKeyboard === null || replyKeyboard === void 0 ? void 0 : replyKeyboard.setPeer(peerId);
                }
                const isPaid = !!this.chat.starsAmount;
                if (isInitialApply || isPaid !== lastSendMenuIsPaid) {
                    lastSendMenuIsPaid = isPaid;
                    sendMenu === null || sendMenu === void 0 ? void 0 : sendMenu.setPeerParams({ peerId, isPaid });
                }
                let haveSomethingInControl = false;
                if (this.chat && this.frozenBtn) {
                    const good = !haveSomethingInControl && appConfig.freeze_since_date && !canSend;
                    haveSomethingInControl || (haveSomethingInControl = good);
                    this.frozenBtn.classList.toggle('hide', !good);
                }
                if (this.chat && this.joinBtn) {
                    const type = this.getJoinButtonType();
                    const channel = this.chat.peer;
                    // A broadcast channel OR gigagroup the user can't post in: not subscribed
                    // -> Subscribe/Join (primary filled), subscribed -> Mute (transparent).
                    // Regular megagroups keep using getJoinButtonType(). The Replies chat
                    // always gets Mute.
                    const cantPost = (isBroadcast || isBroadcastGroup) && !canSend &&
                        this.chat.type === ChatType.Chat && !peerId.isUser() && !this.chat.isMonoforum;
                    const showJoin = !!type || (cantPost && !!((_b = channel === null || channel === void 0 ? void 0 : channel.pFlags) === null || _b === void 0 ? void 0 : _b.left));
                    const showMute = (cantPost && !((_c = channel === null || channel === void 0 ? void 0 : channel.pFlags) === null || _c === void 0 ? void 0 : _c.left)) || this.isRepliesChat(peerId);
                    const good = !haveSomethingInControl && (showJoin || showMute);
                    haveSomethingInControl || (haveSomethingInControl = good);
                    this.joinBtn.classList.toggle('hide', !(good && showJoin));
                    if (good && showJoin) {
                        // "Subscribe" for a broadcast channel; "Join" for a group you must
                        // join before you can post (regular group OR gigagroup).
                        const joinKey = type === 'request' ?
                            'ChannelJoinRequest' :
                            isBroadcast ? 'Chat.Subscribe' : 'ChannelJoin';
                        if (joinKey !== lastJoinKey) {
                            lastJoinKey = joinKey;
                            this.joinBtn.replaceChildren(i18n(joinKey));
                        }
                    }
                    this.channelMuteBtn.classList.toggle('hide', !(good && showMute));
                    if (good && showMute) {
                        // Synchronous initial label (no flash); live toggles are handled by
                        // the dialog_notify_settings listener -> updateChannelMuteButton().
                        const muteKey = peerMuted ? 'ChatList.Context.Unmute' : 'ChatList.Context.Mute';
                        if (muteKey !== lastMuteKey) {
                            lastMuteKey = muteKey;
                            this.channelMuteBtn.replaceChildren(i18n(muteKey));
                        }
                    }
                    // Channel "can't write" plate: write-in-direct (only when the channel
                    // has a linked direct-messages chat) on the left, gift on the right.
                    // Both are channel-only — a gigagroup or megagroup join just shows the
                    // centre button.
                    this.directControlBtn.classList.toggle('hide', !(good && (channel === null || channel === void 0 ? void 0 : channel.linked_monoforum_id)));
                    this.giftControlBtn.classList.toggle('hide', !(good && isBroadcast));
                }
                if (this.chat && this.pinnedControlBtn) {
                    const good = !haveSomethingInControl && this.chat.type === ChatType.Pinned;
                    haveSomethingInControl || (haveSomethingInControl = good);
                    this.pinnedControlBtn.classList.toggle('hide', !good);
                    const pinnedKey = canPinMessage ? 'Chat.Input.UnpinAll' : 'Chat.Pinned.DontShow';
                    if (good && pinnedKey !== lastPinnedKey) {
                        lastPinnedKey = pinnedKey;
                        this.pinnedControlBtn.replaceChildren(i18n(pinnedKey));
                    }
                }
                if (this.chat && this.openChatBtn) {
                    const good = !haveSomethingInControl && this.chat.type === ChatType.Saved;
                    haveSomethingInControl || (haveSomethingInControl = good);
                    if (good && isInitialApply) {
                        const savedPeerId = this.chat.threadId;
                        const peer = apiManagerProxy.getPeer(savedPeerId);
                        const key = peer.pFlags.broadcast ? 'OpenChannel2' : (savedPeerId.isUser() ? (peer.pFlags.bot ? 'BotWebViewOpenBot' : 'OpenChat') : 'OpenGroup2');
                        const span = i18n(key);
                        this.openChatBtn.querySelector('.i18n').replaceWith(span);
                    }
                    this.openChatBtn.classList.toggle('hide', !good);
                }
                if (REPLY_IN_TOPIC && this.chat) {
                    const good = !haveSomethingInControl && this.chat.isForum && !this.chat.isForumTopic && this.chat.type === ChatType.Chat;
                    haveSomethingInControl || (haveSomethingInControl = good);
                    this.replyInTopicOverlay.classList.toggle('hide', !good);
                }
                if (this.chat && this.onlyPremiumBtn) {
                    const good = !haveSomethingInControl && !isBot && peerId.isUser() && isPremiumRequired;
                    haveSomethingInControl || (haveSomethingInControl = good);
                    if (good) {
                        this.onlyPremiumBtnText.compareAndUpdate({
                            args: [peerTitleShort, this.onlyPremiumBtnText.args[1]]
                        });
                    }
                    this.onlyPremiumBtn.classList.toggle('hide', !good);
                }
                if (this.chat) {
                    const good = !haveSomethingInControl && !isBot && peerId.isUser();
                    haveSomethingInControl || (haveSomethingInControl = good);
                    this.unblockBtn.classList.toggle('hide', !good);
                }
                if (this.chat) {
                    this.btnSuggestPost.classList.toggle('hide', !this.canShowSuggestPostButton(!!this.helperType));
                }
                if (this.chat) {
                    callbackify(autoDeletePeriod.result, (period) => {
                        const visiblePeriod = period || 0;
                        if (visiblePeriod && visiblePeriod !== lastAutoDeletePeriod) {
                            this.btnAutoDeletePeriod.replaceChildren(createAutoDeleteIcon(visiblePeriod));
                        }
                        lastAutoDeletePeriod = visiblePeriod;
                        this.btnAutoDeletePeriod.classList.toggle('hide', !visiblePeriod);
                        this.btnAutoDeletePeriod.classList.toggle('is-readonly', !!visiblePeriod && !canManageAutoDelete);
                    });
                }
                if (this.btnSendGift) {
                    if (isInitialApply) {
                        // Default to hidden so the previous chat's state never leaks.
                        this.btnSendGift.classList.add('hide');
                    }
                    if (this.giftButtonBasePeerEligible(peerId) && !isBot) {
                        callbackify(ackedPeerFull.result, (peerFull) => {
                            if (!middleware())
                                return;
                            callbackify(ackedGlobalPrivacy.result, (globalPrivacy) => {
                                if (!middleware())
                                    return;
                                this.btnSendGift.classList.toggle('hide', !this.shouldShowGiftButton(peerFull, globalPrivacy));
                            });
                        });
                    }
                    else {
                        this.btnSendGift.classList.add('hide');
                    }
                }
                haveSomethingInControl || (haveSomethingInControl = this.chat.isBotforum && this.chat.canManageBotforumTopics);
                this.botStartBtn.classList.toggle('hide', haveSomethingInControl);
                if (this.messageInput) {
                    const nextCanSend = canSend || haveSomethingInControl;
                    const nextCanSendPlain = canSendPlain && !this.chat.isTemporaryThread;
                    const nextText = peerId.isUser() ? options.text : undefined;
                    const nextEntities = peerId.isUser() ? options.entities : undefined;
                    const inputChanged = isInitialApply ||
                        lastUpdateInput.canSend !== nextCanSend ||
                        lastUpdateInput.canSendPlain !== nextCanSendPlain ||
                        !deepEqual(lastUpdateInput.placeholderParams, placeholderParams) ||
                        lastUpdateInput.text !== nextText ||
                        lastUpdateInput.entities !== nextEntities;
                    if (inputChanged) {
                        lastUpdateInput = {
                            canSend: nextCanSend,
                            canSendPlain: nextCanSendPlain,
                            placeholderParams,
                            text: nextText,
                            entities: nextEntities
                        };
                        this.updateMessageInput(nextCanSend, nextCanSendPlain, placeholderParams, nextText, nextEntities);
                        (_d = this.messageInputField) === null || _d === void 0 ? void 0 : _d.onFakeInput(undefined, true);
                    }
                    if (isInitialApply) {
                        this.messageInput.dataset.peerId = '' + peerId;
                        if (filteredAttachMenuButtons && attachMenu) {
                            filteredAttachMenuButtons.then((visible) => {
                                if (!middleware()) {
                                    return;
                                }
                                attachMenu.toggleAttribute('disabled', !visible.length);
                                attachMenu.classList.toggle('btn-disabled', !visible.length);
                            });
                        }
                    }
                }
                // * testing
                // this.startParam = this.appPeersManager.isBot(peerId) ? '123' : undefined;
                this.startParam = startParam;
                if (isInitialApply || neededFakeContainer !== lastCenteredFakeContainer) {
                    lastCenteredFakeContainer = neededFakeContainer;
                    this._center(neededFakeContainer, false);
                }
                const nextStarsAmount = (_e = this.chat) === null || _e === void 0 ? void 0 : _e.starsAmount;
                if (isInitialApply || nextStarsAmount !== lastStarsAmount) {
                    lastStarsAmount = nextStarsAmount;
                    this.setStarsAmount(nextStarsAmount); // should reset when undefined
                }
                const nextInputState = {
                    isMonoforumAllChats: isMonoforum && canManageDirectMessages && !monoforumThreadId,
                    isReplying: !!this.helperType
                };
                if (isInitialApply ||
                    lastInputState.isMonoforumAllChats !== nextInputState.isMonoforumAllChats ||
                    lastInputState.isReplying !== nextInputState.isReplying) {
                    lastInputState = nextInputState;
                    this.inputState.set(nextInputState);
                }
                this.peerChanging = false;
                didInitialApply = true;
                // console.warn('[input] finishpeerchange ends');
            };
            const scheduleApply = createCoalescedCallback(() => {
                if(!middleware()) return;
                apply();
            });
            clearTimeout(this.deferredChromeTimer);
            this.deferredChromeTimer = undefined;
            this.unbindChatChrome?.();
            this.unbindChatChrome = undefined;
            this.deferredChromeTimer = setTimeout(() => {
                this.deferredChromeTimer = undefined;
                if(!middleware()) return;
                bindChatChrome(this, peerId, () => {
                    if(!middleware()) return;
                    scheduleApply();
                }, {withPeerSettings: false});
            }, 80);
            void this.getNeededFakeContainer(startParam).then((neededFakeContainer) => {
                if(!middleware() || this.swrInputExtras.neededFakeContainer === neededFakeContainer) return;
                this.swrInputExtras.neededFakeContainer = neededFakeContainer;
                scheduleApply();
            }).catch(noop);
            if(this.messageInput) {
                void this.getPlaceholderParams(true).then((placeholderParams) => {
                    if(!middleware() || deepEqual(this.swrInputExtras.placeholderParams, placeholderParams)) return;
                    this.swrInputExtras.placeholderParams = placeholderParams;
                    scheduleApply();
                }).catch(noop);
            }
            void this.chat.canManageAutoDelete().then((canManage) => {
                if(!middleware() || this.swrInputExtras.canManageAutoDelete === canManage) return;
                this.swrInputExtras.canManageAutoDelete = canManage;
                scheduleApply();
            }).catch(noop);
            void wrapPeerTitle({peerId, onlyFirstName: true}).then((title) => {
                if(!middleware() || this.swrInputExtras.peerTitleShort === title) return;
                this.swrInputExtras.peerTitleShort = title;
                if(this.chat.isPremiumRequired) {
                    scheduleApply();
                }
            }).catch(noop);
            return apply;
    }
    updateOffset(type, forwards, skipAnimation, useRafs, applySameType // ! WARNING
    ) {
        const prevOffset = this.hasOffset;
        const newOffset = { type, forwards };
        if (deepEqual(prevOffset, newOffset) && !applySameType) {
            return;
        }
        this.hasOffset = newOffset;
        if (type) {
            this.newMessageWrapper.dataset.offset = type;
        }
        else {
            delete this.newMessageWrapper.dataset.offset;
        }
        if ((prevOffset === null || prevOffset === void 0 ? void 0 : prevOffset.forwards) === newOffset.forwards && !applySameType) {
            return;
        }
        SetTransition({
            element: this.newMessageWrapper,
            className: 'has-offset',
            forwards,
            duration: skipAnimation ? 0 : 300,
            useRafs
        });
    }
    giftButtonBasePeerEligible(peerId) {
        var _a;
        return !!peerId &&
            peerId.isUser() &&
            peerId !== rootScope.myId &&
            peerId !== SERVICE_PEER_ID &&
            peerId !== REPLIES_PEER_ID &&
            peerId !== HIDDEN_PEER_ID &&
            ((_a = this.chat) === null || _a === void 0 ? void 0 : _a.type) === ChatType.Chat;
    }
    shouldShowGiftButton(userFull, globalPrivacy) {
        var _a;
        if (!userFull)
            return false;
        const disallowed = (_a = userFull.disallowed_gifts) === null || _a === void 0 ? void 0 : _a.pFlags;
        const allDisallowed = !!disallowed && !!disallowed.disallow_unlimited_stargifts &&
            !!disallowed.disallow_limited_stargifts &&
            !!disallowed.disallow_unique_stargifts &&
            !!disallowed.disallow_premium_gifts &&
            !!disallowed.disallow_stargifts_from_channels;
        if (allDisallowed)
            return false;
        const ownDisplay = !!(globalPrivacy === null || globalPrivacy === void 0 ? void 0 : globalPrivacy.pFlags.display_gifts_button);
        const peerDisplay = !!userFull.pFlags.display_gifts_button;
        return ownDisplay || peerDisplay;
    }
    async updateGiftButtonVisibility() {
            var _a;
            if (!this.btnSendGift || !this.chat)
                return;
            const peerId = this.chat.peerId;
            if (!this.giftButtonBasePeerEligible(peerId)) {
                this.btnSendGift.classList.add('hide');
                return;
            }
            const [isBot, userFull, globalPrivacy] = await Promise.all([
                this.managers.appPeersManager.isBot(peerId),
                this.managers.appProfileManager.getProfile(peerId.toUserId()),
                this.managers.appPrivacyManager.getGlobalPrivacySettings()
            ]);
            if (((_a = this.chat) === null || _a === void 0 ? void 0 : _a.peerId) !== peerId)
                return;
            this.btnSendGift.classList.toggle('hide', isBot || !this.shouldShowGiftButton(userFull, globalPrivacy));
    }
    updateBotCommands(userFull, skipAnimation) {
        var _a;
        const botInfo = userFull === null || userFull === void 0 ? void 0 : userFull.bot_info;
        const menuButton = botInfo === null || botInfo === void 0 ? void 0 : botInfo.menu_button;
        this.hasBotCommands = !!((_a = botInfo === null || botInfo === void 0 ? void 0 : botInfo.commands) === null || _a === void 0 ? void 0 : _a.length);
        this.botMenuButton = (menuButton === null || menuButton === void 0 ? void 0 : menuButton._) === 'botMenuButton' ? menuButton : undefined;
        replaceContent(this.botCommandsView, this.botMenuButton ? wrapEmojiText(this.botMenuButton.text) : '');
        this.botCommandsIcon.classList.toggle('hide', !!this.botMenuButton);
        this.botCommandsView.classList.toggle('hide', !this.botMenuButton);
        this.botCommandsToggle.classList.toggle('is-view', !!this.botMenuButton);
        this.updateBotCommandsToggle(skipAnimation);
    }
    updateBotCommandsToggle(skipAnimation) {
        const { botCommandsToggle, hasBotCommands, botMenuButton } = this;
        const isNeeded = !!(hasBotCommands || botMenuButton);
        const isInputEmpty = this.isInputEmpty();
        const show = isNeeded && (isInputEmpty || !!botMenuButton);
        if (!isNeeded) {
            if (!botCommandsToggle.parentElement) {
                return;
            }
            botCommandsToggle.remove();
        }
        const forwards = show;
        const useRafs = botCommandsToggle.parentElement ? 0 : 2;
        if (botMenuButton && isInputEmpty) {
            // padding + icon size + icon margin
            const width = getTextWidth(botMenuButton.text, FontFull) + 24 + 20 + 6;
            this.newMessageWrapper.style.setProperty('--commands-size', `${Math.ceil(width)}px`);
        }
        else {
            // this.newMessageWrapper.style.setProperty('--commands-size', `38px`);
            this.newMessageWrapper.style.removeProperty('--commands-size');
        }
        if (!botCommandsToggle.parentElement) {
            this.newMessageWrapper.prepend(botCommandsToggle);
        }
        this.updateOffset('commands', forwards, skipAnimation, useRafs, true);
    }
    async getPlaceholderParams(canSend) {
            var _a;
            this.placeholderParamsMiddlewareHelper.clean();
            canSend !== null && canSend !== void 0 ? canSend : (canSend = await this.chat.canSend('send_plain'));
            const { peerId, threadId, isForum, type } = this.chat;
            let key, args, inputStarsCountEl;
            if (!canSend) {
                key = 'Channel.Persmission.MessageBlock';
            }
            else if (threadId && !isForum && !peerId.isUser()) {
                key = 'Comment';
            }
            else if(apiManagerProxy.getPeer(peerId) ?
                (this.chat.isBroadcast || this.chat.isBroadcastGroup) :
                ((await this.managers.appPeersManager.isBroadcast(peerId)) ||
                    (await this.managers.appPeersManager.isBroadcastGroup(peerId)))) {
                key = 'ChannelBroadcast';
            }
            else if (this.chat.isMonoforum && this.chat.canManageDirectMessages) {
                key = this.inputState.store.isSuggestingUneditablePostChange ?
                    'ChannelDirectMessages.CantChangeSuggestedPostMessage' :
                    this.chat.monoforumThreadId || this.inputState.store.isReplying ?
                        'Message' :
                        'ChannelDirectMessages.ChooseMessage';
            }
            else if (this.chat.isBotforum && !this.chat.canManageBotforumTopics && !this.chat.threadId) {
                key = 'OffThreadMessage';
            }
            else if((this.sendAsPeerId !== undefined && this.sendAsPeerId !== rootScope.myId) ||
                (apiManagerProxy.getPeer(peerId) ?
                    this.chat.isAnonymousSending :
                    (await this.managers.appMessagesManager.isAnonymousSending(peerId)))) {
                key = 'SendAnonymously';
            }
            else if (type === ChatType.Stories) {
                const stealthModeActiveUntilDate = ((_a = this.chat.stealthMode) === null || _a === void 0 ? void 0 : _a.active_until_date) || 0;
                if (stealthModeActiveUntilDate > tsNow(true)) {
                    const { element, dispose } = slowModeTimer(() => stealthModeActiveUntilDate - tsNow(true));
                    key = 'Stories.StealthMode.Placeholder';
                    args = [element];
                    this.placeholderParamsMiddlewareHelper.get().onClean(dispose);
                }
                else {
                    key = 'Story.ReplyPlaceholder';
                }
            }
            else if (isForum && type === ChatType.Chat && !threadId) {
                const topic = await this.managers.dialogsStorage.getForumTopic(peerId, GENERAL_TOPIC_ID);
                if (topic) {
                    key = 'TypeMessageIn';
                    args = [wrapEmojiText(topic.title)];
                }
                else {
                    key = 'Message';
                }
            }
            else if (this.chat.starsAmount) {
                key = 'PaidMessages.MessageForStars';
                const starsElement = document.createElement('span');
                const span = inputStarsCountEl = document.createElement('span');
                starsElement.append(Icon('star', 'input-message-placeholder-stars'), span);
                args = [starsElement];
            }
            else {
                key = 'Message';
            }
            return { key, args, inputStarsCountEl };
    }
    updateMessageInputPlaceholder(params) {
        if (!params) {
            return;
        }
        const { key, args = [], inputStarsCountEl } = params;
        // console.warn('[input] update placeholder');
        // const i = I18n.weakMap.get(this.messageInput) as I18n.IntlElement;
        const i = I18n.weakMap.get(this.messageInputField.placeholder);
        if (!i) {
            return;
        }
        const oldKey = i.key;
        const oldArgs = i.args;
        i.compareAndUpdateBool({ key, args }) &&
            this.inputState.set({ inputStarsCountEl });
        return { oldKey, oldArgs };
    }
    filterAttachMenuButtons() {
        if (!this.attachMenuButtons)
            return;
        return filterAsync(this.attachMenuButtons, (button) => {
            return button.verify ? button.verify() : true;
        });
    }
    updateMessageInput(canSend, canSendPlain, placeholderParams, text, entities) {
        const { chatInput, messageInput } = this;
        const isHidden = chatInput.classList.contains('is-hidden');
        const willBeHidden = !canSend;
        if (isHidden !== willBeHidden) {
            chatInput.classList.add('no-transition');
            chatInput.classList.toggle('is-hidden', !canSend);
            void chatInput.offsetLeft; // reflow
            chatInput.classList.remove('no-transition');
        }
        const isEditingAndLocked = canSend && !canSendPlain && this.restoreInputLock;
        !isEditingAndLocked && placeholderParams && this.updateMessageInputPlaceholder(placeholderParams);
        if (isEditingAndLocked) {
            this.restoreInputLock = () => {
                placeholderParams && this.updateMessageInputPlaceholder(placeholderParams);
                this.messageInput.contentEditable = 'false';
            };
        }
        else if (!canSend || !canSendPlain) {
            messageInput.contentEditable = 'false';
            if (!canSendPlain) {
                this.messageInputField.onFakeInput(undefined, true);
            }
        }
        else {
            this.restoreInputLock = undefined;
            messageInput.contentEditable = 'true';
            if (text) {
                this.managers.appDraftsManager.setDraft(this.chat.peerId, undefined, text, entities);
            }
            this.setDraft(undefined, false);
            if (!messageInput.innerHTML) {
                this.messageInputField.onFakeInput(undefined, true);
            }
        }
        this.updateSendBtn();
    }
    notifyChatInputHeight() {
        const helperPx = this.helperVisible ? 48 : 0;
        this.chat.updateChatInputHeight(this.inputHeightDelta + helperPx);
    }
    computeMessageInputMaxHeight() {
        if (mediaSizes.isMobile)
            return ChatInput.MESSAGE_INPUT_MAX_HEIGHT_MOBILE;
        const viewportHeight = getAppWindow().innerHeight;
        if (viewportHeight <= ChatInput.SHORT_VIEWPORT_HEIGHT) {
            // Mirror the old `max(36px, calc(--100vh-inset - 10rem))`. Chat-scope
            // page-chats-padding is 16 on non-mobile (mobile is handled above).
            const available = viewportHeight - 2 * 16 - ChatInput.SHORT_VIEWPORT_RESERVED;
            return Math.max(ChatInput.MESSAGE_INPUT_MAX_HEIGHT_MIN, available);
        }
        return ChatInput.MESSAGE_INPUT_MAX_HEIGHT_DEFAULT;
    }
    attachMessageInputField() {
        const oldInputField = this.messageInputField;
        this.messageInputField = new InputFieldAnimated({
            placeholder: 'Message',
            // placeholderAsElement: true,
            name: 'message',
            withLinebreaks: true
        });
        const DEFAULT_INPUT_HEIGHT = 37;
        this.messageInputField.onChangeHeight = (newHeight) => {
            this.inputHeightDelta = Math.max(0, newHeight - DEFAULT_INPUT_HEIGHT);
            this.notifyChatInputHeight();
        };
        this.messageInputField.input.tabIndex = -1;
        this.messageInputField.input.classList.replace('input-field-input', 'input-message-input');
        this.messageInputField.inputFake.classList.replace('input-field-input', 'input-message-input');
        this.messageInput = this.messageInputField.input;
        this.attachMessageInputListeners();
        createMarkdownCache(this.messageInput);
        this.syncMessageInputMaxHeight();
        if (!oldInputField) {
            this.listenerSetter.add(mediaSizes)('resize', this.syncMessageInputMaxHeight);
        }
        if (IS_STICKY_INPUT_BUGGED) {
            fixSafariStickyInputFocusing(this.messageInput);
        }
        if (oldInputField) {
            oldInputField.input.replaceWith(this.messageInputField.input);
            oldInputField.placeholder.replaceWith(this.messageInputField.placeholder);
            oldInputField.inputFake.replaceWith(this.messageInputField.inputFake);
        }
        else {
            this.inputMessageContainer.append(this.messageInputField.input, this.messageInputField.placeholder, this.messageInputField.inputFake);
        }
    }
    passEventToInput(e) {
        if (!isSendShortcutPressed(e))
            return void focusInput(this.messageInput, e);
        this.sendMessage();
        getAppWindow().document.addEventListener('keyup', () => {
            focusInput(this.messageInput);
        }, { once: true });
    }
    attachMessageInputListeners() {
        this.listenerSetter.add(this.messageInput)('keydown', (e) => {
            const key = e.key;
            if (isSendShortcutPressed(e)) {
                cancelEvent(e);
                this.sendMessage();
            }
            else if (e.ctrlKey || e.metaKey) {
                handleMarkdownShortcut(this.messageInput, e);
            }
            else if ((key === 'PageUp' || key === 'PageDown') && !e.shiftKey) { // * fix pushing page to left (Chrome Windows)
                e.preventDefault();
                if (key === 'PageUp') {
                    const range = document.createRange();
                    const sel = window.getSelection();
                    range.setStart(this.messageInput.childNodes[0] || this.messageInput, 0);
                    range.collapse(true);
                    sel.removeAllRanges();
                    sel.addRange(range);
                }
                else {
                    placeCaretAtEnd(this.messageInput);
                }
            }
        });
        attachClickEvent(this.messageInput, (e) => {
            if (!this.canSendPlain()) {
                toastNew({
                    langPackKey: this.chat.isTemporaryThread ? 'WaitForTopicCreation' : POSTING_NOT_ALLOWED_MAP['send_plain']
                });
                return;
            }
            // const checkPseudoElementClick = (e: MouseEvent, tag: 'after' | 'before') => {
            //   const target = (e.currentTarget || e.target) as HTMLElement;
            //   const pseudo = getComputedStyle(target, `:${tag}`);
            //   if(!pseudo) {
            //     return false;
            //   }
            //   const [atop, aheight, aleft, awidth] = ['top', 'height', 'left', 'width'].map((k) => pseudo.getPropertyValue(k).slice(0, -2));
            //   const ex = (e as any).layerX;
            //   const ey = (e as any).layerY;
            //   if(ex > aleft && ex < (aleft + awidth) && ey > atop && ey < (atop + aheight)) {
            //     return true;
            //   }
            //   return false;
            // };
            const checkIconClick = (e, quote) => {
                const rect = quote.getBoundingClientRect();
                const ex = e.clientX;
                const ey = e.clientY;
                const elementWidth = 20;
                const elementHeight = 20;
                if (ex > (rect.right - elementWidth) && ex < rect.right && ey > rect.top && ey < (rect.top + elementHeight)) {
                    return true;
                }
                return false;
            };
            const quote = findUpClassName(e.target, 'can-send-collapsed');
            if (quote && checkIconClick(e, quote)) {
                if (quote.dataset.collapsed)
                    delete quote.dataset.collapsed;
                else
                    quote.dataset.collapsed = '1';
                toastNew({ langPackKey: quote.dataset.collapsed ? 'Input.Quote.Collapsed' : 'Input.Quote.Expanded' });
                return;
            }
        }, { listenerSetter: this.listenerSetter });
        if (IS_TOUCH_SUPPORTED) {
            attachClickEvent(this.messageInput, (e) => {
                if (this.emoticonsDropdown.isActive()) {
                    this.emoticonsDropdown.toggle(false);
                    blurActiveElement();
                    cancelEvent(e);
                    // this.messageInput.focus();
                    return;
                }
                if (!this.chat.isStandalone) {
                    this.appImManager.selectTab(APP_TABS.CHAT); // * set chat tab for album orientation
                }
                // this.saveScroll();
            }, { listenerSetter: this.listenerSetter });
            /* this.listenerSetter.add(window)('resize', () => {
              this.restoreScroll();
            }); */
            /* if(isSafari) {
              this.listenerSetter.add(this.messageInput)('mousedown', () => {
                window.requestAnimationFrame(() => {
                  window.requestAnimationFrame(() => {
                    emoticonsDropdown.toggle(false);
                  });
                });
              });
            } */
        }
        /* this.listenerSetter.add(this.messageInput)('beforeinput', (e: Event) => {
          // * validate due to manual formatting through browser's context menu
          const inputType = (e as InputEvent).inputType;
          //console.log('message beforeinput event', e);
    
          if(inputType.indexOf('format') === 0) {
            //console.log('message beforeinput format', e, inputType, this.messageInput.innerHTML);
            const markdownType = inputType.split('format')[1].toLowerCase() as MarkdownType;
            if(this.applyMarkdown(markdownType)) {
              cancelEvent(e); // * cancel legacy markdown event
            }
          }
        }); */
        this.listenerSetter.add(this.messageInput)('input', this.onMessageInput);
        this.listenerSetter.add(this.messageInput)('keyup', (e) => {
            // * a content-changing key already fired an `input` event before this `keyup`, and the
            // * input handler re-parsed + ran checkAutocomplete with the parsed value — re-doing it
            // * here would just re-walk the DOM and bail at the previousQuery guard. Only re-check on
            // * a caret-move key (arrows/Home/End/PageUp/PageDown), which never fires `input`.
            if (classifyInputKeyup(e) !== 'caret-move') {
                return;
            }
            this.checkAutocomplete();
        });
        this.listenerSetter.add(this.messageInput)('focusin', () => {
            var _a;
            this.isFocused = true;
            // this.updateSendBtn();
            if ((this.chat.type === ChatType.Chat || this.chat.type === ChatType.Discussion) &&
                this.chat.bubbles.scrollable.loadedAll.bottom) {
                this.managers.appMessagesManager.readAllHistory(this.chat.peerId, this.chat.threadId);
            }
            (_a = this.onFocusChange) === null || _a === void 0 ? void 0 : _a.call(this, true);
        });
        this.listenerSetter.add(this.messageInput)('focusout', () => {
            var _a;
            this.isFocused = false;
            // this.updateSendBtn();
            (_a = this.onFocusChange) === null || _a === void 0 ? void 0 : _a.call(this, false);
        });
    }
    canSendPlain() {
        return this.messageInput.isContentEditable && !this.chatInput.classList.contains('is-hidden');
    }
    isEphemeralComposerMode() {
        return this.ephemeralComposer;
    }
    getEphemeralCommandResolution(value) {
        var _a;
        if (!this.chat.isAnyGroup) {
            return { state: 'none' };
        }
        const full = this.chat.fullPeer();
        const botInfos = (full === null || full === void 0 ? void 0 : full.bot_info) || [];
        const candidates = [];
        for (const botInfo of botInfos) {
            if (!botInfo.user_id || !((_a = botInfo.commands) === null || _a === void 0 ? void 0 : _a.length)) {
                continue;
            }
            const bot = apiManagerProxy.getUser(botInfo.user_id);
            candidates.push({
                botId: botInfo.user_id,
                commands: botInfo.commands,
                username: (bot === null || bot === void 0 ? void 0 : bot._) === 'user' ? getPeerActiveUsernames(bot)[0] : undefined,
                available: (bot === null || bot === void 0 ? void 0 : bot._) === 'user'
            });
        }
        return resolveEphemeralCommand(value, candidates);
    }
    getEphemeralCommandReceiver(value) {
        const resolution = this.getEphemeralCommandResolution(value);
        return resolution.state === 'resolved' ? resolution.receiverId : undefined;
    }
    verifyEphemeralCommand(value) {
        if (this.replyIsEphemeral) {
            return true;
        }
        const resolution = value === undefined ?
            this.ephemeralCommandResolution :
            this.getEphemeralCommandResolution(value);
        if (resolution.state === 'ambiguous') {
            toastNew({ langPackKey: 'Ephemeral.CommandAmbiguous' });
            return false;
        }
        if (resolution.state === 'unavailable') {
            toastNew({ langPackKey: 'Ephemeral.CommandUnavailable' });
            return false;
        }
        return true;
    }
    getEphemeralSendingParams() {
        if (!this.ephemeralComposer) {
            return;
        }
        return {
            ephemeral: true,
            ephemeralReceiverId: this.ephemeralCommandReceiverId
        };
    }
    getEphemeralSendingSnapshot() {
        const sendingParams = this.chat.getMessageSendingParams();
        if (!sendingParams.ephemeral) {
            return;
        }
        return {
            ephemeral: true,
            ephemeralReceiverId: sendingParams.ephemeralReceiverId,
            peerId: sendingParams.peerId,
            threadId: sendingParams.threadId,
            replyToMsgId: sendingParams.replyToMsgId,
            replyTo: sendingParams.replyTo,
            replyToPeerId: sendingParams.replyToPeerId,
            replyToMonoforumPeerId: sendingParams.replyToMonoforumPeerId
        };
    }
    updateEphemeralComposer(value) {
        var _a, _b, _c;
        if (value === undefined && this.messageInputField) {
            value = getRichValueWithCaret(this.messageInputField.input, true, false).value;
        }
        this.ephemeralCommandResolution = this.getEphemeralCommandResolution(value || '');
        this.ephemeralCommandReceiverId = this.ephemeralCommandResolution.state === 'resolved' ?
            this.ephemeralCommandResolution.receiverId :
            undefined;
        const ephemeralComposer = this.replyIsEphemeral ||
            this.ephemeralCommandResolution.state !== 'none';
        if (this.ephemeralComposer === ephemeralComposer) {
            return;
        }
        this.ephemeralComposer = ephemeralComposer;
        (_a = this.chatInput) === null || _a === void 0 ? void 0 : _a.classList.toggle('is-ephemeral-composer', ephemeralComposer);
        (_b = this.btnSendContainer) === null || _b === void 0 ? void 0 : _b.classList.toggle('is-ephemeral-composer', ephemeralComposer);
        (_c = this.replyKeyboard) === null || _c === void 0 ? void 0 : _c.setEphemeralMode(ephemeralComposer);
        if (this.fileInput) {
            this.fileInput.multiple = !ephemeralComposer;
        }
        if (ephemeralComposer && this.lastTimeType) {
            this.lastTimeType = 0;
            this.managers.appMessagesManager.setTyping(this.chat.peerId, { _: 'sendMessageCancelAction' }, undefined, this.chat.threadId);
        }
        if (ephemeralComposer && this.inlineHelper) {
            this.inlineHelper.toggle(true, true);
            this.checkInlineAutocomplete('', false);
        }
    }
    processWebPage(richValue, entities, message = this.processingDraftMessage || this.editMessage) {
        var _a, _b;
        const messageMedia = message === null || message === void 0 ? void 0 : message.media;
        const invertMedia = (_a = message === null || message === void 0 ? void 0 : message.pFlags) === null || _a === void 0 ? void 0 : _a.invert_media;
        const webPageUrl = (messageMedia === null || messageMedia === void 0 ? void 0 : messageMedia._) === 'inputMediaWebPage' ?
            messageMedia.url :
            (_b = messageMedia === null || messageMedia === void 0 ? void 0 : messageMedia.webpage) === null || _b === void 0 ? void 0 : _b.url;
        const urlEntities = (!messageMedia || webPageUrl) &&
            entities.filter((e) => e._ === 'messageEntityUrl' || e._ === 'messageEntityTextUrl');
        if (!(urlEntities === null || urlEntities === void 0 ? void 0 : urlEntities.length)) {
            if (this.lastUrl) {
                this.lastUrl = '';
                delete this.noWebPage;
                this.willSendWebPage = null;
                if (this.helperType) {
                    this.helperFunc();
                }
                else {
                    this.clearHelper();
                }
            }
            return;
        }
        let foundUrl = webPageUrl;
        if (!foundUrl)
            for (const entity of urlEntities) {
                let url;
                if (entity._ === 'messageEntityTextUrl') {
                    url = entity.url;
                }
                else {
                    url = richValue.slice(entity.offset, entity.offset + entity.length);
                    if (!(url.includes('http://') || url.includes('https://'))) {
                        continue;
                    }
                }
                foundUrl = url;
                break;
            }
        if (this.lastUrl === foundUrl) {
            return;
        }
        if (!foundUrl) {
            if (this.willSendWebPage) {
                this.onHelperCancel();
            }
            return;
        }
        this.lastUrl = foundUrl;
        const oldWebPage = webPageUrl;
        const promise = this.getWebPagePromise = Promise.all([
            this.managers.appWebPagesManager.getWebPage(foundUrl),
            this.chat.canSend('embed_links')
        ]).then(([webPage, canEmbedLinks]) => {
            if (this.getWebPagePromise === promise)
                this.getWebPagePromise = undefined;
            if (this.lastUrl !== foundUrl)
                return;
            if ((webPage === null || webPage === void 0 ? void 0 : webPage._) === 'webPage' && canEmbedLinks) {
                const newReply = this.setTopInfo({
                    type: 'webpage',
                    callerFunc: () => { },
                    title: webPage.site_name || webPage.title || 'Webpage',
                    subtitle: webPage.description || webPage.url || ''
                });
                this.setCurrentHover(this.webPageHover, newReply);
                delete this.noWebPage;
                this.willSendWebPage = webPage;
                if (this.webPageElements) {
                    const positionElement = oldWebPage && invertMedia ? this.webPageElements.above : this.webPageElements.below;
                    positionElement.checkboxField.checked = true;
                    const sizeElement = oldWebPage && messageMedia.pFlags.force_small_media ? this.webPageElements.smaller : this.webPageElements.larger;
                    sizeElement.checkboxField.checked = true;
                    const sizeGroupContainer = sizeElement.element.parentElement;
                    sizeGroupContainer.classList.toggle('hide', !webPage.pFlags.has_large_media);
                }
                this.webPageOptions = Object.assign({ optional: true }, (oldWebPage ? {
                    smallMedia: oldWebPage && messageMedia.pFlags.force_small_media || undefined,
                    largeMedia: oldWebPage && messageMedia.pFlags.force_large_media || undefined
                } : {}));
            }
            else if (this.willSendWebPage) {
                this.onHelperCancel();
            }
        });
    }
    insertAtCaret(insertText, insertEntity, isHelper = true, replaceText) {
        if (!this.canSendPlain()) {
            toastNew({
                langPackKey: POSTING_NOT_ALLOWED_MAP['send_plain']
            });
            return;
        }
        RichInputHandler.getInstance().makeFocused(this.messageInput);
        const { value: fullValue, caretPos, entities } = getRichValueWithCaret(this.messageInput);
        const pos = caretPos >= 0 ? caretPos : fullValue.length;
        const prefix = fullValue.substr(0, pos);
        const suffix = fullValue.substr(pos);
        const matches = isHelper ? prefix.match(ChatInput.AUTO_COMPLETE_REG_EXP) : null;
        const matchIndex = matches ? matches.index + (matches[0].length - matches[2].length) : prefix.length;
        const newPrefix = prefix.slice(0, matchIndex);
        const newValue = newPrefix + insertText + suffix;
        if (isHelper && caretPos !== -1) {
            const match = replaceText !== null && replaceText !== void 0 ? replaceText : (matches ? matches[2] : fullValue);
            // const {node, selection} = getCaretPosNew(this.messageInput);
            const selection = document.getSelection();
            // const range = document.createRange();
            // * a typed emoji can be an <img> on platforms without native emoji support, so the
            // * selected text has to be resolved back to its rich value instead of selection.toString()
            const getSelectedValue = replaceText !== undefined ?
                () => getRichValueWithCaret(selection.getRangeAt(0).cloneContents(), false, false).value :
                () => selection.toString();
            let counter = 0;
            while (getSelectedValue() !== match) {
                if (++counter >= 10000) {
                    throw new Error('lolwhat');
                }
                // for(let i = 0; i < match.length; ++i) {
                selection.modify('extend', 'backward', 'character');
            }
        }
        {
            // const fragment = wrapDraftText(insertText, {entities: insertEntity ? [insertEntity] : undefined, wrappingForPeerId: this.chat.peerId});
            insertRichTextAsHTML(this.messageInput, insertText, insertEntity ? [insertEntity] : undefined, this.chat.peerId);
            // const {node, offset} = getCaretPos(this.messageInput);
            // const fragmentLastChild = fragment.lastChild;
            // if(node?.nodeType === node.TEXT_NODE) {
            //   const prefix = node.nodeValue.slice(0, offset);
            //   const suffix = node.nodeValue.slice(offset);
            //   const suffixNode = document.createTextNode(suffix);
            //   node.nodeValue = prefix;
            //   node.parentNode.insertBefore(suffixNode, node.nextSibling);
            //   node.parentNode.insertBefore(fragment, suffixNode);
            //   setCaretAt(fragmentLastChild.nextSibling);
            //   this.messageInputField.simulateInputEvent();
            // }
        }
        // return;
        // // merge emojis
        // const hadEntities = parseEntities(fullValue);
        // mergeEntities(entities, hadEntities);
        // // max for additional whitespace
        // const insertLength = insertEntity ? Math.max(insertEntity.length, insertText.length) : insertText.length;
        // const addEntities: MessageEntity[] = [];
        // if(insertEntity) {
        //   addEntities.push(insertEntity);
        //   insertEntity.offset = matchIndex;
        // }
        // // add offset to entities next to emoji
        // const diff = matches ? insertLength - matches[2].length : insertLength;
        // entities.forEach((entity) => {
        //   if(entity.offset >= matchIndex) {
        //     entity.offset += diff;
        //   }
        // });
        // mergeEntities(entities, addEntities);
        // if(/* caretPos !== -1 && caretPos !== fullValue.length */true) {
        //   const caretEntity: MessageEntity.messageEntityCaret = {
        //     _: 'messageEntityCaret',
        //     offset: matchIndex + insertLength,
        //     length: 0
        //   };
        //   let insertCaretAtIndex = 0;
        //   for(let length = entities.length; insertCaretAtIndex < length; ++insertCaretAtIndex) {
        //     const entity = entities[insertCaretAtIndex];
        //     if(entity.offset > caretEntity.offset) {
        //       break;
        //     }
        //   }
        //   entities.splice(insertCaretAtIndex, 0, caretEntity);
        // }
        // // const saveExecuted = this.prepareDocumentExecute();
        // // can't exec .value here because it will instantly check for autocomplete
        // const value = documentFragmentToHTML(wrapDraftText(newValue, {entities}));
        // this.messageInputField.setValueSilently(value);
        // const caret = this.messageInput.querySelector('.composer-sel');
        // if(caret) {
        //   setCaretAt(caret);
        //   caret.remove();
        // }
        // // but it's needed to be checked only here
        // this.onMessageInput();
        // // saveExecuted();
        // // document.execCommand('insertHTML', true, wrapEmojiText(emoji));
    }
    // * finds a regular emoji ending exactly at the caret. for a lone whole-input emoji this fires
    // * alongside the stickers helper (registered as siblings) so both panels can be visible.
    // * skips when the same range is also covered by a custom-emoji entity — that means the user
    // * has already picked a custom variant and re-suggesting would be redundant
    getCustomEmojiSuggestionEmoticon(value, entities) {
        const emojiEntity = entities.find((entity) => entity._ === 'messageEntityEmoji' &&
            (entity.offset + entity.length) === value.length);
        if (!emojiEntity) {
            return undefined;
        }
        const overlappingCustom = entities.some((entity) => entity._ === 'messageEntityCustomEmoji' &&
            entity.offset === emojiEntity.offset &&
            entity.length === emojiEntity.length);
        if (overlappingCustom) {
            return undefined;
        }
        return value.slice(emojiEntity.offset);
    }
    async checkAutocomplete(value, caretPos, entities) {
            // return;
            const hadValue = value !== undefined;
            if (!hadValue) {
                const r = getRichValueWithCaret(this.messageInputField.input, true, true);
                value = r.value;
                caretPos = r.caretPos;
                entities = r.entities;
            }
            if (caretPos === -1) {
                caretPos = value.length;
            }
            if (entities === undefined || !hadValue) {
                const [_value, newEntities] = parseMarkdown(value, entities, true);
                entities = mergeEntities(newEntities, parseEntities(_value));
            }
            value = value.slice(0, caretPos);
            if (this.previousQuery === value) {
                return;
            }
            this.previousQuery = value;
            const foundHelpers = new Set();
            // * suggest custom emoji for a regular emoji typed right before the caret. this can coexist
            // * with the stickers helper when the input is a lone whole-input emoji (they're siblings)
            const customEmojiEmoticon = this.chat.appSettings.emoji.suggest && this.getCustomEmojiSuggestionEmoticon(value, entities);
            if (customEmojiEmoticon) {
                foundHelpers.add(this.emojiHelper);
                this.emojiHelper.checkEmoticon(customEmojiEmoticon);
            }
            const matches = value.match(ChatInput.AUTO_COMPLETE_REG_EXP);
            if (matches) {
                const entity = entities[0];
                let query = matches[2];
                const firstChar = query[0];
                if (this.stickersHelper &&
                    this.chat.appSettings.stickers.suggest !== 'none' &&
                    (await this.chat.canSend('send_stickers')) &&
                    ((entity === null || entity === void 0 ? void 0 : entity._) === 'messageEntityEmoji' || (entity === null || entity === void 0 ? void 0 : entity._) === 'messageEntityCustomEmoji') &&
                    entity.length === value.length &&
                    !entity.offset) {
                    foundHelpers.add(this.stickersHelper);
                    this.stickersHelper.checkEmoticon(value);
                }
                else if (!foundHelpers.size && firstChar === '@') { // mentions
                    const topMsgId = this.chat.threadId ? getServerMessageId(this.chat.threadId) : undefined;
                    // * only offer guest bots (bot_guestchat) when @ is at the very start of the message, like
                    // * inline bots, and not in channels/monoforums where guest-chat sending isn't available
                    const fromStart = !matches[1];
                    const includeGuestBots = fromStart && this.canSendGuestChat();
                    const result = this.mentionsHelper.checkQuery(query, this.chat.peerId.isUser() ? NULL_PEER_ID : this.chat.peerId, topMsgId, this.globalMentions, includeGuestBots);
                    if (result) {
                        foundHelpers.add(this.mentionsHelper);
                    }
                }
                else if (!foundHelpers.size && !matches[1] && firstChar === '/') { // commands
                    if (this.commandsHelper && (await this.commandsHelper.checkQuery(query, this.chat.peerId))) {
                        foundHelpers.add(this.commandsHelper);
                    }
                }
                else if (!foundHelpers.size && this.chat.appSettings.emoji.suggest) { // emoji
                    query = query.replace(/^\s*/, '');
                    // * skip when the input ends with an emoji entity — regular emoji is handled by the
                    // * emoticon-suggestion path above, custom emoji needs no suggestions at all
                    const hasEmojiEntityAtEnd = entities.some((e) => (e._ === 'messageEntityEmoji' || e._ === 'messageEntityCustomEmoji') &&
                        (e.offset + e.length) === value.length);
                    // * gate the SharedWorker emoji search: an explicit `:foo` query always searches, but a
                    // * bare-word query (typing prose) is only searched once it can match the keyword index
                    // * (minChars=2) — a 1-char bare token can never yield a result, so skip the round-trip.
                    if (!hasEmojiEntityAtEnd && !value.match(/^\s*:(.+):\s*$/) && !value.match(/:[;!@#$%^&*()\-=|]/) && isPlausibleEmojiQuery(query, firstChar)) {
                        foundHelpers.add(this.emojiHelper);
                        this.emojiHelper.checkQuery(query, firstChar);
                    }
                }
            }
            let canSendInline;
            if (!this.ephemeralComposer && !foundHelpers.size) {
                canSendInline = await this.chat.canSend('send_inline');
            }
            const inlineResult = !this.ephemeralComposer &&
                this.checkInlineAutocomplete(value, canSendInline, foundHelpers.values().next().value);
            if (inlineResult === this.inlineHelper) {
                foundHelpers.add(this.inlineHelper);
            }
            this.autocompleteHelperController.hideOtherHelpers(foundHelpers);
    }
    // * guest-chat messages (a message that begins with a guest bot's @username) can be sent
    // * everywhere except broadcast channels and monoforums
    canSendGuestChat() {
        return !this.chat.isBroadcast && !this.chat.isMonoforum;
    }
    checkInlineAutocomplete(value, canSendInline, foundHelper) {
        let needPlaceholder = false;
        const setPreloaderShow = (show) => {
            if (!this.btnPreloader) {
                return;
            }
            if (show && !canSendInline) {
                show = false;
            }
            SetTransition({
                element: this.btnPreloader,
                className: 'show',
                forwards: show,
                duration: 400
            });
        };
        const allowGuestChat = this.canSendGuestChat();
        if (!foundHelper) {
            const inlineMatch = value.match(/^@([a-zA-Z\\d_]{3,32})\s/);
            // * a leading @guestbot is not an inline query — it's a plain, sendable guest-chat message,
            // * so keep the composer in normal send mode instead of opening the inline results panel
            if (inlineMatch && !(allowGuestChat && this.knownGuestBots.has(inlineMatch[1].toLowerCase()))) {
                const username = inlineMatch[1];
                const query = value.slice(inlineMatch[0].length);
                needPlaceholder = inlineMatch[0].length === value.length;
                foundHelper = this.inlineHelper;
                if (!this.btnPreloader) {
                    this.btnPreloader = this.createButtonIcon('none btn-preloader float show disable-hover', { noRipple: true });
                    putPreloader(this.btnPreloader, true);
                    this.inputMessageContainer.parentElement.insertBefore(this.btnPreloader, this.inputMessageContainer.nextSibling);
                }
                else {
                    setPreloaderShow(true);
                }
                this.inlineHelper.checkQuery(this.chat.peerId, username, query, canSendInline, allowGuestChat).then(({ user, renderPromise, guestChat }) => {
                    if (guestChat) {
                        // * a guest bot was resolved for the first time — remember it so the next keystroke
                        // * skips the inline path entirely, and drop back to normal send mode
                        this.knownGuestBots.add(username.toLowerCase());
                        needPlaceholder = false;
                        delete this.messageInput.dataset.inlinePlaceholder;
                        setPreloaderShow(false);
                        return;
                    }
                    if (needPlaceholder && user.bot_inline_placeholder) {
                        this.messageInput.dataset.inlinePlaceholder = user.bot_inline_placeholder;
                    }
                    renderPromise.then(() => {
                        setPreloaderShow(false);
                    });
                }).catch((err) => {
                    setPreloaderShow(false);
                });
            }
        }
        if (!needPlaceholder) {
            delete this.messageInput.dataset.inlinePlaceholder;
        }
        if (foundHelper !== this.inlineHelper) {
            setPreloaderShow(false);
        }
        return foundHelper;
    }
    setShrinking(value, classNames) {
        value || (value = this.recording);
        SetTransition({
            element: this.chatInput,
            className: 'is-shrinking' + (classNames ? ' ' + classNames.join(' ') : ''),
            forwards: value,
            duration: 200
        });
    }
    setCanForwardStory(value) {
        // * true, because forward button will be hidden if it's a private story
        // * this is to correctly animate the button on changing story
        this.canForwardStory = value || true;
        this.updateSendBtn();
    }
    static async showSlowModeTooltipIfNeeded({ peerId, managers, element, container, sendingFew, textOverflow, emoticonsDropdown: _emoticonsDropdown }) {
            if (!peerId || peerId.isUser()) {
                return false;
            }
            const chatId = peerId.toChatId();
            const chat = await managers.appChatsManager.getChat(chatId);
            if (!chat || !chat.pFlags || !chat.pFlags.slowmode_enabled) {
                return false;
            }
            // Keep chatFull warm so appMessagesManager.slowModeQueue has accurate slow-mode timing,
            // without blocking outbound sends (messages queue automatically in FIFO order).
            const getChatFull = managers.appProfileManager && managers.appProfileManager.getChatFull;
            if (typeof getChatFull === 'function') {
                Promise.resolve(getChatFull.call(managers.appProfileManager, chatId)).catch(() => {});
            }
            void element;
            void container;
            void sendingFew;
            void textOverflow;
            void _emoticonsDropdown;
            return false;
    }
    getDefaultParamsForSlowModeTooltip() {
        return {
            element: this.btnSendContainer,
            peerId: this.chat.peerId,
            managers: this.managers
        };
    }
    showSlowModeTooltipIfNeeded(options = {}) {
        return ChatInput.showSlowModeTooltipIfNeeded(Object.assign(Object.assign({}, this.getDefaultParamsForSlowModeTooltip()), options));
    }
    changeForwardRecipient() {
        if (this.helperWaitingForward || !this.helperFunc)
            return;
        this.helperWaitingForward = true;
        const forwarding = copy(this.forwarding);
        const helperFunc = this.helperFunc;
        this.clearHelper();
        this.updateSendBtn();
        let selected = false;
        showForwardPopup(forwarding, () => {
            selected = true;
        }, undefined, () => {
            this.helperWaitingForward = false;
            if (!selected) {
                helperFunc();
            }
        });
    }
    async changeReplyRecipient() {
            var _a;
            if (this.helperWaitingReply)
                return;
            this.helperWaitingReply = true;
            const replyTo = this.getReplyTo();
            (_a = replyTo.replyToPeerId) !== null && _a !== void 0 ? _a : (replyTo.replyToPeerId = this.chat.peerId);
            const helperFunc = this.helperFunc;
            this.clearHelper();
            this.updateSendBtn();
            try {
                await this.createReplyPicker(replyTo);
            }
            catch (err) {
                helperFunc();
            }
            this.helperWaitingReply = false;
    }
    async createReplyPicker(replyTo) {
            const { peerId, threadId, monoforumThreadId } = await showReplyPickerPopup(Object.assign({ excludeBotforums: true }, (this.chat.isMonoforum ? { excludeMonoforums: true } : undefined)));
            this.appImManager.setInnerPeer({ peerId, threadId, monoforumThreadId }).then(() => {
                replyTo.replyToMonoforumPeerId = monoforumThreadId;
                this.appImManager.chat.input.initMessageReply(replyTo);
            });
    }
    getReplyTo() {
        if (!this.replyToMsgId && !this.replyToStoryId) {
            return;
        }
        const { replyToMsgId, replyToStoryId, replyToQuote, replyToPollOption, replyToPeerId, replyToMonoforumPeerId } = this;
        return { replyToMsgId, replyToStoryId, replyToQuote, replyToPollOption, replyToPeerId, replyToMonoforumPeerId };
    }
    async clearInput(canSetDraft = true, fireEvent = true, clearValue = '') {
            if (document.activeElement === this.messageInput && IS_MOBILE_SAFARI) { // fix first char uppercase
                const i = document.createElement('input');
                document.body.append(i);
                fixSafariStickyInput(i);
                this.messageInputField.setValueSilently(clearValue);
                fixSafariStickyInput(this.messageInput);
                i.remove();
            }
            else {
                this.messageInputField.setValueSilently(clearValue);
            }
            if (IS_TOUCH_SUPPORTED) {
                // this.messageInput.innerText = '';
            }
            else {
                // this.attachMessageInputField();
                // this.messageInput.innerText = '';
                clearMarkdownExecutions(this.messageInput);
            }
            this.setEffect();
            let set = false;
            if (canSetDraft) {
                set = await this.setDraft(undefined, false);
            }
            if (!set && fireEvent) {
                this.onMessageInput();
            }
    }
    isInputEmpty() {
        return isInputEmpty(this.messageInput);
    }
    updateSendBtn() {
        var _a, _b, _c;
        let icon;
        const isInputEmpty = this.isInputEmpty();
        if (this.chat.type === ChatType.Stories && isInputEmpty && !this.freezedFocused && this.canForwardStory)
            icon = 'forward';
        else if (this.editMsgId)
            icon = 'edit';
        else if (!((_a = this.recordingController) === null || _a === void 0 ? void 0 : _a.hasVoiceRecorder()) || this.recording || !isInputEmpty || this.forwarding || ((_b = this.suggestedPost) === null || _b === void 0 ? void 0 : _b.hasMedia))
            icon = this.chat.type === ChatType.Scheduled ? 'schedule' : 'send';
        else
            icon = this.recordingController.getActiveRecordingMediaType() === 'video' ? 'record-video' : 'record';
        this.composerControls.setSendMode(icon);
        this.inputState.set({
            hasSendButton: icon === 'send',
            forwarding: accumulate(Object.values(this.forwarding || {}).map(messages => messages.length), 0)
        });
        if (this.btnScheduled) {
            this.btnScheduled.classList.toggle('show', isInputEmpty && this.chat.type !== ChatType.Scheduled);
        }
        if (this.btnToggleReplyMarkup) {
            this.btnToggleReplyMarkup.classList.toggle('show', isInputEmpty && this.chat.type !== ChatType.Scheduled);
        }
        if (this.btnSendGift) {
            this.btnSendGift.classList.toggle('show', isInputEmpty);
        }
        // External listeners (e.g. star badge animation) want the icon family, not
        // the audio/video sub-mode — collapse to 'record' so they don't need to
        // learn the new variant.
        (_c = this.onUpdateSendBtn) === null || _c === void 0 ? void 0 : _c.call(this, icon === 'record-video' ? 'record' : icon);
    }
    async addStarsBadge() {
            const starsBadge = this.starsBadge = document.createElement('span');
            starsBadge.classList.add('btn-send-stars-badge', 'stars-badge-base');
            const starsBadgeStars = this.starsBadgeStars = document.createElement('span');
            starsBadge.append(Icon('star', 'stars-badge-base__icon'), starsBadgeStars);
            this.btnSendContainer.append(starsBadge);
            this.inputState.set({ starsBadgeInited: true });
    }
    async setStarsAmount(starsAmount) {
            var _a;
            this.inputState.set({ starsAmount });
            // TODO: review this `|| true` WTF?
            const params = await this.getPlaceholderParams((await ((_a = this.chat) === null || _a === void 0 ? void 0 : _a.canSend('send_plain'))) || true);
            this.updateMessageInputPlaceholder(params);
    }
    getValueAndEntities(input) {
        const { entities: apiEntities, value } = getRichValueWithCaret(input, true, false);
        const myEntities = parseEntities(value);
        const totalEntities = mergeEntities(apiEntities, myEntities);
        return { value, totalEntities };
    }
    canPaste() {
        return this.inputState.canPaste();
    }
    // Flags that apply to a single send only. Every send path must drop them,
    // otherwise the next message silently inherits the schedule date / silence.
    resetSendingFlags() {
        this.scheduleDate = undefined;
        this.scheduleRepeatPeriod = undefined;
        this.sendSilent = undefined;
    }
    onMessageSent(clearInput = true, clearReply, skipReadHistory = false) {
        var _a;
        if (!skipReadHistory && !PEER_EXCEPTIONS.has(this.chat.type)) {
            this.managers.appMessagesManager.readAllHistory(this.chat.peerId, this.chat.threadId, true);
        }
        this.resetSendingFlags();
        const { totalEntities } = this.getValueAndEntities(this.messageInput);
        let nextOffset = 0;
        const emojiEntities = totalEntities.filter((entity) => {
            if (entity._ === 'messageEntityEmoji' || entity._ === 'messageEntityCustomEmoji') {
                const endOffset = entity.offset + entity.length;
                return endOffset <= nextOffset ? false : (nextOffset = endOffset, true);
            }
            return false;
        });
        emojiEntities.forEach((entity) => {
            const emoji = entity._ === 'messageEntityEmoji' ? { emoji: emojiFromCodePoints(entity.unicode) } : { docId: entity.document_id, emoji: '' };
            this.managers.appEmojiManager.pushRecentEmoji(emoji);
        });
        if (clearInput) {
            this.lastUrl = '';
            delete this.noWebPage;
            this.willSendWebPage = null;
            this.clearInput();
        }
        if (clearReply || clearInput) {
            this.clearHelper();
        }
        this.updateSendBtn();
        (_a = this.onMessageSent2) === null || _a === void 0 ? void 0 : _a.call(this);
    }
    static async sendMessageWithForward({ sendingParams, inputField, chatType, forwarding, sendTextParams = {}, forwardParams = {}, slowModeParams, paidMessageInterceptor, ephemeral, text }) {
            var _b, _c;
            const { value, entities } = inputField ?
                getRichValueWithCaret(inputField.input, true, false) :
                text ?
                    { value: text.text, entities: text.entities || [] } :
                    { value: '', entities: [] };
            const trimmedValue = value.trim();
            if (ephemeral) {
                forwarding = undefined;
            }
            let messageCount = 0;
            if (chatType !== ChatType.Scheduled) {
                if (forwarding) {
                    for (const fromPeerId in forwarding) {
                        messageCount += forwarding[fromPeerId].length;
                    }
                }
                const config = await rootScope.managers.apiManager.getConfig();
                const MAX_LENGTH = config.message_length_max;
                const textOverflow = value.length > MAX_LENGTH;
                messageCount += trimmedValue ?
                    splitStringByLength(value, MAX_LENGTH).length :
                    0;
                if (!ephemeral && (await this.showSlowModeTooltipIfNeeded(Object.assign(Object.assign({}, slowModeParams), { sendingFew: messageCount > 1, textOverflow })))) {
                    return false;
                }
            }
            let preparedPaymentResult;
            if (messageCount && !ephemeral) {
                const promise = paidMessageInterceptor ?
                    paidMessageInterceptor.prepareStarsForPayment(messageCount) :
                    PaidMessagesInterceptor.prepareStarsForPayment({ peerId: sendingParams.peerId, messageCount });
                preparedPaymentResult = await promise;
            }
            if (preparedPaymentResult === PAYMENT_REJECTED)
                return false;
            sendingParams.confirmedPaymentResult = preparedPaymentResult;
            if (trimmedValue || ((_b = sendingParams.suggestedPost) === null || _b === void 0 ? void 0 : _b.hasMedia)) {
                rootScope.managers.appMessagesManager.sendText(Object.assign(Object.assign(Object.assign({}, sendTextParams), sendingParams), { text: value, entities }));
            }
            forwarding = copy(forwarding);
            for (const fromPeerId in forwarding) {
                const mids = forwarding[fromPeerId];
                if (mids.length === 1) {
                    const msg = await rootScope.managers.appMessagesManager.getMessageByPeer(fromPeerId.toPeerId(), mids[0]);
                    if ((_c = msg === null || msg === void 0 ? void 0 : msg.pFlags) === null || _c === void 0 ? void 0 : _c.fakeForSavedMusic) {
                        const doc = msg.media.document;
                        rootScope.managers.appMessagesManager.sendOther(Object.assign(Object.assign({}, sendingParams), { inputMedia: { _: 'inputMediaDocument', id: getDocumentInput(doc), pFlags: {} } }));
                        rootScope.managers.appMessagesManager.deleteMessageFromHistoryStorage(fromPeerId.toPeerId(), mids[0]);
                        continue;
                    }
                }
                rootScope.managers.appMessagesManager.forwardMessages(Object.assign(Object.assign(Object.assign({}, forwardParams), sendingParams), { fromPeerId: fromPeerId.toPeerId(), mids })).catch(async(err) => {
                    if (err.type === 'VOICE_MESSAGES_FORBIDDEN') {
                        toastNew({
                            langPackKey: 'Chat.SendVoice.PrivacyError',
                            langPackArguments: [await wrapPeerTitle({ peerId: sendingParams.peerId })]
                        });
                    }
                });
            }
            return { value, messageCount };
    }
    async sendMessage(force = false, ephemeralCommandReceiverId) {
            var _a, _b;
            const { editMsgId, chat } = this;
            if (!editMsgId && !ephemeralCommandReceiverId && !this.verifyEphemeralCommand()) {
                return;
            }
            if (chat.type === ChatType.Scheduled && !force && !editMsgId) {
                this.scheduleSending();
                return;
            }
            const { peerId } = chat;
            const { noWebPage } = this;
            const sendingParams = Object.assign(Object.assign({}, this.chat.getMessageSendingParams()), (ephemeralCommandReceiverId ? {
                ephemeral: true,
                ephemeralReceiverId: ephemeralCommandReceiverId
            } : {}));
            if (!editMsgId) {
                const isEphemeral = !!sendingParams.ephemeral;
                const forwardParams = this.forwarding ? {
                    dropAuthor: this.forwardElements && this.forwardElements.hideSender.checkboxField.checked,
                    dropCaptions: this.isDroppingCaptions()
                } : undefined;
                if(forwardParams && this.chat?.peerId) {
                    saveTargetActionPrefs('forward', this.chat.peerId, {
                        dropAuthor: Boolean(forwardParams.dropAuthor),
                        dropCaptions: Boolean(forwardParams.dropCaptions)
                    });
                }
                const result = await ChatInput.sendMessageWithForward({
                    inputField: this.messageInputField,
                    sendingParams,
                    chatType: chat.type,
                    forwarding: this.forwarding,
                    forwardParams,
                    sendTextParams: {
                        noWebPage,
                        webPage: this.getWebPagePromise ? undefined : this.willSendWebPage,
                        webPageOptions: this.webPageOptions,
                        invertMedia: this.willSendWebPage ? this.invertMedia : undefined,
                        clearDraft: true
                    },
                    slowModeParams: this.getDefaultParamsForSlowModeTooltip(),
                    paidMessageInterceptor: this.paidMessageInterceptor,
                    ephemeral: isEphemeral
                });
                if (!result || !result.messageCount) {
                    return;
                }
                if (isEphemeral) {
                    this.onMessageSent(true, true, true);
                }
                else if (PEER_EXCEPTIONS.has(this.chat.type)) {
                    this.onMessageSent(true);
                }
                else {
                    this.onMessageSent(false, false);
                }
                if (this.suggestedPost)
                    this.clearHelper();
                // this.onMessageSent();
                if (!result.value) {
                    this.onMessageSent();
                }
                return;
            }
            const { value, entities } = getRichValueWithCaret(this.messageInputField.input, true, false);
            const trimmedValue = value.trim();
            const message = this.editMessage;
            if (trimmedValue || message.media) {
                this.managers.appMessagesManager.editMessage(message, value, {
                    entities,
                    noWebPage,
                    webPage: this.getWebPagePromise ? undefined : this.willSendWebPage,
                    webPageOptions: this.webPageOptions,
                    invertMedia: this.willSendWebPage ? this.invertMedia : (_b = (_a = this.editMessage) === null || _a === void 0 ? void 0 : _a.pFlags) === null || _b === void 0 ? void 0 : _b.invert_media
                });
                this.onMessageSent();
            }
            else {
                PopupElement.createPopup(PopupDeleteMessages, peerId, [editMsgId], chat.type);
                return;
            }
    }
    async sendMessageWithDocument({ document, force = false, clearDraft = false, silent = false, target, ignoreNoPremium }) {
            if (!this.verifyEphemeralCommand()) {
                return false;
            }
            const pinnedEphemeralSendingParams = this.getEphemeralSendingSnapshot();
            document = await this.managers.appDocsManager.getDoc(document);
            if (!document) {
                return false;
            }
            const sendingParams = Object.assign(Object.assign({}, this.chat.getMessageSendingParams()), pinnedEphemeralSendingParams);
            const isEphemeral = !!sendingParams.ephemeral;
            const flag = document.type === 'sticker' ? 'send_stickers' : (document.type === 'gif' ? 'send_gifs' : 'send_media');
            if (!isEphemeral && this.chat.peerId.isAnyChat() && !(await this.chat.canSend(flag))) {
                toastNew({ langPackKey: POSTING_NOT_ALLOWED_MAP[flag] });
                return false;
            }
            if (this.chat.type === ChatType.Scheduled && !force) {
                if (isEphemeral) {
                    toastNew({ langPackKey: 'Ephemeral.CantSchedule' });
                    return false;
                }
                this.scheduleSending(() => this.sendMessageWithDocument({ document, force: true, clearDraft, silent, target }));
                return false;
            }
            if (document.sticker && getStickerEffectThumb(document) && !rootScope.premium && !ignoreNoPremium) {
                PopupPremium.show({ feature: 'premium_stickers' });
                return false;
            }
            if (!isEphemeral && (await this.showSlowModeTooltipIfNeeded({
                peerId: this.chat.peerId,
                managers: this.managers,
                element: target,
                container: this.btnSendContainer.parentElement
            }))) {
                return false;
            }
            if (!isEphemeral) {
                const preparedPaymentResult = await this.paidMessageInterceptor.prepareStarsForPayment(1);
                if (preparedPaymentResult === PAYMENT_REJECTED)
                    return;
                sendingParams.confirmedPaymentResult = preparedPaymentResult;
            }
            this.managers.appMessagesManager.sendFile(Object.assign(Object.assign({}, sendingParams), { file: document, isMedia: true, clearDraft,
                silent }));
            this.onMessageSent(clearDraft, true, isEphemeral);
            if (document.type === 'sticker') {
                this.managers.appStickersManager.saveRecentSticker(document.id);
            }
            else if (document.type === 'gif') {
                // every official client moves a gif that was just sent to the front of the saved ones
                this.managers.appGifsManager.addRecentGif(document.id);
            }
            return true;
    }
    canToggleHideAuthor() {
        const { forwardElements } = this;
        if (!forwardElements)
            return false;
        const hideCaptionCheckboxField = forwardElements.hideCaption.checkboxField;
        return !hideCaptionCheckboxField.checked ||
            findUpTag(hideCaptionCheckboxField.label, 'FORM').classList.contains('hide');
    }
    isDroppingCaptions() {
        return !this.canToggleHideAuthor();
    }
    /* public sendSomething(callback: () => void, force = false) {
      if(this.chat.type === 'scheduled' && !force) {
        this.scheduleSending(() => this.sendSomething(callback, true));
        return false;
      }
  
      callback();
      this.onMessageSent(false, true);
  
      return true;
    } */
    initMessageEditing(mid) {
        const message = this.chat.getMessage(mid);
        let input = wrapDraftText(message.message, { entities: message.totalEntities, wrappingForPeerId: this.chat.peerId });
        const f = async() => {
            let restoreInputLock;
            if (!this.messageInput.isContentEditable) {
                const placeholderParams = await this.getPlaceholderParams(true);
                const { contentEditable } = this.messageInput;
                this.messageInput.contentEditable = 'true';
                const prevPlaceholder = this.updateMessageInputPlaceholder(placeholderParams);
                restoreInputLock = () => {
                    this.messageInput.contentEditable = contentEditable;
                    if (prevPlaceholder) {
                        this.updateMessageInputPlaceholder({ key: prevPlaceholder.oldKey, args: prevPlaceholder.oldArgs });
                    }
                };
            }
            const replyFragment = await wrapMessageForReply({ message, usingMids: [message.mid] });
            this.setTopInfo({
                type: 'edit',
                callerFunc: f,
                title: i18n('AccDescrEditing'),
                subtitle: replyFragment,
                input,
                message
            });
            this.editMsgId = mid;
            this.editMessage = message;
            input = undefined;
            this.restoreInputLock = restoreInputLock;
        };
        return f();
    }
    async initMessageMediaEditing(mid) {
        if(!this.chat.getMessage(mid)) {
            return;
        }
        await this.initMessageEditing(mid);
        if(this.editMsgId !== mid) {
            return;
        }
        await this.editMediaWithEditor({
            onAbort: () => {
                if(this.editMsgId === mid) {
                    this.onHelperCancel(undefined, true);
                }
            }
        });
    }
    initSuggestPostChange(mid) {
        var _a, _b, _c, _d, _e;
        const message = this.chat.getMessage(mid);
        if (!message)
            return;
        const monoforumThreadId = getPeerId(message.saved_peer_id);
        if (!monoforumThreadId)
            return;
        const input = wrapDraftText(message.message, { entities: message.totalEntities, wrappingForPeerId: this.chat.peerId });
        const payload = {
            stars: ((_b = (_a = message.suggested_post) === null || _a === void 0 ? void 0 : _a.price) === null || _b === void 0 ? void 0 : _b._) === 'starsAmount' ? +message.suggested_post.price.amount : undefined,
            timestamp: ((_c = message.suggested_post) === null || _c === void 0 ? void 0 : _c.schedule_date) && message.suggested_post.schedule_date * 1000 > Date.now() ?
                message.suggested_post.schedule_date :
                undefined,
            changeMid: message.mid,
            hasMedia: !!makeMessageMediaInputForSuggestedPost(message.media), // accept only supported media
            monoforumThreadId
        };
        this.setTopInfo({
            type: 'suggested',
            callerFunc: () => { },
            title: i18n('SuggestedPosts.SuggestChanges'),
            subtitle: this.createSuggestedPostSubtitle(payload),
            input,
            message
        });
        this.suggestedPost = payload;
        const isSuggestingUneditablePostChange = !!(((_d = message.media) === null || _d === void 0 ? void 0 : _d._) === 'messageMediaDocument' && ((_e = message.media.document) === null || _e === void 0 ? void 0 : _e._) === 'document' && message.media.document.sticker);
        this.inputState.set({ isSuggestingUneditablePostChange });
        if (isSuggestingUneditablePostChange) {
            this.openSuggestPostPopup(payload);
        }
    }
    initMessagesForward(fromPeerIdsMids) {
        const f = async() => {
            var _a;
            // const peerTitles: string[]
            const fromPeerIds = Object.keys(fromPeerIdsMids).map((fromPeerId) => fromPeerId.toPeerId());
            const smth = new Set();
            let length = 0, messagesWithCaptionsLength = 0;
            const p = fromPeerIds.map(async(fromPeerId) => {
                const mids = fromPeerIdsMids[fromPeerId];
                const promises = mids.map(async(mid) => {
                    const message = (await this.managers.appMessagesManager.getMessageByPeer(fromPeerId, mid));
                    if (getFwdFromName(message.fwd_from) && !message.fromId && !message.fwdFromId) {
                        smth.add('N' + getFwdFromName(message.fwd_from));
                    }
                    else {
                        smth.add('P' + message.fromId);
                    }
                    if (message.media &&
                        !['messageMediaWebPage'].includes(message.media._) &&
                        message.message) {
                        ++messagesWithCaptionsLength;
                    }
                });
                await Promise.all(promises);
                length += mids.length;
            });
            await Promise.all(p);
            const onlyFirstName = smth.size > 2;
            const peerTitles = [...smth].map((smth) => {
                const type = smth[0];
                smth = smth.slice(1);
                if (type === 'P') {
                    const peerId = smth.toPeerId();
                    return peerId === rootScope.myId ? i18n('Chat.Accessory.Forward.You') : new PeerTitle({ peerId, dialog: false, onlyFirstName }).element;
                }
                else {
                    return onlyFirstName ? smth.split(' ')[0] : smth;
                }
            });
            const { forwardElements } = this;
            const appSettings = appSettingsContract.getSnapshot();
            const ugramForward = getForwardFlags((_a = appSettings.ugram) === null || _a === void 0 ? void 0 : _a.messageTools.forwardMode);
            const rememberedForward = this.chat?.peerId ? getTargetActionPrefs('forward', this.chat.peerId) : null;
            const effectiveDropCaptions = rememberedForward ? Boolean(rememberedForward.dropCaptions) : Boolean(ugramForward.dropCaptions);
            const effectiveDropAuthor = rememberedForward ? (Boolean(rememberedForward.dropAuthor) || effectiveDropCaptions) : Boolean(ugramForward.dropAuthor);
            (effectiveDropCaptions ? forwardElements.hideCaption : forwardElements.showCaption).checkboxField.setValueSilently(true);
            if(rememberedForward) {
                (effectiveDropAuthor ? forwardElements.hideSender : forwardElements.showSender).checkboxField.setValueSilently(true);
            } else if(effectiveDropAuthor && this.forwardWasDroppingAuthor === undefined) {
                forwardElements.hideSender.checkboxField.setValueSilently(true);
            }
            const form = findUpTag(forwardElements.showCaption.checkboxField.label, 'FORM');
            form.classList.toggle('hide', !messagesWithCaptionsLength);
            const hideCaption = forwardElements.hideCaption.checkboxField.checked;
            if(messagesWithCaptionsLength && hideCaption) {
                forwardElements.hideSender.checkboxField.setValueSilently(true);
            }
            else if(!rememberedForward && this.forwardWasDroppingAuthor !== undefined) {
                (this.forwardWasDroppingAuthor ? forwardElements.hideSender : forwardElements.showSender).checkboxField.setValueSilently(true);
            }
            const titleKey = forwardElements.showSender.checkboxField.checked ? 'Chat.Accessory.Forward' : 'Chat.Accessory.Hidden';
            const title = i18n(titleKey, [length]);
            const senderTitles = document.createDocumentFragment();
            if (peerTitles.length < 3) {
                senderTitles.append(...join(peerTitles, false));
            }
            else {
                senderTitles.append(peerTitles[0], i18n('AndOther', [peerTitles.length - 1]));
            }
            let firstMessage, usingFullGrouped;
            if (fromPeerIds.length === 1) {
                const fromPeerId = fromPeerIds[0];
                const mids = fromPeerIdsMids[fromPeerId];
                firstMessage = (await this.managers.appMessagesManager.getMessageByPeer(fromPeerId, mids[0]));
                usingFullGrouped = !!firstMessage.grouped_id;
                if (usingFullGrouped) {
                    const groupedMids = await this.managers.appMessagesManager.getMidsByMessage(firstMessage);
                    if (groupedMids.length !== length || groupedMids.find((mid) => !mids.includes(mid))) {
                        usingFullGrouped = false;
                    }
                }
            }
            const subtitleFragment = document.createDocumentFragment();
            const delimiter = ': ';
            if (usingFullGrouped || length === 1) {
                const mids = fromPeerIdsMids[fromPeerIds[0]];
                const replyFragment = await wrapMessageForReply({ message: firstMessage, usingMids: mids });
                subtitleFragment.append(senderTitles, delimiter, replyFragment);
            }
            else {
                subtitleFragment.append(i18n('Chat.Accessory.Forward.From'), delimiter, senderTitles);
            }
            const newReply = this.setTopInfo({
                type: 'forward',
                callerFunc: f,
                title,
                subtitle: subtitleFragment
            });
            forwardElements.modifyArgs.forEach((b, idx) => {
                const text = b.textElement;
                const intl = I18n.weakMap.get(text);
                intl.args = [idx < 2 ? fromPeerIds.length : messagesWithCaptionsLength];
                intl.update();
            });
            this.setCurrentHover(this.forwardHover, newReply);
            this.forwarding = fromPeerIdsMids;
        };
        f();
    }
    getChatInputReplyToFromMessage(message, quote) {
        const result = {
            replyToMsgId: message === null || message === void 0 ? void 0 : message.mid
        };
        if (quote)
            result.replyToQuote = quote;
        if ((message === null || message === void 0 ? void 0 : message._) === 'message' &&
            (message === null || message === void 0 ? void 0 : message.saved_peer_id) &&
            this.chat.isMonoforum) {
            result.replyToMonoforumPeerId = getPeerId(message.saved_peer_id);
        }
        return result;
    }
    async initMessageReply(replyTo) {
            if (deepEqual(this.getReplyTo(), replyTo)) {
                return;
            }
            let { replyToMsgId, replyToQuote, replyToPeerId, replyToPollOption } = replyTo;
            replyToPeerId !== null && replyToPeerId !== void 0 ? replyToPeerId : (replyToPeerId = this.chat.peerId);
            let message = await (replyToPeerId ?
                this.managers.appMessagesManager.getMessageByPeer(replyToPeerId, replyToMsgId) :
                this.chat.getMessage(replyToMsgId));
            if (isEphemeralMessage(message) && message.pFlags.out) {
                return;
            }
            this.replyIsEphemeral = isEphemeralMessage(message);
            this.setSavedReplyToPollOption(replyToMsgId, replyToPollOption, message);
            const f = () => {
                var _a;
                let title, subtitle;
                if (!message) { // load missing replying message
                    title = i18n('Loading');
                    this.managers.appMessagesManager.reloadMessage(replyToPeerId, replyToMsgId).then((_message) => {
                        if (!deepEqual(this.getReplyTo(), replyTo)) {
                            return;
                        }
                        message = _message;
                        if (!message) {
                            this.clearHelper('reply');
                        }
                        else {
                            if (isEphemeralMessage(message) && message.pFlags.out) {
                                this.clearHelper('reply');
                                return;
                            }
                            this.replyIsEphemeral = isEphemeralMessage(message);
                            this.setSavedReplyToPollOption(replyToMsgId, replyToPollOption, message);
                            f();
                        }
                    });
                }
                else if (replyToPollOption && this.savedReplyToPollOption) {
                    title = i18n('Chat.Poll.ReplyToOption');
                }
                else {
                    const peerId = message.fromId;
                    title = new PeerTitle({
                        peerId: message.fromId,
                        dialog: false,
                        fromName: !peerId ? getFwdFromName(message.fwd_from) : undefined
                    }).element;
                    title = i18n(replyToQuote ? 'ReplyToQuote' : 'ReplyTo', [title]);
                }
                let quote;
                if (replyToPollOption && this.savedReplyToPollOption) {
                    quote = this.savedReplyToPollOption.text;
                }
                else if (message) {
                    quote = replyToQuote;
                }
                const newReply = this.setTopInfo({
                    type: 'reply',
                    callerFunc: f,
                    title,
                    subtitle,
                    message,
                    setColorPeerId: message === null || message === void 0 ? void 0 : message.fromId,
                    quote
                });
                if (this.replyIsEphemeral && newReply) {
                    newReply.classList.add('is-ephemeral-reply');
                    (_a = newReply.querySelector('.reply-title')) === null || _a === void 0 ? void 0 : _a.prepend(Icon('eyecross_outline', 'reply-title-ephemeral-icon'));
                }
                this.setReplyTo(replyTo);
                this.replyElements.replyInAnother.element.classList.toggle('hide', !this.chat.bubbles.canForward(message));
                this.replyElements.doNotReply.element.classList.toggle('hide', !!replyToQuote);
                this.replyElements.doNotQuote.element.classList.toggle('hide', !replyToQuote);
                this.setCurrentHover(this.replyHover, newReply);
            };
            f();
    }
    async setSavedReplyToPollOption(msgId, option, message) {
            var _a;
            if (!msgId || !option || (message === null || message === void 0 ? void 0 : message._) !== 'message' || ((_a = message === null || message === void 0 ? void 0 : message.media) === null || _a === void 0 ? void 0 : _a._) !== 'messageMediaPoll') {
                this.savedReplyToPollOption = undefined;
                return;
            }
            const pollOption = message.media.poll.answers.find(answer => answer._ === 'pollAnswer' && compareUint8Arrays(option, answer.option));
            if (!pollOption) {
                this.savedReplyToPollOption = undefined;
                return;
            }
            this.savedReplyToPollOption = { msgId, option, text: pollOption.text };
    }
    setCurrentHover(dropdownHover, newReply) {
        if (this.currentHover) {
            this.currentHover.toggle(false);
        }
        this.hoverListenerSetter.removeAll();
        this.currentHover = dropdownHover;
        dropdownHover === null || dropdownHover === void 0 ? void 0 : dropdownHover.attachButtonListener(newReply, this.listenerSetter);
    }
    createReplyLineHover(menu) {
        const hover = new DropdownHover({ element: menu });
        hover.addEventListener('open', () => {
            if (!menu.parentElement) {
                getOverlayRoot().append(menu);
            }
            this.positionReplyLineMenu(menu);
        });
        hover.addEventListener('closed', () => {
            menu.remove();
        });
        return hover;
    }
    positionReplyLineMenu(menu) {
        var _a;
        const trigger = ((_a = this.replyElements.content) === null || _a === void 0 ? void 0 : _a.querySelector('.reply')) || this.replyElements.iconBtn;
        if (!trigger)
            return;
        positionMenuTrigger(trigger, menu, 'top-right', { top: 8, bottom: 8, left: 8, right: 8 });
    }
    openReplyLineMenuTouch(menu) {
        if (!menu.parentElement) {
            getOverlayRoot().append(menu);
        }
        this.positionReplyLineMenu(menu);
        contextMenuController.openBtnMenu(menu, () => {
            setTimeout(() => {
                if (!menu.classList.contains('active'))
                    menu.remove();
            }, 300);
        });
    }
    setReplyTo(replyTo) {
        const { replyToMsgId, replyToQuote, replyToPollOption, replyToPeerId, replyToStoryId, replyToMonoforumPeerId } = replyTo || {};
        this.replyToMsgId = replyToMsgId;
        this.replyToStoryId = replyToStoryId;
        this.replyToQuote = replyToQuote;
        this.replyToPollOption = replyToPollOption;
        this.replyToPeerId = replyToPeerId;
        this.replyToMonoforumPeerId = replyToMonoforumPeerId;
        if (!replyToMsgId) {
            this.replyIsEphemeral = false;
        }
        this.updateEphemeralComposer();
        this.center(true);
    }
    clearHelper(type, willHaveHelper) {
        if (this.helperType === 'edit' && type !== 'edit') {
            this.clearInput();
        }
        if (type) {
            this.lastUrl = '';
            delete this.noWebPage;
            this.willSendWebPage = null;
        }
        if (type !== 'reply') {
            this.setReplyTo(undefined);
            this.forwarding = undefined;
        }
        if (type !== 'suggested') {
            this.suggestedPost = undefined;
            this.btnSuggestPost.classList.toggle('hide', !this.canShowSuggestPostButton(false));
            this.inputState.set({ isSuggestingUneditablePostChange: false });
        }
        this.inputState.set({
            isEditing: false,
            isSuggesting: false
        });
        this.editMsgId = this.editMessage = undefined;
        this.helperType = this.helperFunc = undefined;
        this.setCurrentHover();
        this.saveDraftDebounced();
        if (this.restoreInputLock) {
            this.restoreInputLock();
            this.restoreInputLock = undefined;
        }
        if (this.chat.container &&
            this.chat.container.classList.contains('is-helper-active') &&
            !willHaveHelper) {
            appNavigationController.removeByType('input-helper');
            this.chat.container.classList.remove('is-helper-active');
            this.helperVisible = false;
            this.notifyChatInputHeight();
            this.t();
        }
        if (!type)
            this.inputState.set({ isReplying: false });
    }
    t() {
        const className = 'is-toggling-helper';
        SetTransition({
            element: this.chat.container,
            className,
            forwards: true,
            duration: 150,
            onTransitionEnd: () => {
                this.chat.container.classList.remove(className);
            }
        });
    }
    setInputValue(value, clear = true, focus = true, draftMessage) {
        value || (value = '');
        if (clear)
            this.clearInput(false, false, value);
        else
            this.messageInputField.setValueSilently(value);
        fastRaf(() => {
            focus && placeCaretAtEnd(this.messageInput);
            this.processingDraftMessage = draftMessage;
            if (draftMessage)
                this.setEffect(draftMessage.effect);
            this.onMessageInput();
            this.processingDraftMessage = undefined;
            this.messageInput.scrollTop = this.messageInput.scrollHeight;
        });
    }
    setTopInfo({ type, callerFunc, title, subtitle, setColorPeerId, input, message, quote }) {
        var _a;
        if (this.willSendWebPage && type === 'reply') {
            return;
        }
        if (type !== 'webpage') {
            this.clearHelper(type, true);
            this.helperType = type;
            this.helperFunc = callerFunc;
        }
        this.inputState.set({
            isEditing: type === 'edit',
            isSuggesting: type === 'suggested'
        });
        (_a = this.btnSuggestPost) === null || _a === void 0 ? void 0 : _a.classList.toggle('hide', !this.canShowSuggestPostButton(true));
        const replyParent = this.replyElements.content;
        const oldReply = replyParent.lastElementChild.previousElementSibling;
        const haveReply = oldReply.classList.contains('reply');
        this.replyElements.iconBtn.replaceWith(this.replyElements.iconBtn = this.createButtonIcon((type === 'webpage' ? 'link' : type) + ' reply-icon', { noRipple: true }));
        const { container } = wrapReply({
            title,
            subtitle,
            setColorPeerId,
            animationGroup: this.chat.animationGroup,
            message,
            textColor: 'secondary-text-color',
            quote
        });
        setPeerColorToElement({ peerId: setColorPeerId, element: replyParent });
        if (haveReply) {
            oldReply.replaceWith(container);
        }
        else {
            replyParent.lastElementChild.before(container);
        }
        if (!this.chat.container.classList.contains('is-helper-active')) {
            this.chat.container.classList.add('is-helper-active');
            this.helperVisible = true;
            this.notifyChatInputHeight();
            this.t();
        }
        if (!IS_MOBILE) {
            appNavigationController.pushItem(this.inputHelperNavigationItem = {
                type: 'input-helper',
                onPop: () => {
                    this.onHelperCancel();
                },
                context: this.chat
            });
        }
        if (input !== undefined) {
            this.setInputValue(input);
        }
        setTimeout(() => {
            this.updateSendBtn();
        }, 0);
        this.inputState.set({ isReplying: true });
        return container;
    }
    canShowSuggestPostButton(hasSuggestedHeader) {
        const canSuggest = this.chat.isMonoforum && (!!this.chat.monoforumThreadId || !this.chat.canManageDirectMessages);
        return canSuggest && !hasSuggestedHeader;
    }
    async openSuggestPostPopup(initial) {
            const { showSuggestPostPopup } = await import('./suggestPostPopup');
            showSuggestPostPopup({ suggestChange: !!(initial === null || initial === void 0 ? void 0 : initial.changeMid), initialStars: initial === null || initial === void 0 ? void 0 : initial.stars, initialTimestamp: initial === null || initial === void 0 ? void 0 : initial.timestamp, canManageDirectMessages: this.chat.canManageDirectMessages, spendPurposePeerId: this.chat.peerId, onFinish: (payload) => {
                    const message = (initial === null || initial === void 0 ? void 0 : initial.changeMid) ? this.chat.getMessage(initial.changeMid) : undefined;
                    this.setTopInfo({
                        type: 'suggested',
                        callerFunc: () => { },
                        title: i18n('SuggestedPosts.SuggestAPost'),
                        subtitle: this.createSuggestedPostSubtitle(payload),
                        message
                    });
                    this.suggestedPost = Object.assign(Object.assign({}, initial), payload);
                    if (this.inputState.store.isSuggestingUneditablePostChange) {
                        this.sendMessage();
                    }
                } });
    }
    createSuggestedPostSubtitle(payload) {
        if (!payload.stars && !payload.timestamp) {
            return payload.changeMid ?
                i18n('SuggestedPosts.SuggestedAPostTopInfoSubtitle.NoConditionsChange') :
                i18n('SuggestedPosts.SuggestedAPostTopInfoSubtitle.NoConditions');
        }
        const element = document.createElement('div');
        element.classList.add('suggested-post-subtitle');
        if (payload.stars) {
            const span = document.createElement('span');
            span.append(i18n('Stars', [numberThousandSplitterForStars(payload.stars)]));
            element.append(span);
        }
        if (payload.timestamp) {
            const span = document.createElement('span');
            span.append(wrapEmojiText('📅'), ' ', formatFullSentTime(payload.timestamp));
            element.append(span);
        }
        return element;
    }
    async tryGetEditMediaElementFromChat() {
            var _a;
            const groupedId = (_a = this.editMessage) === null || _a === void 0 ? void 0 : _a.grouped_id;
            const groupedMessages = groupedId ? await this.managers.appMessagesManager.getMessagesByGroupedId(groupedId) : undefined;
            const mainMessage = groupedId ? getMainGroupedMessage(groupedMessages) : this.editMessage;
            const mainMessageMid = mainMessage === null || mainMessage === void 0 ? void 0 : mainMessage.mid;
            if (!mainMessage)
                return;
            const bubble = this.chat.bubbles.getBubble(mainMessage.peerId, mainMessageMid);
            if (!bubble)
                return;
            let mediaElement;
            const mediaSelectors = ['.media-video', '.media-container-aspecter .media-photo', '.media-photo']; // Prioritize video over photo, as there might be both (probably the photo is the thumbnail)
            const getMedia = (element) => mediaSelectors.map(selector => element.querySelector(selector)).filter(Boolean)[0];
            if (groupedId) {
                const groupedItem = bubble.querySelector(`.grouped-item[data-mid="${this.editMessage.mid}"]`);
                mediaElement = getMedia(groupedItem);
            }
            else {
                mediaElement = getMedia(bubble);
            }
            if (!(mediaElement instanceof HTMLImageElement || mediaElement instanceof HTMLVideoElement))
                return;
            const bcr = mediaElement.getBoundingClientRect();
            if (!bcr.width || !bcr.height)
                return;
            const bubblesBcr = this.chat.bubbles.container.getBoundingClientRect();
            if (bcr.top < bubblesBcr.top || bcr.bottom > bubblesBcr.bottom)
                return;
            return mediaElement;
    }
    async editMediaWithEditor({onAbort} = {}) {
            if (!this.editMessage) {
                onAbort?.();
                return;
            }
            const media = this.editMessage.media;
            const mediaElement = await this.tryGetEditMediaElementFromChat();
            const payload = getOpenMediaPayload(media);
            if (!payload) {
                onAbort?.();
                return;
            }
            const middlewareHelper = this.getMiddleware().create();
            const middleware = middlewareHelper.get();
            const objectURLs = new ObjectURLScope();
            let downloadPromise;
            let watched;
            try {
                watched = await this.watchDownloadProgress({
                    getDownloadPromise: () => (downloadPromise = appDownloadManager.downloadMedia(payload.downloadOptions)),
                    getResult: async() => {
                        const mediaBlob = await downloadPromise;
                        const mediaUrl = objectURLs.create(mediaBlob);
                        let createdMediaElement;
                        try {
                            createdMediaElement = !mediaElement ? await payload.createCanvasSource(mediaUrl, middleware) : undefined;
                        }
                        catch (_a) { }
                        return { mediaBlob, mediaUrl, createdMediaElement };
                    },
                    middleware,
                    cancel: () => middlewareHelper.destroy()
                });
            }
            catch (error) {
                objectURLs.dispose();
                onAbort?.();
                throw error;
            }
            const { result, waitBeforeCleanup } = watched;
            if (!result || !middleware()) {
                objectURLs.dispose();
                onAbort?.();
                return;
            }
            const { mediaBlob, mediaUrl, createdMediaElement } = result;
            if (!mediaElement && !createdMediaElement) {
                objectURLs.dispose();
                onAbort?.();
                return;
            }
            let mediaEditor;
            try {
                mediaEditor = await import('@components/mediaEditor');
            }
            catch (error) {
                objectURLs.dispose();
                onAbort?.();
                throw error;
            }
            if (!middleware()) {
                objectURLs.dispose();
                onAbort?.();
                return;
            }
            const openEditor = mediaElement ?
                mediaEditor.openMediaEditorFromMedia :
                mediaEditor.openMediaEditorFromMediaNoAnimation;
            const usedMediaElement = mediaElement || createdMediaElement;
            waitBeforeCleanup().then(() => {
                middlewareHelper.destroy();
            });
            let finished = false;
            openEditor({
                managers: this.managers,
                mediaSrc: mediaUrl,
                mediaType: payload.mediaType,
                getMediaBlob: () => Promise.resolve(mediaBlob),
                rect: usedMediaElement.getBoundingClientRect(),
                animatedCanvasSize: getSourceSize(usedMediaElement),
                source: usedMediaElement,
                onClose: () => {
                    objectURLs.dispose();
                    if(!finished) onAbort?.();
                },
                onEditFinish: async(result) => {
                    finished = true;
                    const popup = new PopupNewMedia(this.chat, [
                        {
                            file: new File([mediaBlob], payload.fileName, { type: mediaBlob.type }),
                            editResult: result
                        }
                    ], 'media');
                    popup.show(false);
                },
                canImageResultInGIF: !this.isEditingMediaFromAlbum()
            });
    }
    async watchDownloadProgress({ getDownloadPromise, getResult, middleware, cancel }) {
            const minProgress = 0.1;
            let result, wasLoading = false, timeout, waitBeforeCleanup = async() => { };
            try {
                const downloadPromise = getDownloadPromise();
                middleware.onDestroy(() => {
                    var _a;
                    (_a = downloadPromise.cancel) === null || _a === void 0 ? void 0 : _a.call(downloadPromise);
                    if (!wasLoading)
                        return;
                    this.composerControls.setAttachmentState({
                        isLoading: false,
                        loadingProgress: undefined,
                        onCancel: undefined
                    });
                });
                downloadPromise.addNotifyListener((details) => {
                    if (!middleware())
                        return;
                    this.composerControls.setAttachmentState({
                        loadingProgress: Math.max(minProgress, details.done / details.total) || minProgress
                    });
                });
                // Late start in case the media is cached
                timeout = self.setTimeout(() => {
                    wasLoading = true;
                    this.composerControls.setAttachmentState({
                        isLoading: true,
                        loadingProgress: minProgress,
                        onCancel: () => {
                            cancel();
                        }
                    });
                }, 120);
                result = await getResult();
            }
            finally {
                self.clearTimeout(timeout);
                if (wasLoading) {
                    this.composerControls.setAttachmentState({
                        loadingProgress: 1
                    });
                    await pause(150); // wait for the loading animation to animate to full
                    waitBeforeCleanup = () => pause(400);
                }
            }
            return { result, waitBeforeCleanup };
    }
    isEditingMediaFromAlbum() {
        var _a;
        return !!((_a = this.editMessage) === null || _a === void 0 ? void 0 : _a.grouped_id);
    }
}
// private static AUTO_COMPLETE_REG_EXP = /(\s|^)((?::|.)(?!.*[:@]).*|(?:[@\/]\S*))$/;
ChatInput.AUTO_COMPLETE_REG_EXP = /(\s|^)((?:(?:@|^\/)\S*)|(?::|^[^:@\/])(?!.*[:@\/]).*)$/;
// Single source of truth for `.input-message-input` max-height. The same
// value is pushed to InputFieldAnimated, which writes it as inline
// style.maxHeight AND uses it to clamp the auto-grow read of
// `inputFake.scrollHeight` — so `--chat-input-height-surplus` matches
// what the user actually sees.
ChatInput.MESSAGE_INPUT_MAX_HEIGHT_DEFAULT = 440; // 27.5rem
ChatInput.MESSAGE_INPUT_MAX_HEIGHT_MOBILE = 160; // 10rem
ChatInput.MESSAGE_INPUT_MAX_HEIGHT_MIN = 36;
ChatInput.SHORT_VIEWPORT_HEIGHT = 480; // 30rem
ChatInput.SHORT_VIEWPORT_RESERVED = 160; // 10rem reserved for chrome
export default ChatInput;
