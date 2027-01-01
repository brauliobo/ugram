import assumeType from '@helpers/assumeType';
import callbackify from '@helpers/callbackify';
import noop from '@helpers/noop';
import insertInDescendSortedArray from '@helpers/array/insertInDescendSortedArray';
import {md5} from 'js-md5';
import bytesFromHex from '@helpers/bytes/bytesFromHex';
import {bigIntFromBytes} from '@helpers/bigInt/bigIntConversion';
import bigInt from 'big-integer';
import fixEmoji from '@lib/richTextProcessor/fixEmoji';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import isEphemeralMessageId from '@appManagers/utils/messageId/isEphemeralMessageId';
import reactionsEqual from '@appManagers/utils/reactions/reactionsEqual';
import {SEND_PAID_REACTION_ANONYMOUS_PEER_ID} from '@appManagers/constants';

const AVAILABLE_EFFECTS_REFERENCE_CONTEXT = {
  type: 'availableEffects'
};

function genericAnimationDocuments(stickers) {
  return callbackify(stickers.getStickerSet('inputStickerSetEmojiGenericAnimations'), (set) => set ? set.documents : []);
}

export class ReactionsSavedTagsAndEffectsMixin {
  preloadGenericAnimations(count = 2) {
    return Promise.resolve(genericAnimationDocuments(this.appStickersManager)).then((available) => {
      const documents = available.slice();
      const promises = [];
      for(let i = 0; i < count && documents.length; ++i) {
        const [document] = documents.splice(Math.floor(Math.random() * documents.length), 1);
        promises.push(this.apiFileManager.downloadMediaURL({media: document}).catch(noop));
      }
      return Promise.all(promises);
    });
  }

  getRandomGenericAnimation() {
    return callbackify(genericAnimationDocuments(this.appStickersManager), (documents) => {
      if(!documents.length) {
        return;
      }
      const pickRandom = (documents) => documents[Math.floor(Math.random() * documents.length)];
      const isDownloaded = (document) => {
        const cacheContext = this.thumbsStorage.getCacheContext(document);
        return !!(cacheContext.downloaded || cacheContext.url);
      };
      const downloaded = documents.filter(isDownloaded);
      const notDownloaded = documents.filter((document) => !isDownloaded(document));
      // * prefer an animation that can be played instantly, while warming up
      // * another random one to keep the variety
      const warmingUp = notDownloaded.length ? pickRandom(notDownloaded) : undefined;
      if(warmingUp) {
        this.apiFileManager.downloadMediaURL({media: warmingUp}).catch(noop);
      }
      return downloaded.length ? pickRandom(downloaded) : warmingUp;
    });
  }

  setSavedReactionTags(savedPeerId, tags) {
    this.savedReactionsTags.set(savedPeerId, tags);
    this.rootScope.dispatchEvent('saved_tags', {savedPeerId, tags});
  }

  getSavedReactionTags(savedPeerId, overwrite) {
    const {savedReactionsTags} = this;
    const cache = savedReactionsTags.get(savedPeerId);
    if(cache && !overwrite) {
      return cache;
    }
    const promise = this.apiManager.invokeApi('messages.getSavedReactionTags', {
      peer: savedPeerId ? this.appPeersManager.getInputPeerById(savedPeerId) : undefined,
      hash: 0
    }).then((messagesSavedReactionTags) => {
      const tags = messagesSavedReactionTags.tags || [];
      if(savedReactionsTags.get(savedPeerId) === promise) {
        this.setSavedReactionTags(savedPeerId, tags);
      }
      return this.getSavedReactionTags(savedPeerId);
    });
    savedReactionsTags.set(savedPeerId, promise);
    return promise;
  }

  async updateSavedReactionTag(reaction, title) {
    await this.apiManager.invokeApi('messages.updateSavedReactionTag', {reaction, title});
    const tags = await this.getSavedReactionTags();
    const tag = tags.find((tag) => reactionsEqual(tag.reaction, reaction));
    if(title)
      tag.title = title;
    else
      delete tag.title;
    this.apiUpdatesManager.processLocalUpdate({_: 'updateSavedReactionTags', tags});
  }

  getAvailableEffects(overwrite) {
    var _a;
    if(this.availableEffects && overwrite) {
      this.availableEffects = undefined;
    }
    return (_a = this.availableEffects) !== null && _a !== void 0 ? _a : (this.availableEffects = this.apiManager.invokeApiSingleProcess({
      method: 'messages.getAvailableEffects',
      processResult: (availableEffects) => {
        assumeType(availableEffects);
        availableEffects.documents.forEach((doc, idx, arr) => {
          arr[idx] = this.appDocsManager.saveDoc(doc, AVAILABLE_EFFECTS_REFERENCE_CONTEXT);
        });
        availableEffects.effects.forEach((availableEffect) => {
          availableEffect.emoticon = fixEmoji(availableEffect.emoticon);
        });
        return this.availableEffects = availableEffects.effects;
      }
    }));
  }

