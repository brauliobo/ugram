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
import apiManagerProxy from '@lib/apiManagerProxy';
import NBSP from '@helpers/string/nbsp';

const TYPING_LANG_PACK_KEYS = {
  private: {
    'sendMessageTypingAction': 'Peer.Activity.User.TypingText',
    'sendMessageUploadAudioAction': 'Peer.Activity.User.SendingFile',
    'sendMessageUploadDocumentAction': 'Peer.Activity.User.SendingFile',
    'sendMessageUploadPhotoAction': 'Peer.Activity.User.SendingPhoto',
    'sendMessageUploadVideoAction': 'Peer.Activity.User.SendingVideo',
    'sendMessageUploadRoundAction': 'Peer.Activity.User.SendingVideo',
    'sendMessageRecordVideoAction': 'Peer.Activity.User.RecordingVideo',
    'sendMessageRecordAudioAction': 'Peer.Activity.User.RecordingAudio',
    'sendMessageRecordRoundAction': 'Peer.Activity.User.RecordingVideo',
    'sendMessageGamePlayAction': 'Peer.Activity.User.PlayingGame',
    'sendMessageChooseStickerAction': 'Peer.Activity.User.ChoosingSticker',
    'sendMessageEmojiInteractionSeen': 'Peer.Activity.User.EnjoyingAnimations'
  },
  chat: {
    'sendMessageTypingAction': 'Peer.Activity.Chat.TypingText',
    'sendMessageUploadAudioAction': 'Peer.Activity.Chat.SendingFile',
    'sendMessageUploadDocumentAction': 'Peer.Activity.Chat.SendingFile',
    'sendMessageUploadPhotoAction': 'Peer.Activity.Chat.SendingPhoto',
    'sendMessageUploadVideoAction': 'Peer.Activity.Chat.SendingVideo',
    'sendMessageUploadRoundAction': 'Peer.Activity.Chat.SendingVideo',
    'sendMessageRecordVideoAction': 'Peer.Activity.Chat.RecordingVideo',
    'sendMessageRecordAudioAction': 'Peer.Activity.Chat.RecordingAudio',
    'sendMessageRecordRoundAction': 'Peer.Activity.Chat.RecordingVideo',
    'sendMessageGamePlayAction': 'Peer.Activity.Chat.PlayingGame',
    'sendMessageChooseStickerAction': 'Peer.Activity.Chat.ChoosingSticker',
    'sendMessageEmojiInteractionSeen': 'Peer.Activity.Chat.EnjoyingAnimations'
  },
  multi: {
    'sendMessageTypingAction': 'Peer.Activity.Chat.Multi.TypingText1',
    'sendMessageUploadAudioAction': 'Peer.Activity.Chat.Multi.SendingFile1',
    'sendMessageUploadDocumentAction': 'Peer.Activity.Chat.Multi.SendingFile1',
    'sendMessageUploadPhotoAction': 'Peer.Activity.Chat.Multi.SendingPhoto1',
    'sendMessageUploadVideoAction': 'Peer.Activity.Chat.Multi.SendingVideo1',
    'sendMessageUploadRoundAction': 'Peer.Activity.Chat.Multi.SendingVideo1',
    'sendMessageRecordVideoAction': 'Peer.Activity.Chat.Multi.RecordingVideo1',
    'sendMessageRecordAudioAction': 'Peer.Activity.Chat.Multi.RecordingAudio1',
    'sendMessageRecordRoundAction': 'Peer.Activity.Chat.Multi.RecordingVideo1',
    'sendMessageGamePlayAction': 'Peer.Activity.Chat.Multi.PlayingGame1',
    'sendMessageChooseStickerAction': 'Peer.Activity.Chat.Multi.ChoosingSticker1'
  },
  pair: {
    'sendMessageTypingAction': 'Peer.Activity.Chat.Pair.TypingText',
    'sendMessageUploadAudioAction': 'Peer.Activity.Chat.Pair.SendingFile',
    'sendMessageUploadDocumentAction': 'Peer.Activity.Chat.Pair.SendingFile',
    'sendMessageUploadPhotoAction': 'Peer.Activity.Chat.Pair.SendingPhoto',
    'sendMessageUploadVideoAction': 'Peer.Activity.Chat.Pair.SendingVideo',
    'sendMessageUploadRoundAction': 'Peer.Activity.Chat.Pair.SendingVideo',
    'sendMessageRecordVideoAction': 'Peer.Activity.Chat.Pair.RecordingVideo',
    'sendMessageRecordAudioAction': 'Peer.Activity.Chat.Pair.RecordingAudio',
    'sendMessageRecordRoundAction': 'Peer.Activity.Chat.Pair.RecordingVideo',
    'sendMessageGamePlayAction': 'Peer.Activity.Chat.Pair.PlayingGame',
    'sendMessageChooseStickerAction': 'Peer.Activity.Chat.Pair.ChoosingSticker'
  }
};

