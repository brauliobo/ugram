/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import deepEqual from '@helpers/object/deepEqual';
import isObject from '@helpers/object/isObject';
import safeReplaceObject from '@helpers/object/safeReplaceObject';
import { AppManager } from '@appManagers/manager';
import hasRights from '@appManagers/utils/chats/hasRights';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import tsNow from '@helpers/tsNow';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import callbackify from '@helpers/callbackify';
import makeError from '@helpers/makeError';
import { SlicedCachedFetcher } from '@appManagers/utils/chats/slicedCachedFetcher';
import { CHAT_LEGACY_ADMIN_RIGHTS } from '@lib/appManagers/utils/chats/constants';
import { getStickerSetInputById } from '@lib/appManagers/utils/stickers/getStickerSetInput';
const TEST_SPONSORED = false;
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
    editChatDefaultBannedRights(id, banned_rights) {
        const chat = this.getChat(id);
        if (chat.default_banned_rights) {
            if (chat.default_banned_rights.until_date === banned_rights.until_date && deepEqual(chat.default_banned_rights.pFlags, banned_rights.pFlags)) {
                return Promise.resolve();
            }
        }
        return this.apiManager.invokeApi('messages.editChatDefaultBannedRights', {
            peer: this.appPeersManager.getInputPeerById(id.toPeerId(true)),
            banned_rights
        }).then(this.onChatUpdated.bind(this, id));
    }
    updateChannelPaidMessagesPrice(id, stars, directMessagesEnabled) {
        return this.apiManager.invokeApi('channels.updatePaidMessagesPrice', {
            broadcast_messages_allowed: directMessagesEnabled,
            channel: this.getChannelInput(id),
            send_paid_messages_stars: stars
        }).then(this.onChatUpdated.bind(this, id));
    }
    // Restricts sponsored messages only for eligible channel administrators.
    restrictSponsoredMessages(id, restricted) {
        if (!this.isChannel(id) || !this.hasRights(id, 'change_info')) {
            return Promise.reject(makeError('CHAT_ADMIN_REQUIRED'));
        }
        return this.apiManager.invokeApi('channels.restrictSponsoredMessages', {
            channel: this.getChannelInput(id),
            restricted: !!restricted
        }).then((updates) => {
            this.appProfileManager.modifyCachedFullChat(id, (chatFull) => {
                if (chatFull?._ !== 'channelFull') {
                    return false;
                }
                chatFull.pFlags ??= {};
                chatFull.pFlags.restricted_sponsored = !!restricted;
                return true;
            });
            this.onChatUpdated(id, updates);
            return updates;
        });
    }
    /* public resolveUsername(username: string) {
      return this.usernames[username] || 0;
    } */
    /* public saveChannelAccess(id: ChatId, accessHash: string) {
      this.channelAccess[id] = accessHash;
    } */
    /* public saveIsMegagroup(id: ChatId) {
      this.megagroups[id] = true;
    } */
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
    getAdminedPublicChannels(params) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'channels.getAdminedPublicChannels',
            params,
            processResult: (result) => {
                this.saveApiChats(result.chats);
                return result.chats;
            }
        });
    }
    // Load channels the account has left so account management can offer recovery.
    getLeftChannels(offset = 0) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'channels.getLeftChannels',
            params: { offset },
            processResult: (result) => {
                this.saveApiChats(result.chats);
                return result;
            }
        });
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
    deleteChat(id) {
        // return this.leaveChat(id).then(() => {
        return this.apiManager.invokeApi('messages.deleteChat', {
            chat_id: id
        });
        // });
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
    updateUsername(id, username, doNotRefresh) {
        const promise = this.apiManager.invokeApi('channels.updateUsername', {
            channel: this.getChannelInput(id),
            username
        });
        return this.refreshChatAfterRequest(id, promise, doNotRefresh);
    }
    async editAdmin(id, participant, rights, rank = '', returnParticipant = false) {
        const wasChannel = this.isChannel(id) || this.isCommunity(id);
        const peerId = getParticipantPeerId(participant);
        const userId = peerId.toUserId();
        const makingAdmin = Object.keys(rights.pFlags).length > 0;
        const canStickToLegacy = !rank && (!makingAdmin || deepEqual(rights, CHAT_LEGACY_ADMIN_RIGHTS));
        if (!wasChannel && canStickToLegacy) {
            const editChatAdmin = () => this.apiManager.invokeApi('messages.editChatAdmin', {
                chat_id: id,
                user_id: this.appUsersManager.getUserInput(userId),
                is_admin: makingAdmin
            });
            try {
                await editChatAdmin();
            }
            catch (err) {
                if (!makingAdmin || (err === null || err === void 0 ? void 0 : err.type) !== 'USER_NOT_PARTICIPANT') {
                    throw err;
                }
                const missingInvitees = await this.addChatUser(id, userId);
                if (missingInvitees.length) {
                    throw err;
                }
                await editChatAdmin();
            }
            this.apiUpdatesManager.processLocalUpdate({
                _: 'updateChatParticipantAdmin',
                chat_id: id,
                user_id: userId,
                is_admin: makingAdmin,
                version: 0
            });
            return id;
        }
        id = await this.migrateChat(id);
        const updates = await this.apiManager.invokeApi('channels.editAdmin', {
            channel: this.getChannelInput(id),
            user_id: this.appUsersManager.getUserInput(userId),
            admin_rights: rights,
            rank
        });
        const timestamp = tsNow(true);
        const update = this.generateUpdateChannelParticipant({
            chatId: id,
            newParticipant: makingAdmin ? {
                _: 'channelParticipantAdmin',
                date: timestamp,
                admin_rights: rights,
                promoted_by: this.appUsersManager.getSelf().id,
                user_id: userId,
                rank,
                pFlags: {}
            } : {
                _: 'channelParticipant',
                date: timestamp,
                user_id: userId
            },
            prevParticipant: participant,
            wasChannel
        });
        if (this.isCommunity(id)) {
            this.appCommunitiesManager.handleAdminEdited({
                communityId: id,
                previousParticipant: participant,
                participant: update.new_participant
            });
        }
        this.apiUpdatesManager.processLocalUpdate(update);
        this.onChatUpdatedForce(id, updates);
        return returnParticipant ? update.new_participant : id;
    }
    editParticipantRank(id, participant, rank) {
        const participantPeerId = getParticipantPeerId(participant);
        const participantInputPeer = this.appPeersManager.getInputPeerById(participantPeerId.toPeerId(false));
        const nextRank = String(rank || '').trim();
        return this.apiManager.invokeApi('messages.editChatParticipantRank', {
            peer: this.getInputPeer(id),
            participant: participantInputPeer,
            rank: nextRank
        }).then((updates) => {
            this.appProfileManager.modifyCachedFullChat(id, (chatFull) => {
                const participants = chatFull.participants;
                if (!(participants === null || participants === void 0 ? void 0 : participants.participants)) {
                    return false;
                }
                const userId = participantPeerId.toUserId();
                const member = participants.participants.find((item) => {
                    return item.user_id === userId || getParticipantPeerId(item) === participantPeerId;
                });
                if (!member) {
                    return false;
                }
                if (nextRank) {
                    member.rank = nextRank;
                }
                else {
                    delete member.rank;
                }
            });
            this.onChatUpdatedForce(id, updates);
            this.rootScope.dispatchEvent('chat_participant_rank', {
                chatId: id,
                peerId: participantPeerId.toPeerId(false),
                rank: nextRank
            });
            return updates;
        });
    }
    editLocation(id, location) {
        const geoPoint = location && (location.geo_point || location.geoPoint) ||
            (location ? {
                _: 'inputGeoPoint',
                lat: location.lat !== undefined ? location.lat : location.latitude,
                long: location.long !== undefined ? location.long : location.longitude
            } : { _: 'inputGeoPointEmpty' });
        const address = location && location.address ? location.address.trim() : '';
        return this.apiManager.invokeApi('channels.editLocation', {
            channel: this.getChannelInput(id),
            geo_point: geoPoint,
            address
        }).then((result) => {
            this.appProfileManager.modifyCachedFullChat(id, (chatFull) => {
                if (geoPoint._ === 'inputGeoPointEmpty') {
                    delete chatFull.location;
                }
                else {
                    chatFull.location = {
                        _: 'channelLocation',
                        geo_point: {
                            _: 'geoPoint',
                            lat: geoPoint.lat,
                            long: geoPoint.long
                        },
                        address
                    };
                }
            });
            return result;
        });
    }
    updateColor(id, options = {}) {
        const { color, backgroundEmojiId, forProfile = false } = options;
        const colorObject = color && typeof color === 'object' ? color : undefined;
        const colorValue = colorObject ? colorObject.color : color;
        const emojiValue = backgroundEmojiId !== undefined ? backgroundEmojiId : colorObject === null || colorObject === void 0 ? void 0 : colorObject.background_emoji_id;
        const flags = (forProfile ? 2 : 0) | (colorValue !== undefined ? 4 : 0) | (emojiValue !== undefined ? 1 : 0);
        return this.apiManager.invokeApi('channels.updateColor', {
            flags,
            for_profile: forProfile || undefined,
            channel: this.getChannelInput(id),
            color: colorValue,
            background_emoji_id: emojiValue
        }).then((updates) => {
            this.onChatUpdatedForce(id, updates);
            return updates;
        });
    }
    updateEmojiStatus(id, emojiStatus) {
        return this.apiManager.invokeApi('channels.updateEmojiStatus', {
            channel: this.getChannelInput(id),
            emoji_status: emojiStatus
        }).then((updates) => {
            this.onChatUpdatedForce(id, updates);
            return updates;
        });
    }
    editPhoto(id, upload) {
        const inputChatPhoto = upload ? {
            _: 'inputChatUploadedPhoto',
            file: 'file' in upload ? upload.file : upload,
            video: 'file' in upload ? upload.video : undefined,
            video_start_ts: 'file' in upload ? upload.videoStartTs : undefined
        } : {
            _: 'inputChatPhotoEmpty'
        };
        let promise;
        if (this.isChannel(id) || this.isCommunity(id)) {
            promise = this.apiManager.invokeApi('channels.editPhoto', {
                channel: this.getChannelInput(id),
                photo: inputChatPhoto
            });
        }
        else {
            promise = this.apiManager.invokeApi('messages.editChatPhoto', {
                chat_id: id,
                photo: inputChatPhoto
            });
        }
        return promise.then(this.onChatUpdated.bind(this, id));
    }
    editTitle(id, title) {
        let promise;
        if (this.isChannel(id) || this.isCommunity(id)) {
            promise = this.apiManager.invokeApi('channels.editTitle', {
                channel: this.getChannelInput(id),
                title
            });
        }
        else {
            promise = this.apiManager.invokeApi('messages.editChatTitle', {
                chat_id: id,
                title
            });
        }
        return promise.then(this.onChatUpdated.bind(this, id));
    }
    editAbout(id, about) {
        const peerId = id.toPeerId(true);
        return this.apiManager.invokeApi('messages.editChatAbout', {
            peer: this.appPeersManager.getInputPeerById(peerId),
            about
        }).then(() => {
            this.appProfileManager.modifyCachedFullChat(id, (chatFull) => {
                chatFull.about = about;
            });
        });
    }
    generateUpdateChannelParticipant({ chatId: id, prevParticipant: prevParticipant, newParticipant, wasChannel }) {
        const timestamp = tsNow(true);
        const peerId = getParticipantPeerId(prevParticipant || newParticipant);
        return {
            _: 'updateChannelParticipant',
            channel_id: id,
            date: timestamp,
            actor_id: undefined,
            qts: undefined,
            user_id: peerId,
            prev_participant: wasChannel ? prevParticipant : undefined,
            new_participant: newParticipant,
            pFlags: {}
        };
    }
    async editBanned(id, participant, bannedRights) {
        const peerId = getParticipantPeerId(participant);
        const wasChannel = this.isChannel(id);
        id = await this.migrateChat(id);
        const updates = await this.apiManager.invokeApi('channels.editBanned', {
            channel: this.getChannelInput(id),
            participant: this.appPeersManager.getInputPeerById(peerId),
            banned_rights: bannedRights
        });
        const timestamp = tsNow(true);
        const update = this.generateUpdateChannelParticipant({
            chatId: id,
            wasChannel,
            prevParticipant: participant,
            newParticipant: Object.keys(bannedRights.pFlags).length ? {
                _: 'channelParticipantBanned',
                date: timestamp,
                banned_rights: bannedRights,
                kicked_by: this.appUsersManager.getSelf().id,
                peer: this.appPeersManager.getOutputPeer(peerId),
                pFlags: bannedRights.pFlags.view_messages ? { left: true } : {}
            } : undefined
        });
        this.apiUpdatesManager.processLocalUpdate(update);
        this.onChatUpdated(id, updates);
    }
    clearChannelParticipantBannedRights(id, participant) {
        return this.editBanned(id, participant, {
            _: 'chatBannedRights',
            until_date: 0,
            pFlags: {}
        });
    }
    kickFromChannel(id, participant) {
        return this.editBanned(id, participant, {
            _: 'chatBannedRights',
            until_date: 0,
            pFlags: {
                view_messages: true
            }
        });
    }
    kickFromChat(id, participant) {
        if (this.isChannel(id))
            return this.kickFromChannel(id, participant);
        else
            return this.deleteChatUser(id, isObject(participant) ? getParticipantPeerId(participant) : participant.toUserId());
    }
    resolveChannel(id) {
        return this.apiManager.invokeApiSingle('channels.getChannels', {
            id: [isObject(id) ? id : {
                    _: 'inputChannel',
                    channel_id: id,
                    access_hash: '0'
                }]
        }).then((messagesChats) => {
            this.saveApiChats(messagesChats.chats);
        });
    }
    setChatAvailableReactions(id, reactions) {
        this.appProfileManager.modifyCachedFullChat(id, (chatFull) => {
            if ('available_reactions' in chatFull) {
                chatFull.available_reactions = reactions;
            }
        });
        return this.apiManager.invokeApi('messages.setChatAvailableReactions', {
            peer: this.getInputPeer(id),
            available_reactions: reactions
        }).then(this.onChatUpdated.bind(this, id));
    }
    getSendAs(channelId, forPaidReactions = false) {
        const onResult = (sendAsPeers) => {
            this.appUsersManager.saveApiUsers(sendAsPeers.users);
            this.saveApiChats(sendAsPeers.chats);
            return sendAsPeers.peers;
        };
        const inputPeer = this.getChannelInputPeer(channelId);
        const result = this.apiManager.invokeApiCacheable('channels.getSendAs', {
            for_paid_reactions: forPaidReactions,
            peer: inputPeer
        }, { cacheSeconds: 60, syncIfHasResult: true });
        return callbackify(result, onResult);
    }
    checkUsername(chatId, username) {
        return this.apiManager.invokeApi('channels.checkUsername', {
            channel: this.getChannelInput(chatId),
            username
        });
    }
    deactivateAllUsernames(chatId, doNotRefresh) {
        const promise = this.apiManager.invokeApi('channels.deactivateAllUsernames', {
            channel: this.getChannelInput(chatId)
        });
        return this.refreshChatAfterRequest(chatId, promise, doNotRefresh);
    }
    makeChannelPrivate(chatId) {
        const promises = [
            this.updateUsername(chatId, '', true),
            this.deactivateAllUsernames(chatId, true)
        ];
        const promise = Promise.all(promises).then(() => true);
        return this.refreshChatAfterRequest(chatId, promise);
    }
    refreshChatAfterRequest(chatId, promise, doNotRefresh) {
        if (doNotRefresh) {
            return promise;
        }
        return promise.then((value) => {
            return this.getChannels([chatId]).then(() => value);
        });
    }
    getChannels(chatIds) {
        return this.apiManager.invokeApi('channels.getChannels', {
            id: chatIds.map((chatId) => this.getChannelInput(chatId))
        }).then((messagesChats) => {
            this.saveApiChats(messagesChats.chats);
        });
    }
    toggleSomething(chatId, what, enabled, forceInvalidation) {
        return this.migrateChat(chatId).then((channelId) => {
            return this.apiManager.invokeApi(`channels.${what}`, {
                channel: this.getChannelInput(channelId),
                enabled
            }).then((forceInvalidation ? this.onChatUpdatedForce : this.onChatUpdated).bind(this, channelId));
        });
    }
    toggleParticipantsHidden(id, enabled) {
        return this.toggleSomething(id, 'toggleParticipantsHidden', enabled, true);
    }
    togglePreHistoryHidden(id, enabled) {
        return this.toggleSomething(id, 'togglePreHistoryHidden', enabled, true);
    }
    toggleSignatures(id, enabled, profiles) {
        return this.apiManager.invokeApi('channels.toggleSignatures', {
            channel: this.getChannelInput(id),
            signatures_enabled: enabled,
            profiles_enabled: profiles
        }).then(this.onChatUpdated.bind(this, id));
    }
    toggleJoinToSend(chatId, enabled) {
        return this.toggleSomething(chatId, 'toggleJoinToSend', enabled);
    }
    /**
     * `guardBotId` hands join requests to a guard bot (`user.pFlags.bot_guard`), which greets new
     * members in its own mini app; `clearGuardBot` gives them back to the admins.
     */
    toggleJoinRequest(chatId, enabled, options) {
        const { guardBotId, clearGuardBot } = options || {};
        const guardBot = clearGuardBot ?
            { _: 'inputUserEmpty' } :
            (guardBotId ? this.appUsersManager.getUserInput(guardBotId) : undefined);
        return this.migrateChat(chatId).then((channelId) => {
            return this.apiManager.invokeApi('channels.toggleJoinRequest', {
                channel: this.getChannelInput(channelId),
                enabled,
                guard_bot: guardBot
            }).then((updates) => {
                if (guardBot) {
                    this.appProfileManager.modifyCachedFullChat(channelId, (channelFull) => {
                        const newGuardBotId = clearGuardBot ? undefined : guardBotId;
                        if (String(channelFull.guard_bot_id || '') === String(newGuardBotId || '')) {
                            return false;
                        }
                        channelFull.guard_bot_id = newGuardBotId;
                    });
                }
                return this.onChatUpdated(channelId, updates);
            });
        });
    }
    toggleForum(chatId, enabled) {
        return this.toggleSomething(chatId, 'toggleForum', enabled);
    }
    toggleAntiSpam(id, enabled) {
        return this.toggleSomething(id, 'toggleAntiSpam', enabled);
    }
    reportAntiSpamFalsePositive(chatId, messageId) {
        return this.apiManager.invokeApi('channels.reportAntiSpamFalsePositive', {
            channel: this.getChannelInput(chatId),
            msg_id: messageId
        });
    }
    toggleViewForumAsMessages(chatId, enabled) {
        this.apiUpdatesManager.processLocalUpdate({
            _: 'updateChannelViewForumAsMessages',
            channel_id: chatId,
            enabled
        });
        return this.toggleSomething(chatId, 'toggleViewForumAsMessages', enabled);
    }
    toggleAutotranslation(chatId, enabled) {
        return this.toggleSomething(chatId, 'toggleAutotranslation', enabled);
    }
    /**
     * Sets (or removes, when `stickerSet` is omitted) the group's sticker set or custom emoji pack.
     */
    async setGroupStickerSet(chatId, stickerSet, isEmoji) {
        await this.apiManager.invokeApi(isEmoji ? 'channels.setEmojiStickers' : 'channels.setStickers', {
            channel: this.getChannelInput(chatId),
            stickerset: stickerSet ? getStickerSetInputById(stickerSet) : { _: 'inputStickerSetEmpty' }
        });
        this.appProfileManager.modifyCachedFullChat(chatId, (channelFull) => {
            if (isEmoji)
                channelFull.emojiset = stickerSet;
            else
                channelFull.stickerset = stickerSet;
        });
    }
    getGroupsForDiscussion() {
        return this.apiManager.invokeApi('channels.getGroupsForDiscussion').then((messagesChats) => {
            this.saveApiChats(messagesChats.chats);
            return messagesChats.chats;
        });
    }
    async setDiscussionGroup(id, groupId) {
        if (this.getChat(groupId) && !this.isChannel(groupId)) {
            groupId = await this.migrateChat(groupId);
        }
        if (groupId) {
            const channelFull = await this.appProfileManager.getChannelFull(groupId);
            if (channelFull.pFlags.hidden_prehistory) {
                await this.togglePreHistoryHidden(groupId, false);
            }
        }
        return this.apiManager.invokeApi('channels.setDiscussionGroup', {
            broadcast: this.getChannelInput(id),
            group: this.getChannelInput(groupId)
        }).then(() => {
            const channelFull = this.appProfileManager.getCachedFullChat(id);
            const newOrWasGroupId = groupId || channelFull.linked_chat_id;
            const groupChannelFull = this.appProfileManager.getCachedFullChat(newOrWasGroupId);
            if (channelFull) {
                channelFull.linked_chat_id = groupId;
            }
            if (groupChannelFull) {
                groupChannelFull.linked_chat_id = id;
            }
            if (channelFull)
                this.rootScope.dispatchEvent('chat_full_update', id);
            if (groupChannelFull)
                this.rootScope.dispatchEvent('chat_full_update', newOrWasGroupId);
        });
    }
    async toggleSlowMode(id, seconds) {
        id = await this.migrateChat(id);
        return this.apiManager.invokeApi('channels.toggleSlowMode', {
            channel: this.getChannelInput(id),
            seconds
        }).then(this.onChatUpdated.bind(this, id));
    }
    hideChatJoinRequest(chatId, userId, approved) {
        return this.apiManager.invokeApi('messages.hideChatJoinRequest', {
            peer: this.appChatsManager.getInputPeer(chatId),
            user_id: this.appUsersManager.getUserInput(userId),
            approved
        }).then((updates) => {
            return this.onChatUpdated(chatId, updates, true);
        });
    }
    hideAllChatJoinRequests(chatId, {approved = false, link} = {}) {
        const flags = (approved ? 1 : 0) | (link ? 2 : 0);
        return this.apiManager.invokeApi('messages.hideAllChatJoinRequests', {
            flags,
            approved: approved || undefined,
            peer: this.getInputPeer(chatId),
            link
        }).then((updates) => this.onChatUpdated(chatId, updates, true));
    }
    getChannelRecommendations(chatId) {
        const result = this.recommendations[chatId];
        if (result) {
            return result;
        }
        const promise = this.recommendations[chatId] = this.apiManager.invokeApiSingleProcess({
            method: 'channels.getChannelRecommendations',
            params: {
                channel: chatId ? this.getChannelInput(chatId) : undefined
            },
            processResult: (messagesChats) => {
                this.saveApiChats(messagesChats.chats);
                if (this.recommendations[chatId] === promise) {
                    this.recommendations[chatId] = messagesChats;
                }
                return messagesChats;
            }
        });
        return promise;
    }
    getInactiveChannels() {
        return this.apiManager.invokeApiSingleProcess({
            method: 'channels.getInactiveChannels',
            processResult: (inactiveChats) => {
                this.appPeersManager.saveApiPeers(inactiveChats);
                return inactiveChats.chats.map(({ id }, idx) => {
                    return {
                        id,
                        date: inactiveChats.dates[idx]
                    };
                });
            }
        });
    }
    getSponsoredPeers(q) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'contacts.getSponsoredPeers',
            params: { q },
            processResult: (result) => {
                if (result._ === 'contacts.sponsoredPeersEmpty')
                    return [];
                this.appUsersManager.saveApiUsers(result.users);
                this.appChatsManager.saveApiChats(result.chats);
                return result.peers.map((peer) => (Object.assign(Object.assign({}, peer), { peer: getPeerId(peer.peer) })));
            }
        });
    }
    fetchAdminLogs({ channelId, offsetId, search, flags, admins, limit }) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'channels.getAdminLog',
            params: {
                channel: this.getChannelInput(channelId),
                q: search || '',
                min_id: 0,
                max_id: offsetId || 0,
                limit,
                events_filter: flags ? {
                    _: 'channelAdminLogEventsFilter',
                    pFlags: flags
                } : undefined,
                admins: admins === null || admins === void 0 ? void 0 : admins.map(id => this.appUsersManager.getUserInput(id))
            },
            processResult: (result) => {
                this.appUsersManager.saveApiUsers(result.users);
                this.appChatsManager.saveApiChats(result.chats);
                return result.events;
            }
        });
    }
    getAdminLogsFetcherKey({ channelId, search, flags, admins }) {
        flags = Object.fromEntries(Object.entries(flags || {})
            .sort(([a], [b]) => a.localeCompare(b))
            .filter(([, value]) => value));
        if (!Object.keys(flags).length)
            flags = undefined;
        return JSON.stringify({
            channelId,
            search: search || undefined,
            flags,
            // can be empty array, there are also logs from non-admins
            admins
        });
    }
    async getAdminLogs({ channelId, search, flags, admins, offsetId, limit, backLimit }) {
        const key = this.getAdminLogsFetcherKey({ channelId, search, flags, admins });
        const cachedFetcher = this.adminLogsFetcherMap.get(key) || new SlicedCachedFetcher;
        if (!this.adminLogsFetcherMap.has(key))
            this.adminLogsFetcherMap.set(key, cachedFetcher);
        const result = await cachedFetcher.getItems({
            offsetId,
            limit,
            backLimit,
            fetchItems: ({ offsetId, limit }) => this.fetchAdminLogs({ channelId, search, flags, admins, offsetId, limit }),
            getId: (log) => log.id
        });
        // const slices = cachedFetcher.cachedSlices.map(s => [...s])
        // MTProtoMessagePort.getInstance<false>().invoke('log', {m: 'my-debug', result, slices})
        // console.log('my-debug', {channelId, offsetId, limit, backLimit, result, slices})
        return result;
    }
    setBoostsToUnblockRestrictions(id, boosts) {
        return this.apiManager.invokeApi('channels.setBoostsToUnblockRestrictions', {
            channel: this.getChannelInput(id),
            boosts: boosts !== null && boosts !== void 0 ? boosts : 0
        }).then(this.onChatUpdatedForce.bind(this, id));
    }
}