  getAvailableEffect(effect) {
    return callbackify(this.getAvailableEffects(), (effects) => {
      return effects.find((availableEffect) => String(availableEffect.id) === String(effect));
    });
  }

  async searchAvailableEffects({q, emoticon}) {
    const [emojis, availableEffects] = await Promise.all([
      (q === null || q === void 0 ? void 0 : q.trim()) ? (await this.appEmojiManager.prepareAndSearchEmojis({q, limit: Infinity})).map((emoji) => emoji.emoji) : emoticon,
      this.getAvailableEffects()
    ]);
    const set = new Set(emojis);
    return availableEffects.filter((availableEffect) => set.has(availableEffect.emoticon));
  }

  processMessageReactionsChanges({message, changedResults, removedResults, savedPeerId}) {
    if(message.peerId !== this.appPeersManager.peerId) {
      return;
    }
    const {reactions} = message;
    if(reactions && !reactions.pFlags.reactions_as_tags) {
      return;
    }
    if(savedPeerId === undefined) {
      this.processMessageReactionsChanges({
        message,
        changedResults,
        removedResults,
        savedPeerId: this.appPeersManager.getPeerId(message.saved_peer_id)
      });
    }
    const tags = this.savedReactionsTags.get(savedPeerId);
    if(!tags) {
      return;
    }
    if(tags instanceof Promise) {
      this.apiUpdatesManager.processLocalUpdate({_: 'updateSavedReactionTags', savedPeerId});
      return;
    }
    assumeType(tags);
    const getTagLongId = (tag) => {
      const docId = tag.reaction.document_id;
      if(docId) {
        return bigInt('' + docId, 10);
      }
      return bigIntFromBytes(bytesFromHex(md5(tag.reaction.emoticon).slice(0, 16)));
    };
    const insert = (tag) => {
      const cmp = (tag1, tag2) => {
        const diff = tag1.count - tag2.count;
        if(diff) {
          return diff;
        }
        const tag1LongId = getTagLongId(tag1);
        const tag2LongId = getTagLongId(tag2);
        return tag1LongId.compare(tag2LongId);
      };
      insertInDescendSortedArray(tags, tag, ((tag) => tag), undefined, cmp);
    };
    for(const reactionCount of removedResults) {
      const index = tags.findIndex((tag) => reactionsEqual(tag.reaction, reactionCount.reaction));
      const tag = tags[index];
      if(!tag) {
        continue;
      }
      if(!--tag.count) {
        tags.splice(index, 1);
      } else {
        insert(tag);
      }
    }
    for(const reactionCount of changedResults) {
      let tag = tags.find((tag) => reactionsEqual(tag.reaction, reactionCount.reaction));
      if(!tag) {
        tag = {
          _: 'savedReactionTag',
          count: 0,
          reaction: reactionCount.reaction
        };
      }
      ++tag.count;
      insert(tag);
    }
    this.apiUpdatesManager.processLocalUpdate({
      _: 'updateSavedReactionTags',
      tags,
      savedPeerId
    });
  }

  async getPaidReactionPrivacy() {
    if(!this.paidReactionPrivacy) {
      const response = await this.apiManager.invokeApiSingleProcess({
        method: 'messages.getPaidReactionPrivacy',
        params: {}
      });
      if(!this.paidReactionPrivacy) { // (good) if not set in another request or update
        const update = response.updates[0];
        this.onUpdatePaidReactionPrivacy(update);
      }
    }
    return this.paidReactionPrivacy;
  }

  peerIdToPaidReactionPrivacy(peerId) {
    let privacy;
    if(peerId === SEND_PAID_REACTION_ANONYMOUS_PEER_ID) {
      privacy = {_: 'paidReactionPrivacyAnonymous'};
    } else if(peerId === this.appPeersManager.peerId) {
      privacy = {_: 'paidReactionPrivacyDefault'};
    } else if(peerId) {
      privacy = {_: 'paidReactionPrivacyPeer', peer: this.appPeersManager.getInputPeerById(peerId)};
    }
    return privacy;
  }

  togglePaidReactionPrivacy(peerId, mid, sendAsPeerId) {
    if(isEphemeralMessageId(mid)) {
      return Promise.reject({type: 'MESSAGE_ID_INVALID'});
    }
    return this.apiManager.invokeApi('messages.togglePaidReactionPrivacy', {
      peer: this.appPeersManager.getInputPeerById(peerId),
      msg_id: getServerMessageId(mid),
      private: this.peerIdToPaidReactionPrivacy(sendAsPeerId)
    }).then(() => {
      this.sendReaction({
        message: this.appMessagesManager.getMessageByPeer(peerId, mid),
        count: 0,
        onlyLocalWithUpdate: true,
        reaction: {_: 'reactionPaid'},
        sendAsPeerId
      });
    });
  }
}
