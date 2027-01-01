/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import isObject from '@helpers/object/isObject';
import safeReplaceObject from '@helpers/object/safeReplaceObject';
import applyMixins from '@helpers/applyMixins';
import {AppManager} from '@appManagers/manager';
import hasRights from '@appManagers/utils/chats/hasRights';
import tsNow from '@helpers/tsNow';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import makeError from '@helpers/makeError';
import {ChatsAdminAndModerationMixin} from '@appManagers/chats/adminAndModeration';
import {ChatsChannelSettingsMixin} from '@appManagers/chats/channelSettings';
export class AppChatsManager extends AppManager {
    constructor() {
        super(...arguments);
        this.clear = (init = false) => {
            if (!init) {
                for (const chatId in this.chats) {
                    if (!chatId)
                        continue;
                    if (!this.peersStorage.isPeerNeeded(chatId.toPeerId(true))) {
                        const chat = this.chats[chatId];
                        if (chat._ !== 'community' && chat._ !== 'communityForbidden') {
                            this.appUsersManager.modifyUsernamesCache(chat, false);
                        }
                        this.storage.delete(chatId);
                        delete this.chats[chatId];
                        this.mirrorChat(chatId.toChatId());
                    }
                }
            }
            else {
                this.chats = {};
            }
            this.recommendations = {};
        };
        this.onChatUpdated = (chatId, updates, forceInvalidation) => {
            // console.log('onChatUpdated', chatId, updates);
            var _a;
            this.apiUpdatesManager.processUpdateMessage(updates);
            // * can have no updates on editAdmin
            if ((forceInvalidation || ((_a = updates === null || updates === void 0 ? void 0 : updates.updates) === null || _a === void 0 ? void 0 : _a.length)) &&
                (this.isChannel(chatId) || this.isCommunity(chatId))) {
                this.rootScope.dispatchEvent('invalidate_participants', chatId);
            }
        };
        this.onChatUpdatedForce = (chatId, updates) => {
            return this.onChatUpdated(chatId, updates, true);
        };
        this.adminLogsFetcherMap = new Map;
        this.onUpdateChannelParticipant = (update) => {
            this.appProfileManager.invalidateChannelParticipants(update.channel_id);
            this.rootScope.dispatchEvent('chat_participant', update);
        };
        this.onUpdateChatDefaultBannedRights = (update) => {
            const chatId = this.appPeersManager.getPeerId(update.peer).toChatId();
            const chat = this.chats[chatId];
            if (chat) {
                chat.default_banned_rights = update.default_banned_rights;
                this.rootScope.dispatchEvent('chat_update', chatId);
            }
        };
    }
    after() {
        this.clear(true);
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateChannelParticipant: this.onUpdateChannelParticipant,
            updateChatDefaultBannedRights: this.onUpdateChatDefaultBannedRights
        });
        return Promise.all([
            this.appStateManager.getState(),
            this.appStoragesManager.loadStorage('chats')
        ]).then(([state, { results: chats, storage }]) => {
            this.storage = storage;
            this.saveApiChats(chats);
            this.peersStorage.addEventListener('peerNeeded', (peerId) => {
                if (peerId.isUser() || this.storage.getFromCache(peerId.toChatId())) {
                    return;
                }
                this.storage.set({
                    [peerId.toChatId()]: this.getChat(peerId.toChatId())
                });
            });
            this.peersStorage.addEventListener('peerUnneeded', (peerId) => {
                if (peerId.isUser() || !this.storage.getFromCache(peerId.toChatId())) {
                    return;
                }
                this.storage.delete(peerId.toChatId());
            });
            this.rootScope.addEventListener('premium_toggle', () => {
                this.recommendations = {};
            });
        });
    }
    saveApiChats(apiChats, override) {
        if (!apiChats || apiChats.saved)
            return;
        apiChats.saved = true;
        apiChats.forEach((chat) => this.saveApiChat(chat, override));
    }
    saveApiChat(chat, override) {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q;
        var _r;
        if (!chat ||
            chat._ === 'chatEmpty') {
            return;
        }
        if (chat._ === 'community' || chat._ === 'communityForbidden') {
            const id = chat.id = chat.id.toChatId();
            const oldCommunity = this.chats[id];
            const oldPhotoId = (oldCommunity === null || oldCommunity === void 0 ? void 0 : oldCommunity._) === 'community' &&
                ((_a = oldCommunity.photo) === null || _a === void 0 ? void 0 : _a._) === 'chatPhoto' ?
                oldCommunity.photo.photo_id :
                undefined;
            const oldTitle = oldCommunity === null || oldCommunity === void 0 ? void 0 : oldCommunity.title;
            let communityToSave = chat;
            if (chat._ === 'community') {
                (_b = chat.pFlags) !== null && _b !== void 0 ? _b : (chat.pFlags = {});
                if (chat.pFlags.min && (oldCommunity === null || oldCommunity === void 0 ? void 0 : oldCommunity._) === 'community') {
                    communityToSave = Object.assign(Object.assign(Object.assign({}, oldCommunity), chat), { access_hash: (_c = chat.access_hash) !== null && _c !== void 0 ? _c : oldCommunity.access_hash, admin_rights: (_d = chat.admin_rights) !== null && _d !== void 0 ? _d : oldCommunity.admin_rights, default_banned_rights: (_e = chat.default_banned_rights) !== null && _e !== void 0 ? _e : oldCommunity.default_banned_rights, pFlags: Object.assign(Object.assign({}, oldCommunity.pFlags), chat.pFlags) });
                }
            }
            if (oldCommunity) {
                safeReplaceObject(oldCommunity, communityToSave);
                communityToSave = oldCommunity;
            }
            else {
                this.chats[id] = communityToSave;
            }
            this.mirrorChat(communityToSave);
            this.appCommunitiesManager.handleCommunityUpdate(id);
            const newPhotoId = communityToSave._ === 'community' &&
                ((_f = communityToSave.photo) === null || _f === void 0 ? void 0 : _f._) === 'chatPhoto' ?
                communityToSave.photo.photo_id :
                undefined;
            if (oldCommunity && String(oldPhotoId || '') !== String(newPhotoId || '')) {
                this.rootScope.dispatchEvent('avatar_update', {
                    peerId: id.toPeerId(true)
                });
            }
            if (oldCommunity && oldTitle !== communityToSave.title) {
                this.rootScope.dispatchEvent('peer_title_edit', {
                    peerId: id.toPeerId(true)
                });
            }
            if (this.peersStorage.isPeerNeeded(id.toPeerId(true))) {
                this.storage.set({
                    [id]: communityToSave
                });
            }
            return;
        }
        /* if(chat._ !== 'chat' && chat._ !== 'channel') {
          return;
        } */
        // * exclude from state
        // defineNotNumerableProperties(chat, ['rTitle', 'initials']);
        const oldChat = this.chats[chat.id];
        const previousCommunityId = (oldChat === null || oldChat === void 0 ? void 0 : oldChat._) === 'channel' ?
            (_g = oldChat.linked_community_id) === null || _g === void 0 ? void 0 : _g.toChatId() :
            undefined;
        /* if(oldChat && !override) {
          return;
        } */
        (_h = (_r = chat).pFlags) !== null && _h !== void 0 ? _h : (_r.pFlags = {});
        if (chat.pFlags.min && oldChat !== undefined) {
            return;
        }
        if (chat._ === 'channel') {
            if (chat.linked_community_id) {
                chat.linked_community_id = chat.linked_community_id.toChatId();
            }
        }
        if (chat._ === 'channel' &&
            chat.participants_count === undefined &&
            oldChat !== undefined &&
            oldChat.participants_count) {
            chat.participants_count = oldChat.participants_count;
        }
        if (((_j = chat.photo) === null || _j === void 0 ? void 0 : _j._) === 'chatPhotoEmpty') {
            delete chat.photo;
        }
        const changedUsername = this.appUsersManager.setUsernameToCache(chat, oldChat);
        /* if(chat.username) {
          let searchUsername = searchIndexManager.cleanUsername(chat.username);
          this.usernames[searchUsername] = chat.id;
        } */
        if (((_k = chat.emoji_status) === null || _k === void 0 ? void 0 : _k._) === 'emojiStatusEmpty') {
            delete chat.emoji_status;
        }
        const peerId = chat.id.toPeerId(true);
        if (oldChat === undefined) {
            this.chats[chat.id] = chat;
            this.mirrorChat(chat);
        }
        else {
            const oldPhotoId = (_l = oldChat.photo) === null || _l === void 0 ? void 0 : _l.photo_id;
            const newPhotoId = (_m = chat.photo) === null || _m === void 0 ? void 0 : _m.photo_id;
            const toggledForum = oldChat.pFlags.forum !== chat.pFlags.forum;
            const changedPhoto = oldPhotoId !== newPhotoId || toggledForum;
            const changedEmojiStatus = ((_o = oldChat.emoji_status) === null || _o === void 0 ? void 0 : _o.document_id) !==
                ((_p = chat.emoji_status) === null || _p === void 0 ? void 0 : _p.document_id);
            const changedTitle = oldChat.title !== chat.title || changedUsername;
            const changedAnyBadge = changedEmojiStatus ||
                oldChat.pFlags.verified !== chat.pFlags.verified ||
                oldChat.pFlags.scam !== chat.pFlags.scam ||
                oldChat.pFlags.fake !== chat.pFlags.fake;
            const changedParticipation = oldChat.pFlags.left !== chat.pFlags.left;
            const changedProfileSignatures = oldChat.pFlags.signature_profiles !== chat.pFlags.signature_profiles;
            const storiesCallback = this.appStoriesManager.saveApiPeerStories(chat, oldChat);
            safeReplaceObject(oldChat, chat);
            this.mirrorChat(oldChat);
            this.rootScope.dispatchEvent('chat_update', chat.id);
            storiesCallback === null || storiesCallback === void 0 ? void 0 : storiesCallback();
            if (changedParticipation) {
                this.rootScope.dispatchEvent('chat_participation', { chatId: chat.id, left: !!chat.pFlags.left });
            }
            if (changedPhoto) {
                this.rootScope.dispatchEvent('avatar_update', { peerId });
            }
            if (changedTitle || changedAnyBadge) {
                this.rootScope.dispatchEvent('peer_title_edit', { peerId });
            }
            if (toggledForum) {
                this.rootScope.dispatchEvent('chat_toggle_forum', { chatId: chat.id, enabled: !!chat.pFlags.forum });
            }
            if (changedProfileSignatures) {
                this.apiUpdatesManager.processLocalUpdate({
                    _: 'updateChannelReload',
                    channel_id: chat.id
                });
            }
        }
        if (this.peersStorage.isPeerNeeded(peerId)) {
            this.storage.set({
                [chat.id]: chat
            });
        }
        const communityId = chat._ === 'channel' ? (_q = chat.linked_community_id) === null || _q === void 0 ? void 0 : _q.toChatId() : undefined;
        if (String(previousCommunityId || '') !== String(communityId || '')) {
            this.appCommunitiesManager.handlePeerLinkedCommunityUpdate({
                peerId,
                previousCommunityId,
                communityId
            });
        }
    }
    mirrorChat(chat) {
        const isChat = typeof (chat) === 'object';
        const chatId = isChat ? chat.id : chat;
        MTProtoMessagePort.getInstance().invokeVoid('mirror', {
            name: 'peers',
            key: '' + chatId.toPeerId(true),
            value: isChat ? chat : undefined,
            accountNumber: this.getAccountNumber()
        });
    }
    getChat(id) {
        return this.chats[id];
    }
    getChats() {
        return this.chats;
    }
    getChatsByIds(chatIds = [], {chunkSize = 100, overwrite = false} = {}) {
        const ids = [...new Set((Array.isArray(chatIds) ? chatIds : [chatIds]).filter((id) => id !== undefined && id !== null).map((id) => String(id)))];
        if (!ids.length) {
            return Promise.resolve({
                _: 'messages.chats',
                chats: []
            });
        }
        const chunks = [];
        for (let i = 0; i < ids.length; i += chunkSize) {
            chunks.push(ids.slice(i, i + chunkSize));
        }
        return Promise.all(chunks.map((id) => this.apiManager.invokeApiSingleProcess({
            method: 'messages.getChats',
            params: {id},
            options: {
                cacheKey: JSON.stringify(id),
                overwrite
            },
            processResult: (result) => {
                this.saveApiChats(result.chats);
                return result;
            }
        }))).then((results) => ({
            _: 'messages.chats',
            chats: results.flatMap((result) => result.chats || [])
        }));
    }
    setLinkedCommunityId(chatId, communityId) {
        var _a;
        const chat = this.chats[chatId];
        communityId = communityId === null || communityId === void 0 ? void 0 : communityId.toChatId();
        if ((chat === null || chat === void 0 ? void 0 : chat._) !== 'channel' || String(chat.linked_community_id || '') === String(communityId || '')) {
            return false;
        }
        const previousCommunityId = (_a = chat.linked_community_id) === null || _a === void 0 ? void 0 : _a.toChatId();
        if (communityId) {
            chat.linked_community_id = communityId;
        }
        else {
            delete chat.linked_community_id;
        }
        this.mirrorChat(chat);
        this.rootScope.dispatchEvent('chat_update', chatId);
        this.appCommunitiesManager.handlePeerLinkedCommunityUpdate({
            peerId: chatId.toPeerId(true),
            previousCommunityId,
            communityId
        });
        if (this.peersStorage.isPeerNeeded(chatId.toPeerId(true))) {
            this.storage.set({
                [chatId]: chat
            });
        }
        return true;
    }
    /**
     * Check the user's ability to do an action in chat
     * @param id
     * @param action creator can still send messages to left channel. so this function shows server rights. see canSendToPeer for local rights in messages manager.
     * @param rights do not provide this parameter when checking rights for self
     * @param isThread
     * @returns
     */
    hasRights(id, action, rights, isThread) {
        return hasRights(this.getChat(id), action, rights, isThread);
    }
    isChannel(id) {
        const chat = this.chats[id];
        return !!(chat && (chat._ === 'channel' || chat._ === 'channelForbidden') /*  || this.channelAccess[id] */);
    }
    isCommunity(id) {
        const chat = this.getChat(id);
        return (chat === null || chat === void 0 ? void 0 : chat._) === 'community' || (chat === null || chat === void 0 ? void 0 : chat._) === 'communityForbidden';
    }
    isMegagroup(id) {
        /* if(this.megagroups[id]) {
          return true;
        } */
        var _a;
        const chat = this.chats[id];
        return !!((_a = chat === null || chat === void 0 ? void 0 : chat.pFlags) === null || _a === void 0 ? void 0 : _a.megagroup);
    }
    isForum(id) {
        var _a;
        const chat = this.chats[id];
        return !!((_a = chat === null || chat === void 0 ? void 0 : chat.pFlags) === null || _a === void 0 ? void 0 : _a.forum);
    }
    isBroadcast(id) {
        return this.isChannel(id) && !this.isMegagroup(id);
    }
    isBroadcastGroup(id) {
        var _a;
        const chat = this.chats[id];
        return !!((_a = chat === null || chat === void 0 ? void 0 : chat.pFlags) === null || _a === void 0 ? void 0 : _a.gigagroup);
    }
    isMonoforum(id) {
        var _a;
        const chat = this.chats[id];
        return !!((chat === null || chat === void 0 ? void 0 : chat._) === 'channel' && ((_a = chat === null || chat === void 0 ? void 0 : chat.pFlags) === null || _a === void 0 ? void 0 : _a.monoforum));
    }
    isInChat(id) {
        let good = true;
        const chat = this.getChat(id);
        if (!chat ||
            chat._ === 'channelForbidden' ||
            chat._ === 'chatForbidden' ||
            chat._ === 'communityForbidden' ||
            chat._ === 'chatEmpty' ||
            chat.pFlags.left ||
            // || (chat as any).pFlags.kicked
            chat.pFlags.deactivated) {
            good = false;
        }
        return good;
    }
    canManageDirectMessages(chatId) {
        var _a, _b, _c;
        let chat = this.getChat(chatId);
        if ((chat === null || chat === void 0 ? void 0 : chat._) !== 'channel')
            return false;
        if (((_a = chat === null || chat === void 0 ? void 0 : chat.pFlags) === null || _a === void 0 ? void 0 : _a.monoforum) && (chat === null || chat === void 0 ? void 0 : chat.linked_monoforum_id))
            chat = this.getChat(chat.linked_monoforum_id);
        if ((chat === null || chat === void 0 ? void 0 : chat._) !== 'channel')
            return false;
        return !!((_c = (_b = chat.admin_rights) === null || _b === void 0 ? void 0 : _b.pFlags) === null || _c === void 0 ? void 0 : _c.manage_direct_messages);
    }
    /**
     * The amount of stars necessary to be paid for every message if the target chat had enabled it
     */
    getStarsAmount(chatId) {
        const chat = this.getChat(chatId);
        if ((chat === null || chat === void 0 ? void 0 : chat._) !== 'channel')
            return;
        return !chat.admin_rights && +chat.send_paid_messages_stars || undefined;
    }
    isPublic(id) {
        const chat = this.getChat(id);
        return !!getPeerActiveUsernames(chat)[0];
    }
    getChannelInput(id) {
        const chat = this.getChat(id);
        if (!chat || !('access_hash' in chat) || !chat.access_hash) {
            return {
                _: 'inputChannelEmpty'
            };
        }
        else {
            return {
                _: 'inputChannel',
                channel_id: id,
                access_hash: chat.access_hash /*  || this.channelAccess[id] */ || '0'
            };
        }
    }
    getInputPeer(id) {
        return this.isChannel(id) || this.isCommunity(id) ?
            this.getChannelInputPeer(id) :
            this.getChatInputPeer(id);
    }
    getChatInputPeer(id) {
        return {
            _: 'inputPeerChat',
            chat_id: id
        };
    }
    getChannelInputPeer(id) {
        const channel = this.getChannelInput(id);
        return {
            _: 'inputPeerChannel',
            channel_id: id,
            access_hash: channel._ === 'inputChannel' ? channel.access_hash : 0
        };
    }
    hasChat(id, allowMin) {
        const chat = this.chats[id];
        return isObject(chat) && (allowMin ||
            !('pFlags' in chat) ||
            !('min' in chat.pFlags) ||
            !chat.pFlags.min);
    }
    getChatString(id, forceChannel = false) {
        const chat = this.getChat(id);
        if (forceChannel || this.isChannel(id) || this.isCommunity(id)) {
            return (this.isMegagroup(id) ? 's' : 'c') + id + '_' +
                (chat && 'access_hash' in chat ? chat.access_hash : 0);
        }
        return 'g' + id;
    }
    getChatSearchText(id) {
        const chat = this.chats[id];
        if (!chat) {
            return '';
        }
        const arr = [
            chat.title,
            ...getPeerActiveUsernames(chat)
        ];
        return arr.filter(Boolean).join(' ');
    }
    createChannel(options) {
        return this.apiManager.invokeApi('channels.createChannel', options).then((updates) => {
            this.apiUpdatesManager.processUpdateMessage(updates);
            const channelId = updates.chats[0].id;
            return channelId;
        });
    }
    inviteToChannel(id, userIds) {
        const input = this.getChannelInput(id);
        const usersInputs = userIds.map((u) => this.appUsersManager.getUserInput(u));
        return this.apiManager.invokeApi('channels.inviteToChannel', {
            channel: input,
            users: usersInputs
        }).then((messagesInvitedUsers) => {
            const timestamp = tsNow(true);
            const participantUpdates = userIds
                .filter((userId) => !messagesInvitedUsers.missing_invitees.some((missingInvitee) => missingInvitee.user_id === userId))
                .map((userId) => {
                return this.generateUpdateChannelParticipant({
                    chatId: id,
                    newParticipant: {
                        _: 'channelParticipant',
                        date: timestamp,
                        user_id: userId
                    }
                });
            });
            participantUpdates.forEach((update) => {
                this.apiUpdatesManager.processLocalUpdate(update);
            });
            this.onChatUpdatedForce(id, messagesInvitedUsers.updates);
            return messagesInvitedUsers.missing_invitees;
        });
    }
    createChat(title, userIds) {
        return this.apiManager.invokeApi('messages.createChat', {
            users: userIds.map((u) => this.appUsersManager.getUserInput(u)),
            title
        }).then((invitedUsers) => {
            this.apiUpdatesManager.processUpdateMessage(invitedUsers.updates);
            const chatId = invitedUsers.updates.chats[0].id;
            return { chatId, missingInvitees: invitedUsers.missing_invitees };
        });
    }
    leaveChannel(id) {
        return this.apiManager.invokeApi('channels.leaveChannel', {
            channel: this.getChannelInput(id)
        }).then(this.onChatUpdated.bind(this, id));
    }
    canTransferOwnership(id) {
        const chat = this.getChat(id);
        return !!(chat === null || chat === void 0 ? void 0 : chat.pFlags.creator);
    }
    getFutureChatCreatorAfterLeave(id) {
        if (!this.canTransferOwnership(id)) {
            return Promise.reject(makeError('CHAT_CREATOR_REQUIRED'));
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'messages.getFutureChatCreatorAfterLeave',
            params: {
                peer: this.getInputPeer(id)
            },
            processResult: (user) => {
                this.appUsersManager.saveApiUsers([user]);
                return user;
            }
        });
    }
    editChatCreator(id, userId, password) {
        if (!this.canTransferOwnership(id)) {
            return Promise.reject(makeError('CHAT_CREATOR_REQUIRED'));
        }
        const inputUser = isObject(userId) && String(userId._).startsWith('inputUser') ?
            userId :
            this.appUsersManager.getUserInput(isObject(userId) ? userId.id : userId && userId.isUser() ? userId.toUserId() : userId);
        return this.apiManager.invokeApi('messages.editChatCreator', {
            peer: this.getInputPeer(id),
            user_id: inputUser,
            password
        }).then((updates) => {
            this.onChatUpdated(id, updates);
            return updates;
        });
    }
    async transferChatOwnershipAndLeave(id, userId, password) {
        await this.editChatCreator(id, userId, password);
        return this.leave(id);
    }
    // Layer 228 splits guard-bot joins into an initial query and a separate WebView request.
    // Cache the bot before the UI asks for confirmation, matching the official clients.
    processChatInviteJoinResult(result, peerId) {
        if (result._ === 'messages.chatInviteJoinResultWebView') {
            this.appUsersManager.saveApiUsers(result.users);
            return {
                _: 'chatInviteJoinWebView',
                botId: result.bot_id,
                queryId: result.query_id,
                peerId
            };
        }
        return result.updates;
    }
    joinChannel(id) {
        return this.apiManager.invokeApi('channels.joinChannel', {
            channel: this.getChannelInput(id)
        }).then((result) => {
            const processed = this.processChatInviteJoinResult(result, id.toPeerId(true));
            // A guard-bot join has no updates until its WebView reaches a decision.
            if (processed._ === 'chatInviteJoinWebView') {
                return processed;
            }
            this.onChatUpdated(id, processed);
        });
    }
    addToChat(id, userId) {
        if (this.isChannel(id))
            return this.inviteToChannel(id, [userId].flat());
        else
            return this.addChatUser(id, userId);
    }
    addChatUser(id, userId, fwdLimit = 100) {
        if (Array.isArray(userId)) {
            return Promise.all(userId.map((u) => this.addChatUser(id, u, fwdLimit)))
                .then((missingInvitees) => {
                return missingInvitees.flat();
            });
        }
        return this.apiManager.invokeApi('messages.addChatUser', {
            chat_id: id,
            user_id: this.appUsersManager.getUserInput(userId),
            fwd_limit: fwdLimit
        }).then((messagesInvitedUsers) => {
            this.onChatUpdated(id, messagesInvitedUsers.updates);
            return messagesInvitedUsers.missing_invitees;
        }, (err) => {
            if (err.type === 'USER_NOT_MUTUAL_CONTACT') { // * fix case when user has left the legacy group and we can't invite them back
                return [{
                        _: 'missingInvitee',
                        pFlags: {},
                        user_id: userId
                    }];
            }
            throw err;
        });
    }
    deleteChatUser(id, userId) {
        return this.apiManager.invokeApi('messages.deleteChatUser', {
            chat_id: id,
            user_id: this.appUsersManager.getUserInput(userId)
        }).then(this.onChatUpdated.bind(this, id));
    }
    leaveChat(id) {
        return this.deleteChatUser(id, this.appUsersManager.getSelf().id);
    }
    leave(id) {
        return this.isChannel(id) || this.isCommunity(id) ?
            this.leaveChannel(id) :
            this.leaveChat(id);
    }
    delete(id) {
        return this.isChannel(id) || this.isCommunity(id) ?
            this.deleteChannel(id) :
            this.deleteChat(id);
    }
    deleteChannel(id) {
        return this.apiManager.invokeApi('channels.deleteChannel', {
            channel: this.getChannelInput(id)
        }).then(this.onChatUpdated.bind(this, id));
    }
    async deleteChat(id) {
        const result = await this.apiManager.invokeApi('messages.deleteChat', {
            chat_id: id
        });
        const chat = this.getChat(id);
        if ((chat === null || chat === void 0 ? void 0 : chat._) === 'chat') {
            this.saveApiChat(Object.assign(Object.assign({}, chat), {
                pFlags: Object.assign(Object.assign({}, chat.pFlags), {left: true, deactivated: true})
            }), true);
        }
        const peerId = id.toPeerId(true);
        this.appMessagesManager.flushStoragesByPeerId(peerId);
        this.appMessagesManager.dialogsStorage.dropDialogOnDeletion(peerId);
        return result;
    }
    convertToGigagroup(id) {
        return this.apiManager.invokeApi('channels.convertToGigagroup', {
            channel: this.getChannelInput(id)
        }).then(this.onChatUpdated.bind(this, id));
    }
    async migrateChat(id) {
        const chat = this.getChat(id);
        if (chat._ === 'channel' || chat._ === 'community')
            return chat.id;
        else {
            const migratedTo = chat.migrated_to;
            if (migratedTo) {
                return migratedTo.channel_id;
            }
        }
        return this.apiManager.invokeApi('messages.migrateChat', {
            chat_id: id
        }).then((updates) => {
            this.onChatUpdated(id, updates);
            const update = updates.updates.find((u) => u._ === 'updateChannel');
            return update.channel_id;
        });
    }
}

applyMixins(AppChatsManager, [ChatsAdminAndModerationMixin, ChatsChannelSettingsMixin]);
