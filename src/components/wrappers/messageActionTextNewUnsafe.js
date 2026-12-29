import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import {formatTime, ONE_DAY} from '@helpers/date';
import htmlToSpan from '@helpers/dom/htmlToSpan';
import setInnerHTML, {setDirection} from '@helpers/dom/setInnerHTML';
import {wrapCallDuration} from '@components/wrappers/wrapDuration';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import I18n, {i18n, langPack, _i18n} from '@lib/langPack';
import wrapPlainText from '@lib/richTextProcessor/wrapPlainText';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import rootScope from '@lib/rootScope';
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

export {wrapTopicIcon, wrapMessageGiveawayResults};

export default async function wrapMessageActionTextNewUnsafe(options) {
  const {plain, message, noLinks} = options;
  const element = plain ? undefined : document.createElement('span');
  const action = 'action' in message && message.action;

  if(action._ === 'messageActionCustomAction' && action.message) {
    const unsafeMessage = action.message;
    if(plain) {
      return wrapPlainText(unsafeMessage);
    }
    setInnerHTML(element, wrapRichText(unsafeMessage, {noLinebreaks: true}));
    return element;
  }

  let _ = action._;
  let langPackKey;
  let icon;
  let args;
  const managers = rootScope.managers;

  switch(action._) {
    case 'messageActionPhoneCall': {
      _ += '.' + action.type;
      args = [wrapCallDuration(action.duration, plain)];
      break;
    }
    case 'messageActionGroupCall': {
      _ += '.' + action.type;
      args = [];
      if(!_.endsWith('You') && !message.pFlags.post) {
        args.push(getNameDivHTML(message.fromId, plain));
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
    case 'messageActionInviteToGroupCall': {
      const peerIds = [message.fromId, action.users[0].toPeerId()];
      let a = 'Chat.Service.VoiceChatInvitation';
      const myId = rootScope.myId;
      if(peerIds[0] === myId) {
        a += 'ByYou';
      } else if(peerIds[1] === myId) {
        a += 'ForYou';
      }
      indexOfAndSplice(peerIds, myId);
      langPackKey = a;
      args = peerIds.map((peerId) => getNameDivHTML(peerId, plain));
      args.push(noLinks ? '' : wrapJoinVoiceChatAnchor(message));
      break;
    }
    case 'messageActionConferenceCall': {
      const isMissed = !!action.pFlags.missed;
      const hasDuration = action.duration !== undefined;
      const isJoinable = !isMissed && !hasDuration;
      const isOut = !!message.pFlags.out;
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
    case 'messageActionGroupCallScheduled': {
      const today = new Date();
      const date = new Date(action.schedule_date * 1000);
      const daysToStart = (date.getTime() - today.getTime()) / 86400e3;
      const tomorrowDate = new Date(today);
      tomorrowDate.setDate(tomorrowDate.getDate() + 1);
      const isBroadcast = await managers.appPeersManager.isBroadcast(message.peerId);
      langPackKey = isBroadcast ? 'ChatList.Service.VoiceChatScheduled.Channel' : 'ChatList.Service.VoiceChatScheduled';
      args = [];
      const myId = rootScope.myId;
      if(message.fromId === myId) {
        langPackKey += 'You';
      } else if(!isBroadcast) {
        args.push(getNameDivHTML(message.fromId, plain));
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
    case 'messageActionChatCreate': {
      const myId = rootScope.myId;
      if(message.fromId === myId) {
        _ += 'You';
      } else {
        args = [getNameDivHTML(message.fromId, plain)];
      }
      break;
    }
    case 'messageActionGameScore': {
      const fromMe = message.fromId === rootScope.myId;
      args = [];
      if(!fromMe) {
        args.push(getNameDivHTML(message.fromId, plain));
      }
      args.push('' + action.score);
      let gameTitle;
      if(message.reply_to_mid) {
        const gameMessage = await managers.appMessagesManager.getMessageByPeer(message.peerId, message.reply_to_mid);
        const media = gameMessage?.media;
        if(media?._ === 'messageMediaGame' && media.game?._ === 'game') {
          gameTitle = media.game.title;
        } else if(!gameMessage) {
          managers.appMessagesManager.fetchMessageReplyTo(message);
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
    case 'messageActionPinMessage': {
      const peerId = message.peerId;
      const pinnedMessage = await managers.appMessagesManager.getMessageByPeer(peerId, message.reply_to_mid);
      args = [getNameDivHTML(message.fromId, plain)];
      if(!pinnedMessage) {
        langPackKey = 'ActionPinnedNoText';
        if(message.reply_to_mid) {
          managers.appMessagesManager.fetchMessageReplyTo(message);
        }
      } else {
        args.push(wrapLinkToMessage(Object.assign(Object.assign({}, options), {message: pinnedMessage})));
      }
      break;
    }
    case 'messageActionChatJoinedByRequest': {
      const isBroadcast = await managers.appPeersManager.isBroadcast(message.peerId);
      if(message.pFlags.out) {
        langPackKey = isBroadcast ? 'RequestToJoinChannelApproved' : 'RequestToJoinGroupApproved';
      } else {
        langPackKey = isBroadcast ? 'ChatService.UserJoinedChannelByRequest' : 'ChatService.UserJoinedGroupByRequest';
        args = [getNameDivHTML(message.fromId, plain)];
      }
      break;
    }
    case 'messageActionGiveawayLaunch': {
      langPackKey = action.stars ? 'BoostingStarsGiveawayJustStarted' : 'BoostingGiveawayJustStarted';
      args = [getNameDivHTML(message.fromId, plain)];
      if(action.stars) {
        args.unshift(+action.stars);
      }
      break;
    }
    case 'messageActionContactSignUp':
    case 'messageActionChatReturn':
    case 'messageActionChatLeave':
    case 'messageActionChatJoined':
    case 'messageActionChatEditPhoto':
    case 'messageActionChatDeletePhoto':
    case 'messageActionChatEditVideo':
    case 'messageActionChatJoinedByLink':
    case 'messageActionChannelEditVideo':
    case 'messageActionChannelDeletePhoto': {
      args = [getNameDivHTML(message.fromId, plain)];
      break;
    }
    case 'messageActionSuggestProfilePhoto': {
      const isOutgoing = message.fromId === rootScope.myId;
      langPackKey = isOutgoing ?
        'Action.YouSuggestedProfilePhoto' :
        'Action.SuggestedProfilePhoto';
      args = isOutgoing ? [getNameDivHTML(message.peerId, plain)] : [getNameDivHTML(message.fromId, plain)];
      break;
    }
    case 'messageActionChannelEditTitle':
    case 'messageActionChatEditTitle': {
      args = [];
      if(action._ === 'messageActionChatEditTitle') {
        args.push(getNameDivHTML(message.fromId, plain));
      }
      args.push(wrapSomeText(action.title, plain));
      break;
    }
    case 'messageActionChatDeleteUser':
    case 'messageActionChatAddUsers':
    case 'messageActionChatAddUser': {
      const users = action.users || [action.user_id];
      args = [getNameDivHTML(message.fromId, plain)];
      const peerIds = users.map((userId) => userId.toPeerId(false));
      args.push(getSeveralNameDivHTML(peerIds, plain, args));
      break;
    }
    case 'messageActionBotAllowed': {
      if(action.pFlags?.attach_menu) {
        langPackKey = 'ActionAttachMenuBotAllowed';
        break;
      } else if(action.pFlags?.from_request) {
        langPackKey = 'ActionBotAllowedRequest';
        break;
      } else if(!action.domain) {
        break;
      }
      const anchorHTML = wrapRichText(action.domain, {
        entities: [{
          _: 'messageEntityUrl',
          length: action.domain.length,
          offset: 0
        }],
        noLinks
      });
      const node = htmlToSpan(anchorHTML);
      args = [node];
      break;
    }
    case 'messageActionPaymentSent': {
      const isRecurringInit = action.pFlags.recurring_init;
      const isRecurringUsed = action.pFlags.recurring_used;
      langPackKey = isRecurringUsed ?
        'Chat.Service.PaymentSentRecurringUsedNoTitle' :
        (isRecurringInit ? 'Chat.Service.PaymentSentRecurringInitNoTitle' : 'Chat.Service.PaymentSent1NoTitle');
      const price = paymentsWrapCurrencyAmount(action.total_amount, action.currency, undefined, undefined, plain);
      args = [price, getNameDivHTML(message.peerId, plain)];
      if(message.reply_to_mid) {
        const replyTo = message.reply_to;
        const invoiceMessage = await managers.appMessagesManager.getMessageByPeer(
          replyTo?.reply_to_peer_id ? getPeerId(replyTo.reply_to_peer_id) : message.peerId,
          message.reply_to_mid
        );
        if(!invoiceMessage) {
          managers.appMessagesManager.fetchMessageReplyTo(message);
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
    case 'messageActionPaymentRefunded': {
      const price = paymentsWrapCurrencyAmount(action.total_amount, action.currency, undefined, undefined, plain);
      args = [getNameDivHTML(message.fromId, plain), price];
      langPackKey = 'Chat.Service.Refund';
      break;
    }
    case 'messageActionSetMessagesTTL': {
      args = [];
      const isBroadcast = await managers.appPeersManager.isBroadcast(message.peerId);
      if(action.period) {
        if(isBroadcast) {
          langPackKey = 'ActionTTLChannelChanged';
        } else if(message.fromId === rootScope.myId) {
          langPackKey = 'ActionTTLYouChanged';
        } else {
          langPackKey = 'ActionTTLChanged';
          args.push(await getNameDivHTML(message.fromId, plain));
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
        } else if(message.fromId === rootScope.myId) {
          langPackKey = 'ActionTTLYouDisabled';
        } else {
          langPackKey = 'ActionTTLDisabled';
          args.push(getNameDivHTML(message.fromId, plain));
        }
      }
      break;
    }
    default: {
      const modern = await resolveModernMessageAction(options, action, managers);
      if(modern.handled) {
        langPackKey = modern.langPackKey;
        args = modern.args;
        icon = modern.icon;
      } else {
        langPackKey = langPack[_] || `[${action._}]`;
      }
      break;
    }
  }

  if(!langPackKey) {
    langPackKey = langPack[_];
    if(langPackKey === undefined) {
      langPackKey = '[' + _ + ']';
    }
  }

  const waited = args && (await Promise.all(args));
  if(plain) {
    return I18n.format(langPackKey, true, waited);
  }
  const res = _i18n(element, langPackKey, waited);
  if(icon) {
    icon.classList.add('message-action-icon');
    res.prepend(icon);
  }
  return res;
}
