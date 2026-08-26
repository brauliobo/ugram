/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import filterUnique from '@helpers/array/filterUnique';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import deferredPromise from '@helpers/cancellablePromise';
import cleanSearchText from '@helpers/cleanSearchText';
import cleanUsername from '@helpers/cleanUsername';
import tsNow from '@helpers/tsNow';
import isObject from '@helpers/object/isObject';
import safeReplaceObject from '@helpers/object/safeReplaceObject';
import parseEntities from '@lib/richTextProcessor/parseEntities';
import wrapUrl from '@lib/richTextProcessor/wrapUrl';
import SearchIndex from '@lib/searchIndex';
import { AppManager } from '@appManagers/manager';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import canSendToUser from '@appManagers/utils/users/canSendToUser';
import deepEqual from '@helpers/object/deepEqual';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import callbackify from '@helpers/callbackify';
import { NULL_PEER_ID } from '@appManagers/constants';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import pause from '@helpers/schedulers/pause';
import getDocumentInput from '@appManagers/utils/docs/getDocumentInput';
const SEARCH_OPTIONS = {
    clearBadChars: true,
    ignoreCase: true,
    latinize: true,
    includeTag: true
};
const TOP_PEER_CATEGORIES = new Set([
    'bots_pm',
    'bots_inline',
    'correspondents',
    'groups',
    'channels',
    'phone_calls',
    'forward_users',
    'forward_chats',
    'bots_app',
    'bots_guestchat'
]);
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
    onContactsModified(fromServer) {
        // const contactsList = [...this.contactsList];
        // this.appStateManager.pushToState('contactsList', contactsList);
        if (fromServer) {
            this.appStateManager.pushToState('contactsListCachedTime', tsNow(true));
        }
    }
    pushRecentSearch(peerId) {
        return this.appStateManager.getState().then((state) => {
            const recentSearch = state.recentSearch || [];
            if (recentSearch[0] !== peerId) {
                indexOfAndSplice(recentSearch, peerId);
                recentSearch.unshift(peerId);
                if (recentSearch.length > 20) {
                    recentSearch.length = 20;
                }
                this.appStateManager.pushToState('recentSearch', recentSearch);
                for (const peerId of recentSearch) {
                    this.peersStorage.requestPeer(peerId, 'recentSearch');
                }
            }
        });
    }
    clearRecentSearch() {
        return this.appStateManager.getState().then((state) => {
            const recentSearch = state.recentSearch || [];
            for (const peerId of recentSearch) {
                this.peersStorage.releasePeer(peerId, 'recentSearch');
            }
            recentSearch.length = 0;
            this.appStateManager.pushToState('recentSearch', recentSearch);
        });
    }
    fillContacts() {
        var _a;
        if (this.contactsFillPromise && this.updatedContactsList) {
            return {
                cached: this.contactsFillPromise.isFulfilled,
                promise: this.contactsFillPromise
            };
        }
        this.updatedContactsList = true;
        const promise = deferredPromise();
        this.apiManager.invokeApi('contacts.getContacts').then((result) => {
            if (result._ === 'contacts.contacts') {
                this.contactsList.clear();
                this.saveApiUsers(result.users);
                result.contacts.forEach((contact) => {
                    this.pushContact(contact.user_id);
                });
                this.onContactsModified(true);
                this.contactsFillPromise = promise;
            }
            promise.resolve(this.contactsList);
        }, () => {
            this.updatedContactsList = false;
        });
        return {
            cached: (_a = this.contactsFillPromise) === null || _a === void 0 ? void 0 : _a.isFulfilled,
            promise: this.contactsFillPromise || (this.contactsFillPromise = promise)
        };
    }
    resolveUsername(username) {
        if (username[0] === '@') {
            username = username.slice(1);
        }
        username = username.toLowerCase();
        const peerId = this.usernames[username];
        const peer = peerId && this.appPeersManager.getPeer(peerId);
        if (peer && !peer.pFlags.min) {
            return peer;
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'contacts.resolveUsername',
            params: { username },
            processResult: (resolvedPeer) => this.processResolvedPeer(resolvedPeer)
        });
    }
    resolveUserByUsername(username) {
        return callbackify(this.resolveUsername(username), (peer) => {
            return (peer === null || peer === void 0 ? void 0 : peer._) === 'user' ? peer : undefined;
        });
    }
    processResolvedPeer(resolvedPeer) {
        this.saveApiUsers(resolvedPeer.users);
        this.appChatsManager.saveApiChats(resolvedPeer.chats);
        return this.appPeersManager.getPeer(getPeerId(resolvedPeer.peer));
    }
    resolvePhone(phone) {
        return this.apiManager.invokeApi('contacts.resolvePhone', { phone }).then((resolvedPeer) => {
            return this.processResolvedPeer(resolvedPeer);
        });
    }
    // One-time `t.me/contact/<token>` link to add the current user as a contact —
    // used by the My QR popup when you have no username (mirrors iOS).
    exportContactToken() {
        return this.apiManager.invokeApiSingle('contacts.exportContactToken', {});
    }
    importContactToken(token) {
        return this.apiManager.invokeApi('contacts.importContactToken', {token}).then((user) => {
            this.saveApiUser(user);
            this.onContactUpdated(user.id, true);
            return user;
        });
    }
    acceptContact(userId) {
        return this.apiManager.invokeApi('contacts.acceptContact', {
            id: this.getUserInput(userId)
        }).then((updates) => {
            this.apiUpdatesManager.processUpdateMessage(updates, {override: true});
            this.onContactUpdated(userId, true);
            return updates;
        });
    }
    getStatuses() {
        return this.apiManager.invokeApiSingle('contacts.getStatuses').then((statuses) => {
            statuses.forEach(({user_id: userId, status}) => {
                const user = this.getUser(userId);
                if (!user) {
                    return;
                }
                user.status = status;
                this.saveUserStatus(status);
                this.rootScope.dispatchEvent('user_update', userId);
                this.setUserToStateIfNeeded(user);
            });
            return statuses;
        });
    }
    getSavedContacts() {
        return this.apiManager.invokeApiSingle('contacts.getSaved');
    }
    resetSavedContacts() {
        return this.apiManager.invokeApiSingle('contacts.resetSaved');
    }
    deleteContactsByPhones(phones) {
        return this.apiManager.invokeApi('contacts.deleteByPhones', {phones});
    }
    getContactIds(hash = 0) {
        return this.apiManager.invokeApiSingle('contacts.getContactIDs', {hash});
    }
    setBlocked(peerIds, limit = 0, blockMyStoriesFrom) {
        const ids = peerIds.map((peerId) => this.appPeersManager.getInputPeerById(peerId));
        return this.apiManager.invokeApi('contacts.setBlocked', {
            flags: blockMyStoriesFrom === undefined ? 0 : 1,
            my_stories_from: blockMyStoriesFrom === undefined ? undefined : !!blockMyStoriesFrom,
            id: ids,
            limit
        }).then((result) => {
            peerIds.forEach((peerId) => {
                this.apiUpdatesManager.processLocalUpdate({
                    _: 'updatePeerBlocked',
                    peer_id: this.appPeersManager.getOutputPeer(peerId),
                    pFlags: {blocked: true}
                });
            });
            return result;
        });
    }
    pushContact(id) {
        this.contactsList.add(id);
        this.contactsIndex.indexObject(id, this.getUserSearchText(id));
        this.peersStorage.requestPeer(id.toPeerId(), 'contact');
    }
    popContact(id) {
        this.contactsList.delete(id);
        this.contactsIndex.indexObject(id, ''); // delete search index
        this.peersStorage.releasePeer(id.toPeerId(), 'contact');
    }
    getUserSearchText(id) {
        const user = this.users[id];
        if (!user) {
            return '';
        }
        const arr = [
            user.first_name,
            user.last_name,
            user.phone,
            ...getPeerActiveUsernames(user),
            // user.pFlags.self ? I18n.format('SavedMessages', true) : '',
            user.pFlags.self ? 'Saved Messages' : ''
        ];
        return arr.filter(Boolean).join(' ');
    }
    getContacts(query, includeSaved = false, sortBy = 'name') {
        const contactListPromise = this.fillContacts().promise;
        return Promise.all([
            contactListPromise,
            sortBy === 'rating' && this.getTopPeers('correspondents')
        ]).then(([_contactsList, topPeers]) => {
            let contactsList = [..._contactsList];
            if (query) {
                const results = this.contactsIndex.search(query);
                const filteredContactsList = [...contactsList].filter((id) => results.has(id));
                contactsList = filteredContactsList;
            }
            if (sortBy === 'name') {
                contactsList.sort((userId1, userId2) => {
                    const sortName1 = (this.users[userId1] || {}).sortName || '';
                    const sortName2 = (this.users[userId2] || {}).sortName || '';
                    return sortName1.localeCompare(sortName2);
                });
            }
            else if (sortBy === 'online') {
                contactsList.sort((userId1, userId2) => {
                    const status1 = this.getUserStatusForSort(this.getUser(userId1).status);
                    const status2 = this.getUserStatusForSort(this.getUser(userId2).status);
                    return status2 - status1;
                });
            }
            else if (sortBy === 'rating') {
                if (!query.trim().replace(/@/g, ''))
                    contactsList = topPeers.map((peer) => peer.id.toUserId());
                else {
                    const ratingMap = new Map(topPeers.map((peer) => [peer.id.toUserId(), peer.rating]));
                    contactsList.sort((userId1, userId2) => {
                        const rating1 = ratingMap.get(userId1) || 0;
                        const rating2 = ratingMap.get(userId2) || 0;
                        return rating2 - rating1;
                    });
                }
            }
            const myUserId = this.userId;
            indexOfAndSplice(contactsList, myUserId);
            if (includeSaved) {
                if (this.testSelfSearch(query)) {
                    contactsList.unshift(myUserId);
                }
            }
            return contactsList;
        });
    }
    getContactsPeerIds(query, includeSaved, sortBy, limit) {
        return this.getContacts(query, includeSaved, sortBy).then((userIds) => {
            const peerIds = userIds.map((userId) => userId.toPeerId(false));
            if (limit) {
                return peerIds.slice(0, limit);
            }
            return peerIds;
        });
    }
    toggleBlock(peerId, block, blockMyStoriesFrom) {
        return this.apiManager.invokeApiSingle(block ? 'contacts.block' : 'contacts.unblock', {
            id: this.appPeersManager.getInputPeerById(peerId),
            my_stories_from: blockMyStoriesFrom === undefined ? undefined : true
        }).then(() => {
            this.apiUpdatesManager.processLocalUpdate({
                _: 'updatePeerBlocked',
                peer_id: this.appPeersManager.getOutputPeer(peerId),
                pFlags: {
                    blocked: block || undefined,
                    blocked_my_stories_from: blockMyStoriesFrom || undefined
                }
            });
            this.appProfileManager.refreshPeerSettingsIfNeeded(peerId);
        });
    }
    testSelfSearch(query) {
        const user = this.getSelf();
        const index = this.createSearchIndex();
        index.indexObject(user.id, this.getUserSearchText(user.id));
        return index.search(query).has(user.id);
    }
    createSearchIndex() {
        return new SearchIndex(SEARCH_OPTIONS);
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
        return this.isRegularUser(id) && !this.users[id].pFlags.self && this.users[id].status;
    }
    getApiUsers(userIds) {
        return this.apiManager.invokeApi('users.getUsers', {
            id: userIds.map((userId) => isObject(userId) ? userId : this.getUserInput(userId))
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
        if (!id || (user.pFlags && user.pFlags.self)) {
            return { _: 'inputUserSelf' };
        }
        return {
            _: 'inputUser',
            user_id: id,
            access_hash: user.access_hash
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
            access_hash: user.access_hash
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
            this.rootScope.dispatchEvent('user_update', id);
            this.setUserToStateIfNeeded(user);
        }
    }
    importContact(first_name, last_name, phone) {
        return this.importContacts([{
                first_name,
                last_name,
                phones: [phone]
            }]).then((userIds) => {
            if (!userIds.length) {
                const error = new Error();
                error.type = 'NO_USER';
                throw error;
            }
            return userIds[0];
        });
    }
    importContacts(contacts) {
        const inputContacts = [];
        for (let i = 0; i < contacts.length; ++i) {
            for (let j = 0; j < contacts[i].phones.length; ++j) {
                inputContacts.push({
                    _: 'inputPhoneContact',
                    client_id: (i << 16 | j).toString(10),
                    phone: contacts[i].phones[j],
                    first_name: contacts[i].first_name,
                    last_name: contacts[i].last_name
                });
            }
        }
        return this.apiManager.invokeApi('contacts.importContacts', {
            contacts: inputContacts
        }).then((importedContactsResult) => {
            this.saveApiUsers(importedContactsResult.users);
            const userIds = importedContactsResult.imported.map((importedContact) => {
                this.onContactUpdated(importedContact.user_id, true);
                return importedContact.user_id;
            });
            return userIds;
        });
    }
    getTopPeers(type) {
        if (this.getTopPeersPromises[type])
            return this.getTopPeersPromises[type];
        return this.getTopPeersPromises[type] = this.appStateManager.getState().then((state) => {
            const cached = state.topPeersCache[type];
            if (cached && (cached.cachedTime + 86400e3) > Date.now() && cached.peers) { // * fix deleted peer
                return cached.peers.filter((topPeer) => this.appPeersManager.getPeer(topPeer.id));
            }
            return this.apiManager.invokeApi('contacts.getTopPeers', {
                [type]: true,
                offset: 0,
                limit: 30,
                hash: '0'
            }).then((result) => {
                let topPeers = [];
                if (result._ === 'contacts.topPeers') {
                    // console.log(result);
                    this.saveApiUsers(result.users);
                    this.appChatsManager.saveApiChats(result.chats);
                    if (result.categories.length) {
                        topPeers = result.categories[0].peers.map((topPeer) => {
                            const peerId = getPeerId(topPeer.peer);
                            this.peersStorage.requestPeer(peerId, 'topPeer');
                            return { id: peerId, rating: topPeer.rating };
                        });
                    }
                }
                state.topPeersCache[type] = {
                    peers: topPeers,
                    cachedTime: Date.now()
                };
                this.appStateManager.pushToState('topPeersCache', state.topPeersCache);
                return topPeers;
            });
        });
    }
    editCloseFriends(userIds) {
        const id = userIds.map((userId) => typeof userId === 'object' ? userId.id : userId);
        return this.apiManager.invokeApi('contacts.editCloseFriends', { id }).then((result) => {
            if (result._ !== 'boolFalse') {
                this.rootScope.dispatchEvent('close_friends_update', id);
            }
            return result;
        });
    }
    resetTopPeerRating(category, peerId) {
        const categoryType = typeof category === 'string' ? category : category?._;
        const categoryName = categoryType && categoryType.replace(/^topPeerCategory/, '').replace(/[A-Z]/g, (letter) => '_' + letter.toLowerCase()).replace(/^_/, '');
        if (!TOP_PEER_CATEGORIES.has(categoryName)) {
            throw new Error('Unsupported top-peer category');
        }
        const topPeerCategory = typeof category === 'string' ? {
            _: category.startsWith('topPeerCategory') ? category : 'topPeerCategory' + categoryName.split('_').map((part) => part[0].toUpperCase() + part.slice(1)).join('')
        } : category;
        return this.apiManager.invokeApi('contacts.resetTopPeerRating', {
            category: topPeerCategory,
            peer: this.appPeersManager.getInputPeerById(peerId)
        }).then((result) => {
            if (result._ !== 'boolFalse') {
                this.getTopPeersPromises = {};
                this.rootScope.dispatchEvent('top_peers_update', { category: categoryName, peerId });
            }
            return result;
        });
    }
    async toggleTopPeers(enabled) {
        const result = await this.apiManager.invokeApi('contacts.toggleTopPeers', { enabled });
        if (result._ !== 'boolFalse') {
            this.getTopPeersPromises = {};
            const state = await this.appStateManager.getState();
            state.topPeersCache = {};
            await this.appStateManager.pushToState('topPeersCache', state.topPeersCache);
            this.rootScope.dispatchEvent('top_peers_toggle', enabled);
        }
        return result;
    }
    getBlocked(offset = 0, limit = 0) {
        return this.apiManager.invokeApiSingle('contacts.getBlocked', { offset, limit }).then((contactsBlocked) => {
            this.saveApiUsers(contactsBlocked.users);
            this.appChatsManager.saveApiChats(contactsBlocked.chats);
            const count = contactsBlocked._ === 'contacts.blocked' ? contactsBlocked.users.length + contactsBlocked.chats.length : contactsBlocked.count;
            const peerIds = contactsBlocked.users.map((u) => u.id.toPeerId()).concat(contactsBlocked.chats.map((c) => c.id.toPeerId(true)));
            return { count, peerIds };
        });
    }
    getLocated(lat, long, accuracy_radius, background = false, self_expires = 0) {
        const geo_point = {
            _: 'inputGeoPoint',
            lat,
            long,
            accuracy_radius
        };
        return this.apiManager.invokeApi('contacts.getLocated', {
            geo_point,
            background
        }).then((updates) => {
            this.apiUpdatesManager.processUpdateMessage(updates);
            return updates;
        });
    }
    /* public searchContacts(query: string, limit = 20) {
      return Promise.all([
        this.getContacts(query),
        apiManager.invokeApi('contacts.search', {
          q: query,
          limit
        })
      ]).then((results) => {
        const [myContacts, peers] = results;
  
        this.saveApiUsers(peers.users);
        appChatsManager.saveApiChats(peers.chats);
  
        // * contacts.search returns duplicates in my_results
        const myResults = new Set(myContacts.concat(peers.my_results.map((p) => appPeersManager.getPeerID(p))));
  
        const out = {
          my_results: [...myResults].slice(0, limit),
          results: peers.results.map((p) => appPeersManager.getPeerID(p))
        };
  
        return out;
      });
    } */
    searchContacts(query, limit = 20) {
        // handle 't.me/username' as 'username'
        const entities = parseEntities(query);
        if (entities.length && entities[0].length === query.trim().length && entities[0]._ === 'messageEntityUrl') {
            try {
                const url = new URL(wrapUrl(query).url);
                const path = url.pathname.slice(1);
                if (path) {
                    query = path;
                }
            }
            catch (err) { }
        }
        return this.apiManager.invokeApiCacheable('contacts.search', {
            q: query,
            limit
        }, { cacheSeconds: 60 }).then((peers) => {
            this.saveApiUsers(peers.users);
            this.appChatsManager.saveApiChats(peers.chats);
            const out = {
                my_results: filterUnique(peers.my_results.map((p) => getPeerId(p))), // ! contacts.search returns duplicates in my_results
                results: peers.results.map((p) => getPeerId(p))
            };
            return out;
        });
    }
    onContactUpdated(userId, isContact, curIsContact = this.isContact(userId)) {
        if (isContact !== curIsContact) {
            if (isContact) {
                this.pushContact(userId);
            }
            else {
                this.popContact(userId);
            }
            this.onContactsModified();
            this.rootScope.dispatchEvent('contacts_update', userId);
        }
    }
    updateUsername(username) {
        return this.apiManager.invokeApi('account.updateUsername', {
            username
        }).then((user) => {
            this.saveApiUser(user);
        });
    }
    setUserStatus(userId, offline) {
        if (this.isBot(userId)) {
            return;
        }
        const user = this.users[userId];
        if (user) {
            const status = offline ? {
                _: 'userStatusOffline',
                was_online: tsNow(true)
            } : {
                _: 'userStatusOnline',
                expires: tsNow(true) + 50
            };
            user.status = status;
            // user.sortStatus = this.getUserStatusForSort(user.status);
            this.rootScope.dispatchEvent('user_update', userId);
            this.setUserToStateIfNeeded(user);
        }
    }
    updateMyOnlineStatus(offline) {
        const hideOnline = this.appUgramManager.shouldSuppressOnline();
        const nextOffline = hideOnline || offline;
        this.setUserStatus(this.getSelf().id, nextOffline);
        return this.apiManager.invokeApiSingle('account.updateStatus', { offline: nextOffline });
    }
    addContact(userId, first_name, last_name, phone, addPhonePrivacyException) {
        /* if(!userId) {
          return this.importContacts([{
            first_name,
            last_name,
            phones: [phone]
          }]);
        } */
        return this.apiManager.invokeApi('contacts.addContact', {
            id: this.getUserInput(userId),
            first_name,
            last_name,
            phone,
            add_phone_privacy_exception: addPhonePrivacyException
        }).then((updates) => {
            this.apiUpdatesManager.processUpdateMessage(updates, { override: true });
            this.appProfileManager.refreshPeerSettingsIfNeeded(userId.toPeerId(false));
            this.onContactUpdated(userId, true);
        });
    }
    deleteContacts(userIds) {
        return this.apiManager.invokeApi('contacts.deleteContacts', {
            id: userIds.map((userId) => this.getUserInput(userId))
        }).then((updates) => {
            this.apiUpdatesManager.processUpdateMessage(updates, { override: true });
            userIds.forEach((userId) => {
                this.onContactUpdated(userId, false);
            });
        });
    }
    checkUsername(username) {
        return this.apiManager.invokeApi('account.checkUsername', { username });
    }
    canSendToUser(userId) {
        return canSendToUser(this.getUser(userId)) /*  && !this.appProfileManager.isCachedUserBlocked(userId) */;
    }
    getCommonChats(userId, limit = 100, maxId) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'messages.getCommonChats',
            params: {
                user_id: this.getUserInput(userId),
                limit,
                max_id: maxId !== null && maxId !== void 0 ? maxId : 0
            },
            processResult: (messagesChats) => {
                this.appChatsManager.saveApiChats(messagesChats.chats);
                return messagesChats;
            }
        });
    }
    getSavedMusicByID(userId, documents) {
        return this.apiManager.invokeApi('users.getSavedMusicByID', {
            id: this.getUserInput(userId),
            documents: documents.map((document) => document._ === 'inputDocument' ? document : getDocumentInput(document))
        }).then((result) => {
            result.documents.forEach((document) => this.appDocsManager.saveDoc(document, {type: 'savedMusic'}));
            return result;
        });
    }
    updateEmojiStatus(emojiStatus) {
        return this.apiManager.invokeApi('account.updateEmojiStatus', {
            emoji_status: emojiStatus
        }).then(() => {
            this.apiUpdatesManager.processLocalUpdate({
                _: 'updateUserEmojiStatus',
                user_id: this.getSelf().id,
                emoji_status: emojiStatus
            });
        });
    }
    getDefaultEmojiStatuses() {
        var _a;
        return (_a = this.defaultEmojiStatuses) !== null && _a !== void 0 ? _a : (this.defaultEmojiStatuses = this.apiManager.invokeApiSingleProcess({
            method: 'account.getDefaultEmojiStatuses',
            processResult: (emojiStatuses) => this.defaultEmojiStatuses = emojiStatuses
        }));
    }
    getRecentEmojiStatuses() {
        var _a;
        return (_a = this.recentEmojiStatuses) !== null && _a !== void 0 ? _a : (this.recentEmojiStatuses = this.apiManager.invokeApiSingleProcess({
            method: 'account.getRecentEmojiStatuses',
            processResult: (emojiStatuses) => this.recentEmojiStatuses = emojiStatuses
        }));
    }
    getRequirementToContact(userId, onlyCached) {
        const user = this.getUser(userId);
        const empty = { _: 'requirementToContactEmpty' };
        if (!user) {
            return empty;
        }
        if (user.pFlags.self) {
            return empty;
        }
        if (!user.send_paid_messages_stars && (!user.pFlags.contact_require_premium || this.rootScope.premium)) {
            return empty;
        }
        const userFull = this.appProfileManager.getCachedFullUser(userId);
        if (userFull) {
            if (userFull.pFlags.contact_require_premium && !this.rootScope.premium) {
                return { _: 'requirementToContactPremium' };
            }
            else if (userFull.send_paid_messages_stars) {
                return { _: 'requirementToContactPaidMessages', stars_amount: userFull.send_paid_messages_stars };
            }
            else {
                return empty;
            }
        }
        const historyStorage = this.appMessagesManager.getHistoryStorage(userId.toPeerId(false));
        if (historyStorage.count && !user.send_paid_messages_stars) {
            return empty;
        }
        if (onlyCached) {
            return;
        }
        return this.fetchRequirementToContact(userId);
    }
    fetchRequirementToContact(userId) {
        let promise = this.requirementsToContactPromises.get(userId);
        if (!promise) {
            this.requirementsToContactPromises.set(userId, promise = deferredPromise());
        }
        this.getRequirementsToContact();
        return promise;
    }
    updateCachedUserFullStarsAmount(userId, starsAmount) {
        this.appProfileManager.modifyCachedFullUser(userId, (userFull) => {
            userFull.send_paid_messages_stars = starsAmount;
        });
    }
    /**
     * The amount of stars necessary to be paid for every message if the target user had enabled it
     */
    getStarsAmount(userId, forceFetch = false, onlyCached = false) {
        const requirementResult = forceFetch ? this.fetchRequirementToContact(userId) : this.getRequirementToContact(userId, onlyCached);
        return callbackify(requirementResult, (requirement) => {
            const starsAmount = (requirement === null || requirement === void 0 ? void 0 : requirement._) === 'requirementToContactPaidMessages' ? Number(requirement.stars_amount) : undefined;
            return starsAmount;
        });
    }
    getRequirementsToContact() {
        if (this.requirementsToContactProcessing) {
            return;
        }
        this.requirementsToContactProcessing = true;
        pause(0).then(() => {
            const userIds = [...this.requirementsToContactPromises.keys()];
            this.apiManager.invokeApi('users.getRequirementsToContact', {
                id: userIds.map((userId) => this.getUserInput(userId))
            }).then((result) => {
                result.forEach((requirement, index) => {
                    // * not sure if it's needed, but just in case
                    if (requirement._ === 'requirementToContactPremium' && this.rootScope.premium) {
                        requirement = { _: 'requirementToContactEmpty' };
                    }
                    const userId = userIds[index];
                    const promise = this.requirementsToContactPromises.get(userId);
                    promise.resolve(requirement);
                    this.requirementsToContactPromises.delete(userId);
                });
            }).finally(() => {
                this.requirementsToContactProcessing = false;
                if (this.requirementsToContactPromises.size) {
                    this.getRequirementsToContact();
                }
            });
        });
    }
    async getPaidMessagesRevenue({ userId, parentPeerId }) {
        const revenue = await this.apiManager.invokeApi('account.getPaidMessagesRevenue', {
            user_id: this.getUserInput(userId),
            parent_peer: parentPeerId ? this.appPeersManager.getInputPeerById(parentPeerId) : undefined
        });
        return +revenue.stars_amount;
    }
    async toggleNoPaidMessagesException({ userId, refundCharged, requirePayment, parentPeerId }) {
        const result = await this.apiManager.invokeApi('account.toggleNoPaidMessagesException', {
            user_id: this.getUserInput(userId),
            refund_charged: refundCharged,
            require_payment: requirePayment,
            parent_peer: parentPeerId ? this.appPeersManager.getInputPeerById(parentPeerId) : undefined
        });
        if (parentPeerId) {
            this.apiUpdatesManager.processLocalUpdate({
                _: 'updateMonoForumNoPaidException',
                channel_id: parentPeerId.toChatId(),
                pFlags: !requirePayment ? {
                    exception: true
                } : {},
                saved_peer_id: this.appPeersManager.getOutputPeer(userId.toPeerId())
            });
        }
        return result;
    }
}
