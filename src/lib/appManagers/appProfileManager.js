/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import tsNow from '@helpers/tsNow';
import SearchIndex from '@lib/searchIndex';
import { AppManager } from '@appManagers/manager';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import getPhotoInput from '@appManagers/utils/photos/getPhotoInput';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import filterParticipantsByQuery from '@appManagers/utils/chats/filterParticipantsByQuery';
import ctx from '@environment/ctx';
import assumeType from '@helpers/assumeType';
import makeError from '@helpers/makeError';
import callbackify from '@helpers/callbackify';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import getParticipantsCount from '@appManagers/utils/chats/getParticipantsCount';
import callbackifyAll from '@helpers/callbackifyAll';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import { PEER_FULL_TTL } from '@appManagers/constants';
import { isParticipantAdmin } from '@lib/appManagers/utils/chats/isParticipantAdmin';
import safeReplaceObject from '@helpers/object/safeReplaceObject';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
const defaultGetChannelParticipantsOptions = {
    filter: { _: 'channelParticipantsRecent' },
    limit: 200,
    offset: 0
};
export class AppProfileManager extends AppManager {
    constructor() {
        super(...arguments);
        // private botInfos: any = {};
        this.usersFull = {};
        this.chatsFull = {};
        this.fullExpiration = {};
        this.botCommandsByPeer = {};
        this.onUpdateChatParticipants = (update) => this.modifyCachedFullChat(update.participants.chat_id, (chatFull) => {
            const participants = update.participants;
            chatFull.participants = participants;
        });
        this.onUpdateChatParticipantAdd = (update) => this.modifyCachedFullChat(update.chat_id, (chatFull) => {
            const _participants = chatFull.participants;
            if ((_participants === null || _participants === void 0 ? void 0 : _participants._) !== 'chatParticipants') {
                return false;
            }
            const participants = _participants.participants;
            for (let i = 0, length = participants.length; i < length; ++i) {
                if (participants[i].user_id === update.user_id) {
                    return false;
                }
            }
            participants.push({
                _: 'chatParticipant',
                user_id: update.user_id,
                inviter_id: update.inviter_id,
                date: tsNow(true)
            });
            _participants.version = update.version;
        });
        this.onUpdateChatParticipantDelete = (update) => this.modifyCachedFullChat(update.chat_id, (chatFull) => {
            const _participants = chatFull.participants;
            if ((_participants === null || _participants === void 0 ? void 0 : _participants._) !== 'chatParticipants') {
                return false;
            }
            const participants = _participants.participants;
            for (let i = 0, length = participants.length; i < length; i++) {
                if (participants[i].user_id === update.user_id) {
                    participants.splice(i, 1);
                    _participants.version = update.version;
                    return;
                }
            }
            return false;
        });
        this.onUpdateChatParticipantAdmin = (update) => this.modifyCachedFullChat(update.chat_id, (chatFull) => {
            const _participants = chatFull.participants;
            if ((_participants === null || _participants === void 0 ? void 0 : _participants._) !== 'chatParticipants') {
                return false;
            }
            const participants = _participants.participants;
            for (let i = 0, length = participants.length; i < length; i++) {
                if (participants[i].user_id === update.user_id) {
                    participants[i] = {
                        _: update.is_admin ? 'chatParticipantAdmin' : 'chatParticipant',
                        user_id: update.user_id,
                        inviter_id: this.appUsersManager.getSelf().id,
                        date: tsNow(true)
                    };
                    return;
                }
            }
            return false;
        });
        this.onUpdateUserTyping = (update) => {
            var _a;
            var _b;
            const fromId = update.user_id ?
                update.user_id.toPeerId() :
                this.appPeersManager.getPeerId(update.from_id);
            if (this.appPeersManager.peerId === fromId || update.action._ === 'speakingInGroupCallAction') {
                return;
            }
            const topMsgId = update.top_msg_id;
            const threadId = topMsgId ? this.appMessagesIdsManager.generateMessageId(topMsgId, update.channel_id) : undefined;
            const peerId = this.appPeersManager.getPeerId(update);
            const key = this.getTypingsKey(peerId, threadId);
            const typings = (_a = (_b = this.typingsInPeer)[key]) !== null && _a !== void 0 ? _a : (_b[key] = []);
            const action = update.action;
            let typing = typings.find((t) => t.userId === fromId);
            if (update._ === 'updateUserTyping' && action._ === 'sendMessageTextDraftAction') {
                this.appMessagesManager.handleTypingBotforumUpdate(update);
                return;
            }
            if (action.msg_id) {
                action.msg_id = this.appMessagesIdsManager.generateMessageId(action.msg_id, update.channel_id);
            }
            const cancelAction = () => {
                delete typing.timeout;
                // typings.findAndSplice((t) => t === typing);
                const idx = typings.indexOf(typing);
                if (idx !== -1) {
                    typings.splice(idx, 1);
                }
                this.rootScope.dispatchEvent('peer_typings', { peerId, threadId, typings });
                if (!typings.length) {
                    delete this.typingsInPeer[key];
                }
            };
            if ((typing === null || typing === void 0 ? void 0 : typing.timeout) !== undefined) {
                clearTimeout(typing.timeout);
            }
            if (action._ === 'sendMessageCancelAction') {
                if (!typing) {
                    return;
                }
                cancelAction();
                return;
            }
            if (!typing) {
                typing = {
                    userId: fromId
                };
                typings.push(typing);
            }
            // console.log('updateChatUserTyping', update, typings);
            typing.action = action;
            const hasUser = this.appUsersManager.hasUser(fromId);
            if (!hasUser) {
                // let's load user here
                if (update._ === 'updateChatUserTyping') {
                    if (update.chat_id && this.appChatsManager.hasChat(update.chat_id) && !this.appChatsManager.isChannel(update.chat_id)) {
                        Promise.resolve(this.getChatFull(update.chat_id)).then(() => {
                            if (typing.timeout !== undefined && this.appUsersManager.hasUser(fromId)) {
                                this.rootScope.dispatchEvent('peer_typings', { peerId, threadId, typings });
                            }
                        });
                    }
                }
                // return;
            }
            else {
                this.appUsersManager.forceUserOnline(fromId);
            }
            typing.timeout = ctx.setTimeout(cancelAction, 6000);
            if (hasUser) {
                this.rootScope.dispatchEvent('peer_typings', { peerId, threadId, typings });
            }
        };
        this.onUpdatePeerBlocked = (update) => {
            const peerId = this.appPeersManager.getPeerId(update.peer_id);
            if (this.appPeersManager.isUser(peerId)) {
                const userId = peerId.toUserId();
                const userFull = this.usersFull[userId];
                if (userFull) {
                    if (update.pFlags.blocked) {
                        userFull.pFlags.blocked = true;
                    }
                    else {
                        delete userFull.pFlags.blocked;
                    }
                    if (update.pFlags.blocked_my_stories_from) {
                        userFull.pFlags.blocked_my_stories_from = true;
                    }
                    else {
                        delete userFull.pFlags.blocked_my_stories_from;
                    }
                }
                this.rootScope.dispatchEvent('user_full_update', userId);
            }
            this.rootScope.dispatchEvent('peer_block', {
                peerId,
                blocked: update.pFlags.blocked,
                blockedMyStoriesFrom: update.pFlags.blocked_my_stories_from
            });
        };
        this.onUpdatePeerSettings = (update) => {
            const peerId = this.appPeersManager.getPeerId(update.peer);
            this.peerSettings[peerId] = update.settings;
            this.rootScope.dispatchEvent('peer_settings', { peerId, settings: update.settings });
        };
        this.onUpdatePeerHistoryTTL = (update) => {
            const peerId = this.appPeersManager.getPeerId(update.peer);
            // const peerFull = peerId.isUser() ? this.usersFull[peerId.toUserId()] : this.chatsFull[peerId.toChatId()];
            this.modifyCachedFullPeer(peerId, (peerFull) => {
                if ('ttl_period' in peerFull) {
                    peerFull.ttl_period = update.ttl_period;
                }
            });
            const dialog = this.dialogsStorage.getDialogOnly(peerId);
            if (dialog) {
                dialog.ttl_period = update.ttl_period;
                this.dialogsStorage.setDialogToState(dialog);
            }
            this.rootScope.dispatchEvent('auto_delete_period_update', { peerId, period: update.ttl_period });
        };
        this.onUpdateBotCommands = (update) => {
            var _a;
            var _b;
            const peerId = this.appPeersManager.getPeerId(update.peer);
            const commandsByBot = (_a = (_b = this.botCommandsByPeer)[peerId]) !== null && _a !== void 0 ? _a : (_b[peerId] = {});
            commandsByBot[String(update.bot_id)] = update.commands;
            this.appStateManager.pushToState('botCommands', this.botCommandsByPeer);
            this.modifyCachedFullPeer(peerId, (fullPeer) => {
                return this.applyBotCommands(peerId, fullPeer, update.bot_id, update.commands);
            });
        };
    }
    after() {
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateChatParticipants: this.onUpdateChatParticipants,
            updateChatParticipantAdd: this.onUpdateChatParticipantAdd,
            updateChatParticipantDelete: this.onUpdateChatParticipantDelete,
            updateChatParticipantAdmin: this.onUpdateChatParticipantAdmin,
            updateUserTyping: this.onUpdateUserTyping,
            updateChatUserTyping: this.onUpdateUserTyping,
            updateChannelUserTyping: this.onUpdateUserTyping,
            updatePeerBlocked: this.onUpdatePeerBlocked,
            updatePeerSettings: this.onUpdatePeerSettings,
            updatePeerHistoryTTL: this.onUpdatePeerHistoryTTL,
            updateBotCommands: this.onUpdateBotCommands
        });
        this.rootScope.addEventListener('chat_update', (chatId) => {
            var _a, _b;
            const fullChat = this.chatsFull[chatId];
            const chat = this.appChatsManager.getChat(chatId);
            if (!fullChat ||
                !chat ||
                fullChat._ === 'communityFull' ||
                chat._ === 'community' ||
                chat._ === 'communityForbidden') {
                return;
            }
            let updated = false;
            if (!!fullChat.call !== !!((_a = chat.pFlags) === null || _a === void 0 ? void 0 : _a.call_active)) {
                updated = true;
            }
            const { photo } = chat;
            if (photo) {
                const hasChatPhoto = photo._ !== 'chatPhotoEmpty';
                const hasFullChatPhoto = !!(fullChat.chat_photo && fullChat.chat_photo._ !== 'photoEmpty'); // chat_photo can be missing
                if (hasChatPhoto !== hasFullChatPhoto || (hasChatPhoto &&
                    photo.photo_id !== ((_b = fullChat.chat_photo) === null || _b === void 0 ? void 0 : _b.id))) {
                    updated = true;
                }
            }
            if (updated) {
                this.refreshFullPeer(chatId.toPeerId(true));
            }
        });
        this.rootScope.addEventListener('channel_update', (chatId) => {
            this.refreshFullPeer(chatId.toPeerId(true));
        });
        // * genius
        this.rootScope.addEventListener('chat_full_update', (chatId) => {
            this.rootScope.dispatchEvent('peer_full_update', chatId.toPeerId(true));
        });
        // * genius
        this.rootScope.addEventListener('user_full_update', (userId) => {
            this.rootScope.dispatchEvent('peer_full_update', userId.toPeerId(false));
        });
        this.rootScope.addEventListener('invalidate_participants', (chatId) => {
            this.invalidateChannelParticipants(chatId);
        });
        this.rootScope.addEventListener('peer_pinned_messages', ({ peerId }) => {
            this.refreshFullPeerIfNeeded(peerId);
        });
        this.typingsInPeer = {};
        this.peerSettings = {};
        return this.appStateManager.getState().then((state) => {
            this.botCommandsByPeer = state.botCommands;
        });
    }
    saveFullPeer(peerId, fullPeer) {
        var _a;
        this.applyCachedBotCommands(peerId, fullPeer);
        const isUser = peerId.isUser();
        if (isUser) {
            const userFull = fullPeer;
            if (userFull.profile_photo) {
                userFull.profile_photo = this.appPhotosManager.savePhoto(userFull.profile_photo, { type: 'profilePhoto', peerId });
            }
            // Cache the public (fallback) and personal photos too, so they can be
            // resolved by id via getPhoto (the displayed avatar may be one of these,
            // and the avatar viewer / carousel look photos up by id). They're
            // standalone Photos (not in the peer's listed photos), so they must be
            // downloaded via inputPhotoFileLocation — saving here keeps their
            // file_reference + context available for that.
            if (userFull.fallback_photo) {
                userFull.fallback_photo = this.appPhotosManager.savePhoto(userFull.fallback_photo, { type: 'profilePhoto', peerId });
            }
            if (userFull.personal_photo) {
                userFull.personal_photo = this.appPhotosManager.savePhoto(userFull.personal_photo, { type: 'profilePhoto', peerId });
            }
            userFull.wallpaper = this.appThemesManager.saveWallPaper(userFull.wallpaper);
            const referenceContext = { type: 'userFull', userId: peerId.toUserId() };
            const botInfo = userFull.bot_info;
            if (botInfo) {
                botInfo.description_document = this.appDocsManager.saveDoc(botInfo.description_document, referenceContext);
                botInfo.description_photo = this.appPhotosManager.savePhoto(botInfo.description_photo, referenceContext);
            }
            userFull.business_intro = this.appBusinessManager.saveBusinessIntro(peerId.toUserId(), userFull.business_intro);
            if (userFull.personal_channel_message) {
                userFull.personal_channel_message = this.appMessagesIdsManager.generateMessageId(userFull.personal_channel_message, userFull.personal_channel_id);
            }
            if (userFull.saved_music) {
                userFull.saved_music = this.appDocsManager.saveDoc(userFull.saved_music, referenceContext);
            }
        }
        else {
            const fullChat = fullPeer;
            if (fullChat._ === 'communityFull') {
                this.appCommunitiesManager.prepareFullCommunity(fullChat);
            }
            if ((_a = fullChat.chat_photo) === null || _a === void 0 ? void 0 : _a.id) {
                fullChat.chat_photo = this.appPhotosManager.savePhoto(fullChat.chat_photo, { type: 'profilePhoto', peerId });
            }
            if (fullChat._ === 'channelFull') {
                fullChat.wallpaper = this.appThemesManager.saveWallPaper(fullChat.wallpaper);
            }
            if ('call' in fullChat && fullChat.call) {
                this.appGroupCallsManager.saveGroupCall(fullChat.call, peerId);
            }
        }
        if ('pinned_msg_id' in fullPeer && fullPeer.pinned_msg_id) {
            fullPeer.pinned_msg_id = this.appMessagesIdsManager.generateMessageId(fullPeer.pinned_msg_id, isUser ? undefined : peerId.toChatId());
        }
        if ('notify_settings' in fullPeer) {
            this.appNotificationsManager.savePeerSettings({
                peerId,
                settings: fullPeer.notify_settings
            });
        }
        this.fullExpiration[peerId] = Date.now() + PEER_FULL_TTL;
        if (isUser) {
            const userId = peerId.toUserId();
            this.usersFull[userId] = fullPeer;
            this.rootScope.dispatchEvent('user_full_update', userId);
        }
        else {
            const chatId = peerId.toChatId();
            let fullChat = fullPeer;
            const oldFullChat = this.chatsFull[chatId];
            if (fullChat._ === 'communityFull' && (oldFullChat === null || oldFullChat === void 0 ? void 0 : oldFullChat._) === 'communityFull') {
                safeReplaceObject(oldFullChat, fullChat);
                fullChat = oldFullChat;
                fullPeer = fullChat;
            }
            else {
                this.chatsFull[chatId] = fullChat;
            }
            if (fullChat._ === 'communityFull') {
                this.appCommunitiesManager.handleFullCommunityUpdate(fullChat);
                this.mirrorCommunityFull(chatId);
            }
            this.rootScope.dispatchEvent('chat_full_update', chatId);
        }
        return fullPeer;
    }
    saveFullPeerResult(peerId, result) {
        this.appPeersManager.saveApiPeers(result);
        const fullPeer = result.full_user || result.full_chat;
        return this.saveFullPeer(peerId, fullPeer);
    }
    getProfile(id, override) {
        const peerId = id.toPeerId(false);
        if (this.usersFull[id] && !override && Date.now() < this.fullExpiration[peerId]) {
            return this.usersFull[id];
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'users.getFullUser',
            params: {
                id: this.appUsersManager.getUserInput(id)
            },
            processResult: (usersUserFull) => {
                return this.saveFullPeerResult(peerId, usersUserFull);
            }
        });
    }
    hasBussinesIntro(id, override) {
        return __awaiter(this, void 0, void 0, function* () {
            const profile = yield this.getProfile(id, override);
            const intro = profile === null || profile === void 0 ? void 0 : profile.business_intro;
            return intro && (intro.title || intro.description || intro.sticker);
        });
    }
    getSavedMusic(userId_1) {
        return __awaiter(this, arguments, void 0, function* (userId, offset = 0, limit = 50) {
            const result = yield this.apiManager.invokeApi('users.getSavedMusic', {
                id: this.appUsersManager.getUserInput(userId),
                offset,
                limit,
                hash: 0
            });
            if (result._ === 'users.savedMusicNotModified') {
                return { count: result.count, documents: [] };
            }
            const referenceContext = { type: 'savedMusic', userId };
            const documents = result.documents
                .map((doc) => this.appDocsManager.saveDoc(doc, referenceContext))
                .filter(Boolean);
            return { count: result.count, documents };
        });
    }
    getProfileByPeerId(peerId, override) {
        if (this.appPeersManager.isAnyChat(peerId))
            return this.getChatFull(peerId.toChatId(), override);
        else
            return this.getProfile(peerId.toUserId(), override);
    }
    setMainProfileTab(peerId, tab) {
        if (peerId.isUser() && peerId !== this.rootScope.myId) {
            return Promise.resolve(false);
        }
        const promise = peerId.isUser() ?
            this.apiManager.invokeApi('account.setMainProfileTab', { tab }) :
            this.apiManager.invokeApi('channels.setMainProfileTab', {
                channel: this.appChatsManager.getChannelInput(peerId.toChatId()),
                tab
            });
        return promise.then((result) => {
            if (result) {
                this.modifyCachedFullPeer(peerId, (fullPeer) => {
                    fullPeer.main_tab = tab;
                });
            }
            return result;
        });
    }
    getCachedFullChat(chatId) {
        return this.chatsFull[chatId];
    }
    getCachedFullChats() {
        return this.chatsFull;
    }
    mirrorCommunityFull(communityId) {
        const fullChat = this.chatsFull[communityId];
        MTProtoMessagePort.getInstance().invokeVoid('mirror', {
            name: 'communityFull',
            key: '' + communityId,
            value: (fullChat === null || fullChat === void 0 ? void 0 : fullChat._) === 'communityFull' ? structuredClone(fullChat) : undefined,
            accountNumber: this.getAccountNumber()
        });
    }
    getCommunityFullMirror() {
        const communitiesFull = {};
        for (const chatId in this.chatsFull) {
            const fullChat = this.chatsFull[chatId];
            if (fullChat._ === 'communityFull') {
                communitiesFull[chatId.toChatId()] = fullChat;
            }
        }
        return structuredClone(communitiesFull);
    }
    expireCachedFullChat(chatId) {
        this.fullExpiration[chatId.toPeerId(true)] = 0;
    }
    deleteCachedFullChat(chatId, dispatchUpdate = false) {
        chatId = chatId.toChatId();
        const fullChat = this.chatsFull[chatId];
        if (!fullChat) {
            return;
        }
        delete this.chatsFull[chatId];
        delete this.fullExpiration[chatId.toPeerId(true)];
        if (fullChat._ === 'communityFull') {
            this.mirrorCommunityFull(chatId);
        }
        if (dispatchUpdate) {
            this.rootScope.dispatchEvent('chat_full_update', chatId);
        }
    }
    clearCachedCommunityFulls() {
        for (const chatId in this.chatsFull) {
            if (this.chatsFull[chatId]._ === 'communityFull') {
                this.deleteCachedFullChat(chatId.toChatId());
            }
        }
    }
    getCachedFullUser(userId) {
        return this.usersFull[userId];
    }
    getCachedProfileByPeerId(peerId) {
        return peerId.isUser() ? this.getCachedFullUser(peerId.toUserId()) : this.getCachedFullChat(peerId.toChatId());
    }
    clearBotCommands() {
        this.botCommandsByPeer = {};
        this.appStateManager.pushToState('botCommands', this.botCommandsByPeer);
    }
    getCachedBotCommands(peerId) {
        return this.botCommandsByPeer[peerId];
    }
    modifyCachedFullChat(chatId, modify) {
        this.modifyCachedFullPeer(chatId.toPeerId(true), modify);
    }
    modifyCachedFullUser(userId, modify) {
        this.modifyCachedFullPeer(userId.toPeerId(false), modify);
    }
    modifyCachedFullPeer(peerId, modify) {
        const fullPeer = this.getCachedProfileByPeerId(peerId);
        if (fullPeer) {
            if (modify(fullPeer) === false) {
                return;
            }
            if (peerId.isUser()) {
                this.rootScope.dispatchEvent('user_full_update', peerId.toUserId());
            }
            else {
                const chatId = peerId.toChatId();
                if (fullPeer._ === 'communityFull') {
                    this.mirrorCommunityFull(chatId);
                }
                this.rootScope.dispatchEvent('chat_full_update', chatId);
            }
        }
    }
    applyBotCommands(peerId, fullPeer, botId, commands) {
        var _a;
        const apply = (botInfo, fallbackBotId) => {
            var _a;
            if (!botInfo) {
                return false;
            }
            const infoBotId = (_a = botInfo.user_id) !== null && _a !== void 0 ? _a : fallbackBotId;
            if (infoBotId === undefined || String(infoBotId) !== String(botId)) {
                return false;
            }
            botInfo.commands = commands;
            return true;
        };
        if (fullPeer._ === 'userFull') {
            return apply(fullPeer.bot_info, peerId.toUserId());
        }
        return 'bot_info' in fullPeer && !!((_a = fullPeer.bot_info) === null || _a === void 0 ? void 0 : _a.some((botInfo) => apply(botInfo)));
    }
    applyCachedBotCommands(peerId, fullPeer) {
        const commandsByBot = this.botCommandsByPeer[peerId];
        if (!commandsByBot) {
            return false;
        }
        let updated = false;
        for (const botId in commandsByBot) {
            updated = this.applyBotCommands(peerId, fullPeer, botId, commandsByBot[botId]) || updated;
        }
        return updated;
    }
    isUserBlocked(userId) {
        return callbackify(this.getProfile(userId), (userFull) => {
            return !!userFull.pFlags.blocked;
        });
    }
    isCachedUserBlocked(userId) {
        const result = this.isUserBlocked(userId);
        return result instanceof Promise ? undefined : result;
    }
    getFullPhoto(peerId) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const profile = yield this.getProfileByPeerId(peerId);
            switch (profile._) {
                case 'userFull': {
                    // The shown avatar may be the public (fallback) or personal photo when
                    // the main profile_photo isn't visible (e.g. a contact whose only visible
                    // photo is their public one — profile_photo is then empty). Return the
                    // photo that matches the currently-displayed avatar so the viewer opens
                    // it, instead of always returning the (possibly empty) profile_photo.
                    const candidates = [
                        profile.profile_photo,
                        profile.fallback_photo,
                        profile.personal_photo
                    ].filter((photo) => (photo === null || photo === void 0 ? void 0 : photo._) === 'photo');
                    const shownId = (_a = this.appPeersManager.getPeerPhoto(peerId)) === null || _a === void 0 ? void 0 : _a.photo_id;
                    return (shownId && candidates.find((photo) => photo.id === shownId)) || candidates[0];
                }
                case 'channelFull':
                case 'chatFull':
                case 'communityFull':
                    return profile.chat_photo;
            }
        });
    }
    getChatFull(id, override) {
        if (this.appChatsManager.isCommunity(id)) {
            const peerId = id.toPeerId(true);
            const fullCommunity = this.chatsFull[id];
            if ((fullCommunity === null || fullCommunity === void 0 ? void 0 : fullCommunity._) === 'communityFull' &&
                !override &&
                Date.now() < this.fullExpiration[peerId]) {
                return fullCommunity;
            }
            const requestState = this.appCommunitiesManager.captureFullCommunityRequest(id);
            return this.apiManager.invokeApiSingleProcess({
                method: 'channels.getFullChannel',
                params: {
                    channel: this.appChatsManager.getChannelInput(id)
                },
                options: { overwrite: override },
                processResult: (result) => {
                    if (result.full_chat._ !== 'communityFull') {
                        throw makeError('CHANNEL_INVALID');
                    }
                    if (!this.appCommunitiesManager.isFullCommunityRequestCurrent(requestState)) {
                        return result.full_chat;
                    }
                    return this.saveFullPeerResult(peerId, result);
                }
            });
        }
        if (this.appChatsManager.isChannel(id)) {
            return this.getChannelFull(id, override);
        }
        const peerId = id.toPeerId(true);
        const fullChat = this.chatsFull[id];
        if (fullChat && !override && Date.now() < this.fullExpiration[peerId]) {
            const chat = this.appChatsManager.getChat(id);
            if (chat.pFlags.left ||
                chat.pFlags.deactivated ||
                chat.version === fullChat.participants.version) {
                return fullChat;
            }
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'messages.getFullChat',
            params: {
                chat_id: id
            },
            processResult: (result) => {
                return this.saveFullPeerResult(peerId, result);
            }
        });
    }
    getChatInviteLink(id, force) {
        return __awaiter(this, void 0, void 0, function* () {
            const chatFull = yield this.getChatFull(id);
            if (chatFull._ === 'communityFull') {
                throw makeError('CHANNEL_INVALID');
            }
            if (!force &&
                chatFull.exported_invite &&
                chatFull.exported_invite._ == 'chatInviteExported') {
                return chatFull.exported_invite.link;
            }
            return this.apiManager.invokeApi('messages.exportChatInvite', {
                peer: this.appPeersManager.getInputPeerById(id.toPeerId(true))
            }).then((exportedInvite) => {
                const cachedFullChat = this.chatsFull[id];
                if (cachedFullChat && cachedFullChat._ !== 'communityFull') {
                    cachedFullChat.exported_invite = exportedInvite;
                }
                return exportedInvite.link;
            });
        });
    }
    filterParticipantsByQuery(participants, q) {
        return filterParticipantsByQuery(participants, q, {
            appPeersManager: this.appPeersManager,
            appUsersManager: this.appUsersManager
        });
    }
    getParticipants(options) {
        options = Object.assign(Object.assign({}, defaultGetChannelParticipantsOptions), options);
        const { id, filter } = options;
        if (this.appChatsManager.isChannel(id) || this.appChatsManager.isCommunity(id)) {
            return this.getChannelParticipants(options);
        }
        return callbackify(this.getChatFull(id), (chatFull) => {
            const chatParticipants = chatFull.participants;
            if (chatParticipants._ !== 'chatParticipants') {
                throw makeError('CHAT_PRIVATE');
            }
            let { participants } = chatParticipants;
            if (filter._ === 'channelParticipantsAdmins') {
                participants = participants.filter((participant) => {
                    return isParticipantAdmin(participant);
                });
            }
            const query = filter.q;
            if (query === null || query === void 0 ? void 0 : query.trim()) {
                participants = this.filterParticipantsByQuery(participants, query);
            }
            return Object.assign(Object.assign({}, chatParticipants), { participants });
        });
    }
    getParticipant(id, peerId) {
        if (this.appChatsManager.isChannel(id) || this.appChatsManager.isCommunity(id)) {
            return this.getChannelParticipant(id, peerId);
        }
        return Promise.resolve(this.getParticipants({ id })).then((chatParticipants) => {
            assumeType(chatParticipants);
            const found = chatParticipants.participants.find((chatParticipant) => {
                if (getParticipantPeerId(chatParticipant) === peerId) {
                    return chatParticipant;
                }
            });
            if (!found) {
                throw makeError('USER_NOT_PARTICIPANT');
            }
            return found;
        });
    }
    getChannelParticipants(options) {
        options = Object.assign(Object.assign({}, defaultGetChannelParticipantsOptions), options);
        const { id, filter, offset, limit } = options;
        if (!this.appChatsManager.hasRights(id, 'view_participants')) {
            throw makeError('CHAT_ADMIN_REQUIRED');
        }
        if (this.appPeersManager.isMonoforum(id === null || id === void 0 ? void 0 : id.toPeerId(true))) {
            return {
                _: 'channels.channelParticipants',
                chats: [],
                count: 0,
                participants: [],
                users: []
            };
        }
        const MANUALLY_FILTER = new Set([
            'channelParticipantsAdmins'
        ]);
        const result = this.apiManager.invokeApiCacheable('channels.getParticipants', {
            channel: this.appChatsManager.getChannelInput(id),
            filter,
            offset,
            limit,
            hash: '0'
        }, { cacheSeconds: 60, syncIfHasResult: true });
        let sendAsPeersResult;
        if (options.forMessagesSearch) {
            try {
                sendAsPeersResult = this.appChatsManager.getSendAs(id);
                if (sendAsPeersResult instanceof Promise) {
                    sendAsPeersResult = sendAsPeersResult.catch(() => undefined);
                }
            }
            catch (err) {
            }
        }
        return callbackifyAll([result, sendAsPeersResult], ([result, sendAsPeers]) => {
            this.appPeersManager.saveApiPeers(result);
            const q = filter.q;
            if (sendAsPeers) { // * insert group and self if have send as peers
                const sendAsParticipants = sendAsPeers.map((sendAsPeer) => {
                    return {
                        _: 'channelParticipant',
                        date: 0,
                        user_id: 0,
                        peer: sendAsPeer.peer
                    };
                });
                const peerId = id.toPeerId(true);
                const channelParticipant = {
                    _: 'channelParticipant',
                    date: 0,
                    user_id: 0,
                    peer: this.appPeersManager.getOutputPeer(peerId)
                };
                const myPeerId = this.appPeersManager.peerId;
                const myParticipant = {
                    _: 'channelParticipant',
                    date: 0,
                    user_id: myPeerId.toUserId()
                };
                sendAsParticipants.unshift(channelParticipant, myParticipant);
                const participants = result.participants.slice();
                const sendAsFiltered = this.filterParticipantsByQuery(sendAsParticipants, q);
                if ((sendAsFiltered.includes(channelParticipant) || !(q === null || q === void 0 ? void 0 : q.trim())) &&
                    !participants.some((p) => getParticipantPeerId(p) === peerId)) {
                    indexOfAndSplice(sendAsFiltered, channelParticipant);
                    participants.unshift(channelParticipant);
                }
                for (const participant of sendAsFiltered) {
                    const peerId = getParticipantPeerId(participant);
                    if (!participants.some((p) => getParticipantPeerId(p) === peerId) ||
                        !participants.some((p) => getParticipantPeerId(p) === myPeerId)) {
                        participants.unshift(myParticipant);
                        break;
                    }
                }
                return Object.assign(Object.assign({}, result), { participants });
            }
            if (MANUALLY_FILTER.has(filter._) && (q === null || q === void 0 ? void 0 : q.trim())) {
                return Object.assign(Object.assign({}, result), { participants: this.filterParticipantsByQuery(result.participants, q) });
            }
            return result;
        });
    }
    getChannelParticipant(id, peerId) {
        return this.apiManager.invokeApiSingle('channels.getParticipant', {
            channel: this.appChatsManager.getChannelInput(id),
            participant: this.appPeersManager.getInputPeerById(peerId)
        }).then((channelParticipant) => {
            this.appUsersManager.saveApiUsers(channelParticipant.users);
            return channelParticipant.participant;
        });
    }
    getChannelFull(id, override) {
        const peerId = id.toPeerId(true);
        if (this.chatsFull[id] !== undefined && !override && Date.now() < this.fullExpiration[peerId]) {
            return this.chatsFull[id];
        }
        const chat = this.appChatsManager.getChat(id);
        if (chat._ === 'channelForbidden') {
            throw makeError('CHANNEL_PRIVATE');
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'channels.getFullChannel',
            params: {
                channel: this.appChatsManager.getChannelInput(id)
            },
            processResult: (result) => {
                return this.saveFullPeerResult(peerId, result);
            },
            processError: (error) => {
                switch (error.type) {
                    case 'CHANNEL_PRIVATE':
                        const chat = this.appChatsManager.getChat(id);
                        if (chat._ !== 'channelForbidden') {
                            this.appChatsManager.saveApiChats([{
                                    _: 'channelForbidden',
                                    id,
                                    access_hash: chat.access_hash,
                                    title: chat.title,
                                    pFlags: chat.pFlags
                                }]);
                        }
                        this.apiUpdatesManager.processLocalUpdate({
                            _: 'updateChannel',
                            channel_id: id
                        });
                        break;
                }
                throw error;
            }
        });
    }
    getMentions(chatId, query, threadId, global, includeGuestBots) {
        const processUserIds = (topPeers) => {
            const startsWithAt = query.charAt(0) === '@';
            if (startsWithAt)
                query = query.slice(1);
            const hasQuery = !!query.trim();
            if (!hasQuery) {
                return Array.from(new Set(topPeers.map((peer) => peer.id)));
            }
            const index = new SearchIndex({
                ignoreCase: true
            });
            const ratingMap = new Map();
            topPeers.forEach((peer) => {
                index.indexObject(peer.id, this.appUsersManager.getUserSearchText(peer.id));
                ratingMap.set(peer.id, peer.rating);
            });
            const peerIds = Array.from(index.search(query));
            peerIds.sort((a, b) => ratingMap.get(b) - ratingMap.get(a));
            return peerIds;
        };
        let promise;
        if (this.appChatsManager.isChannel(chatId)) {
            promise = Promise.resolve(this.getChannelParticipants({
                id: chatId,
                filter: {
                    _: 'channelParticipantsMentions',
                    q: query,
                    top_msg_id: getServerMessageId(threadId)
                },
                limit: 50,
                offset: 0
            })).then((cP) => {
                return cP.participants.map((p) => getParticipantPeerId(p));
            });
        }
        else if (chatId) {
            promise = Promise.resolve(this.getChatFull(chatId)).then((chatFull) => {
                return chatFull.participants.participants.map((p) => p.user_id.toPeerId());
            });
        }
        return Promise.all([
            // [],
            global ? [] : this.appUsersManager.getTopPeers('bots_inline').catch(() => []),
            promise,
            global && this.appUsersManager.getContactsPeerIds(query, false, 'rating', 30),
            // * guest bots (bot_guestchat) are offered like inline bots when the @username is at the very
            // * start of the message, so the user can send a guest-chat message to them
            includeGuestBots ? this.appUsersManager.getTopPeers('bots_guestchat').catch(() => []) : []
        ]).then(([botsInlineTopPeers, chatMembers, searchResults, guestChatBots]) => {
            if (searchResults) {
                searchResults = searchResults.filter((peerId) => {
                    const peer = this.appPeersManager.getPeer(peerId);
                    return !!getPeerActiveUsernames(peer)[0];
                });
            }
            guestChatBots = guestChatBots.filter((topPeer) => {
                const user = this.appUsersManager.getUser(topPeer.id);
                return !!(user && user.pFlags.bot && user.pFlags.bot_guestchat);
            });
            const convertPeerIds = (peerIds) => peerIds ? peerIds.map((peerId) => ({ id: peerId, rating: 0 })) : [];
            const peers = botsInlineTopPeers.concat(guestChatBots, convertPeerIds(chatMembers), convertPeerIds(searchResults));
            return processUserIds(peers);
        });
    }
    invalidateChannelParticipants(id) {
        this.apiManager.clearCache('channels.getParticipants', (params) => params.channel.channel_id === id);
        if (!this.getCachedFullChat(id)) {
            return;
        }
        this.refreshFullPeer(id.toPeerId(true));
    }
    refreshFullPeer(peerId) {
        if (peerId.isUser()) {
            const userId = peerId.toUserId();
            delete this.usersFull[userId];
            this.rootScope.dispatchEvent('user_full_update', userId);
        }
        else {
            const chatId = peerId.toChatId();
            delete this.chatsFull[chatId];
            this.rootScope.dispatchEvent('chat_full_update', chatId);
        }
        // ! эта строчка будет создавать race condition:
        // ! запрос вернёт chat с установленным флагом call_not_empty, хотя сам апдейт уже будет применён
        return this.getProfileByPeerId(peerId, true);
    }
    refreshFullPeerIfNeeded(peerId) {
        const full = peerId.isUser() ? this.usersFull[peerId.toUserId()] : this.chatsFull[peerId.toChatId()];
        if (full) {
            this.refreshFullPeer(peerId);
        }
    }
    updateProfile(first_name, last_name, about) {
        return this.apiManager.invokeApi('account.updateProfile', {
            first_name,
            last_name,
            about
        }).then((user) => {
            this.appUsersManager.saveApiUser(user);
            this.modifyCachedFullUser(user.id, (userFull) => {
                userFull.about = about;
            });
        });
    }
    getAdminedPersonalChannels() {
        return this.appChatsManager.getAdminedPublicChannels({
            for_personal: true
        }).then((chats) => chats.map((chat) => chat.id));
    }
    updatePersonalChannel(channelId) {
        const channel = channelId ?
            this.appChatsManager.getChannelInput(channelId) :
            { _: 'inputChannelEmpty' };
        return this.apiManager.invokeApi('account.updatePersonalChannel', {
            channel
        }).then(() => {
            const myId = this.rootScope.myId;
            if (!channelId) {
                this.modifyCachedFullUser(myId.toUserId(), (userFull) => {
                    delete userFull.personal_channel_id;
                    delete userFull.personal_channel_message;
                    return true;
                });
                return;
            }
            const dialog = this.dialogsStorage.getDialogOnly(channelId.toPeerId(true));
            if (dialog) {
                this.modifyCachedFullUser(myId.toUserId(), (userFull) => {
                    userFull.personal_channel_id = channelId;
                    userFull.personal_channel_message = dialog.top_message;
                    return true;
                });
            }
            else {
                this.refreshFullPeer(myId);
            }
        });
    }
    setBotInfo(botId, name, about) {
        return this.apiManager.invokeApi('bots.setBotInfo', {
            lang_code: '',
            bot: this.appUsersManager.getUserInput(botId),
            name,
            about
        }).then(() => {
            const user = this.appUsersManager.getUser(botId);
            if (name !== undefined) {
                this.appUsersManager.saveApiUser(Object.assign(Object.assign({}, user), { first_name: name }));
            }
            this.modifyCachedFullUser(botId, (userFull) => {
                userFull.about = about;
            });
        });
    }
    getBotInfo(botId) {
        return this.apiManager.invokeApiSingle('bots.getBotInfo', {
            bot: this.appUsersManager.getUserInput(botId),
            lang_code: ''
        });
    }
    uploadProfilePhoto(opts, legacyBotId) {
        // Backwards-compatible signature: old callers pass (inputFile, botId).
        const isLegacy = !opts || opts._ === 'inputFile' || opts._ === 'inputFileBig';
        const { file, video, videoStartTs, fallback, botId } = isLegacy ?
            { file: opts, video: undefined, videoStartTs: undefined, fallback: false, botId: legacyBotId } :
            opts;
        return this.apiManager.invokeApi('photos.uploadProfilePhoto', {
            file,
            video,
            video_start_ts: videoStartTs,
            bot: botId ? this.appUsersManager.getUserInput(botId) : undefined,
            fallback: fallback || undefined
        }).then((updateResult) => {
            var _a;
            const photo = updateResult.photo;
            const hasVideo = !!video || !!((_a = photo.video_sizes) === null || _a === void 0 ? void 0 : _a.length);
            if (!updateResult.users.length) {
                const strippedThumb = photo.sizes.find((size) => size._ === 'photoStrippedSize');
                updateResult.users.push(Object.assign(Object.assign({}, (botId ? this.appUsersManager.getUser(botId) : this.appUsersManager.getSelf())), { photo: {
                        _: 'userProfilePhoto',
                        dc_id: photo.dc_id,
                        photo_id: photo.id,
                        stripped_thumb: strippedThumb === null || strippedThumb === void 0 ? void 0 : strippedThumb.bytes,
                        pFlags: hasVideo ? { has_video: true } : {}
                    } }));
            }
            this.appUsersManager.saveApiUsers(updateResult.users);
            const peerId = botId ? botId.toPeerId() : this.appPeersManager.peerId;
            this.appPhotosManager.savePhoto(updateResult.photo, {
                type: 'profilePhoto',
                peerId
            });
            const userId = peerId.toUserId();
            this.apiUpdatesManager.processLocalUpdate({
                _: 'updateUser',
                user_id: userId
            });
        });
    }
    uploadContactProfilePhoto(opts) {
        return this.apiManager.invokeApi('photos.uploadContactProfilePhoto', {
            user_id: this.appUsersManager.getUserInput(opts.userId),
            file: opts.file,
            video: opts.video,
            video_start_ts: opts.videoStartTs,
            suggest: opts.suggest || undefined,
            save: opts.save || undefined
        }).then((updateResult) => {
            const photo = updateResult.photo;
            if ((photo === null || photo === void 0 ? void 0 : photo._) === 'photo') {
                this.appPhotosManager.savePhoto(photo, {
                    type: 'profilePhoto',
                    peerId: opts.userId.toPeerId()
                });
            }
            this.appUsersManager.saveApiUsers(updateResult.users);
            // Refresh user_full so personal_photo / fallback_photo come through.
            delete this.usersFull[opts.userId];
            this.apiUpdatesManager.processLocalUpdate({
                _: 'updateUser',
                user_id: opts.userId
            });
            return updateResult;
        });
    }
    updateProfilePhoto(photoId, fallback) {
        const photo = this.appPhotosManager.getPhoto(photoId);
        return this.apiManager.invokeApi('photos.updateProfilePhoto', {
            id: getPhotoInput(photo),
            fallback: fallback || undefined
        }).then(() => {
            this.apiManager.clearCache('photos.getUserPhotos', () => true);
            const userId = this.rootScope.myId.toUserId();
            delete this.usersFull[userId];
            return this.appUsersManager.getApiUsers([userId]);
        });
    }
    clearFallbackProfilePhoto() {
        return this.apiManager.invokeApi('photos.updateProfilePhoto', {
            id: { _: 'inputPhotoEmpty' },
            fallback: true
        }).then(() => {
            const userId = this.rootScope.myId.toUserId();
            delete this.usersFull[userId];
            return this.appUsersManager.getApiUsers([userId]);
        });
    }
    deletePhotos(photoIds) {
        return this.apiManager.invokeApiSingle('photos.deletePhotos', {
            id: photoIds.map((photoId) => {
                const photo = this.appPhotosManager.getPhoto(photoId);
                return getPhotoInput(photo);
            })
        }).then((deletedList) => {
            this.apiManager.clearCache('photos.getUserPhotos', () => true);
            return this.appUsersManager.getApiUsers([this.rootScope.myId.toUserId()]).then(() => deletedList);
        });
    }
    verifyParticipantForOnlineCount(participant) {
        const user = this.appUsersManager.getUser(participant.user_id);
        return !!(user && user.status && user.status._ === 'userStatusOnline');
    }
    reduceParticipantsForOnlineCount(participants) {
        return participants.reduce((acc, participant) => {
            return acc + +this.verifyParticipantForOnlineCount(participant);
        }, 0);
    }
    getOnlines(id) {
        const minOnline = 1;
        if (this.appChatsManager.isBroadcast(id)) {
            return minOnline;
        }
        return callbackify(this.getChatFull(id), (chatFull) => {
            if (getParticipantsCount(chatFull) < 2) {
                return minOnline;
            }
            if (this.appChatsManager.isMegagroup(id)) {
                if (chatFull.participants_count <= 100) {
                    const channelParticipantsResult = this.getChannelParticipants({
                        id,
                        filter: { _: 'channelParticipantsRecent' },
                        limit: 100
                    });
                    return callbackify(channelParticipantsResult, (channelParticipants) => {
                        return this.reduceParticipantsForOnlineCount(channelParticipants.participants);
                    });
                }
                const chatOnlinesResult = this.apiManager.invokeApiCacheable('messages.getOnlines', {
                    peer: this.appChatsManager.getChannelInputPeer(id)
                }, { cacheSeconds: 60, syncIfHasResult: true });
                return callbackify(chatOnlinesResult, (chatOnlines) => {
                    var _a;
                    const onlines = (_a = chatOnlines.onlines) !== null && _a !== void 0 ? _a : minOnline;
                    return onlines;
                });
            }
            const _participants = chatFull.participants;
            if (_participants === null || _participants === void 0 ? void 0 : _participants.participants) {
                return this.reduceParticipantsForOnlineCount(_participants.participants);
            }
            else {
                return minOnline;
            }
        });
    }
    getTypingsKey(peerId, threadId) {
        return peerId + (threadId ? `_${threadId}` : '');
    }
    getPeerTypings(peerId, threadId) {
        return this.typingsInPeer[this.getTypingsKey(peerId, threadId)];
    }
    canGiftPremium(userId) {
        var _a, _b;
        const user = this.appUsersManager.getUser(userId);
        if (((_a = user === null || user === void 0 ? void 0 : user.pFlags) === null || _a === void 0 ? void 0 : _a.premium) || ((_b = user === null || user === void 0 ? void 0 : user.pFlags) === null || _b === void 0 ? void 0 : _b.bot_forum_view)) {
            return false;
        }
        return callbackify(this.appPaymentsManager.getPremiumGiftCodeOptions(), (premiumGiftCodeOptions) => {
            var _a;
            const user = this.appUsersManager.getUser(userId);
            return premiumGiftCodeOptions.some((p) => p.users === 1) && !((_a = user === null || user === void 0 ? void 0 : user.pFlags) === null || _a === void 0 ? void 0 : _a.premium);
        });
    }
    canViewStatistics(peerId) {
        if (peerId.isUser())
            return false;
        const chatId = peerId.toChatId();
        const chatFull = this.getCachedFullChat(chatId);
        if (!chatFull)
            return false;
        return !!(chatFull.stats_dc &&
            chatFull.pFlags.can_view_stats
        /*  && this.appChatsManager.hasRights(chatId, 'view_statistics') */
        );
    }
    refreshPeerSettings(peerId) {
        delete this.peerSettings[peerId];
        return callbackify(this.getPeerSettings(peerId, true), (peerSettings) => {
            this.apiUpdatesManager.processLocalUpdate({
                _: 'updatePeerSettings',
                peer: this.appPeersManager.getOutputPeer(peerId),
                settings: peerSettings
            });
        });
    }
    refreshPeerSettingsIfNeeded(peerId) {
        if (this.peerSettings[peerId]) {
            return this.refreshPeerSettings(peerId);
        }
    }
    modifyCachedPeerSettings(peerId, modify) {
        const settings = this.peerSettings[peerId];
        if (!settings)
            return false;
        modify(settings);
        this.apiUpdatesManager.processLocalUpdate({
            _: 'updatePeerSettings',
            peer: this.appPeersManager.getOutputPeer(peerId),
            settings
        });
        return true;
    }
    getPeerSettings(peerId, overwrite) {
        var _a;
        var _b;
        if (this.appPeersManager.isMonoforum(peerId))
            return (_a = (_b = this.peerSettings)[peerId]) !== null && _a !== void 0 ? _a : (_b[peerId] = {
                _: 'peerSettings',
                pFlags: {}
            });
        if (this.peerSettings[peerId])
            return this.peerSettings[peerId];
        return this.apiManager.invokeApiSingleProcess({
            method: 'messages.getPeerSettings',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId)
            },
            options: overwrite ? { overwrite: true } : undefined,
            processResult: (messagesPeerSettings) => {
                this.appChatsManager.saveApiChats(messagesPeerSettings.chats, true);
                this.appUsersManager.saveApiUsers(messagesPeerSettings.users);
                return this.peerSettings[peerId] = messagesPeerSettings.settings;
            }
        });
    }
    hidePeerSettingsBar(peerId) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'messages.hidePeerSettingsBar',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId)
            },
            processResult: () => {
                this.refreshPeerSettingsIfNeeded(peerId);
            }
        });
    }
    setMyBirthday(date) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'account.updateBirthday',
            params: {
                birthday: date !== null && date !== void 0 ? date : undefined
            },
            processResult: (result) => {
                this.modifyCachedFullUser(this.rootScope.myId, (userFull) => {
                    userFull.birthday = date !== null && date !== void 0 ? date : undefined;
                    return true;
                });
            }
        });
    }
    suggestUserBirthday(userId, date) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'users.suggestBirthday',
            params: {
                id: this.appUsersManager.getUserInput(userId),
                birthday: date
            },
            processResult: (updates) => {
                if (!updates)
                    return;
                this.apiUpdatesManager.processUpdateMessage(updates);
            }
        });
    }
    updateUserNote(userId, note) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'contacts.updateContactNote',
            params: {
                id: this.appUsersManager.getUserInput(userId),
                note: note
            },
            processResult: (result) => {
                if (!result)
                    return;
                this.modifyCachedFullUser(userId, (userFull) => {
                    userFull.note = note.text === '' ? undefined : note;
                    return true;
                });
            }
        });
    }
    toggleNoForwards(peerId, enabled, requestMsgId) {
        return this.apiManager.invokeApi('messages.toggleNoForwards', {
            peer: this.appPeersManager.getInputPeerById(peerId),
            enabled,
            request_msg_id: requestMsgId ? getServerMessageId(requestMsgId) : undefined
        }).then((updates) => {
            if (peerId.isAnyChat()) {
                this.appChatsManager.onChatUpdated(peerId.toChatId(), updates);
            }
            else {
                this.apiUpdatesManager.processUpdateMessage(updates);
            }
        });
    }
}
