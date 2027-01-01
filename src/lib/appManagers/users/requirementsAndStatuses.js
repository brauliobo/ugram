import deferredPromise from '@helpers/cancellablePromise';
import tsNow from '@helpers/tsNow';
import canSendToUser from '@appManagers/utils/users/canSendToUser';
import callbackify from '@helpers/callbackify';
import pause from '@helpers/schedulers/pause';
import getDocumentInput from '@appManagers/utils/docs/getDocumentInput';

export class UsersRequirementsAndStatusesMixin {
  updateUsername(username) {
    return this.apiManager.invokeApi('account.updateUsername', {
      username
    }).then((user) => {
      this.saveApiUser(user);
    });
  }

  setUserStatus(userId, offline) {
    if(this.isBot(userId)) {
      return;
    }
    const user = this.users[userId];
    if(user) {
      const status = offline ? {
        _: 'userStatusOffline',
        was_online: tsNow(true)
      } : {
        _: 'userStatusOnline',
        expires: tsNow(true) + 50
      };
      user.status = status;
      this.rootScope.dispatchEvent('user_update', userId);
      this.setUserToStateIfNeeded(user);
    }
  }

  updateMyOnlineStatus(offline) {
    const hideOnline = this.appUgramManager.shouldSuppressOnline();
    const nextOffline = hideOnline || offline;
    this.setUserStatus(this.getSelf().id, nextOffline);
    return this.apiManager.invokeApiSingle('account.updateStatus', {offline: nextOffline});
  }

  checkUsername(username) {
    return this.apiManager.invokeApi('account.checkUsername', {username});
  }

  canSendToUser(userId) {
    return canSendToUser(this.getUser(userId));
  }

  getCommonChats(userId, limit, {maxId = 0, offset = 0} = {}) {
    return this.apiManager.invokeApiSingleProcess({
      method: 'messages.getCommonChats',
      params: {
        user_id: this.getUserInput(userId),
        limit,
        max_id: maxId
      },
      processResult: (messagesChats) => {
        this.appChatsManager.saveApiChats(messagesChats.chats);
        const items = messagesChats.chats.map((chat) => chat.id.toPeerId(true));
        const loaded = offset + items.length;
        const total = messagesChats._ === 'messages.chatsSlice' ? messagesChats.count : loaded;
        const isEnd = !items.length || loaded >= total;
        const nextCursor = isEnd ? undefined : {maxId: messagesChats.chats.at(-1).id, offset: loaded};
        return {items, total, nextCursor, isEnd};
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
      emoji_status: emojiStatus._ === 'emojiStatusCollectible' ? {
        _: 'inputEmojiStatusCollectible',
        flags: emojiStatus.until ? 1 : 0,
        collectible_id: emojiStatus.collectible_id,
        until: emojiStatus.until
      } : emojiStatus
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
      params: {hash: 0},
      processResult: (emojiStatuses) => this.defaultEmojiStatuses = emojiStatuses
    }));
  }

  getRecentEmojiStatuses() {
    var _a;
    return (_a = this.recentEmojiStatuses) !== null && _a !== void 0 ? _a : (this.recentEmojiStatuses = this.apiManager.invokeApiSingleProcess({
      method: 'account.getRecentEmojiStatuses',
      params: {hash: 0},
      processResult: (emojiStatuses) => this.recentEmojiStatuses = emojiStatuses
    }));
  }

  getRequirementToContact(userId, onlyCached) {
    const user = this.getUser(userId);
    const empty = {_: 'requirementToContactEmpty'};
    if(!user) {
      return empty;
    }
    if(user.pFlags.self) {
      return empty;
    }
    if(!user.send_paid_messages_stars && (!user.pFlags.contact_require_premium || this.rootScope.premium)) {
      return empty;
    }
    const userFull = this.appProfileManager.getCachedFullUser(userId);
    if(userFull) {
      if(userFull.pFlags.contact_require_premium && !this.rootScope.premium) {
        return {_: 'requirementToContactPremium'};
      } else if(userFull.send_paid_messages_stars) {
        return {_: 'requirementToContactPaidMessages', stars_amount: userFull.send_paid_messages_stars};
      } else {
        return empty;
      }
    }
    const historyStorage = this.appMessagesManager.getHistoryStorage(userId.toPeerId(false));
    if(historyStorage.count && !user.send_paid_messages_stars) {
      return empty;
    }
    if(onlyCached) {
      return;
    }
    return this.fetchRequirementToContact(userId);
  }

  fetchRequirementToContact(userId) {
    let promise = this.requirementsToContactPromises.get(userId);
    if(!promise) {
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
    if(this.requirementsToContactProcessing) {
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
          if(requirement._ === 'requirementToContactPremium' && this.rootScope.premium) {
            requirement = {_: 'requirementToContactEmpty'};
          }
          const userId = userIds[index];
          const promise = this.requirementsToContactPromises.get(userId);
          promise.resolve(requirement);
          this.requirementsToContactPromises.delete(userId);
        });
      }).finally(() => {
        this.requirementsToContactProcessing = false;
        if(this.requirementsToContactPromises.size) {
          this.getRequirementsToContact();
        }
      });
    });
  }

  async getPaidMessagesRevenue({userId, parentPeerId}) {
    const revenue = await this.apiManager.invokeApi('account.getPaidMessagesRevenue', {
      user_id: this.getUserInput(userId),
      parent_peer: parentPeerId ? this.appPeersManager.getInputPeerById(parentPeerId) : undefined
    });
    return +revenue.stars_amount;
  }

  async toggleNoPaidMessagesException({userId, refundCharged, requirePayment, parentPeerId}) {
    const result = await this.apiManager.invokeApi('account.toggleNoPaidMessagesException', {
      user_id: this.getUserInput(userId),
      refund_charged: refundCharged,
      require_payment: requirePayment,
      parent_peer: parentPeerId ? this.appPeersManager.getInputPeerById(parentPeerId) : undefined
    });
    if(parentPeerId) {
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
