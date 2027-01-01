/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import deferredPromise from '@helpers/cancellablePromise';
import cleanSearchText from '@helpers/cleanSearchText';
import cleanUsername from '@helpers/cleanUsername';
import tsNow from '@helpers/tsNow';
import isObject from '@helpers/object/isObject';
import safeReplaceObject from '@helpers/object/safeReplaceObject';
import applyMixins from '@helpers/applyMixins';
import {AppManager} from '@appManagers/manager';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import deepEqual from '@helpers/object/deepEqual';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import {NULL_PEER_ID} from '@appManagers/constants';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import {UsersContactsMixin} from '@appManagers/users/contacts';
import {UsersRequirementsAndStatusesMixin} from '@appManagers/users/requirementsAndStatuses';
export class AppUsersManager extends AppManager {
    constructor() {
        super(...arguments);
        this.clear = (init = false) => {
            if (!init) {
                for (const userId in this.users) {
                    // const userId = +userId;
                    if (!userId)
                        continue;
                    const peerId = userId.toPeerId();
                    if (!this.peersStorage.isPeerNeeded(peerId)) {
                        const user = this.users[userId];
                        this.modifyUsernamesCache(user, false);
                        this.storage.delete(userId);
                        delete this.users[userId];
                    }
                }
            }
            else {
                this.users = {};
                this.usernames = {};
                this.requirementsToContactPromises = new Map();
                this.requirementsToContactProcessing = false;
            }
            this.getTopPeersPromises = {};
            this.contactsIndex = this.createSearchIndex();
            this.contactsFillPromise = undefined;
            this.contactsList = new Set();
            this.updatedContactsList = false;
        };
        this.updateUsersStatuses = () => {
            const timestampNow = tsNow(true);
            for (const i in this.users) {
                const user = this.users[i];
                this.updateUserStatus(user, timestampNow);
            }
        };
    }
    after() {
        this.clear(true);
        setInterval(this.updateUsersStatuses, 60000);
        this.rootScope.addEventListener('state_synchronized', this.updateUsersStatuses);
        this.rootScope.addEventListener('peer_deleted', (peerId) => {
            this.appStateManager.getState().then((state) => {
                const recentSearch = state.recentSearch;
                if (!recentSearch)
                    return;
                const idx = recentSearch.indexOf(peerId);
                if (idx !== -1) {
                    recentSearch.splice(idx, 1);
                    this.peersStorage.releasePeer(peerId, 'recentSearch');
                    this.appStateManager.pushToState('recentSearch', recentSearch);
                }
            });
        });
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateUserStatus: (update) => {
                const userId = update.user_id;
                const user = this.users[userId];
                if (!user) {
                    return;
                }
                user.status = update.status;
                this.saveUserStatus(user.status);
                // user.sortStatus = this.getUserStatusForSort(user.status);
                this.mirrorUser(user);
                this.rootScope.dispatchEvent('user_update', userId);
                this.setUserToStateIfNeeded(user);
            },
            // updateUserPhoto: (update) => {
            //   const userId = update.user_id;
            //   const user = this.users[userId];
            //   if(user) {
            //     if((user.photo as UserProfilePhoto.userProfilePhoto)?.photo_id === (update.photo as UserProfilePhoto.userProfilePhoto)?.photo_id) {
            //       return;
            //     }
            //     this.forceUserOnline(userId, update.date);
            //     if(update.photo._ === 'userProfilePhotoEmpty') {
            //       delete user.photo;
            //     } else {
            //       user.photo = safeReplaceObject(user.photo, update.photo);
            //     }
            //     this.setUserToStateIfNeeded(user);
            //     this.rootScope.dispatchEvent('user_update', userId);
            //     this.rootScope.dispatchEvent('avatar_update', userId.toPeerId());
            //   } else console.warn('No user by id:', userId);
            // },
            updateUserName: (update) => {
                const userId = update.user_id;
                const user = this.users[userId];
                if (!user) {
                    return;
                }
                this.forceUserOnline(userId);
                this.saveApiUser(Object.assign(Object.assign({}, user), { first_name: update.first_name, last_name: update.last_name, username: undefined, usernames: update.usernames }), true);
            },
            updateUserEmojiStatus: (update) => {
                const userId = update.user_id;
                const user = this.users[userId];
                if (!user) {
                    return;
                }
                this.forceUserOnline(userId);
                this.saveApiUser(Object.assign(Object.assign({}, user), { emoji_status: update.emoji_status }), true);
            },
            updateRecentEmojiStatuses: () => {
                this.recentEmojiStatuses = undefined;
                this.getRecentEmojiStatuses();
            }
        });
        /* case 'updateContactLink':
        this.onContactUpdated(update.user_id, update.my_link._ === 'contactLinkContact');
        break; */
        return Promise.all([
            this.appStateManager.getState(),
            this.appStoragesManager.loadStorage('users')
        ]).then(([state, { results: users, storage }]) => {
            this.storage = storage;
            this.saveApiUsers(users);
            for (let i = 0, length = users.length; i < length; ++i) {
                const user = users[i];
                if (!user) {
                    continue;
                }
                if (state.contactsListCachedTime && (user.pFlags.contact || user.pFlags.mutual_contact)) {
                    this.pushContact(user.id);
                    if (!this.contactsFillPromise) {
                        this.contactsFillPromise = deferredPromise();
                        this.contactsFillPromise.resolve(this.contactsList);
                    }
                }
            }
            // const contactsList = state.contactsList;
            // if(Array.isArray(contactsList)) {
            //   contactsList.forEach((userId) => {
            //     this.pushContact(userId);
            //   });
            //   if(contactsList.length) {
            //     this.contactsFillPromise = deferredPromise();
            //     this.contactsFillPromise.resolve(this.contactsList);
            //   }
            // }
            const recentSearch = state.recentSearch || [];
            for (let i = 0, length = recentSearch.length; i < length; ++i) {
                this.peersStorage.requestPeer(recentSearch[i], 'recentSearch');
            }
            this.peersStorage.addEventListener('peerNeeded', (peerId) => {
                if (!this.appPeersManager.isUser(peerId)) {
                    return;
                }
                const userId = peerId.toUserId();
                if (!this.storage.getFromCache(userId)) {
                    this.storage.set({
                        [userId]: this.getUser(userId)
                    });
                }
            });
            this.peersStorage.addEventListener('peerUnneeded', (peerId) => {
                if (!this.appPeersManager.isUser(peerId)) {
                    return;
                }
                const userId = peerId.toUserId();
                if (this.storage.getFromCache(userId)) {
                    this.storage.delete(userId);
                }
            });
        });
    }
    indexMyself() {
        const userId = this.getSelf().id;
        this.contactsIndex.indexObject(userId, this.getUserSearchText(userId));
    }
    get userId() {
        return this.rootScope.myId.toUserId();
    }
    saveApiUsers(apiUsers, override) {
        if (!apiUsers || apiUsers.saved)
            return;
        apiUsers.saved = true;
        apiUsers.forEach((user) => this.saveApiUser(user, override));
    }
    modifyUsernamesCache(peer, save) {
        const usernames = getPeerActiveUsernames(peer);
        if (!usernames.length) {
            return;
        }
        const cleanedUsernames = usernames.map((username) => cleanUsername(username));
        if (save) {
            cleanedUsernames.forEach((searchUsername) => {
                this.usernames[searchUsername] = peer.id.toPeerId(peer._ !== 'user');
            });
        }
        else {
            cleanedUsernames.forEach((searchUsername) => {
                delete this.usernames[searchUsername];
            });
        }
    }
    setUsernameToCache(peer, oldPeer) {
        if (!oldPeer ||
            oldPeer.username !== peer.username ||
            !deepEqual(oldPeer.usernames, peer.usernames)) {
            this.modifyUsernamesCache(oldPeer, false);
            this.modifyUsernamesCache(peer, true);
            return true;
        }
        return false;
    }
    saveUserStatus(userStatus) {
        if (!userStatus) {
            return;
        }
        const saved = userStatus.saved;
        if (userStatus.expires && !saved) {
            userStatus.expires -= this.timeManager.getServerTimeOffset();
        }
        if (userStatus.was_online && !saved) {
            userStatus.was_online -= this.timeManager.getServerTimeOffset();
        }
        userStatus.saved = true;
    }
    saveApiUser(user, override) {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j;
        if (!user || user._ === 'userEmpty')
            return;
        const userId = user.id;
        const oldUser = this.users[userId];
        const previousCommunityId = (_a = oldUser === null || oldUser === void 0 ? void 0 : oldUser.linked_community_id) === null || _a === void 0 ? void 0 : _a.toChatId();
        // ! commented block can affect performance !
        // if(oldUser && !override) {
        //   console.log('saveApiUser same');
        //   return;
        // }
        (_b = user.pFlags) !== null && _b !== void 0 ? _b : (user.pFlags = {});
        if (user.pFlags.min && oldUser !== undefined) {
            return;
        }
        if (user.linked_community_id) {
            user.linked_community_id = user.linked_community_id.toChatId();
        }
        // * exclude from state
        // defineNotNumerableProperties(user, ['initials', 'num', 'rFirstName', 'rFullName', 'rPhone', 'sortName', 'sortStatus']);
        const changedUsername = this.setUsernameToCache(user, oldUser);
        if (!oldUser ||
            oldUser.sortName === undefined ||
            oldUser.first_name !== user.first_name ||
            oldUser.last_name !== user.last_name) {
            const fullName = user.first_name + (user.last_name ? ' ' + user.last_name : '');
            user.sortName = user.pFlags.deleted ? '' : cleanSearchText(fullName, false);
        }
        else {
            user.sortName = oldUser.sortName;
        }
        this.saveUserStatus(user.status);
        if (((_c = user.photo) === null || _c === void 0 ? void 0 : _c._) === 'userProfilePhotoEmpty') {
            delete user.photo;
        }
        // user.sortStatus = user.pFlags.bot ? -1 : this.getUserStatusForSort(user.status);
        // if(!user.username && user.usernames) {
        //   user.username = user.usernames.find((username) => username.pFlags.active).username;
        // }
        if (((_d = user.emoji_status) === null || _d === void 0 ? void 0 : _d._) === 'emojiStatusEmpty') {
            delete user.emoji_status;
        }
        const peerId = userId.toPeerId(false);
        if (oldUser === undefined) {
            this.users[userId] = user;
            this.mirrorUser(user);
        }
        else {
            const changedTitle = user.first_name !== oldUser.first_name ||
                user.last_name !== oldUser.last_name ||
                changedUsername;
            const oldPhotoId = (_e = oldUser.photo) === null || _e === void 0 ? void 0 : _e.photo_id;
            const newPhotoId = (_f = user.photo) === null || _f === void 0 ? void 0 : _f.photo_id;
            const changedPhoto = oldPhotoId !== newPhotoId;
            const changedEmojiStatus = ((_g = oldUser.emoji_status) === null || _g === void 0 ? void 0 : _g.document_id) !==
                ((_h = user.emoji_status) === null || _h === void 0 ? void 0 : _h.document_id);
            const changedPremium = oldUser.pFlags.premium !== user.pFlags.premium;
            const changedAnyBadge = changedPremium ||
                changedEmojiStatus ||
                oldUser.pFlags.verified !== user.pFlags.verified ||
                oldUser.pFlags.scam !== user.pFlags.scam ||
                oldUser.pFlags.fake !== user.pFlags.fake;
            /* if(user.pFlags.bot && user.bot_info_version !== oldUser.bot_info_version) {
      
            } */
            const wasContact = !!oldUser.pFlags.contact;
            const newContact = !!user.pFlags.contact;
            const storiesCallback = this.appStoriesManager.saveApiPeerStories(user, oldUser);
            safeReplaceObject(oldUser, user);
            this.mirrorUser(oldUser);
            this.rootScope.dispatchEvent('user_update', userId);
            if (wasContact !== newContact) {
                this.onContactUpdated(userId, newContact, wasContact);
            }
            storiesCallback === null || storiesCallback === void 0 ? void 0 : storiesCallback();
            if (changedPhoto) {
                this.rootScope.dispatchEvent('avatar_update', { peerId });
            }
            if (changedTitle || changedAnyBadge) {
                this.rootScope.dispatchEvent('peer_title_edit', { peerId });
            }
            if (changedEmojiStatus && user.pFlags.self) {
                this.rootScope.dispatchEvent('emoji_status_change');
            }
        }
        this.checkPremium(user, oldUser);
        if (user.pFlags.self) {
            this.contactsIndex.indexObject(userId, this.getUserSearchText(userId));
        }
        this.setUserToStateIfNeeded(user);
        const communityId = (_j = user.linked_community_id) === null || _j === void 0 ? void 0 : _j.toChatId();
        if (String(previousCommunityId || '') !== String(communityId || '')) {
            this.appCommunitiesManager.handlePeerLinkedCommunityUpdate({
                peerId,
                previousCommunityId,
                communityId
            });
        }
    }
    mirrorUser(user) {
        MTProtoMessagePort.getInstance().invokeVoid('mirror', {
            name: 'peers',
            key: '' + user.id,
            value: user,
            accountNumber: this.getAccountNumber()
        });
    }
    checkPremium(user, oldUser) {
        if (user.pFlags.self) {
            const isPremium = !!user.pFlags.premium;
            if (this.rootScope.premium !== isPremium) {
                this.rootScope.dispatchEvent('premium_toggle_private', { isNew: !oldUser, isPremium });
            }
        }
    }
    setUserToStateIfNeeded(user) {
        if (this.peersStorage.isPeerNeeded(user.id.toPeerId())) {
            this.storage.set({
                [user.id]: user
            });
        }
    }
    isUserOnlineVisible(id) {
        return this.getUserStatusForSort(id) > 3;
    }
    getUserStatusForSort(status) {
        if (typeof (status) !== 'object') {
            const user = this.getUser(status);
            status = user === null || user === void 0 ? void 0 : user.status;
        }
        if (status) {
            const expires = status._ === 'userStatusOnline' ? status.expires : (status._ === 'userStatusOffline' ? status.was_online : 0);
            if (expires) {
                return expires;
            }
            /* const timeNow = tsNow(true);
            switch(status._) {
              case 'userStatusRecently':
                return timeNow - 86400 * 3;
              case 'userStatusLastWeek':
                return timeNow - 86400 * 7;
              case 'userStatusLastMonth':
                return timeNow - 86400 * 30;
            } */
            switch (status._) {
                case 'userStatusRecently':
                    return 3;
                case 'userStatusLastWeek':
                    return 2;
                case 'userStatusLastMonth':
                    return 1;
            }
        }
        return 0;
    }
    getUser(id) {
        if (isObject(id)) {
            return id;
        }
        return this.users[id];
    }
    getUsers() {
        return this.users;
    }
    setLinkedCommunityId(userId, communityId) {
        var _a;
        const user = this.users[userId];
        communityId = communityId === null || communityId === void 0 ? void 0 : communityId.toChatId();
        if (!user || String(user.linked_community_id || '') === String(communityId || '')) {
            return false;
        }
        const previousCommunityId = (_a = user.linked_community_id) === null || _a === void 0 ? void 0 : _a.toChatId();
        if (communityId) {
            user.linked_community_id = communityId;
        }
        else {
            delete user.linked_community_id;
        }
        this.mirrorUser(user);
        this.rootScope.dispatchEvent('user_update', userId);
        this.appCommunitiesManager.handlePeerLinkedCommunityUpdate({
            peerId: userId.toPeerId(false),
            previousCommunityId,
            communityId
        });
        if (this.peersStorage.isPeerNeeded(userId.toPeerId(false))) {
            this.storage.set({
                [userId]: user
            });
        }
        return true;
    }
    getUserStatus(id) {
        return this.isRegularUser(id) && !this.users[id].pFlags.self ? this.users[id].status : undefined;
    }
    getApiUsers(userIds) {
        return this.apiManager.invokeApi('users.getUsers', {
            id: userIds.map((userId) => {
                if(!isObject(userId)) {
                    return this.getUserInput(userId);
                }
                if(!userId.peer && userId.peerId !== undefined) {
                    const next = {...userId, peer: this.appPeersManager.getInputPeerById(userId.peerId)};
                    delete next.peerId;
                    return next;
                }
                return userId;
            })
        }).then((users) => {
            this.saveApiUsers(users);
            return users;
        });
    }
    getSelf() {
        return this.getUser(this.userId);
    }
    isBot(id) {
        return this.users[id] && !!this.users[id].pFlags.bot;
    }
    isBotforum(id) {
        return this.users[id] && !!this.users[id].pFlags.bot_forum_view;
    }
    canManageBotforumTopics(id) {
        return this.users[id] && !!this.users[id].pFlags.bot_forum_can_manage_topics;
    }
    isAttachMenuBot(id) {
        return this.isBot(id) && !!this.users[id].pFlags.bot_attach_menu;
    }
    isContact(id) {
        return this.contactsList.has(id) || !!(this.users[id] && this.users[id].pFlags.contact);
    }
    isRegularUser(id) {
        const user = this.users[id];
        return user && !this.isBot(id) && !user.pFlags.deleted && !user.pFlags.support;
    }
    isNonContactUser(id) {
        return this.isRegularUser(id) && !this.isContact(id) && id !== this.userId;
    }
    isPremium(id) {
        var _a;
        const user = this.users[id];
        return !!((_a = user === null || user === void 0 ? void 0 : user.pFlags) === null || _a === void 0 ? void 0 : _a.premium);
    }
    isDeleted(id) {
        var _a;
        const user = this.users[id];
        return !!((_a = user === null || user === void 0 ? void 0 : user.pFlags) === null || _a === void 0 ? void 0 : _a.deleted);
    }
    hasUser(id, allowMin) {
        const user = this.users[id];
        return isObject(user) && (allowMin || !user.pFlags.min);
    }
    canEdit(id) {
        var _a, _b;
        return this.userId === id || this.isContact(id) || !!((_b = (_a = this.users[id]) === null || _a === void 0 ? void 0 : _a.pFlags) === null || _b === void 0 ? void 0 : _b.bot_can_edit);
    }
    getUserString(id) {
        const user = this.getUser(id);
        return 'u' + id + (user.access_hash ? '_' + user.access_hash : '');
    }
    getUserId(userId) {
        const peerId = getPeerId(userId);
        if (peerId) {
            return peerId.toUserId();
        }
        return (isObject(userId) && userId._ === 'inputUserSelf' && this.getSelf().id) || NULL_PEER_ID;
    }
    getUserInput(id) {
        const user = this.getUser(id);
        if (!id || user?.pFlags?.self) {
            return { _: 'inputUserSelf' };
        }
        return {
            _: 'inputUser',
            user_id: id,
            access_hash: user?.access_hash
        };
    }
    getUserInputPeer(id) {
        const user = this.getUser(id);
        // ! do not use it, there are places that don't support it. need explicit peer id
        // if(user.pFlags?.self) {
        //   return {_: 'inputPeerSelf'};
        // }
        return {
            _: 'inputPeerUser',
            user_id: id,
            access_hash: user?.access_hash
        };
    }
    getContactMediaInput(id) {
        const user = this.getUser(id);
        return {
            _: 'inputMediaContact',
            first_name: user.first_name,
            last_name: user.last_name,
            phone_number: user.phone,
            vcard: '',
            user_id: id
        };
    }
    updateUserStatus(user, timestampNow = tsNow(true)) {
        if (user.status &&
            user.status._ === 'userStatusOnline' &&
            user.status.expires < timestampNow) {
            user.status = { _: 'userStatusOffline', was_online: user.status.expires };
            this.mirrorUser(user);
            this.rootScope.dispatchEvent('user_update', user.id);
            this.setUserToStateIfNeeded(user);
        }
    }
    forceUserOnline(id, eventTimestamp) {
        if (this.isBot(id)) {
            return;
        }
        const timestamp = tsNow(true);
        const onlineTimeFor = 60;
        if (eventTimestamp) {
            if ((timestamp - eventTimestamp) >= onlineTimeFor) {
                return;
            }
        }
        else if (this.apiUpdatesManager.updatesState.syncLoading) {
            return;
        }
        const user = this.getUser(id);
        if ((user === null || user === void 0 ? void 0 : user.status) &&
            user.status._ !== 'userStatusOnline' &&
            user.status._ !== 'userStatusEmpty' &&
            !user.pFlags.support &&
            !user.pFlags.deleted) {
            user.status = {
                _: 'userStatusOnline',
                expires: timestamp + onlineTimeFor
            };
            // user.sortStatus = this.getUserStatusForSort(user.status);
            this.mirrorUser(user);
            this.rootScope.dispatchEvent('user_update', id);
            this.setUserToStateIfNeeded(user);
        }
    }
}

applyMixins(AppUsersManager, [UsersContactsMixin, UsersRequirementsAndStatusesMixin]);
