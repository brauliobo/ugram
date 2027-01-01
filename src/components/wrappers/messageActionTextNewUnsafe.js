import {toastNew} from '@components/toast';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import {formatTime, ONE_DAY} from '@helpers/date';
import htmlToSpan from '@helpers/dom/htmlToSpan';
import setInnerHTML, {setDirection} from '@helpers/dom/setInnerHTML';
import {wrapCallDuration} from '@components/wrappers/wrapDuration';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import I18n, {i18n, _i18n} from '@lib/langPack';
import {ACTION_LANG_PACK_KEYS} from '@components/wrappers/messageActionText/actionLangPackKeys';
import wrapPlainText from '@lib/richTextProcessor/wrapPlainText';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import wrapJoinVoiceChatAnchor from '@components/wrappers/joinVoiceChatAnchor';
import {
  getNameDivHTML,
  getSeveralNameDivHTML,
  wrapLinkToMessage,
  wrapMessageGiveawayResults,
  wrapSomeText,
  wrapTopicIcon
} from '@components/wrappers/messageActionText/helpers';
import {resolveModernMessageAction} from '@components/wrappers/messageActionText/resolveModernActions';
import backend from '@backend';
import {EntityKind, MediaKind, MessageActionKind} from '@backend/model';

export {wrapTopicIcon, wrapMessageGiveawayResults};

