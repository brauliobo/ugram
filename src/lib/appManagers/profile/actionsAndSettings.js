import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import getPhotoInput from '@appManagers/utils/photos/getPhotoInput';
import callbackify from '@helpers/callbackify';

function refreshMyUserAfterPhotoChange(manager, {clearPhotosCache = false, clearFullUser = false} = {}) {
  if(clearPhotosCache) {
    manager.apiManager.clearCache('photos.getUserPhotos', () => true);
  }
  const userId = manager.rootScope.myId.toUserId();
  if(clearFullUser) {
    delete manager.usersFull[userId];
  }
  return manager.appUsersManager.getApiUsers([userId]);
}

export class ProfileActionsAndSettingsMixin {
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
      {_: 'inputChannelEmpty'};
    return this.apiManager.invokeApi('account.updatePersonalChannel', {
      channel
    }).then(() => {
      const myId = this.rootScope.myId;
      if(!channelId) {
        this.modifyCachedFullUser(myId.toUserId(), (userFull) => {
          delete userFull.personal_channel_id;
          delete userFull.personal_channel_message;
          return true;
        });
        return;
      }
      const dialog = this.dialogsStorage.getDialogOnly(channelId.toPeerId(true));
      if(dialog) {
        this.modifyCachedFullUser(myId.toUserId(), (userFull) => {
          userFull.personal_channel_id = channelId;
          userFull.personal_channel_message = dialog.top_message;
          return true;
        });
      } else {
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
      if(name !== undefined) {
        this.appUsersManager.saveApiUser(Object.assign(Object.assign({}, user), {first_name: name}));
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
    const {file, video, videoStartTs, fallback, botId} = isLegacy ?
      {file: opts, video: undefined, videoStartTs: undefined, fallback: false, botId: legacyBotId} :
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
      if(!updateResult.users.length) {
        const strippedThumb = photo.sizes.find((size) => size._ === 'photoStrippedSize');
        updateResult.users.push(Object.assign(Object.assign({}, (botId ? this.appUsersManager.getUser(botId) : this.appUsersManager.getSelf())), {
          photo: {
            _: 'userProfilePhoto',
            dc_id: photo.dc_id,
            photo_id: photo.id,
            stripped_thumb: strippedThumb === null || strippedThumb === void 0 ? void 0 : strippedThumb.bytes,
            pFlags: hasVideo ? {has_video: true} : {}
          }
        }));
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
      if((photo === null || photo === void 0 ? void 0 : photo._) === 'photo') {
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
    }).then(() => refreshMyUserAfterPhotoChange(this, {clearPhotosCache: true, clearFullUser: true}));
  }

  clearFallbackProfilePhoto() {
    return this.apiManager.invokeApi('photos.updateProfilePhoto', {
      id: {_: 'inputPhotoEmpty'},
      fallback: true
    }).then(() => refreshMyUserAfterPhotoChange(this, {clearFullUser: true}));
  }

  deletePhotos(photoIds) {
    return this.apiManager.invokeApiSingle('photos.deletePhotos', {
      id: photoIds.map((photoId) => {
        const photo = this.appPhotosManager.getPhoto(photoId);
        return getPhotoInput(photo);
      })
    }).then((deletedList) => refreshMyUserAfterPhotoChange(this, {clearPhotosCache: true}).then(() => deletedList));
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
    if(((_a = user === null || user === void 0 ? void 0 : user.pFlags) === null || _a === void 0 ? void 0 : _a.premium) || ((_b = user === null || user === void 0 ? void 0 : user.pFlags) === null || _b === void 0 ? void 0 : _b.bot_forum_view)) {
      return false;
    }
    return callbackify(this.appPaymentsManager.getPremiumGiftCodeOptions(), (premiumGiftCodeOptions) => {
      var _a;
      const user = this.appUsersManager.getUser(userId);
      return premiumGiftCodeOptions.some((p) => p.users === 1) && !((_a = user === null || user === void 0 ? void 0 : user.pFlags) === null || _a === void 0 ? void 0 : _a.premium);
    });
  }

  canViewStatistics(peerId) {
    if(peerId.isUser())
      return false;
    const chatId = peerId.toChatId();
    const chatFull = this.getCachedFullChat(chatId);
    if(!chatFull)
      return false;
    return !!(chatFull.stats_dc &&
      chatFull.pFlags.can_view_stats);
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
    if(this.peerSettings[peerId]) {
      return this.refreshPeerSettings(peerId);
    }
  }

  modifyCachedPeerSettings(peerId, modify) {
    const settings = this.peerSettings[peerId];
    if(!settings)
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
    if(this.appPeersManager.isMonoforum(peerId))
      return (_a = (_b = this.peerSettings)[peerId]) !== null && _a !== void 0 ? _a : (_b[peerId] = {
        _: 'peerSettings',
        pFlags: {}
      });
    if(this.peerSettings[peerId])
      return this.peerSettings[peerId];
    return this.apiManager.invokeApiSingleProcess({
      method: 'messages.getPeerSettings',
      params: {
        peer: this.appPeersManager.getInputPeerById(peerId)
      },
      options: overwrite ? {overwrite: true} : undefined,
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
        if(!updates)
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
        if(!result)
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
      if(peerId.isAnyChat()) {
        this.appChatsManager.onChatUpdated(peerId.toChatId(), updates);
      } else {
        this.apiUpdatesManager.processUpdateMessage(updates);
      }
    });
  }
}
