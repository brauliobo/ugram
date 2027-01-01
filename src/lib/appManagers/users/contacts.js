import filterUnique from '@helpers/array/filterUnique';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import deferredPromise from '@helpers/cancellablePromise';
import tsNow from '@helpers/tsNow';
import {parseEntities} from '@/backends/telegram/richText';
import {withUrlProtocol} from '@lib/richTextProcessor/matchUrlProtocol';
import SearchIndex from '@lib/searchIndex';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import callbackify from '@helpers/callbackify';
import {isOfflineError} from '@lib/mtproto/offlineError';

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

export class UsersContactsMixin {
  onContactsModified(fromServer) {
    if(fromServer) {
      this.appStateManager.pushToState('contactsListCachedTime', tsNow(true));
    }
  }

  pushRecentSearch(peerId) {
    return this.appStateManager.getState().then((state) => {
      const recentSearch = state.recentSearch || [];
      if(recentSearch[0] !== peerId) {
        indexOfAndSplice(recentSearch, peerId);
        recentSearch.unshift(peerId);
        if(recentSearch.length > 20) {
          recentSearch.length = 20;
        }
        this.appStateManager.pushToState('recentSearch', recentSearch);
        for(const peerId of recentSearch) {
          this.peersStorage.requestPeer(peerId, 'recentSearch');
        }
      }
    });
  }

  clearRecentSearch() {
    return this.appStateManager.getState().then((state) => {
      const recentSearch = state.recentSearch || [];
      for(const peerId of recentSearch) {
        this.peersStorage.releasePeer(peerId, 'recentSearch');
      }
      recentSearch.length = 0;
      this.appStateManager.pushToState('recentSearch', recentSearch);
    });
  }