export const typingAndStatusMethods = {
  getTypingElement(action) {
    const el = document.createElement('span');
    let c = 'peer-typing';
    el.classList.add(c);
    el.dataset.action = action._;
    switch(action._) {
      case 'sendMessageTypingAction': {
        c += '-text';
        for(let i = 0; i < 3; ++i) {
          const cc = c + '-dot';
          const dot = document.createElement('span');
          dot.className = cc + (i === 0 ? ' ' + cc + '-first' : (i === 2 ? ' ' + cc + '-last' : ''));
          el.append(dot);
        }
        break;
      }
      case 'sendMessageUploadAudioAction':
      case 'sendMessageUploadDocumentAction':
      case 'sendMessageUploadRoundAction':
      case 'sendMessageUploadVideoAction':
      case 'sendMessageUploadPhotoAction': {
        c += '-upload';
        break;
      }
      case 'sendMessageRecordAudioAction':
      case 'sendMessageRecordRoundAction':
      case 'sendMessageRecordVideoAction': {
        c += '-record';
        break;
      }
      case 'sendMessageEmojiInteractionSeen':
      case 'sendMessageChooseStickerAction': {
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
    const allTypings = await this.managers.appProfileManager.getPeerTypings(peerId, threadId);
    if(!allTypings?.length) {
      return;
    }
    const isUser = peerId.isUser();
    if(isUser && (await this.managers.appUsersManager.isBot(peerId))) {
      return;
    }
    // * a peer that hasn't reached the mirror yet has no title to render and would be
    // * named "Deleted", so it doesn't get counted either — a private chat never names anyone
    const typings = isUser ?
      allTypings :
      allTypings.filter(({userId}) => !!apiManagerProxy.getPeer(userId.toPeerId(false)));
    if(!typings.length) {
      return;
    }
    const typing = typings[0];
    // * with exactly two typings there's no point in hiding the second one behind "1 other"
    const isPair = typings.length === 2;
    const mapa = isUser ?
      TYPING_LANG_PACK_KEYS.private :
      (isPair ? TYPING_LANG_PACK_KEYS.pair : (typings.length > 1 ? TYPING_LANG_PACK_KEYS.multi : TYPING_LANG_PACK_KEYS.chat));
    let action = typing.action;
    if(typings.length > 1) {
      const s = {};
      typings.forEach((typing) => {
        const type = typing.action._;
        if(s[type] === undefined) {
          s[type] = 0;
        }
        ++s[type];
      });
      if(Object.keys(s).length > 1) {
        action = {
          _: 'sendMessageTypingAction'
        };
      }
    }
    const langPackKey = mapa[action._];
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
    container.classList.toggle('peer-typing-flex', action._ === 'sendMessageChooseStickerAction' || action._ === 'sendMessageEmojiInteractionSeen');
    let typingElement = container.firstElementChild;
    if(!typingElement) {
      typingElement = this.getTypingElement(action);
      container.prepend(typingElement);
    } else if(typingElement.dataset.action !== action._) {
      typingElement.replaceWith(this.getTypingElement(action));
    }
    if(action._ === 'sendMessageEmojiInteractionSeen') {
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
        result: fullPeersStore.request(peerId).then((full) => getChatMembersString(chatId, undefined, undefined, false, full))
      };
    }
    const subtitle = getChatMembersString(chatId, undefined, peer, !chatFull, chatFull);
    const onlines = chatFull?.online_count;
    const withOnlines = onlines > 1 ? (() => {
      const span = document.createElement('span');
      span.append(...join([subtitle, i18n('OnlineCount', [numberThousandSplitter(onlines)])], false));
      return span;
    })() : subtitle;
    return {cached: true, result: Promise.resolve(withOnlines)};
  },

  async getUserStatus(userId, ignoreSelf) {
    const result = {
      cached: true,
      result: Promise.resolve(undefined)
    };
    const user = getPeer(userId.toPeerId(false));
    if(!user || (user.pFlags.self && !ignoreSelf)) {
      return result;
    }
    const subtitle = getUserStatusString(user);
    if(!user.pFlags.bot && !user.pFlags.support) {
      let typingEl = await this.getPeerTyping(userId.toPeerId());
      if(!typingEl && user.status?._ === 'userStatusOnline') {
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
    const set = async() => {
      const subtitle = result && (await result.result);
      if(!middleware()) {
        return;
      }
      return () => replaceContent(element, subtitle || placeholder);
    };
    const placeholder = useWhitespace ? NBSP : '';
    if(!result || result.cached || needClear === undefined) {
      return set();
    } else if(needClear) {
      return () => {
        element.textContent = placeholder;
        return set().then((callback) => callback?.());
      };
    }
  },

  setChoosingStickerTyping(cancel) {
    this.managers.appMessagesManager.setTyping(
      this.chat.peerId,
      {_: cancel ? 'sendMessageCancelAction' : 'sendMessageChooseStickerAction'},
      undefined,
      this.chat.threadId
    );
  }
};