export default async function wrapMessageActionTextNewUnsafe(options) {
  const {plain, message, noLinks} = options;
  const accountBackend = options.accountBackend || backend;
  const element = plain ? undefined : document.createElement('span');
  const action = accountBackend.model.message.serviceAction(message);
  const actionKind = backend.model.message.actionKind(action);

  if(actionKind === MessageActionKind.CUSTOM_ACTION && action.message) {
    const unsafeMessage = action.message;
    if(plain) {
      return wrapPlainText(unsafeMessage);
    }
    setInnerHTML(element, wrapRichText(unsafeMessage, {noLinebreaks: true}));
    return element;
  }

  let actionKey = actionKind;
  let langPackKey;
  let icon;
  let args;

  switch(actionKind) {
    case MessageActionKind.PHONE_CALL: {
      actionKey += '.' + action.type;
      args = [wrapCallDuration(action.duration, plain)];
      break;
    }
    case MessageActionKind.GROUP_CALL: {
      actionKey += '.' + action.type;
      args = [];
      if(!actionKey.endsWith('You') && !backend.model.message.isPost(message)) {
        args.push(getNameDivHTML(backend.model.message.senderPeerId(message), plain, options.accountBackend));
      }
      if(action.duration !== undefined) {
        args.push(wrapCallDuration(action.duration, plain));
      } else if(noLinks) {
        args.push('');
      } else {
        args.push(wrapJoinVoiceChatAnchor(message));
      }
      break;
    }
    case MessageActionKind.INVITE_TO_GROUP_CALL: {
      const peerIds = [backend.model.message.senderPeerId(message), action.users[0].toPeerId()];
      let a = 'Chat.Service.VoiceChatInvitation';
      const myId = backend.session.peekMyId();
      if(peerIds[0] === myId) {
        a += 'ByYou';
      } else if(peerIds[1] === myId) {
        a += 'ForYou';
      }
      indexOfAndSplice(peerIds, myId);
      langPackKey = a;
      args = peerIds.map((peerId) => getNameDivHTML(peerId, plain, options.accountBackend));
      args.push(noLinks ? '' : wrapJoinVoiceChatAnchor(message));
      break;
    }
    case MessageActionKind.CONFERENCE_CALL: {
      const isMissed = backend.model.message.isActionMissed(action);
      const hasDuration = action.duration !== undefined;
      const isJoinable = !isMissed && !hasDuration;
      const isOut = backend.model.message.isOut(message);
      if(isMissed) {
        langPackKey = 'Chat.Service.ConferenceCall.Missed';
        args = [];
      } else if(hasDuration) {
        langPackKey = 'Chat.Service.ConferenceCall.Ended';
        args = [wrapCallDuration(action.duration, plain)];
      } else {
        langPackKey = isOut ?
          'Chat.Service.ConferenceCall.Outgoing' :
          'Chat.Service.ConferenceCall.Incoming';
        args = [noLinks || !isJoinable ? '' : wrapJoinVoiceChatAnchor(message)];
      }
      break;
    }
    case MessageActionKind.GROUP_CALL_SCHEDULED: {
      const today = new Date();
      const date = new Date(backend.model.message.actionDetails(action).scheduleDate * 1000);
      const daysToStart = (date.getTime() - today.getTime()) / 86400e3;
      const tomorrowDate = new Date(today);
      tomorrowDate.setDate(tomorrowDate.getDate() + 1);
      const isBroadcast = backend.model.peer.isBroadcastChannel(await accountBackend.peers.get(message.peerId));
      langPackKey = isBroadcast ? 'ChatList.Service.VoiceChatScheduled.Channel' : 'ChatList.Service.VoiceChatScheduled';
      args = [];
      const myId = backend.session.peekMyId();
      if(backend.model.message.senderPeerId(message) === myId) {
        langPackKey += 'You';
      } else if(!isBroadcast) {
        args.push(getNameDivHTML(backend.model.message.senderPeerId(message), plain, options.accountBackend));
      }
      let k;
      const _args = [];
      if(daysToStart < 1 && date.getDate() === today.getDate()) {
        k = 'TodayAtFormattedWithToday';
      } else if(daysToStart < 2 && date.getDate() === tomorrowDate.getDate()) {
        k = 'Time.TomorrowAt';
      } else {
        k = 'formatDateAtTime';
        _args.push(new I18n.IntlDateElement({
          date,
          options: {
            day: '2-digit',
            month: '2-digit',
            year: '2-digit'
          }
        }).element);
      }
      _args.push(formatTime(date));
      const t = i18n(k, _args);
      args.push(t);
      break;
    }
    case MessageActionKind.CHAT_CREATE: {
      const myId = backend.session.peekMyId();
      if(backend.model.message.senderPeerId(message) === myId) {
        actionKey += 'You';
      } else {
        args = [getNameDivHTML(backend.model.message.senderPeerId(message), plain, options.accountBackend)];
      }
      break;
    }
    case MessageActionKind.GAME_SCORE: {
      const fromMe = backend.model.message.senderPeerId(message) === backend.session.peekMyId();
      args = [];
      if(!fromMe) {
        args.push(getNameDivHTML(backend.model.message.senderPeerId(message), plain, options.accountBackend));
      }
      args.push('' + action.score);
      let gameTitle;
      if(message.reply_to_mid) {
        const gameMessage = await accountBackend.messages.get({peerId: message.peerId, messageId: message.reply_to_mid});
        const media = gameMessage?.media;
        if(backend.model.media.kind(media) === MediaKind.GAME && backend.model.media.isGame(media.game)) {
          gameTitle = media.game.title;
        } else if(!gameMessage) {
          accountBackend.messages.getReplyTarget(message);
        }
      }
      if(gameTitle) {
        if(plain) {
          args.push(wrapSomeText(gameTitle, plain));
        } else {
          const link = document.createElement('i');
          link.classList.add('is-game-link');
          link.dataset.savedFrom = message.peerId + '_' + message.reply_to_mid;
          link.append(wrapSomeText(gameTitle, false));
          setDirection(link);
          args.push(link);
        }
        langPackKey = fromMe ? 'ActionYouScoredInGame' : 'ActionUserScoredInGame';
      } else {
        langPackKey = fromMe ? 'ActionYouScored' : 'ActionUserScored';
      }
      break;
    }
    case MessageActionKind.PIN_MESSAGE: {
      const peerId = message.peerId;
      const pinnedMessage = await accountBackend.messages.get({peerId, messageId: message.reply_to_mid});
      args = [getNameDivHTML(backend.model.message.senderPeerId(message), plain, options.accountBackend)];
      if(!pinnedMessage) {
        langPackKey = 'ActionPinnedNoText';
        if(message.reply_to_mid) {
          accountBackend.messages.getReplyTarget(message);
        }
      } else {
        args.push(wrapLinkToMessage(Object.assign(Object.assign({}, options), {message: pinnedMessage})));
      }
      break;
    }
    case MessageActionKind.CHAT_JOINED_BY_REQUEST: {
      const isBroadcast = backend.model.peer.isBroadcastChannel(await accountBackend.peers.get(message.peerId));
      if(backend.model.message.isOut(message)) {
        langPackKey = isBroadcast ? 'RequestToJoinChannelApproved' : 'RequestToJoinGroupApproved';
      } else {
        langPackKey = isBroadcast ? 'ChatService.UserJoinedChannelByRequest' : 'ChatService.UserJoinedGroupByRequest';
        args = [getNameDivHTML(backend.model.message.senderPeerId(message), plain, options.accountBackend)];
      }
      break;
    }
    case MessageActionKind.GIVEAWAY_LAUNCH: {
      langPackKey = action.stars ? 'BoostingStarsGiveawayJustStarted' : 'BoostingGiveawayJustStarted';
      args = [getNameDivHTML(backend.model.message.senderPeerId(message), plain, options.accountBackend)];
      if(action.stars) {
        args.unshift(+action.stars);
      }
      break;
    }
    case MessageActionKind.CONTACT_SIGN_UP:
    case MessageActionKind.CHAT_RETURN:
    case MessageActionKind.CHAT_LEAVE:
    case MessageActionKind.CHAT_JOINED:
    case MessageActionKind.CHAT_EDIT_PHOTO:
    case MessageActionKind.CHAT_DELETE_PHOTO:
    case MessageActionKind.CHAT_EDIT_VIDEO:
    case MessageActionKind.CHAT_JOINED_BY_LINK:
    case MessageActionKind.CHANNEL_EDIT_VIDEO:
    case MessageActionKind.CHANNEL_DELETE_PHOTO: {
      args = [getNameDivHTML(backend.model.message.senderPeerId(message), plain, options.accountBackend)];
      break;
    }
    case MessageActionKind.SUGGEST_PROFILE_PHOTO: {
      const isOutgoing = backend.model.message.senderPeerId(message) === backend.session.peekMyId();
      langPackKey = isOutgoing ?
        'Action.YouSuggestedProfilePhoto' :
        'Action.SuggestedProfilePhoto';
      args = isOutgoing ? [getNameDivHTML(message.peerId, plain, options.accountBackend)] : [getNameDivHTML(backend.model.message.senderPeerId(message), plain, options.accountBackend)];
      break;
    }
    case MessageActionKind.CHANNEL_EDIT_TITLE:
    case MessageActionKind.CHAT_EDIT_TITLE: {
      args = [];
      if(actionKind === MessageActionKind.CHAT_EDIT_TITLE) {
        args.push(getNameDivHTML(backend.model.message.senderPeerId(message), plain, options.accountBackend));
      }
      args.push(wrapSomeText(action.title, plain));
      break;
    }
    case MessageActionKind.CHAT_DELETE_USER:
    case MessageActionKind.CHAT_ADD_USERS:
    case MessageActionKind.CHAT_ADD_USER: {
      const {userPeerId, userPeerIds} = backend.model.message.actionDetails(action);
      args = [getNameDivHTML(backend.model.message.senderPeerId(message), plain, options.accountBackend)];
      const peerIds = userPeerIds || [userPeerId];
      args.push(getSeveralNameDivHTML(peerIds, plain, args, options.accountBackend));
      break;
    }
    case MessageActionKind.BOT_ALLOWED: {
      if(backend.model.message.isActionAttachMenu(action)) {
        langPackKey = 'ActionAttachMenuBotAllowed';
        break;
      } else if(backend.model.message.isActionFromRequest(action)) {
        langPackKey = 'ActionBotAllowedRequest';
        break;
      } else if(!action.domain) {
        break;
      }
      const anchorHTML = wrapRichText(action.domain, {
        entities: [backend.model.entity.create(EntityKind.URL, {
          length: action.domain.length,
          offset: 0
        })],
        noLinks
      });
      const node = htmlToSpan(anchorHTML);
      args = [node];
      break;
    }
    case MessageActionKind.PAYMENT_SENT: {
      const isRecurringInit = backend.model.message.isActionRecurringInit(action);
      const isRecurringUsed = backend.model.message.isActionRecurringUsed(action);
      langPackKey = isRecurringUsed ?
        'Chat.Service.PaymentSentRecurringUsedNoTitle' :
        (isRecurringInit ? 'Chat.Service.PaymentSentRecurringInitNoTitle' : 'Chat.Service.PaymentSent1NoTitle');
      const price = paymentsWrapCurrencyAmount(backend.model.message.actionDetails(action).totalAmount, action.currency, undefined, undefined, plain);
      args = [price, getNameDivHTML(message.peerId, plain, options.accountBackend)];
      if(message.reply_to_mid) {
        const replyPeerId = backend.model.message.replyInfo(message)?.peerId;
        const invoiceMessage = await accountBackend.messages.get({peerId: replyPeerId || message.peerId, messageId: message.reply_to_mid});
        if(!invoiceMessage) {
          accountBackend.messages.getReplyTarget(message);
        } else {
          langPackKey = isRecurringUsed ?
            'Chat.Service.PaymentSentRecurringUsed' :
            (isRecurringInit ? 'Chat.Service.PaymentSentRecurringInit' : 'Chat.Service.PaymentSent1');
          args.push(wrapLinkToMessage(Object.assign(Object.assign({}, options), {message: invoiceMessage})).then((el) => {
            if(el instanceof HTMLElement) {
              el.classList.add('is-receipt-link');
            }
            return el;
          }));
        }
      }
      break;
    }
    case MessageActionKind.PAYMENT_REFUNDED: {
      const price = paymentsWrapCurrencyAmount(backend.model.message.actionDetails(action).totalAmount, action.currency, undefined, undefined, plain);
      args = [getNameDivHTML(backend.model.message.senderPeerId(message), plain, options.accountBackend), price];
      langPackKey = 'Chat.Service.Refund';
      break;
    }
    case MessageActionKind.SET_MESSAGES_TTL: {
      args = [];
      const isBroadcast = backend.model.peer.isBroadcastChannel(await accountBackend.peers.get(message.peerId));
      if(action.period) {
        if(isBroadcast) {
          langPackKey = 'ActionTTLChannelChanged';
        } else if(backend.model.message.senderPeerId(message) === backend.session.peekMyId()) {
          langPackKey = 'ActionTTLYouChanged';
        } else {
          langPackKey = 'ActionTTLChanged';
          args.push(await getNameDivHTML(backend.model.message.senderPeerId(message), plain, options.accountBackend));
        }
        let duration;
        if(action.period > 1814400) {
          let key;
          const durationArgs = [];
          const year = 31536000;
          if(action.period >= year) {
            key = 'Years';
            durationArgs.push(action.period / year | 0);
          } else {
            key = 'Months';
            durationArgs.push(action.period / (ONE_DAY * 30) | 0);
          }
          duration = plain ? I18n.format(key, true, durationArgs) : i18n(key, durationArgs);
        } else {
          duration = wrapCallDuration(action.period, plain);
        }
        args.push(duration);
      } else {
        if(isBroadcast) {
          langPackKey = 'ActionTTLChannelDisabled';
        } else if(backend.model.message.senderPeerId(message) === backend.session.peekMyId()) {
          langPackKey = 'ActionTTLYouDisabled';
        } else {
          langPackKey = 'ActionTTLDisabled';
          args.push(getNameDivHTML(backend.model.message.senderPeerId(message), plain, options.accountBackend));
        }
      }
      break;
    }
    default: {
      const modern = await resolveModernMessageAction(options, action);
      if(modern.handled) {
        langPackKey = modern.langPackKey;
        args = modern.args;
        icon = modern.icon;
      } else {
        langPackKey = ACTION_LANG_PACK_KEYS[actionKey] || `[${actionKey}]`;
      }
      break;
    }
  }

  if(!langPackKey) {
    langPackKey = ACTION_LANG_PACK_KEYS[actionKey];
    if(langPackKey === undefined) {
      langPackKey = '[' + actionKey + ']';
    }
  }

  const waited = args && (await Promise.all(args));
  if(plain) {
    return I18n.format(langPackKey, true, waited);
  }
  const res = _i18n(element, langPackKey, waited);
  if(!noLinks && accountBackend.model.message.isActiveConference(action) &&
    !accountBackend.model.message.isOut(message) && accountBackend.supports('calls.e2e')) {
    const invitation = document.createElement('span');
    const decline = document.createElement('button');
    decline.type = 'button';
    decline.className = 'btn-transparent anchor-decline-conference';
    decline.append(i18n('Decline'));
    decline.onclick = async(event) => {
      event.stopPropagation();
      decline.disabled = true;
      try {
        await accountBackend.calls.declineConferenceInvite(accountBackend.model.message.id(message));
        invitation.replaceChildren(i18n('Chat.Service.ConferenceCall.Missed'));
      } catch{
        decline.disabled = false;
        toastNew({langPackKey: 'Error.AnError'});
      }
    };
    invitation.append(res, ' ', decline);
    return invitation;
  }
  if(icon) {
    icon.classList.add('message-action-icon');
    res.prepend(icon);
  }
  return res;
}
