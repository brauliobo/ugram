/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import tsNow from '@helpers/tsNow';
import applyMixins from '@helpers/applyMixins';
import {AppManager} from '@appManagers/manager';
import ctx from '@environment/ctx';
import makeError from '@helpers/makeError';
import callbackify from '@helpers/callbackify';
import {PEER_FULL_TTL} from '@appManagers/constants';
import cacheThenRevalidate from '@appManagers/utils/cacheThenRevalidate';
import safeReplaceObject from '@helpers/object/safeReplaceObject';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import {ProfileParticipantsMixin} from '@appManagers/profile/participants';
import {ProfileActionsAndSettingsMixin} from '@appManagers/profile/actionsAndSettings';
import {persistFullPeer, readFullPeer} from '@/ugram/storage/localCacheHydrator';
import {isOfflineError} from '@lib/mtproto/offlineError';

function synthesizeMinimalFullPeer(manager, peerId) {
  const peer = manager.appPeersManager?.getPeer?.(peerId);
  const notify_settings = {_: 'peerNotifySettings', pFlags: {}};
  if(peerId.isUser()) {
    return {
      _: 'userFull',
      id: peerId.toUserId(),
      pFlags: {},
      settings: {_: 'peerSettings', pFlags: {}},
      notify_settings,
      common_chats_count: 0,
      about: ''
    };
  }
  const chatId = peerId.toChatId();
  if(peer?._ === 'channel' || manager.appChatsManager?.isChannel?.(chatId)) {
    return {
      _: 'channelFull',
      id: chatId,
      pFlags: {},
      about: '',
      participants_count: peer?.participants_count || 0,
      notify_settings,
      read_inbox_max_id: 0,
      read_outbox_max_id: 0,
      unread_count: 0,
      chat_photo: {_: 'photoEmpty', id: 0}
    };
  }
  return {
    _: 'chatFull',
    id: chatId,
    pFlags: {},
    about: '',
    participants: {_: 'chatParticipantsForbidden', chat_id: chatId},
    notify_settings
  };
}

async function resolveOfflineFullPeer(manager, peerId) {
  const accountNumber = typeof manager.getAccountNumber === 'function' ? manager.getAccountNumber() : 1;
  const cached = await readFullPeer(peerId, {accountNumber});
  if(cached) {
    manager.fullExpiration[peerId] = 0;
    if(peerId.isUser()) {
      manager.usersFull[peerId.toUserId()] = cached;
    } else {
      manager.chatsFull[peerId.toChatId()] = cached;
    }
    manager.mirrorFullPeer(peerId, cached);
    return cached;
  }
  return synthesizeMinimalFullPeer(manager, peerId);
}

