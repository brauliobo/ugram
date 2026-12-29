import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import deferredPromise from '@helpers/cancellablePromise';
import pause from '@helpers/schedulers/pause';
import assumeType from '@helpers/assumeType';
import makeError from '@helpers/makeError';
import callbackify from '@helpers/callbackify';
import {isForumTopic} from '@appManagers/utils/dialogs/isDialog';

export const forumsAndSavedMethods = {
  flushForumTopicsCache(peerId) {
    const cache = this.forumTopics.get(peerId);
    if(!cache) {
      return;
    }
    const folder = this.folders[peerId];
    if(folder) {
      if(folder.dispatchUnreadTimeout) {
        clearTimeout(folder.dispatchUnreadTimeout);
      }
      delete this.allDialogsLoaded[peerId];
      delete this.pinnedOrders[peerId];
      delete this.dialogsOffsetDate[peerId];
      delete this.folders[peerId];
    }
    cache.topics.clear();
    cache.temporaryTopics.clear();
  },

  getForumTopicsCache(peerId) {
    let forumTopics = this.forumTopics.get(peerId);
    if(!forumTopics) {
      forumTopics = {
        topics: new Map(),
        temporaryTopics: new Map(),
        deletedTopics: new Set(),
        getTopicPromises: new Map(),
        index: this.createSearchIndex()
      };
      this.forumTopics.set(peerId, forumTopics);
    }
    return forumTopics;
  },

  getForumTopicById(peerId, topicId) {
    if(!this.appPeersManager.isForum(peerId) && !this.appPeersManager.isBotforum(peerId)) {
      return Promise.reject(makeError('CHANNEL_FORUM_MISSING'));
    }
    const cache = this.getForumTopicsCache(peerId);
    let promise;
    if(topicId) {
      promise = cache.getTopicPromises.get(topicId);
      if(promise) {
        return promise;
      }
      if(cache.deletedTopics.has(topicId)) {
        return Promise.resolve(undefined);
      }
      cache.getTopicPromises.set(topicId, promise = deferredPromise());
    }
    cache.getTopicsPromise ??= pause(0).then(() => {
      const promises = {};
      const ids = [];
      for(const [topicId, promise] of cache.getTopicPromises) {
        promises[topicId] = promise;
        ids.push(getServerMessageId(topicId));
      }
      cache.getTopicPromises.clear();
      // Resolve any topic promises the response didn't fulfil with `undefined`, and decide which to
      // remember as deleted. `deletedTopics` is a permanent in-memory blacklist (the by-id fetch
      // short-circuits on it), so we must only add a topic that's GENUINELY gone — otherwise a
      // transient miss hides a live topic until a full app reload.
      const resolveLeft = (isDeleted) => {
        for(const topicId in promises) {
          promises[topicId].resolve(undefined);
          if(isDeleted(+topicId)) {
            cache.deletedTopics.add(+topicId);
          }
        }
      };
      if(this.getForumTopicsCache(peerId) !== cache) {
        resolveLeft(() => false);
        return;
      }
      const topicsFolder = this.getFolder(peerId);
      return Promise.all([
        this.apiManager.invokeApi('messages.getForumTopicsByID', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          topics: ids
        }),
        topicsFolder.count === null && this.apiManager.invokeApi('messages.getForumTopics', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          offset_date: 0,
          offset_id: 0,
          limit: 1,
          offset_topic: 0
        })
      ]).then(([messagesForumTopics, allMessagesForumTopicsResult]) => {
        if(this.getForumTopicsCache(peerId) !== cache) {
          resolveLeft(() => false);
          return;
        }
        // capture the topics the server EXPLICITLY reported as deleted before applyDialogs filters
        // `forumTopicDeleted` out (ids here are raw server ids)
        const deletedServerIds = new Set((messagesForumTopics.topics || [])
          .filter((topic) => topic._ === 'forumTopicDeleted')
          .map((topic) => topic.id));
        this.applyDialogs(messagesForumTopics, peerId);
        if(typeof allMessagesForumTopicsResult?.count === 'number') {
          topicsFolder.count = allMessagesForumTopicsResult.count;
        }
        messagesForumTopics.topics.forEach((forumTopic) => {
          if(isForumTopic(forumTopic)) {
            promises[forumTopic.id]?.resolve(forumTopic);
            delete promises[forumTopic.id];
          }
        });
        resolveLeft((encodedTopicId) => deletedServerIds.has(getServerMessageId(encodedTopicId)));
      }, (error) => {
        this.log.error('getForumTopicsByID failed, not marking topics deleted', peerId, ids, error);
        resolveLeft(() => false);
      }).then(() => {
        cache.getTopicsPromise = undefined;
        if(cache.getTopicPromises.size) {
          this.getForumTopicById(peerId);
        }
      });
    });
    return promise || cache.getTopicsPromise;
  },

  setTemporaryForumTopic(topic) {
    const cache = this.getForumTopicsCache(topic.peerId);
    cache.temporaryTopics.set(topic.id, topic);
    return () => {
      cache.temporaryTopics.delete(topic.id);
    };
  },

  getForumTopic(peerId, topicId) {
    const forumTopics = this.forumTopics.get(peerId);
    return forumTopics?.topics?.get(topicId) || forumTopics?.temporaryTopics?.get(topicId);
  },

  getForumTopicOrReload(peerId, topicId) {
    const forumTopic = this.getForumTopic(peerId, topicId);
    if(forumTopic) {
      return forumTopic;
    }
    const cache = this.getForumTopicsCache(peerId);
    return cache?.deletedTopics?.has(topicId) ? undefined : this.getForumTopicById(peerId, topicId);
  },

  processTopics(peerId, result) {
    return callbackify(result, (result) => {
      if('pts' in result && peerId.isAnyChat()) {
        this.apiUpdatesManager.addChannelState(peerId.toChatId(), result.pts);
      }
      const peer = this.appPeersManager.getOutputPeer(peerId);
      result.topics = result.topics.map((topic) => {
        if(!isForumTopic(topic)) {
          return;
        }
        topic.peer = peer;
        topic.id = this.appMessagesIdsManager.generateMessageId(topic.id, peer.channel_id);
        return topic;
      }).filter(Boolean);
      return result;
    });
  },

  processTopicsPromise(peerId, promise) {
    return promise.then((result) => {
      this.processTopics(peerId, result);
      return result;
    });
  },

  getForumUnreadCount(peerId, ignoreIfAsMessages) {
    if(!this.appPeersManager.isForum(peerId)) {
      return;
    }
    if(ignoreIfAsMessages) {
      const dialog = this.getDialogOnly(peerId);
      if(dialog && dialog.pFlags.view_forum_as_messages) {
        return;
      }
    }
    const folder = this.getFolder(peerId);
    const f = folder.dialogs.length >= 20 || this.isDialogsLoaded(peerId) ?
      folder.dialogs.slice(0, 20) :
      callbackify(this.getDialogs({filterId: peerId, limit: 20}), (result) => {
        return result.dialogs;
      });
    return callbackify(f, (dialogs) => {
      assumeType(dialogs);
      return {
        count: dialogs.reduce((acc, v) => acc + +!!v.unread_count, 0),
        hasUnmuted: dialogs.some((dialog) => dialog.unread_count && this.isDialogUnmuted(dialog))
      };
    });
  },

  canManageTopic(forumTopic) {
    // Callers may pass a topic that isn't in storage yet (e.g. a just-created topic being opened
    // before its forumTopic is fetched) — don't crash on the missing object.
    if(!forumTopic) {
      return false;
    }
    if(forumTopic.pFlags.my) {
      return true;
    }
    const peerId = forumTopic.peerId;
    // Note: currently, it doesn't matter if the user can't create the topics inside the botforum. We allow the user to manage the topics anyway.
    if(this.appPeersManager.isBotforum(peerId)) {
      return true;
    }
    if(!peerId.isAnyChat()) {
      return false;
    }
    const chatId = peerId.toChatId();
    return this.appChatsManager.getChat(chatId).admin_rights ?
      this.appChatsManager.hasRights(forumTopic.peerId.toChatId(), 'manage_topics') :
      false;
  },

  getSavedDialogById(peerId) {
    let promise = this.savedDialogsPromises.get(peerId);
    if(promise) {
      return promise;
    }
    const myId = this.appPeersManager.peerId;
    promise = this.apiManager.invokeApi('messages.getSavedHistory', {
      peer: this.appPeersManager.getInputPeerById(peerId),
      add_offset: 0,
      hash: 0,
      limit: 1,
      max_id: 0,
      min_id: 0,
      offset_date: 0,
      offset_id: 0
    }).then((messagesMessages) => {
      assumeType(messagesMessages);
      if(this.savedDialogsPromises.get(peerId) === promise) {
        this.savedDialogsPromises.delete(peerId);
      }
      this.appMessagesManager.saveApiResult(messagesMessages);
      const messages = messagesMessages.messages;
      const message = messages[0];
      if(!message) {
        this.log('reloaded saved dialog is empty', peerId);
        this.dropDialogOnDeletion(myId, peerId);
        return;
      }
      const pinnedOrder = this.getPinnedOrders(myId);
      const dialog = {
        _: 'savedDialog',
        peer: this.appPeersManager.getOutputPeer(peerId),
        pFlags: {
          pinned: pinnedOrder.includes(peerId) || undefined
        },
        top_message: message.id || 0
      };
      this.log('saving reloaded saved dialog', peerId);
      this.applyDialogs({
        _: 'messages.savedDialogs',
        dialogs: [dialog]
      });
      return dialog.peerId ? dialog : undefined;
    });
  }
};
