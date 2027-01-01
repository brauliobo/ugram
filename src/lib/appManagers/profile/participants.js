import SearchIndex from '@lib/searchIndex';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import filterParticipantsByQuery from '@appManagers/utils/chats/filterParticipantsByQuery';
import assumeType from '@helpers/assumeType';
import makeError from '@helpers/makeError';
import callbackify from '@helpers/callbackify';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import getParticipantsCount from '@appManagers/utils/chats/getParticipantsCount';
import callbackifyAll from '@helpers/callbackifyAll';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import {isParticipantAdmin} from '@appManagers/utils/chats/isParticipantAdmin';

const defaultGetChannelParticipantsOptions = {
  filter: {_: 'channelParticipantsRecent'},
  limit: 200,
  offset: 0
};

export class ProfileParticipantsMixin {
  filterParticipantsByQuery(participants, q) {
    return filterParticipantsByQuery(participants, q, {
      appPeersManager: this.appPeersManager,
      appUsersManager: this.appUsersManager
    });
  }

  getParticipants(options) {
    options = Object.assign(Object.assign({}, defaultGetChannelParticipantsOptions), options);
    const {id, filter} = options;
    if(this.appChatsManager.isChannel(id) || this.appChatsManager.isCommunity(id)) {
      return this.getChannelParticipants(options);
    }
    return callbackify(this.getChatFull(id), (chatFull) => {
      const chatParticipants = chatFull.participants;
      if(chatParticipants._ !== 'chatParticipants') {
        throw makeError('CHAT_PRIVATE');
      }
      let {participants} = chatParticipants;
      if(filter._ === 'channelParticipantsAdmins') {
        participants = participants.filter((participant) => {
          return isParticipantAdmin(participant);
        });
      }
      const query = filter.q;
      if(query === null || query === void 0 ? void 0 : query.trim()) {
        participants = this.filterParticipantsByQuery(participants, query);
      }
      return Object.assign(Object.assign({}, chatParticipants), {participants});
    });
  }

  getParticipant(id, peerId) {
    if(this.appChatsManager.isChannel(id) || this.appChatsManager.isCommunity(id)) {
      return this.getChannelParticipant(id, peerId);
    }
    return Promise.resolve(this.getParticipants({id})).then((chatParticipants) => {
      assumeType(chatParticipants);
      const found = chatParticipants.participants.find((chatParticipant) => {
        if(getParticipantPeerId(chatParticipant) === peerId) {
          return chatParticipant;
        }
      });
      if(!found) {
        throw makeError('USER_NOT_PARTICIPANT');
      }
      return found;
    });
  }

  getChannelParticipants(options) {
    options = Object.assign(Object.assign({}, defaultGetChannelParticipantsOptions), options);
    const {id, filter, offset = 0, limit} = options;
    if(!this.appChatsManager.hasRights(id, 'view_participants')) {
      throw makeError('CHAT_ADMIN_REQUIRED');
    }
    if(this.appPeersManager.isMonoforum(id === null || id === void 0 ? void 0 : id.toPeerId(true))) {
      return {
        _: 'channels.channelParticipants',
        chats: [],
        count: 0,
        participants: [],
        users: []
      };
    }
    const MANUALLY_FILTER = new Set([
      'channelParticipantsAdmins'
    ]);
    const result = this.apiManager.invokeApiCacheable('channels.getParticipants', {
      channel: this.appChatsManager.getChannelInput(id),
      filter,
      offset,
      limit,
      hash: '0'
    }, {cacheSeconds: 60, syncIfHasResult: true});
    let sendAsPeersResult;
    if(options.forMessagesSearch) {
      try {
        sendAsPeersResult = this.appChatsManager.getSendAs(id);
        if(sendAsPeersResult instanceof Promise) {
          sendAsPeersResult = sendAsPeersResult.catch(() => undefined);
        }
      } catch(err) {
      }
    }
    return callbackifyAll([result, sendAsPeersResult], ([result, sendAsPeers]) => {
      this.appPeersManager.saveApiPeers(result);
      const q = filter.q;
      if(sendAsPeers) { // * insert group and self if have send as peers
        const sendAsParticipants = sendAsPeers.map((sendAsPeer) => {
          return {
            _: 'channelParticipant',
            date: 0,
            user_id: 0,
            peer: sendAsPeer.peer
          };
        });
        const peerId = id.toPeerId(true);
        const channelParticipant = {
          _: 'channelParticipant',
          date: 0,
          user_id: 0,
          peer: this.appPeersManager.getOutputPeer(peerId)
        };
        const myPeerId = this.appPeersManager.peerId;
        const myParticipant = {
          _: 'channelParticipant',
          date: 0,
          user_id: myPeerId.toUserId()
        };
        sendAsParticipants.unshift(channelParticipant, myParticipant);
        const participants = result.participants.slice();
        const sendAsFiltered = this.filterParticipantsByQuery(sendAsParticipants, q);
        if((sendAsFiltered.includes(channelParticipant) || !(q === null || q === void 0 ? void 0 : q.trim())) &&
          !participants.some((p) => getParticipantPeerId(p) === peerId)) {
          indexOfAndSplice(sendAsFiltered, channelParticipant);
          participants.unshift(channelParticipant);
        }
        for(const participant of sendAsFiltered) {
          const peerId = getParticipantPeerId(participant);
          if(!participants.some((p) => getParticipantPeerId(p) === peerId) ||
            !participants.some((p) => getParticipantPeerId(p) === myPeerId)) {
            participants.unshift(myParticipant);
            break;
          }
        }
        return Object.assign(Object.assign({}, result), {participants});
      }
      if(MANUALLY_FILTER.has(filter._) && (q === null || q === void 0 ? void 0 : q.trim())) {
        return Object.assign(Object.assign({}, result), {participants: this.filterParticipantsByQuery(result.participants, q)});
      }
      return result;
    });
  }

