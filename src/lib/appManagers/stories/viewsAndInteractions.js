import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import reactionsEqual from '@appManagers/utils/reactions/reactionsEqual';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';

const TEST_READ = false;

async function dispatchStoryNotification(manager, peerId, payload) {
  const tab = await manager.appNotificationsManager.getNotificationTab(peerId);
  const port = MTProtoMessagePort.getInstance();
  port.invokeVoid('notificationBuild', Object.assign({}, payload, {
    accountNumber: manager.getAccountNumber(),
    isOtherTabActive: tab ? !!tab.state.idleStartTime : true
  }), tab === null || tab === void 0 ? void 0 : tab.source);
}

export class StoriesViewsAndInteractionsMixin {
  readStories(peerId, maxId) {
    const cache = this.getPeerStoriesCache(peerId);
    if(cache.maxReadId !== undefined && cache.maxReadId >= maxId) {
      return;
    }
    this.apiUpdatesManager.processLocalUpdate({
      _: 'updateReadStories',
      peer: this.appPeersManager.getOutputPeer(peerId),
      max_id: maxId
    });
    if(TEST_READ || this.appUgramManager.shouldSuppressStoryViews()) {
      return;
    }
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.readStories',
      params: {
        peer: this.appPeersManager.getInputPeerById(peerId),
        max_id: maxId
      }
    });
  }

  incrementStoryViews(peerId, ids) {
    if(this.appUgramManager.shouldSuppressStoryViews()) {
      return Promise.resolve();
    }
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.incrementStoryViews',
      params: {
        peer: this.appPeersManager.getInputPeerById(peerId),
        id: ids
      }
    });
  }

  getStoryViewsList(peerId, id, limit, offset = '', q, justContacts, reactionsFirst = true, forwardsFirst = false) {
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.getStoryViewsList',
      params: {
        peer: this.appPeersManager.getInputPeerById(peerId),
        id,
        limit,
        offset,
        q,
        just_contacts: justContacts,
        reactions_first: reactionsFirst,
        forwards_first: forwardsFirst
      },
      processResult: (storiesStoryViews) => {
        this.appPeersManager.saveApiPeers(storiesStoryViews);
        storiesStoryViews.views.forEach((storyView) => {
          if(storyView.message) {
            storyView.message = this.appMessagesManager.saveMessage(storyView.message);
          }
        });
        const views = storiesStoryViews.views.filter((storyView) => {
          return storyView._ === 'storyView';
        });
        return {
          count: storiesStoryViews.count,
          views: views,
          nextOffset: storiesStoryViews.next_offset
        };
      }
    });
  }

  getStoryReactionsList(peerId, id, limit, reaction, offset = '', forwardsFirst = false) {
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.getStoryReactionsList',
      params: {
        forwards_first: forwardsFirst,
        peer: this.appPeersManager.getInputPeerById(peerId),
        id,
        reaction,
        offset,
        limit
      },
      processResult: (result) => {
        this.appPeersManager.saveApiPeers(result);
        return {
          count: result.count,
          reactions: result.reactions,
          nextOffset: result.next_offset
        };
      }
    });
  }

  exportStoryLink(peerId, id) {
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.exportStoryLink',
      params: {
        peer: this.appPeersManager.getInputPeerById(peerId),
        id
      },
      processResult: (result) => result.link || result.url || result
    });
  }

  getStoriesViews(peerId, ids) {
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.getStoriesViews',
      params: {
        peer: this.appPeersManager.getInputPeerById(peerId),
        id: ids
      },
      processResult: (storiesStoryViews) => {
        this.appPeersManager.saveApiPeers(storiesStoryViews);
        const cache = this.getPeerStoriesCache(peerId);
        storiesStoryViews.views.forEach((views, idx) => {
          const id = ids[idx];
          const storyItem = cache.storiesMap.get(id);
          if(!storyItem) {
            return;
          }
          this.saveStoryItems([Object.assign(Object.assign({}, storyItem), {views})], cache);
        });
        return storiesStoryViews.views;
      }
    });
  }

  report(peerId, id, option, message) {
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.report',
      params: {
        peer: this.appPeersManager.getInputPeerById(peerId),
        id,
        option,
        message
      }
    });
  }

  sendReaction(peerId, id, reaction) {
    var _a, _b, _c;
    reaction !== null && reaction !== void 0 ? reaction : (reaction = {_: 'reactionEmpty'});
    const story = this.getStoryByIdCached(peerId, id);
    const views = story.views;
    const newSentReaction = reaction._ === 'reactionEmpty' ? undefined : reaction;
    if(views) {
      const unsetPreviousReaction = () => {
        var _a;
        const reactionCount = (_a = views.reactions) === null || _a === void 0 ? void 0 : _a.find((reactionCount) => reactionsEqual(reactionCount.reaction, story.sent_reaction));
        if(reactionCount) {
          --reactionCount.count;
          if(!reactionCount.count) {
            indexOfAndSplice(views.reactions, reactionCount);
          }
        }
      };
      (_a = views.reactions_count) !== null && _a !== void 0 ? _a : (views.reactions_count = 0);
      if(!story.sent_reaction && newSentReaction) {
        ++views.reactions_count;
      } else if(story.sent_reaction && !newSentReaction) {
        --views.reactions_count;
      }
      unsetPreviousReaction();
      if(newSentReaction) {
        let reactionCount = (_b = views.reactions) === null || _b === void 0 ? void 0 : _b.find((reactionCount) => reactionsEqual(reactionCount.reaction, newSentReaction));
        if(!reactionCount) {
          (_c = views.reactions) !== null && _c !== void 0 ? _c : (views.reactions = []);
          views.reactions.push(reactionCount = {
            _: 'reactionCount',
            reaction: newSentReaction,
            count: 0
          });
        }
        ++reactionCount.count;
      }
    }
    this.saveStoryItems([Object.assign(Object.assign({}, story), {sent_reaction: newSentReaction})], this.getPeerStoriesCache(peerId));
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.sendReaction',
      params: {
        peer: this.appPeersManager.getInputPeerById(peerId),
        reaction,
        story_id: id
      },
      processResult: (updates) => {
        this.apiUpdatesManager.processUpdateMessage(updates);
      }
    });
  }

  hasRights(peerId, storyId, right) {
    if(peerId.isUser()) {
      return this.appPeersManager.peerId === peerId;
    }
    const chatId = peerId.toChatId();
    const story = this.getStoryByIdCached(peerId, storyId);
    const isMyStory = !!story.pFlags.out;
    const canEdit = this.appChatsManager.hasRights(chatId, 'edit_stories');
    const canPost = this.appChatsManager.hasRights(chatId, 'post_stories');
    const canDelete = this.appChatsManager.hasRights(chatId, 'delete_stories');
    switch(right) {
      case 'send': {
        return canPost;
      }
      case 'edit': {
        return !isMyStory ? canEdit : canPost;
      }
      case 'delete': {
        return !isMyStory ? canDelete : canPost;
      }
      case 'archive': {
        return canEdit;
      }
      case 'pin': {
        return canEdit;
      }
      default: {
        return false;
      }
    }
  }

  hasRightsMany(peerId, storyIds, right) {
    return storyIds.every((storyId) => this.hasRights(peerId, storyId, right));
  }

  cantPinDeleteStories(peerId, storyIds) {
    let cantPin = !storyIds.length, cantDelete = !storyIds.length;
    for(const storyId of storyIds) {
      if(!cantPin) {
        cantPin = !this.hasRights(peerId, storyId, 'pin');
      }
      if(!cantDelete) {
        cantDelete = !this.hasRights(peerId, storyId, 'delete');
      }
      if(cantPin && cantDelete)
        break;
    }
    return {cantPin, cantDelete};
  }

  toggleStoriesHidden(peerId, hidden) {
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.togglePeerStoriesHidden',
      params: {
        peer: this.appPeersManager.getInputPeerById(peerId),
        hidden
      },
      processResult: () => {
        const peer = this.getPeer(peerId);
        const pFlags = Object.assign({}, peer.pFlags);
        if(hidden)
          pFlags.stories_hidden = true;
        else
          delete pFlags.stories_hidden;
        const newPeer = Object.assign(Object.assign({}, peer), {pFlags});
        if(peerId.isUser())
          this.appUsersManager.saveApiUsers([newPeer]);
        else
          this.appChatsManager.saveApiChats([newPeer]);
        this.appNotificationsManager.toggleStoriesMute(peerId, hidden, true);
      }
    });
  }

  toggleAllStoriesHidden(hidden) {
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.toggleAllStoriesHidden',
      params: {hidden},
      processResult: (result) => {
        this.rootScope.dispatchEvent('stories_all_hidden', {hidden});
        return result;
      }
    });
  }

  async notifyAboutStory(peerId, story, maxReadId) {
    var _a;
    // * don't notify about our own stories
    if(peerId === this.appPeersManager.peerId || ((_a = story.pFlags) === null || _a === void 0 ? void 0 : _a.out)) {
      return;
    }
    // * a story at or below maxReadId is already seen (e.g. replayed on reconnect)
    if(maxReadId && story.id <= maxReadId) {
      return;
    }
    if(await this.appPeersManager.isPeerRestricted(peerId)) {
      return;
    }
    if(await this.appNotificationsManager.getPeerStoriesMuted(peerId)) {
      return;
    }
    await dispatchStoryNotification(this, peerId, {
      story: {peerId, storyId: story.id}
    });
  }

  // * someone reacted to one of our own stories — unlike a new story, this is gated by the
  // * global reactions settings (account.getReactionsNotifySettings), not by the peer's mute
  async notifyAboutStoryReaction(update) {
    const {reaction, story_id: storyId} = update;
    if(reaction._ === 'reactionEmpty') { // * the reaction was removed
      return;
    }
    const peerId = this.appPeersManager.getPeerId(update.peer);
    if(peerId === this.appPeersManager.peerId) {
      return;
    }
    if(await this.appPeersManager.isPeerRestricted(peerId)) {
      return;
    }
    const notifySettings = await this.appNotificationsManager.getStoryReactionNotifySettings(peerId);
    if(!notifySettings) {
      return;
    }
    await dispatchStoryNotification(this, peerId, {
      storyReaction: {peerId, storyId, reaction, showPreview: notifySettings.showPreview}
    });
  }
}