function getCachedOrRevalidateFullPeer(manager, peerId, cached, override, fetchFull) {
  const isOffline = !!manager.apiManager?.isOffline?.();
  if(cached !== undefined) {
    if(isOffline) {
      return cached;
    }
    if(!override) {
      return cacheThenRevalidate({
        apply: () => {},
        cached,
        fetch: () => Promise.resolve(fetchFull()).catch((err) => {
          if(isOfflineError(err)) {
            return cached;
          }
          throw err;
        }),
        fresh: Date.now() >= manager.fullExpiration[peerId]
      });
    }
  }
  if(isOffline) {
    return resolveOfflineFullPeer(manager, peerId);
  }
  return Promise.resolve(fetchFull()).catch((err) => {
    if(isOfflineError(err)) {
      return cached !== undefined ? cached : resolveOfflineFullPeer(manager, peerId);
    }
    throw err;
  });
}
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
                        }).catch(() => {});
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
                    this.mirrorFullPeer(peerId, userFull);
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
    updateBlockListEntry(peerId, blocked, stories) {
        const full = this.usersFull[peerId];
        if(stories && !full) return;
        this.apiUpdatesManager.processLocalUpdate({
            _: 'updatePeerBlocked',
            peer_id: this.appPeersManager.getOutputPeer(peerId),
            pFlags: {
                blocked: stories ? full.pFlags.blocked : blocked,
                blocked_my_stories_from: stories ? blocked : full?.pFlags.blocked_my_stories_from
            }
        });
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
                Promise.resolve(this.refreshFullPeer(chatId.toPeerId(true))).catch(() => {});
            }
        });
        this.rootScope.addEventListener('channel_update', (chatId) => {
            Promise.resolve(this.refreshFullPeer(chatId.toPeerId(true))).catch(() => {});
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
    setFullChatTheme(peerId, full, theme) {
        full.theme = theme;
        this.appThemesManager.saveChatTheme(theme);
        const emoji = theme?.emoticon;
        full.appearanceTheme = emoji && this.appThemesManager.chatThemes?.get(emoji);
        if(!emoji || this.appThemesManager.chatThemes) return;
        void this.appThemesManager.getChatThemes().then(() => {
            if(full.theme !== theme || this.getCachedProfileByPeerId(peerId) !== full) return;
            this.updateChatAppearance(peerId, {appearanceTheme: this.appThemesManager.chatThemes.get(emoji)});
        }).catch((error) => this.log.error('getChatThemes', error));
    }
    updateChatAppearance(peerId, changes) {
        this.modifyCachedFullPeer(peerId, (full) => {
            if('theme' in changes) this.setFullChatTheme(peerId, full, changes.theme);
            if('wallpaper' in changes) full.wallpaper = this.appThemesManager.saveWallPaper(changes.wallpaper);
            if('appearanceTheme' in changes) full.appearanceTheme = changes.appearanceTheme;
            void persistFullPeer(peerId, full, {accountNumber: this.getAccountNumber()});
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
            this.setFullChatTheme(peerId, userFull, userFull.theme);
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
            this.mirrorFullPeer(peerId, fullPeer);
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
            this.mirrorFullPeer(peerId, fullChat);
            this.rootScope.dispatchEvent('chat_full_update', chatId);
        }
        const accountNumber = typeof this.getAccountNumber === 'function' ? this.getAccountNumber() : undefined;
        if(accountNumber) {
            void persistFullPeer(peerId, fullPeer, {accountNumber});
        }
        return fullPeer;
    }
    saveFullPeerResult(peerId, result) {
        this.appPeersManager.saveApiPeers(result);
        const fullPeer = result.full_user || result.full_chat;
        return this.saveFullPeer(peerId, fullPeer);
    }
    fetchFullUser(id, peerId) {
        const user = this.appUsersManager.getUser(id);
        if (!user || user._ === 'userEmpty' || (user.pFlags?.deleted && !user.access_hash)) {
            return Promise.reject(makeError('USER_ID_INVALID'));
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'users.getFullUser',
            params: {
                id: this.appUsersManager.getUserInput(id)
            },
            options: {failIfOffline: true},
            processResult: (usersUserFull) => {
                return this.saveFullPeerResult(peerId, usersUserFull);
            }
        });
    }
    getProfile(id, override) {
        const peerId = id.toPeerId(false);
        return getCachedOrRevalidateFullPeer(this, peerId, this.usersFull[id], override, () => this.fetchFullUser(id, peerId));
    }
    getFullPeer({peerId, fresh}) {
        return this.getProfileByPeerId(peerId, fresh);
    }
    async setEmojiStatus({emojiStatus, peerId}) {
        if (peerId && peerId !== this.rootScope.myId && peerId.isAnyChat()) {
            await this.appChatsManager.updateEmojiStatus(peerId.toChatId(), emojiStatus);
        } else {
            await this.appUsersManager.updateEmojiStatus(emojiStatus);
        }
    }
    async getSavedMusic(userId, offset = 0, limit = 50) {
        const result = await this.apiManager.invokeApi('users.getSavedMusic', {
            id: this.appUsersManager.getUserInput(userId),
            offset,
            limit,
            hash: 0
        });
        if (result._ === 'users.savedMusicNotModified') {
            return { count: result.count, documents: [] };
        }
        return this.saveMusicDocuments(userId, result);
    }
    saveMusicDocuments(userId, result) {
        const documents = result.documents
            .map((doc) => this.appDocsManager.saveDoc(doc, {type: 'savedMusic', userId, docId: doc.id}))
            .filter(Boolean);
        return { count: result.count, documents };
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
    mirrorFullPeer(peerId, fullPeer) {
        MTProtoMessagePort.getInstance()?.invokeVoid('mirror', {
            name: 'fullPeers',
            key: '' + peerId,
            value: fullPeer,
            accountNumber: this.getAccountNumber()
        });
    }
    getFullPeersMirror() {
        const fullPeers = {};
        for(const userId in this.usersFull) {
            fullPeers[Number(userId).toPeerId(false)] = this.usersFull[userId];
        }
        for(const chatId in this.chatsFull) {
            fullPeers[Number(chatId).toPeerId(true)] = this.chatsFull[chatId];
        }
        return fullPeers;
    }
    mirrorAllFullPeers(port) {
        MTProtoMessagePort.getInstance().invokeVoid('mirror', {
            name: 'fullPeers',
            value: this.getFullPeersMirror(),
            accountNumber: this.getAccountNumber()
        }, port);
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
        this.mirrorFullPeer(chatId.toPeerId(true), undefined);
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
                this.mirrorFullPeer(peerId, fullPeer);
                this.rootScope.dispatchEvent('user_full_update', peerId.toUserId());
            }
            else {
                const chatId = peerId.toChatId();
                if (fullPeer._ === 'communityFull') {
                    this.mirrorCommunityFull(chatId);
                }
                this.mirrorFullPeer(peerId, fullPeer);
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
    async getFullPhoto(peerId) {
        var _a;
        const profile = await this.getProfileByPeerId(peerId);
        if (!profile) {
            return;
        }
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
    }
    fetchCommunityFull(id, peerId, override) {
        const requestState = this.appCommunitiesManager.captureFullCommunityRequest(id);
        return this.apiManager.invokeApiSingleProcess({
            method: 'channels.getFullChannel',
            params: {
                channel: this.appChatsManager.getChannelInput(id)
            },
            options: {overwrite: override, failIfOffline: true},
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
    getChatFull(id, override) {
        if (this.appChatsManager.isCommunity(id)) {
            const peerId = id.toPeerId(true);
            const fullCommunity = this.chatsFull[id];
            const cached = (fullCommunity === null || fullCommunity === void 0 ? void 0 : fullCommunity._) === 'communityFull' ? fullCommunity : undefined;
            return getCachedOrRevalidateFullPeer(this, peerId, cached, override, () => this.fetchCommunityFull(id, peerId, override));
        }
        if (this.appChatsManager.isChannel(id)) {
            return this.getChannelFull(id, override);
        }
        const peerId = id.toPeerId(true);
        return getCachedOrRevalidateFullPeer(this, peerId, this.chatsFull[id], override, () => this.fetchChatFull(id, peerId));
    }
    fetchChatFull(id, peerId) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'messages.getFullChat',
            params: {
                chat_id: id
            },
            options: {failIfOffline: true},
            processResult: (result) => {
                return this.saveFullPeerResult(peerId, result);
            }
        });
    }
    async getChatInviteLink(id, force) {
        const chatFull = await this.getChatFull(id);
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
    }
    getChannelFull(id, override) {
        const peerId = id.toPeerId(true);
        return getCachedOrRevalidateFullPeer(this, peerId, this.chatsFull[id], override, () => this.fetchChannelFull(id, peerId));
    }
    fetchChannelFull(id, peerId) {
        const chat = this.appChatsManager.getChat(id);
        if (!chat || chat._ === 'channelForbidden' || chat._ === 'chatEmpty' || chat._ === 'chatForbidden') {
            return Promise.reject(makeError('CHANNEL_PRIVATE'));
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'channels.getFullChannel',
            params: {
                channel: this.appChatsManager.getChannelInput(id)
            },
            options: {failIfOffline: true},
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
    refreshFullPeer(peerId) {
        if (peerId.isUser()) {
            const userId = peerId.toUserId();
            delete this.usersFull[userId];
            this.mirrorFullPeer(peerId, undefined);
            this.rootScope.dispatchEvent('user_full_update', userId);
        }
        else {
            const chatId = peerId.toChatId();
            delete this.chatsFull[chatId];
            this.mirrorFullPeer(peerId, undefined);
            this.rootScope.dispatchEvent('chat_full_update', chatId);
        }
        // ! эта строчка будет создавать race condition:
        // ! запрос вернёт chat с установленным флагом call_not_empty, хотя сам апдейт уже будет применён
        return this.getProfileByPeerId(peerId, true);
    }
    refreshFullPeerIfNeeded(peerId) {
        const full = peerId.isUser() ? this.usersFull[peerId.toUserId()] : this.chatsFull[peerId.toChatId()];
        if (full) {
            Promise.resolve(this.refreshFullPeer(peerId)).catch(() => {});
        }
    }
}

applyMixins(AppProfileManager, [ProfileParticipantsMixin, ProfileActionsAndSettingsMixin]);