  getChannelParticipant(id, peerId) {
    return this.apiManager.invokeApiSingle('channels.getParticipant', {
      channel: this.appChatsManager.getChannelInput(id),
      participant: this.appPeersManager.getInputPeerById(peerId)
    }).then((channelParticipant) => {
      this.appUsersManager.saveApiUsers(channelParticipant.users);
      return channelParticipant.participant;
    });
  }

  getMentions(chatId, query, threadId, global, includeGuestBots) {
    const processUserIds = (topPeers) => {
      const startsWithAt = query.charAt(0) === '@';
      if(startsWithAt)
        query = query.slice(1);
      const hasQuery = !!query.trim();
      if(!hasQuery) {
        return Array.from(new Set(topPeers.map((peer) => peer.id)));
      }
      const index = new SearchIndex({
        ignoreCase: true
      });
      const ratingMap = new Map();
      topPeers.forEach((peer) => {
        index.indexObject(peer.id, this.appUsersManager.getUserSearchText(peer.id));
        ratingMap.set(peer.id, peer.rating);
      });
      const peerIds = Array.from(index.search(query));
      peerIds.sort((a, b) => ratingMap.get(b) - ratingMap.get(a));
      return peerIds;
    };
    let promise;
    if(this.appChatsManager.isChannel(chatId)) {
      promise = Promise.resolve(this.getChannelParticipants({
        id: chatId,
        filter: {
          _: 'channelParticipantsMentions',
          q: query,
          top_msg_id: getServerMessageId(threadId)
        },
        limit: 50,
        offset: 0
      })).then((cP) => {
        return cP.participants.map((p) => getParticipantPeerId(p));
      });
    } else if(chatId) {
      promise = Promise.resolve(this.getChatFull(chatId)).then((chatFull) => {
        return chatFull.participants.participants.map((p) => p.user_id.toPeerId());
      });
    }
    return Promise.all([
      global ? [] : this.appUsersManager.getTopPeers('bots_inline').catch(() => []),
      promise,
      global && this.appUsersManager.getContactsPeerIds(query, false, 'rating', 30),
      // * guest bots (bot_guestchat) are offered like inline bots when the @username is at the very
      // * start of the message, so the user can send a guest-chat message to them
      includeGuestBots ? this.appUsersManager.getTopPeers('bots_guestchat').catch(() => []) : []
    ]).then(([botsInlineTopPeers, chatMembers, searchResults, guestChatBots]) => {
      if(searchResults) {
        searchResults = searchResults.filter((peerId) => {
          const peer = this.appPeersManager.getPeer(peerId);
          return !!getPeerActiveUsernames(peer)[0];
        });
      }
      guestChatBots = guestChatBots.filter((topPeer) => {
        const user = this.appUsersManager.getUser(topPeer.id);
        return !!(user && user.pFlags.bot && user.pFlags.bot_guestchat);
      });
      const convertPeerIds = (peerIds) => peerIds ? peerIds.map((peerId) => ({id: peerId, rating: 0})) : [];
      const peers = botsInlineTopPeers.concat(guestChatBots, convertPeerIds(chatMembers), convertPeerIds(searchResults));
      return processUserIds(peers);
    });
  }

  invalidateChannelParticipants(id) {
    this.apiManager.clearCache('channels.getParticipants', (params) => params.channel.channel_id === id);
    if(!this.getCachedFullChat(id)) {
      return;
    }
    this.refreshFullPeer(id.toPeerId(true));
  }

  verifyParticipantForOnlineCount(participant) {
    const user = this.appUsersManager.getUser(participant.user_id);
    return !!(user && user.status && user.status._ === 'userStatusOnline');
  }

  reduceParticipantsForOnlineCount(participants) {
    return participants.reduce((acc, participant) => {
      return acc + +this.verifyParticipantForOnlineCount(participant);
    }, 0);
  }

  getOnlines(id) {
    const minOnline = 1;
    if(this.appChatsManager.isBroadcast(id)) {
      return minOnline;
    }
    return callbackify(this.getChatFull(id), (chatFull) => {
      if(getParticipantsCount(chatFull) < 2) {
        return minOnline;
      }
      if(this.appChatsManager.isMegagroup(id)) {
        if(chatFull.participants_count <= 100) {
          const channelParticipantsResult = this.getChannelParticipants({
            id,
            filter: {_: 'channelParticipantsRecent'},
            limit: 100
          });
          return callbackify(channelParticipantsResult, (channelParticipants) => {
            return this.reduceParticipantsForOnlineCount(channelParticipants.participants);
          });
        }
        const chatOnlinesResult = this.apiManager.invokeApiCacheable('messages.getOnlines', {
          peer: this.appChatsManager.getChannelInputPeer(id)
        }, {cacheSeconds: 60, syncIfHasResult: true});
        return callbackify(chatOnlinesResult, (chatOnlines) => {
          var _a;
          const onlines = (_a = chatOnlines.onlines) !== null && _a !== void 0 ? _a : minOnline;
          return onlines;
        });
      }
      const _participants = chatFull.participants;
      if(_participants === null || _participants === void 0 ? void 0 : _participants.participants) {
        return this.reduceParticipantsForOnlineCount(_participants.participants);
      } else {
        return minOnline;
      }
    });
  }
}
