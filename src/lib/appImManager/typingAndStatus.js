import {fullPeersStore, getCachedFullPeer} from '@stores/fullPeers';
import {getPeer} from '@stores/peers';
import {i18n, join} from '@lib/langPack';
import PeerTitle from '@components/peerTitle';
import replaceContent from '@helpers/dom/replaceContent';
import htmlToSpan from '@helpers/dom/htmlToSpan';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import getUserStatusString from '@components/wrappers/getUserStatusString';
import getChatMembersString from '@components/wrappers/getChatMembersString';
import NBSP from '@helpers/string/nbsp';
import backend from '@backend';
import {PeerStatusKind, TypingActionKind} from '@backend/model';

const TYPING_LANG_PACK_KEYS = {
  private: {
    [TypingActionKind.TYPING]: 'Peer.Activity.User.TypingText',
    [TypingActionKind.UPLOAD_AUDIO]: 'Peer.Activity.User.SendingFile',
    [TypingActionKind.UPLOAD_DOCUMENT]: 'Peer.Activity.User.SendingFile',
    [TypingActionKind.UPLOAD_PHOTO]: 'Peer.Activity.User.SendingPhoto',
    [TypingActionKind.UPLOAD_VIDEO]: 'Peer.Activity.User.SendingVideo',
    [TypingActionKind.UPLOAD_ROUND]: 'Peer.Activity.User.SendingVideo',
    [TypingActionKind.RECORD_VIDEO]: 'Peer.Activity.User.RecordingVideo',
    [TypingActionKind.RECORD_AUDIO]: 'Peer.Activity.User.RecordingAudio',
    [TypingActionKind.RECORD_ROUND]: 'Peer.Activity.User.RecordingVideo',
    [TypingActionKind.GAME_PLAY]: 'Peer.Activity.User.PlayingGame',
    [TypingActionKind.CHOOSE_STICKER]: 'Peer.Activity.User.ChoosingSticker',
    [TypingActionKind.EMOJI_INTERACTION_SEEN]: 'Peer.Activity.User.EnjoyingAnimations'
  },
  chat: {
    [TypingActionKind.TYPING]: 'Peer.Activity.Chat.TypingText',
    [TypingActionKind.UPLOAD_AUDIO]: 'Peer.Activity.Chat.SendingFile',
    [TypingActionKind.UPLOAD_DOCUMENT]: 'Peer.Activity.Chat.SendingFile',
    [TypingActionKind.UPLOAD_PHOTO]: 'Peer.Activity.Chat.SendingPhoto',
    [TypingActionKind.UPLOAD_VIDEO]: 'Peer.Activity.Chat.SendingVideo',
    [TypingActionKind.UPLOAD_ROUND]: 'Peer.Activity.Chat.SendingVideo',
    [TypingActionKind.RECORD_VIDEO]: 'Peer.Activity.Chat.RecordingVideo',
    [TypingActionKind.RECORD_AUDIO]: 'Peer.Activity.Chat.RecordingAudio',
    [TypingActionKind.RECORD_ROUND]: 'Peer.Activity.Chat.RecordingVideo',
    [TypingActionKind.GAME_PLAY]: 'Peer.Activity.Chat.PlayingGame',
    [TypingActionKind.CHOOSE_STICKER]: 'Peer.Activity.Chat.ChoosingSticker',
    [TypingActionKind.EMOJI_INTERACTION_SEEN]: 'Peer.Activity.Chat.EnjoyingAnimations'
  },
  multi: {
    [TypingActionKind.TYPING]: 'Peer.Activity.Chat.Multi.TypingText1',
    [TypingActionKind.UPLOAD_AUDIO]: 'Peer.Activity.Chat.Multi.SendingFile1',
    [TypingActionKind.UPLOAD_DOCUMENT]: 'Peer.Activity.Chat.Multi.SendingFile1',
    [TypingActionKind.UPLOAD_PHOTO]: 'Peer.Activity.Chat.Multi.SendingPhoto1',
    [TypingActionKind.UPLOAD_VIDEO]: 'Peer.Activity.Chat.Multi.SendingVideo1',
    [TypingActionKind.UPLOAD_ROUND]: 'Peer.Activity.Chat.Multi.SendingVideo1',
    [TypingActionKind.RECORD_VIDEO]: 'Peer.Activity.Chat.Multi.RecordingVideo1',
    [TypingActionKind.RECORD_AUDIO]: 'Peer.Activity.Chat.Multi.RecordingAudio1',
    [TypingActionKind.RECORD_ROUND]: 'Peer.Activity.Chat.Multi.RecordingVideo1',
    [TypingActionKind.GAME_PLAY]: 'Peer.Activity.Chat.Multi.PlayingGame1',
    [TypingActionKind.CHOOSE_STICKER]: 'Peer.Activity.Chat.Multi.ChoosingSticker1'
  },
  pair: {
    [TypingActionKind.TYPING]: 'Peer.Activity.Chat.Pair.TypingText',
    [TypingActionKind.UPLOAD_AUDIO]: 'Peer.Activity.Chat.Pair.SendingFile',
    [TypingActionKind.UPLOAD_DOCUMENT]: 'Peer.Activity.Chat.Pair.SendingFile',
    [TypingActionKind.UPLOAD_PHOTO]: 'Peer.Activity.Chat.Pair.SendingPhoto',
    [TypingActionKind.UPLOAD_VIDEO]: 'Peer.Activity.Chat.Pair.SendingVideo',
    [TypingActionKind.UPLOAD_ROUND]: 'Peer.Activity.Chat.Pair.SendingVideo',
    [TypingActionKind.RECORD_VIDEO]: 'Peer.Activity.Chat.Pair.RecordingVideo',
    [TypingActionKind.RECORD_AUDIO]: 'Peer.Activity.Chat.Pair.RecordingAudio',
    [TypingActionKind.RECORD_ROUND]: 'Peer.Activity.Chat.Pair.RecordingVideo',
    [TypingActionKind.GAME_PLAY]: 'Peer.Activity.Chat.Pair.PlayingGame',
    [TypingActionKind.CHOOSE_STICKER]: 'Peer.Activity.Chat.Pair.ChoosingSticker'
  }
};

