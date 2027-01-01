import toArray from '@helpers/array/toArray';
import makeError from '@helpers/makeError';
import {randomLong} from '@helpers/random';
import StoriesCacheType from '@appManagers/utils/stories/cacheType';

function processStoryUpdates(manager) {
  return (updates) => {
    manager.apiUpdatesManager.processUpdateMessage(updates);
    return updates;
  };
}

export class StoriesPublishingMixin {
  invalidateChatsToSend() {
    this.chatsToSend = undefined;
  }

  // One server-authoritative destination catalog feeds story send-as and giveaways.
  getChatsToSend(overwrite = false) {
    if(typeof overwrite === 'object') {
      overwrite = !!(overwrite.overwrite || overwrite.revalidate);
    }
    if(!overwrite && this.chatsToSend) {
      return Promise.resolve(this.chatsToSend.slice());
    }
    if(this.chatsToSendPromise) {
      return this.chatsToSendPromise;
    }
    const request = this.apiManager.invokeApiSingleProcess({
      method: 'stories.getChatsToSend',
      params: {},
      options: {overwrite},
      processResult: (result) => {
        this.appPeersManager.saveApiPeers(result);
        return this.chatsToSend = (result.chats || [])
          .map((chat) => chat.id && chat.id.toPeerId(chat._ === 'channel'))
          .filter((peerId) => peerId && peerId.isAnyChat());
      }
    });
    this.chatsToSendPromise = request;
    request.then(() => {
      if(this.chatsToSendPromise === request) {
        this.chatsToSendPromise = undefined;
      }
    }, () => {
      if(this.chatsToSendPromise === request) {
        this.chatsToSendPromise = undefined;
      }
    });
    return request;
  }

  // Cache the quota check separately from the destination catalog.
  getStorySendAvailability(peerId, overwrite = false) {
    const key = String(peerId);
    if(!overwrite && this.storySendAvailability.has(key)) {
      return Promise.resolve(this.storySendAvailability.get(key));
    }
    if(!overwrite && this.storySendAvailabilityPromises.has(key)) {
      return this.storySendAvailabilityPromises.get(key);
    }
    const request = this.apiManager.invokeApiSingleProcess({
      method: 'stories.canSendStory',
      params: {
        peer: this.appPeersManager.getInputPeerById(peerId)
      },
      options: {overwrite},
      processResult: (result) => {
        const availability = {
          allowed: result._ === 'stories.canSendStoryCount' && result.count_remains > 0,
          countRemains: result._ === 'stories.canSendStoryCount' ? result.count_remains : 0
        };
        this.storySendAvailability.set(key, availability);
        return availability;
      }
    });
    this.storySendAvailabilityPromises.set(key, request);
    request.then(() => {
      if(this.storySendAvailabilityPromises.get(key) === request) {
        this.storySendAvailabilityPromises.delete(key);
      }
    }, () => {
      if(this.storySendAvailabilityPromises.get(key) === request) {
        this.storySendAvailabilityPromises.delete(key);
      }
    });
    return request;
  }

  async canSendStory(peerId, overwrite = false) {
    if(!peerId) {
      return false;
    }
    if(peerId.isUser()) {
      if(String(peerId) !== String(this.appPeersManager.peerId)) {
        return false;
      }
    } else {
      const eligiblePeerIds = await this.getChatsToSend(overwrite);
      if(!eligiblePeerIds.some((eligiblePeerId) => String(eligiblePeerId) === String(peerId))) {
        return false;
      }
    }
    const availability = await this.getStorySendAvailability(peerId, overwrite);
    return availability.allowed;
  }

