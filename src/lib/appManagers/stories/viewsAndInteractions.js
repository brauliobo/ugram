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
      processResult: (result) => result.link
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

  onUpdateSentStoryReaction({peer, story_id: id, reaction}) {
    const peerId = this.appPeersManager.getPeerId(peer);
    const story = this.getStoryByIdCached(peerId, id);
    if(story?._ !== 'storyItem') return;
    const sent = reaction._ === 'reactionEmpty' ? undefined : reaction;
    if(story.sent_reaction === sent || reactionsEqual(story.sent_reaction, sent)) return;
    const views = story.views;
    if(views) {
      const previous = views.reactions?.find(item => reactionsEqual(item.reaction, story.sent_reaction));
      if(previous && !--previous.count) indexOfAndSplice(views.reactions, previous);
      views.reactions_count = (views.reactions_count ?? 0) + Number(!!sent) - Number(!!story.sent_reaction);
      if(sent) {
        views.reactions ??= [];
        const current = views.reactions.find(item => reactionsEqual(item.reaction, sent));
        if(current) ++current.count;
        else views.reactions.push({_: 'reactionCount', reaction: sent, count: 1});
      }
    }
    this.saveStoryItems([{...story, sent_reaction: sent}], this.getPeerStoriesCache(peerId));
  }

  sendReaction(peerId, id, reaction) {
    reaction ??= {_: 'reactionEmpty'};
    return this.apiManager.invokeApiSingleProcess({
      method: 'stories.sendReaction',
      params: {
        peer: this.appPeersManager.getInputPeerById(peerId),
        reaction,
        story_id: id
      },
      processResult: (updates) => {
        this.apiUpdatesManager.processUpdateMessage(updates);
        this.onUpdateSentStoryReaction({peer: this.appPeersManager.getOutputPeer(peerId), story_id: id, reaction});
      }
    });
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
