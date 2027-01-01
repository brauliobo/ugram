import deepEqual from '@helpers/object/deepEqual';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import tsNow from '@helpers/tsNow';
import makeError from '@helpers/makeError';
import {SlicedCachedFetcher} from '@appManagers/utils/chats/slicedCachedFetcher';
import {CHAT_LEGACY_ADMIN_RIGHTS} from '@appManagers/utils/chats/constants';

export class ChatsAdminAndModerationMixin {
  editChatDefaultBannedRights(id, banned_rights) {
    const chat = this.getChat(id);
    if(chat.default_banned_rights) {
      if(chat.default_banned_rights.until_date === banned_rights.until_date && deepEqual(chat.default_banned_rights.pFlags, banned_rights.pFlags)) {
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

  async getAdsEnabled(id) {
    const chat = this.getChat(id);
    if(!this.isBroadcast(id) || !chat.pFlags.creator) return;
    const config = await this.apiManager.getAppConfig();
    if(!(chat.level >= (config.channel_restrict_sponsored_level_min ?? 20))) return;
    const full = await this.appProfileManager.getChatFull(id);
    return !full.pFlags.restricted_sponsored;
  }

  // Restricts sponsored messages only for eligible channel administrators.
  restrictSponsoredMessages(id, restricted) {
    if(!this.isBroadcast(id) || !this.getChat(id).pFlags.creator) {
      return Promise.reject(makeError('CHAT_ADMIN_REQUIRED'));
    }
    return this.apiManager.invokeApi('channels.restrictSponsoredMessages', {
      channel: this.getChannelInput(id),
      restricted: !!restricted
    }).then((updates) => {
      this.appProfileManager.modifyCachedFullChat(id, (chatFull) => {
        if(chatFull?._ !== 'channelFull') {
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

  async editAdmin(id, participant, rights, rank = '') {
    const wasChannel = this.isChannel(id) || this.isCommunity(id);
    const peerId = getParticipantPeerId(participant);
    const userId = peerId.toUserId();
    const makingAdmin = Object.keys(rights.pFlags).length > 0;
    const canStickToLegacy = !rank && (!makingAdmin || deepEqual(rights, CHAT_LEGACY_ADMIN_RIGHTS));
    if(!wasChannel && canStickToLegacy) {
      const editChatAdmin = () => this.apiManager.invokeApi('messages.editChatAdmin', {
        chat_id: id,
        user_id: this.appUsersManager.getUserInput(userId),
        is_admin: makingAdmin
      });
      try {
        await editChatAdmin();
      } catch(err) {
        if(!makingAdmin || (err === null || err === void 0 ? void 0 : err.type) !== 'USER_NOT_PARTICIPANT') {
          throw err;
        }
        const missingInvitees = await this.addChatUser(id, userId);
        if(missingInvitees.length) {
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
      return {id};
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
    if(this.isCommunity(id)) {
      this.appCommunitiesManager.handleAdminEdited({
        communityId: id,
        previousParticipant: participant,
        participant: update.new_participant
      });
    }
    this.apiUpdatesManager.processLocalUpdate(update);
    this.onChatUpdatedForce(id, updates);
    return {id, participant: update.new_participant};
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
        if(!(participants === null || participants === void 0 ? void 0 : participants.participants)) {
          return false;
        }
        const userId = participantPeerId.toUserId();
        const member = participants.participants.find((item) => {
          return item.user_id === userId || getParticipantPeerId(item) === participantPeerId;
        });
        if(!member) {
          return false;
        }
        if(nextRank) {
          member.rank = nextRank;
        } else {
          delete member.rank;
        }
      });
      this.onChatUpdatedForce(id, updates);
      this.rootScope.dispatchEvent('chat_participant_rank', {
        chatId: id,
        peerId: participantPeerId.toPeerId(false),
        rank: nextRank
      });
    });
  }

  editLocation(id, location) {
    const geoPoint = location && (location.geo_point || location.geoPoint) ||
      (location ? {
        _: 'inputGeoPoint',
        lat: location.lat !== undefined ? location.lat : location.latitude,
        long: location.long !== undefined ? location.long : location.longitude
      } : {_: 'inputGeoPointEmpty'});
    const address = location && location.address ? location.address.trim() : '';
    return this.apiManager.invokeApi('channels.editLocation', {
      channel: this.getChannelInput(id),
      geo_point: geoPoint,
      address
    }).then((result) => {
      this.appProfileManager.modifyCachedFullChat(id, (chatFull) => {
        if(geoPoint._ === 'inputGeoPointEmpty') {
          delete chatFull.location;
        } else {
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
    const {color, backgroundEmojiId, forProfile = false} = options;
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
    if(this.isChannel(id) || this.isCommunity(id)) {
      promise = this.apiManager.invokeApi('channels.editPhoto', {
        channel: this.getChannelInput(id),
        photo: inputChatPhoto
      });
    } else {
      promise = this.apiManager.invokeApi('messages.editChatPhoto', {
        chat_id: id,
        photo: inputChatPhoto
      });
    }
    return promise.then(this.onChatUpdated.bind(this, id));
  }

  editTitle(id, title) {
    let promise;
    if(this.isChannel(id) || this.isCommunity(id)) {
      promise = this.apiManager.invokeApi('channels.editTitle', {
        channel: this.getChannelInput(id),
        title
      });
    } else {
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

  generateUpdateChannelParticipant({chatId: id, prevParticipant, newParticipant, wasChannel}) {
    const timestamp = tsNow(true);
    const peerId = getParticipantPeerId(prevParticipant || newParticipant);
    return {
      _: 'updateChannelParticipant',
      channel_id: id,
      date: timestamp,
      actor_id: undefined,
      qts: undefined,
      user_id: peerId,
      prev_participant: wasChannel && typeof prevParticipant === 'object' ? prevParticipant : undefined,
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
        pFlags: bannedRights.pFlags.view_messages ? {left: true} : {}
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

  async removeMember(id, participant) {
    if(this.isChannel(id)) {
      await this.editBanned(id, participant, {
        _: 'chatBannedRights',
        until_date: 0,
        pFlags: {view_messages: true}
      });
    } else {
      await this.deleteChatUser(id, getParticipantPeerId(participant).toUserId());
    }
  }

  setChatAvailableReactions(id, reactions, options) {
    const reactionsLimit = options?.reactionsLimit ?? options?.reactions_limit;
    const paidEnabled = options?.paidEnabled ?? options?.paid_enabled;
    this.appProfileManager.modifyCachedFullChat(id, (chatFull) => {
      if('available_reactions' in chatFull) {
        chatFull.available_reactions = reactions;
      }
      if(reactionsLimit !== undefined) {
        chatFull.reactions_limit = reactionsLimit;
      }
      if(paidEnabled !== undefined && chatFull.pFlags) {
        if(paidEnabled) chatFull.pFlags.paid_reactions_available = true;
        else delete chatFull.pFlags.paid_reactions_available;
      }
    });
    const params = {
      peer: this.getInputPeer(id),
      available_reactions: reactions
    };
    if(reactionsLimit !== undefined) {
      params.reactions_limit = reactionsLimit;
    }
    if(paidEnabled !== undefined) {
      params.paid_enabled = !!paidEnabled;
    }
    return this.apiManager.invokeApi('messages.setChatAvailableReactions', params)
      .then(this.onChatUpdated.bind(this, id));
  }

  async fetchAdminLogs({channelId, offsetId, search, flags, admins, limit}) {
    const {telegram_antispam_user_id: filterId} = await this.apiManager.getAppConfig();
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
        admins: admins === null || admins === void 0 ? void 0 : admins.map((id) => this.appUsersManager.getUserInput(id))
      },
      processResult: (result) => {
        this.appUsersManager.saveApiUsers(result.users);
        this.appChatsManager.saveApiChats(result.chats);
        const storage = this.appMessagesManager.getLogsMessagesStorage(channelId.toPeerId(true));
        for(const event of result.events) {
          const {action} = event;
          if(action._ === 'channelAdminLogEventActionDeleteMessage' && event.user_id === Number(filterId)) {
            event.filteredMessageId = action.message.id;
          }
          const messages = [action.message, action.prev_message, action.new_message].filter(Boolean);
          if(messages.length) this.appMessagesManager.saveMessages(messages, {storage});
        }
        return result.events;
      }
    });
  }

  getAdminLogsFetcherKey({channelId, search, flags, admins}) {
    flags = Object.fromEntries(Object.entries(flags || {})
      .sort(([a], [b]) => a.localeCompare(b))
      .filter(([, value]) => value));
    if(!Object.keys(flags).length)
      flags = undefined;
    return JSON.stringify({
      channelId,
      search: search || undefined,
      flags,
      // can be empty array, there are also logs from non-admins
      admins
    });
  }

  async getAdminLogs({channelId, search, flags, admins, offsetId, limit, backLimit}) {
    const key = this.getAdminLogsFetcherKey({channelId, search, flags, admins});
    const cachedFetcher = this.adminLogsFetcherMap.get(key) || new SlicedCachedFetcher();
    if(!this.adminLogsFetcherMap.has(key))
      this.adminLogsFetcherMap.set(key, cachedFetcher);
    const result = await cachedFetcher.getItems({
      offsetId,
      limit,
      backLimit,
      fetchItems: ({offsetId, limit}) => this.fetchAdminLogs({channelId, search, flags, admins, offsetId, limit}),
      getId: (log) => log.id
    });
    return result;
  }

  setBoostsToUnblockRestrictions(id, boosts) {
    return this.apiManager.invokeApi('channels.setBoostsToUnblockRestrictions', {
      channel: this.getChannelInput(id),
      boosts: boosts !== null && boosts !== void 0 ? boosts : 0
    }).then(this.onChatUpdatedForce.bind(this, id));
  }
}