  // Refresh server read cursors after reconnect without touching the chat-open path.
  refreshReadStories() {
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.getAllReadPeerStories',
      params: {},
      processResult: processStoryUpdates(this)
    });
  }

  getPeerMaxStoryIds(peerIds) {
    peerIds = toArray(peerIds).filter(Boolean);
    if(!peerIds.length) {
      return Promise.resolve([]);
    }
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.getPeerMaxIDs',
      params: {
        id: peerIds.map((peerId) => this.appPeersManager.getInputPeerById(peerId))
      },
      processResult: (recentStories) => recentStories.map((recentStory, index) => ({
        peerId: peerIds[index],
        maxId: recentStory.max_id || 0,
        live: !!recentStory.pFlags?.live
      }))
    });
  }

  searchPosts({hashtag, area, peerId, offset = '', limit = 30} = {}) {
    const normalizedHashtag = hashtag?.replace(/^#/, '');
    const flags = (normalizedHashtag ? 1 : 0) | (area ? 2 : 0) | (peerId ? 4 : 0);
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.searchPosts',
      params: {
        flags,
        hashtag: normalizedHashtag,
        area,
        peer: peerId ? this.appPeersManager.getInputPeerById(peerId) : undefined,
        offset,
        limit
      },
      processResult: (result) => {
        this.appPeersManager.saveApiPeers(result);
        return {
          count: result.count,
          stories: result.stories || [],
          nextOffset: result.next_offset
        };
      }
    });
  }

  // Uploads reuse the message media path so editor-produced blobs follow one pipeline.
  async uploadStoryMedia({peerId, file, uploadingFileName, fileType, apiFileName, attachType, attributes, thumb, spoiler, actionName, duration, width, height, isAnimated, onUploadDeferred, onThumbnailUploadDeferred}) {
    if(!file) {
      throw makeError('MEDIA_EMPTY');
    }
    const type = attachType || (file.type && file.type.startsWith('video/') ? 'video' : 'photo');
    const mediaMeta = type === 'video' && this.appMessagesManager.makeDocumentAndMetaForSendingFile ?
      this.appMessagesManager.makeDocumentAndMetaForSendingFile({file, isMedia: true, duration, width, height, thumb, isAnimated}) :
      undefined;
    return this.appMessagesManager.uploadMediaFile({
      peerId: peerId || this.appPeersManager.peerId,
      file,
      uploadingFileName,
      fileType: fileType || mediaMeta?.fileType || file.type,
      apiFileName: apiFileName || mediaMeta?.apiFileName || uploadingFileName || file.name,
      attachType: type,
      attributes: attributes || mediaMeta?.attributes,
      thumb,
      spoiler,
      actionName: actionName || mediaMeta?.actionName,
      onUploadDeferred,
      onThumbnailUploadDeferred
    });
  }

  async sendStory(options = {}) {
    const peerId = options.peerId || this.appPeersManager.peerId;
    if(!await this.canSendStory(peerId)) {
      throw makeError('STORY_SEND_AS_FORBIDDEN');
    }
    const media = options.media || (options.file && await this.uploadStoryMedia(Object.assign({peerId}, options)));
    if(!media) {
      throw makeError('MEDIA_EMPTY');
    }
    const forwardPeer = options.forwardPeer || options.forwardPeerId;
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.sendStory',
      params: {
        pinned: options.pinned,
        noforwards: options.noforwards !== undefined ? options.noforwards : options.noForwards,
        fwd_modified: options.fwdModified,
        peer: this.appPeersManager.getInputPeerById(peerId),
        media,
        media_areas: options.mediaAreas,
        caption: options.caption,
        entities: options.entities,
        privacy_rules: options.privacyRules || [],
        random_id: options.randomId || randomLong(),
        period: options.period,
        fwd_from_id: forwardPeer && (forwardPeer._ ? forwardPeer : this.appPeersManager.getInputPeerById(forwardPeer)),
        fwd_from_story: options.forwardStoryId,
        albums: options.albums,
        music: options.music
      },
      processResult: processStoryUpdates(this)
    });
  }

  async editStory(options = {}) {
    const peerId = options.peerId || this.appPeersManager.peerId;
    const media = options.media || (options.file && await this.uploadStoryMedia(Object.assign({peerId}, options)));
    const params = {
      peer: this.appPeersManager.getInputPeerById(peerId),
      id: options.id,
      media,
      media_areas: options.mediaAreas,
      caption: options.caption,
      entities: options.caption === undefined ? undefined : options.entities ?? [],
      privacy_rules: options.privacyRules,
      music: options.music
    };
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.editStory',
      params,
      processResult: processStoryUpdates(this)
    });
  }

  editStoryPrivacy(peerId, id, privacyRules) {
    return this.editStory({peerId, id, privacyRules});
  }

  deleteStory(peerId, id) {
    return this.deleteStories(peerId, [id]);
  }

  deleteStories(peerId, ids) {
    const cache = this.getPeerStoriesCache(peerId);
    const savedItems = [];
    for(const id of ids) {
      const item = cache.storiesMap.get(id);
      if(item)
        savedItems.push(item);
      this.handleDeletedStory(cache, id);
    }
    const promise = this.apiManager.invokeApi('stories.deleteStories', {
      peer: this.appPeersManager.getInputPeerById(peerId),
      id: ids
    });
    promise.catch(() => {
      for(const item of savedItems) {
        cache.deleted.delete(item.id);
        this.apiUpdatesManager.processLocalUpdate({
          _: 'updateStory',
          peer: this.appPeersManager.getOutputPeer(peerId),
          story: item
        });
      }
    });
    return promise;
  }

  togglePinned(peerId, storyId, pinned) {
    storyId = toArray(storyId);
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.togglePinned',
      params: {
        peer: this.appPeersManager.getInputPeerById(peerId),
        id: storyId,
        pinned
      },
      processResult: (result) => {
        if(!result.length) {
          return;
        }
        const cache = this.getPeerStoriesCache(peerId);
        const newStories = result.map((storyId) => {
          const story = cache.storiesMap.get(storyId);
          if((story === null || story === void 0 ? void 0 : story._) !== 'storyItem') {
            return;
          }
          return Object.assign(Object.assign({}, story), {pFlags: Object.assign(Object.assign({}, story.pFlags), {pinned: pinned || undefined})});
        });
        this.saveStoryItems(newStories, cache, undefined, true);
      }
    });
  }

  async togglePinnedToTop(peerId, storyIds, pin) {
    var _a;
    const oldPins = [...this.getPeerStoriesCache(peerId).pinnedToTop.entries()].sort((a, b) => a[1] - b[1]).map(([id]) => id);
    const newPins = pin ? oldPins.concat(storyIds) : oldPins.filter((id) => !storyIds.includes(id));
    const appConfig = await this.apiManager.getAppConfig();
    const limit = (_a = appConfig.stories_pinned_to_top_count_max) !== null && _a !== void 0 ? _a : 3;
    if(newPins.length > limit) {
      const error = makeError('STORY_ID_TOO_MANY', '' + limit);
      throw error;
    }
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.togglePinnedToTop',
      params: {
        peer: this.appPeersManager.getInputPeerById(peerId),
        id: newPins
      },
      processResult: () => {
        const cache = this.getPeerStoriesCache(peerId);
        const pinnedToTop = cache.pinnedToTop;
        storyIds.forEach((storyId) => {
          const storyItem = this.getStoryByIdCached(peerId, storyId);
          if(pin)
            pinnedToTop.set(storyId, pinnedToTop.size);
          else
            pinnedToTop.delete(storyId);
          this.saveStoryItem(storyItem, cache, StoriesCacheType.Pinned);
        });
      }
    });
  }

  startLive(options = {}) {
    const peerId = options.peerId || this.appPeersManager.peerId;
    const noforwards = options.noforwards !== undefined ? options.noforwards : options.noForwards;
    const rtmpStream = options.rtmpStream !== undefined ? options.rtmpStream : options.rtmp;
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.startLive',
      params: {
        pinned: options.pinned,
        noforwards,
        rtmp_stream: rtmpStream,
        peer: this.appPeersManager.getInputPeerById(peerId),
        caption: options.caption,
        entities: options.entities,
        privacy_rules: options.privacyRules || [],
        random_id: options.randomId || randomLong(),
        messages_enabled: options.messagesEnabled,
        send_paid_messages_stars: options.sendPaidMessagesStars
      },
      processResult: processStoryUpdates(this)
    });
  }

  activateStealthMode() {
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.activateStealthMode',
      params: {
        past: true,
        future: true
      },
      processResult: (updates) => {
        this.apiUpdatesManager.processUpdateMessage(updates);
      }
    });
  }

  getStealthMode() {
    return this.stealthMode || this.getAllStories().then(() => this.stealthMode);
  }
}