  fillContacts() {
    var _a;
    if(this.contactsFillPromise && this.updatedContactsList) {
      return {
        cached: this.contactsFillPromise.isFulfilled,
        promise: this.contactsFillPromise
      };
    }
    if(this.apiManager?.isOffline?.()) {
      const offlinePromise = this.contactsFillPromise || deferredPromise();
      if(!offlinePromise.isFulfilled) {
        offlinePromise.resolve(this.contactsList);
      }
      return {
        cached: true,
        promise: offlinePromise
      };
    }
    this.updatedContactsList = true;
    const promise = deferredPromise();
    this.apiManager.invokeApi('contacts.getContacts', {}, {failIfOffline: true}).then((result) => {
      if(result._ === 'contacts.contacts') {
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
      if(this.contactsFillPromise === promise) {
        this.contactsFillPromise = undefined;
      }
      promise.resolve(this.contactsList);
    });
    return {
      cached: (_a = this.contactsFillPromise) === null || _a === void 0 ? void 0 : _a.isFulfilled,
      promise: this.contactsFillPromise || (this.contactsFillPromise = promise)
    };
  }

  resolveUsername(username) {
    if(username[0] === '@') {
      username = username.slice(1);
    }
    username = username.toLowerCase();
    const peerId = this.usernames[username];
    const peer = peerId && this.appPeersManager.getPeer(peerId);
    if(peer && !peer.pFlags.min) {
      return peer;
    }
    return this.apiManager.invokeApiSingleProcess({
      method: 'contacts.resolveUsername',
      params: {username},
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
    return this.apiManager.invokeApi('contacts.resolvePhone', {phone}).then((resolvedPeer) => {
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
      return user.id.toPeerId();
    });
  }

  acceptContact(userId) {
    return this.apiManager.invokeApi('contacts.acceptContact', {
      id: this.getUserInput(userId)
    }).then((updates) => {
      this.apiUpdatesManager.processUpdateMessage(updates, {override: true});
      this.appProfileManager.modifyCachedPeerSettings(userId.toPeerId(), (settings) => delete settings.pFlags.share_contact);
    });
  }

  getStatuses() {
    return this.apiManager.invokeApiSingle('contacts.getStatuses').then((statuses) => {
      statuses.forEach(({user_id, status}) => {
        this.apiUpdatesManager.processLocalUpdate({_: 'updateUserStatus', user_id, status});
      });
      return statuses;
    });
  }

  async deleteSyncedContacts() {
    const contacts = await this.fillContacts().promise;
    const byPhone = [];
    const byId = [];
    for(const id of contacts) {
      (this.users[id].phone ? byPhone : byId).push(id);
    }
    if(byPhone.length) {
      const deleted = await this.deleteContactsByPhones(byPhone.map((id) => this.users[id].phone));
      if(!deleted) throw new Error('CONTACTS_NOT_DELETED');
      byPhone.forEach((id) => this.onContactUpdated(id, false));
    }
    if(byId.length) await this.deleteContacts(byId);
    if(!await this.resetSavedContacts()) throw new Error('CONTACTS_NOT_RESET');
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

  async setBlocked({peerIds, previous, stories}) {
    const result = await this.apiManager.invokeApi('contacts.setBlocked', {
      my_stories_from: stories,
      id: peerIds.map((id) => this.appPeersManager.getInputPeerById(id)),
      limit: Math.max(previous.length, peerIds.length)
    });
    if(!result) throw new Error('BLOCK_LIST_NOT_SAVED');
    const before = new Set(previous);
    const after = new Set(peerIds);
    for(const peerId of new Set([...before, ...after])) {
      if(before.has(peerId) === after.has(peerId)) continue;
      const blocked = after.has(peerId);
      this.appProfileManager.updateBlockListEntry(peerId, blocked, stories);
    }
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
    if(!user) {
      return '';
    }
    const arr = [
      user.first_name,
      user.last_name,
      user.phone,
      ...getPeerActiveUsernames(user),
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
      if(query) {
        const results = this.contactsIndex.search(query);
        const filteredContactsList = [...contactsList].filter((id) => results.has(id));
        contactsList = filteredContactsList;
      }
      if(sortBy === 'name') {
        contactsList.sort((userId1, userId2) => {
          const sortName1 = (this.users[userId1] || {}).sortName || '';
          const sortName2 = (this.users[userId2] || {}).sortName || '';
          return sortName1.localeCompare(sortName2);
        });
      } else if(sortBy === 'online') {
        contactsList.sort((userId1, userId2) => {
          const status1 = this.getUserStatusForSort(this.getUser(userId1).status);
          const status2 = this.getUserStatusForSort(this.getUser(userId2).status);
          return status2 - status1;
        });
      } else if(sortBy === 'rating') {
        if(!query.trim().replace(/@/g, ''))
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
      if(includeSaved) {
        if(this.testSelfSearch(query)) {
          contactsList.unshift(myUserId);
        }
      }
      return contactsList;
    });
  }

  getContactsPeerIds(query, includeSaved, sortBy, limit) {
    return this.getContacts(query, includeSaved, sortBy).then((userIds) => {
      const peerIds = userIds.map((userId) => userId.toPeerId(false));
      if(limit) {
        return peerIds.slice(0, limit);
      }
      return peerIds;
    });
  }

  listContacts({query, includeSaved, sortBy, limit} = {}) {
    return this.getContactsPeerIds(query, includeSaved, sortBy, limit).then((peerIds) => {
      return peerIds.map((peerId) => this.getUser(peerId.toUserId())).filter(Boolean);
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

  importContact(first_name, last_name, phone) {
    return this.importContacts([{
      first_name,
      last_name,
      phones: [phone]
    }]).then((userIds) => {
      if(!userIds.length) {
        const error = new Error();
        error.type = 'NO_USER';
        throw error;
      }
      return userIds[0];
    });
  }

  importContacts(contacts) {
    const inputContacts = [];
    for(let i = 0; i < contacts.length; ++i) {
      for(let j = 0; j < contacts[i].phones.length; ++j) {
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

  async getSuggestionsEnabled() {
    await this.getTopPeers('correspondents');
    const state = await this.appStateManager.getState();
    return !state.topPeersCache.correspondents?.disabled;
  }

  getTopPeers(type) {
    if(this.getTopPeersPromises[type])
      return this.getTopPeersPromises[type];
    const requestPromise = this.appStateManager.getState().then((state) => {
      const cached = state.topPeersCache[type];
      const isOffline = !!this.apiManager?.isOffline?.();
      const filterCachedPeers = (peers) => peers.filter((topPeer) => this.appPeersManager.getPeer(topPeer.id));
      if(cached && cached.peers && ((cached.cachedTime + 86400e3) > Date.now() || isOffline)) { // * fix deleted peer
        return filterCachedPeers(cached.peers);
      }
      if(isOffline) {
        return [];
      }
      return this.apiManager.invokeApi('contacts.getTopPeers', {
        [type]: true,
        offset: 0,
        limit: 30,
        hash: '0'
      }, {failIfOffline: true}).then((result) => {
        let topPeers = [];
        if(result._ === 'contacts.topPeers') {
          this.saveApiUsers(result.users);
          this.appChatsManager.saveApiChats(result.chats);
          if(result.categories.length) {
            topPeers = result.categories[0].peers.map((topPeer) => {
              const peerId = getPeerId(topPeer.peer);
              this.peersStorage.requestPeer(peerId, 'topPeer');
              return {id: peerId, rating: topPeer.rating};
            });
          }
        }
        state.topPeersCache[type] = {
          disabled: result._ === 'contacts.topPeersDisabled',
          peers: topPeers,
          cachedTime: Date.now()
        };
        this.appStateManager.pushToState('topPeersCache', state.topPeersCache);
        return topPeers;
      }, (error) => {
        if(isOfflineError(error)) {
          if(this.getTopPeersPromises[type] === requestPromise) {
            delete this.getTopPeersPromises[type];
          }
          return cached?.peers ? filterCachedPeers(cached.peers) : [];
        }
        throw error;
      });
    });
    if(!this.apiManager?.isOffline?.()) {
      this.getTopPeersPromises[type] = requestPromise;
    }
    return requestPromise;
  }

  async getCloseFriends() {
    const contacts = await this.fillContacts().promise;
    return [...contacts].filter((id) => this.users[id].pFlags.close_friend).map((id) => id.toPeerId());
  }

  async editCloseFriends(id) {
    const saved = await this.apiManager.invokeApi('contacts.editCloseFriends', {id});
    if(!saved) throw new Error('CLOSE_FRIENDS_NOT_SAVED');
    const friends = new Set(id);
    for(const userId of this.contactsList) {
      const user = this.users[userId];
      if(!!user.pFlags.close_friend === friends.has(userId)) continue;
      user.pFlags.close_friend = friends.has(userId);
      this.mirrorUser(user);
      this.setUserToStateIfNeeded(user);
      this.rootScope.dispatchEvent('user_update', userId);
    }
    this.rootScope.dispatchEvent('close_friends_update', id);
  }

  resetTopPeerRating(category, peerId) {
    const categoryType = typeof category === 'string' ? category : category?._;
    const categoryName = categoryType && categoryType.replace(/^topPeerCategory/, '').replace(/[A-Z]/g, (letter) => '_' + letter.toLowerCase()).replace(/^_/, '');
    if(!TOP_PEER_CATEGORIES.has(categoryName)) {
      throw new Error('Unsupported top-peer category');
    }
    const topPeerCategory = typeof category === 'string' ? {
      _: category.startsWith('topPeerCategory') ? category : 'topPeerCategory' + categoryName.split('_').map((part) => part[0].toUpperCase() + part.slice(1)).join('')
    } : category;
    return this.apiManager.invokeApi('contacts.resetTopPeerRating', {
      category: topPeerCategory,
      peer: this.appPeersManager.getInputPeerById(peerId)
    }).then(async(result) => {
      if(!result) throw new Error('SUGGESTION_NOT_REMOVED');
      const state = await this.appStateManager.getState();
      const cached = state.topPeersCache[categoryName];
      cached.peers = cached.peers.filter((peer) => peer.id !== peerId);
      delete this.getTopPeersPromises[categoryName];
      await this.appStateManager.pushToState('topPeersCache', state.topPeersCache);
      this.rootScope.dispatchEvent('top_peers_update', {category: categoryName, peerId});
    });
  }

  async toggleTopPeers(enabled) {
    const result = await this.apiManager.invokeApi('contacts.toggleTopPeers', {enabled});
    if(!result) throw new Error('SUGGESTIONS_NOT_CHANGED');
    const state = await this.appStateManager.getState();
    this.getTopPeersPromises = {};
    state.topPeersCache = {};
    await this.appStateManager.pushToState('topPeersCache', state.topPeersCache);
    this.rootScope.dispatchEvent('top_peers_toggle', enabled);
  }

  getBlocked(offset = 0, limit, stories) {
    return this.apiManager.invokeApiSingle('contacts.getBlocked', {offset, limit, my_stories_from: stories}).then((contactsBlocked) => {
      this.saveApiUsers(contactsBlocked.users);
      this.appChatsManager.saveApiChats(contactsBlocked.chats);
      const items = contactsBlocked.blocked.map((entry) => getPeerId(entry.peer_id));
      const total = contactsBlocked._ === 'contacts.blocked' ? items.length : contactsBlocked.count;
      const nextOffset = offset + items.length;
      const isEnd = !items.length || nextOffset >= total;
      return {items, total, nextCursor: isEnd ? undefined : nextOffset, isEnd};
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

  searchContacts(query, limit = 20) {
    if(this.apiManager?.isOffline?.()) {
      return Promise.resolve({my_results: [], results: []});
    }
    // handle 't.me/username' as 'username'
    const entities = parseEntities(query);
    if(entities.length && entities[0].length === query.trim().length && entities[0]._ === 'messageEntityUrl') {
      try {
        const url = new URL(withUrlProtocol(query));
        const path = url.pathname.slice(1);
        if(path) {
          query = path;
        }
      } catch(err) { }
    }
    return this.apiManager.invokeApiCacheable('contacts.search', {
      q: query,
      limit
    }, {cacheSeconds: 60, failIfOffline: true}).then((peers) => {
      this.saveApiUsers(peers.users);
      this.appChatsManager.saveApiChats(peers.chats);
      const out = {
        my_results: filterUnique(peers.my_results.map((p) => getPeerId(p))), // ! contacts.search returns duplicates in my_results
        results: peers.results.map((p) => getPeerId(p))
      };
      return out;
    }, (error) => {
      if(isOfflineError(error)) {
        return {my_results: [], results: []};
      }
      throw error;
    });
  }

  onContactUpdated(userId, isContact, curIsContact = this.isContact(userId)) {
    const user = this.users[userId];
    if(user) {
      user.pFlags ??= {};
      if(isContact) {
        user.pFlags.contact = true;
      } else {
        delete user.pFlags.contact;
      }
      this.mirrorUser(user);
    }
    if(isContact !== curIsContact) {
      if(isContact) {
        this.pushContact(userId);
      } else {
        this.popContact(userId);
      }
      this.onContactsModified();
      this.rootScope.dispatchEvent('contacts_update', userId);
    }
  }

  addContact(userId, first_name, last_name, phone, addPhonePrivacyException) {
    return this.apiManager.invokeApi('contacts.addContact', {
      id: this.getUserInput(userId),
      first_name,
      last_name,
      phone,
      add_phone_privacy_exception: addPhonePrivacyException
    }).then((updates) => {
      this.apiUpdatesManager.processUpdateMessage(updates, {override: true});
      this.appProfileManager.refreshPeerSettingsIfNeeded(userId.toPeerId(false));
      this.onContactUpdated(userId, true);
    });
  }

  deleteContacts(userIds) {
    return this.apiManager.invokeApi('contacts.deleteContacts', {
      id: userIds.map((userId) => this.getUserInput(userId))
    }).then((updates) => {
      this.apiUpdatesManager.processUpdateMessage(updates, {override: true});
      userIds.forEach((userId) => {
        this.onContactUpdated(userId, false);
      });
    });
  }
}
