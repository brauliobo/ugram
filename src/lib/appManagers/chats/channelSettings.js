import isObject from '@helpers/object/isObject';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import callbackify from '@helpers/callbackify';
import {getStickerSetInputById} from '@appManagers/utils/stickers/getStickerSetInput';

export class ChatsChannelSettingsMixin {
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
      params: {offset},
      processResult: (result) => {
        this.saveApiChats(result.chats);
        return result;
      }
    });
  }

  updateUsername(id, username, doNotRefresh) {
    const promise = this.apiManager.invokeApi('channels.updateUsername', {
      channel: this.getChannelInput(id),
      username
    });
    return this.refreshChatAfterRequest(id, promise, doNotRefresh);
  }

  resolveChannel(id) {
    let channelInput = id;
    if(isObject(id)) {
      if(!id.peer && id.peerId !== undefined) {
        channelInput = {...id, peer: this.appPeersManager.getInputPeerById(id.peerId)};
        delete channelInput.peerId;
      }
    } else {
      channelInput = {
        _: 'inputChannel',
        channel_id: id,
        access_hash: '0'
      };
    }
    return this.apiManager.invokeApiSingle('channels.getChannels', {
      id: [channelInput]
    }).then((messagesChats) => {
      this.saveApiChats(messagesChats.chats);
    });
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
    }, {cacheSeconds: 60, syncIfHasResult: true});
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
    if(doNotRefresh) {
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
    const {guardBotId, clearGuardBot} = options || {};
    const guardBot = clearGuardBot ?
      {_: 'inputUserEmpty'} :
      (guardBotId ? this.appUsersManager.getUserInput(guardBotId) : undefined);
    return this.migrateChat(chatId).then((channelId) => {
      return this.apiManager.invokeApi('channels.toggleJoinRequest', {
        channel: this.getChannelInput(channelId),
        enabled,
        guard_bot: guardBot
      }).then((updates) => {
        if(guardBot) {
          this.appProfileManager.modifyCachedFullChat(channelId, (channelFull) => {
            const newGuardBotId = clearGuardBot ? undefined : guardBotId;
            if(String(channelFull.guard_bot_id || '') === String(newGuardBotId || '')) {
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
      stickerset: stickerSet ? getStickerSetInputById(stickerSet) : {_: 'inputStickerSetEmpty'}
    });
    this.appProfileManager.modifyCachedFullChat(chatId, (channelFull) => {
      if(isEmoji)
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
    if(this.getChat(groupId) && !this.isChannel(groupId)) {
      groupId = await this.migrateChat(groupId);
    }
    if(groupId) {
      const channelFull = await this.appProfileManager.getChannelFull(groupId);
      if(channelFull.pFlags.hidden_prehistory) {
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
      if(channelFull) {
        channelFull.linked_chat_id = groupId;
      }
      if(groupChannelFull) {
        groupChannelFull.linked_chat_id = id;
      }
      if(channelFull)
        this.rootScope.dispatchEvent('chat_full_update', id);
      if(groupChannelFull)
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
    if(result) {
      return result;
    }
    const promise = this.recommendations[chatId] = this.apiManager.invokeApiSingleProcess({
      method: 'channels.getChannelRecommendations',
      params: {
        channel: chatId ? this.getChannelInput(chatId) : undefined
      },
      processResult: (messagesChats) => {
        this.saveApiChats(messagesChats.chats);
        if(this.recommendations[chatId] === promise) {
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
        return inactiveChats.chats.map(({id}, idx) => {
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
      params: {q},
      processResult: (result) => {
        if(result._ === 'contacts.sponsoredPeersEmpty')
          return [];
        this.appUsersManager.saveApiUsers(result.users);
        this.appChatsManager.saveApiChats(result.chats);
        return result.peers.map((peer) => (Object.assign(Object.assign({}, peer), {peer: getPeerId(peer.peer)})));
      }
    });
  }
}