export const typingAndStatusMethods = {
  getTypingElement(action) {
    const actionKind = typeof action === 'string' ? action : backend.model.message.typingActionKind(action);
    const el = document.createElement('span');
    let c = 'peer-typing';
    el.classList.add(c);
    el.dataset.action = actionKind;
    switch(actionKind) {
      case TypingActionKind.TYPING: {
        c += '-text';
        for(let i = 0; i < 3; ++i) {
          const cc = c + '-dot';
          const dot = document.createElement('span');
          dot.className = cc + (i === 0 ? ' ' + cc + '-first' : (i === 2 ? ' ' + cc + '-last' : ''));
          el.append(dot);
        }
        break;
      }
      case TypingActionKind.UPLOAD_AUDIO:
      case TypingActionKind.UPLOAD_DOCUMENT:
      case TypingActionKind.UPLOAD_ROUND:
      case TypingActionKind.UPLOAD_VIDEO:
      case TypingActionKind.UPLOAD_PHOTO: {
        c += '-upload';
        break;
      }
      case TypingActionKind.RECORD_AUDIO:
      case TypingActionKind.RECORD_ROUND:
      case TypingActionKind.RECORD_VIDEO: {
        c += '-record';
        break;
      }
      case TypingActionKind.EMOJI_INTERACTION_SEEN:
      case TypingActionKind.CHOOSE_STICKER: {
        c += '-choosing-sticker';
        for(let i = 0; i < 2; ++i) {
          const eye = document.createElement('div');
          eye.className = c + '-eye';
          el.append(eye);
        }
        break;
      }
    }
    el.classList.add(c);
    return el;
  },

  async getPeerTyping(peerId, container, threadId) {
    // * asked for every dialog element that gets built, so the cheap check that
    // * answers "no" for almost every peer goes first without hitting worker IPC
    if(this.activeTypingKeys) {
      const key = threadId ? `${peerId}_${threadId}` : `${peerId}`;
      if(!this.activeTypingKeys.has(key)) {
        return;
      }
    }
    const allTypings = await backend.messages.getTypings(peerId, threadId);
    if(!allTypings?.length) {
      return;
    }
    const isUser = peerId.isUser();
    if(isUser && backend.model.peer.isBot(await backend.peers.get(peerId))) {
      return;
    }
    // * a peer that hasn't reached the mirror yet has no title to render and would be
    // * named "Deleted", so it doesn't get counted either — a private chat never names anyone
    const typings = isUser ?
      allTypings :
      allTypings.filter(({userId}) => !!backend.peers.peek(userId.toPeerId(false)));
    if(!typings.length) {
      return;
    }
    const typing = typings[0];
    // * with exactly two typings there's no point in hiding the second one behind "1 other"
    const isPair = typings.length === 2;
    const mapa = isUser ?
      TYPING_LANG_PACK_KEYS.private :
      (isPair ? TYPING_LANG_PACK_KEYS.pair : (typings.length > 1 ? TYPING_LANG_PACK_KEYS.multi : TYPING_LANG_PACK_KEYS.chat));
    const action = typing.action;
    let actionKind = backend.model.message.typingActionKind(action);
    if(typings.length > 1) {
      const s = {};
      typings.forEach((typing) => {
        const type = backend.model.message.typingActionKind(typing.action);
        if(s[type] === undefined) {
          s[type] = 0;
        }
        ++s[type];
      });
      if(Object.keys(s).length > 1) {
        actionKind = TypingActionKind.TYPING;
      }
    }
    const langPackKey = mapa[actionKind];
    if(!langPackKey) {
      return;
    }
    let args;
    if(peerId.isAnyChat()) {
      const peerTitles = typings.slice(0, isPair ? 2 : 1).map((typing) => {
        const peerTitle = new PeerTitle();
        const promise = peerTitle.update({peerId: typing.userId.toPeerId(false), onlyFirstName: true});
        return {peerTitle, promise};
      });
      args = peerTitles.map(({peerTitle}) => peerTitle.element);
      if(!isPair) {
        args.push(typings.length - 1);
      }
      await Promise.all(peerTitles.map(({promise}) => promise));
    }
    if(!container) {
      container = document.createElement('span');
      container.classList.add('online', 'peer-typing-container');
    }
    container.classList.toggle('peer-typing-flex', actionKind === TypingActionKind.CHOOSE_STICKER || actionKind === TypingActionKind.EMOJI_INTERACTION_SEEN);
    let typingElement = container.firstElementChild;
    if(!typingElement) {
      typingElement = this.getTypingElement(actionKind);
      container.prepend(typingElement);
    } else if(typingElement.dataset.action !== actionKind) {
      typingElement.replaceWith(this.getTypingElement(actionKind));
    }
    if(actionKind === TypingActionKind.EMOJI_INTERACTION_SEEN) {
      if(args) {
        args.pop();
      } else {
        args = [];
      }
      const span = htmlToSpan(wrapEmojiText(action.emoticon));
      args.push(span);
    }
    const descriptionElement = i18n(langPackKey, args);
    descriptionElement.classList.add('peer-typing-description');
    if(container.childElementCount > 1) {
      container.lastElementChild.replaceWith(descriptionElement);
    } else {
      container.append(descriptionElement);
    }
    return container;
  },

  async getChatStatus(chatId, noTyping) {
    const typingEl = noTyping ? undefined : await this.getPeerTyping(chatId.toPeerId(true));
    if(typingEl) {
      return {cached: true, result: Promise.resolve(typingEl)};
    }
    const peerId = chatId.toPeerId(true);
    const chatFull = getCachedFullPeer(peerId);
    const peer = getPeer(peerId);
    void fullPeersStore.request(peerId);
    if(!peer && !chatFull) {
      return {
        cached: false,
        result: fullPeersStore.request(peerId).then((full) => getChatMembersString(chatId, undefined, false, full))
      };
    }
    const subtitle = getChatMembersString(chatId, peer, !chatFull, chatFull);
    const largeGroup = backend.supports('chats.groups') && backend.model.peer.isMegagroup(peer) &&
      (chatFull ? backend.model.peer.participantsCount(chatFull) : backend.model.peer.reportedParticipantsCount(peer)) > 100;
    if(largeGroup) {
      const result = backend.chats.getOnlineCount(peerId).then((count) => this.withOnlineCount(subtitle, count));
      return {cached: false, result};
    }
    return {cached: true, result: Promise.resolve(this.withOnlineCount(subtitle, backend.model.peer.onlineCount(chatFull)))};
  },

  withOnlineCount(subtitle, onlines) {
    if(onlines > 1) {
      const span = document.createElement('span');
      span.append(...join([subtitle, i18n('OnlineCount', [numberThousandSplitter(onlines)])], false));
      return span;
    }
    return subtitle;
  },

  async getUserStatus(userId, ignoreSelf) {
    const result = {
      cached: true,
      result: Promise.resolve(undefined)
    };
    const user = getPeer(userId.toPeerId(false));
    if(!user || (backend.model.peer.isSelf(user) && !ignoreSelf)) {
      return result;
    }
    const subtitle = getUserStatusString(user);
    if(!backend.model.peer.isBot(user) && !backend.model.peer.isSupport(user)) {
      let typingEl = await this.getPeerTyping(userId.toPeerId());
      if(!typingEl && backend.model.peer.statusKind(user.status) === PeerStatusKind.ONLINE) {
        typingEl = document.createElement('span');
        typingEl.classList.add('online');
        typingEl.append(subtitle);
      }
      if(typingEl) {
        result.result = Promise.resolve(typingEl);
        return result;
      }
    }
    result.result = Promise.resolve(subtitle);
    return result;
  },

  async getPeerStatus(peerId, ignoreSelf, noTyping) {
    if(!peerId) {
      return;
    }
    if(peerId.isAnyChat()) {
      return this.getChatStatus(peerId.toChatId(), noTyping);
    }
    return this.getUserStatus(peerId.toUserId(), ignoreSelf);
  },

  async setPeerStatus(options) {
    const {peerId, element, needClear, useWhitespace, middleware, ignoreSelf, noTyping} = options;
    if(!needClear) {
      const typingContainer = element.querySelector('.peer-typing-container');
      if(typingContainer && (await this.getPeerTyping(peerId, typingContainer))) {
        return;
      }
    }
    const result = await this.getPeerStatus(peerId, ignoreSelf, noTyping);
    if(!middleware()) {
      return;
    }
    const placeholder = useWhitespace ? NBSP : '';
    const set = async() => {
      const subtitle = result && (await result.result);
      if(!middleware()) {
        return;
      }
      return () => replaceContent(element, subtitle || placeholder);
    };
    if(!result || result.cached || !needClear) {
      return set();
    }
    return () => {
      return set().then((callback) => callback?.());
    };
  },

  setChoosingStickerTyping(cancel) {
    backend.messages.setTyping({
      peerId: this.chat.peerId,
      action: backend.model.input.typingAction(cancel ? TypingActionKind.CANCEL : TypingActionKind.CHOOSE_STICKER),
      threadId: this.chat.threadId
    });
  }
};
