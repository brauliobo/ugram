import noop from '@helpers/noop';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import isEphemeralMessageId from '@appManagers/utils/messageId/isEphemeralMessageId';
import getMessageThreadId from '@appManagers/utils/messages/getMessageThreadId';
import removeParticipantReactions from '@appManagers/utils/reactions/removeParticipantReactions';

const DELETE_PARTICIPANT_REACTIONS_REFRESH_LIMIT = 100;

export class ReactionsParticipantMixin {
  getMessagesReactions(peerId, mids) {
    mids = mids.filter((mid) => (!this.appMessagesManager.isEphemeralMessageId(mid) &&
      !this.appMessagesManager.isEphemeralMessage(this.appMessagesManager.getMessageByPeer(peerId, mid))));
    if(!mids.length) {
      return Promise.resolve();
    }
    return this.apiManager.invokeApiSingleProcess({
      method: 'messages.getMessagesReactions',
      params: {
        id: mids.map((mid) => getServerMessageId(mid)),
        peer: this.appPeersManager.getInputPeerById(peerId)
      },
      processResult: (updates) => {
        this.apiUpdatesManager.processUpdateMessage(updates);
      }
    });
  }

  getMessageReactionsList(peerId, mid, limit, reaction, offset) {
    if(isEphemeralMessageId(mid)) {
      return Promise.reject({type: 'MESSAGE_ID_INVALID'});
    }
    return this.apiManager.invokeApiSingleProcess({
      method: 'messages.getMessageReactionsList',
      params: {
        peer: this.appPeersManager.getInputPeerById(peerId),
        id: getServerMessageId(mid),
        limit,
        reaction,
        offset
      },
      processResult: (messageReactionsList) => {
        this.appPeersManager.saveApiPeers(messageReactionsList);
        return messageReactionsList;
      }
    });
  }

  canDeleteParticipantReactions(peerId) {
    return peerId.isAnyChat() && this.appChatsManager.hasRights(peerId.toChatId(), 'delete_messages');
  }

  reportParticipantReaction({peerId, mid, participantPeerId}) {
    if(isEphemeralMessageId(mid)) {
      return Promise.reject({type: 'MESSAGE_ID_INVALID'});
    }
    return this.apiManager.invokeApiSingle('messages.reportReaction', {
      peer: this.appPeersManager.getInputPeerById(peerId),
      id: getServerMessageId(mid),
      reaction_peer: this.appPeersManager.getInputPeerById(participantPeerId)
    });
  }

  removeParticipantReactionsLocally({peerId, participantPeerId, mid, originMid, knownReaction}) {
    const storage = this.appMessagesManager.getHistoryMessagesStorage(peerId);
    const messages = mid !== undefined ? [storage.get(mid)] : Array.from(storage.values());
    const isForum = this.appPeersManager.isForum(peerId);
    const isBotforum = this.appPeersManager.isBotforum(peerId);
    const reactionMids = [];
    for(const message of messages) {
      if(!(message === null || message === void 0 ? void 0 : message.reactions)) {
        continue;
      }
      if(getServerMessageId(message.mid) > 0) {
        reactionMids.push(message.mid);
      }
      const reactions = removeParticipantReactions({
        reactions: message.reactions,
        participantPeerId,
        knownReaction: message.mid === (mid !== null && mid !== void 0 ? mid : originMid) ? knownReaction : undefined
      });
      if(reactions === message.reactions) {
        continue;
      }
      const threadId = (isForum || isBotforum) ? getMessageThreadId(message, {isForum, isBotforum}) : undefined;
      this.apiUpdatesManager.processLocalUpdate({
        _: 'updateMessageReactions',
        peer: this.appPeersManager.getOutputPeer(peerId),
        msg_id: getServerMessageId(message.mid),
        top_msg_id: threadId ? getServerMessageId(threadId) : undefined,
        saved_peer_id: message.saved_peer_id,
        reactions,
        local: true
      });
    }
    return reactionMids;
  }

  deleteParticipantReaction({peerId, mid, participantPeerId, knownReaction}) {
    if(isEphemeralMessageId(mid)) {
      return Promise.reject({type: 'MESSAGE_ID_INVALID'});
    }
    this.removeParticipantReactionsLocally({peerId, participantPeerId, mid, knownReaction});
    return this.apiManager.invokeApiSingleProcess({
      method: 'messages.deleteParticipantReaction',
      params: {
        peer: this.appPeersManager.getInputPeerById(peerId),
        msg_id: getServerMessageId(mid),
        participant: this.appPeersManager.getInputPeerById(participantPeerId)
      },
      processResult: (updates) => {
        this.apiUpdatesManager.processUpdateMessage(updates);
        return updates;
      }
    });
  }

  deleteParticipantReactions({peerId, participantPeerId, originMid, knownReaction}) {
    const reactionMids = this.removeParticipantReactionsLocally({
      peerId,
      participantPeerId,
      mid: undefined,
      originMid,
      knownReaction
    });
    return this.apiManager.invokeApiSingle('messages.deleteParticipantReactions', {
      peer: this.appPeersManager.getInputPeerById(peerId),
      participant: this.appPeersManager.getInputPeerById(participantPeerId)
    }).then((result) => {
      // The bulk method returns Bool instead of reaction updates. Optimistic
      // cleanup can only identify participants present in the truncated local
      // lists, so refresh a bounded set of the newest loaded reaction counters.
      const mids = reactionMids
        .sort((a, b) => getServerMessageId(b) - getServerMessageId(a))
        .slice(0, DELETE_PARTICIPANT_REACTIONS_REFRESH_LIMIT);
      if(mids.length) {
        this.getMessagesReactions(peerId, mids).catch(noop);
      }
      return result;
    });
  }

  setDefaultReaction(reaction) {
    return this.apiManager.invokeApi('messages.setDefaultReaction', {reaction}).then(async(value) => {
      if(value) {
        const appConfig = await this.apiManager.getConfig();
        if(appConfig) {
          appConfig.reactions_default = reaction;
        }
        this.rootScope.dispatchEvent('quick_reaction', reaction);
      }
      return value;
    });
  }
}
