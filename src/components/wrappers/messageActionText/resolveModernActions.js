import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import {i18n} from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import rootScope from '@lib/rootScope';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import shouldDisplayGiftCodeAsGift from '@helpers/shouldDisplayGiftCodeAsGift';
import apiManagerProxy from '@lib/apiManagerProxy';
import Icon from '@components/icon';
import {getPriceChangedActionMessageLangParams} from '@lib/lang';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import getCommunityServiceMessageKey, {getCommunityServiceTitle} from '@components/wrappers/getCommunityServiceMessageKey';
import {
  getNameDivHTML,
  getSeveralNameDivHTML,
  joinTexts,
  MAX_ANSWER_TEXT_LENGTH,
  TODO_JOIN_OPTIONS,
  wrapMessageActionTopicIcon,
  wrapMessageActionTopicIconAndName,
  wrapMessageGiveawayResults,
  wrapSomeText,
  wrapTruncatedText
} from '@components/wrappers/messageActionText/helpers';
import backend from '@backend';
import {ChatThemeKind, CurrencyAmountKind, MediaKind, MessageActionKind} from '@backend/model';

export async function resolveModernMessageAction(options, action) {
  const {plain, message, noLinks} = options;
  const accountBackend = options.accountBackend || backend;
  const isOut = backend.model.message.isOut(message);
  const actionKind = backend.model.message.actionKind(action);
  let langPackKey;
  let icon;
  let args;

  switch(actionKind) {
    case MessageActionKind.TOPIC_EDIT: {
      let iconElement;
      let titleElement;
      let authorElement;
      const isMe = isOut;
      const isIconChanged = action.icon_emoji_id !== undefined;
      const isIconRemoved = isIconChanged && !+action.icon_emoji_id;
      const isTitleChanged = action.title !== undefined;
      const isHiddenChanged = action.hidden !== undefined;
      if(!isMe) {
        authorElement = getNameDivHTML(message.fromId, plain, options.accountBackend);
      }
      if(isTitleChanged) {
        titleElement = wrapSomeText(action.title, plain);
      }
      if(isIconChanged && !isIconRemoved) {
        iconElement = wrapMessageActionTopicIcon(options);
      }
      args = authorElement ? [authorElement] : [];
      if(action.closed) {
        langPackKey = isMe ? 'Chat.Service.Group.TopicEdited.You.Paused' : 'Chat.Service.Group.TopicEdited.Paused';
      } else if(action.closed === false) {
        langPackKey = isMe ? 'Chat.Service.Group.TopicEdited.You.Resumed' : 'Chat.Service.Group.TopicEdited.Resumed';
      } else if(isIconRemoved && isTitleChanged) {
        langPackKey = isMe ? 'Chat.Service.TopicEdited.You.Mixed.IconRemoved' : 'Chat.Service.TopicEdited.Mixed.IconRemoved';
        args.push(titleElement);
      } else if(isIconChanged && isTitleChanged) {
        langPackKey = isMe ? 'Chat.Service.TopicEdited.You.Mixed' : 'Chat.Service.TopicEdited.Mixed';
        args.push(wrapMessageActionTopicIconAndName(options));
      } else if(isIconRemoved) {
        langPackKey = isMe ? 'Chat.Service.Group.TopicEdited.You.Icon.Removed' : 'Chat.Service.Group.TopicEdited.Icon.Removed';
      } else if(isTitleChanged) {
        langPackKey = isMe ? 'Chat.Service.Group.TopicEdited.You.Title' : 'Chat.Service.Group.TopicEdited.Title';
        args.push(titleElement);
      } else if(isIconChanged) {
        langPackKey = isMe ? 'Chat.Service.Group.TopicEdited.You.Icon' : 'Chat.Service.Group.TopicEdited.Icon';
        args.push(iconElement);
      } else if(isHiddenChanged) {
        langPackKey = isMe ?
          (action.hidden ? 'Chat.Service.Group.TopicEdited.You.Hided' : 'Chat.Service.Group.TopicEdited.You.Unhided') :
          (action.hidden ? 'Chat.Service.Group.TopicEdited.Hided' : 'Chat.Service.Group.TopicEdited.Unhided');
      }
      return {handled: true, langPackKey, args, icon};
    }
    case MessageActionKind.TOPIC_CREATE: {
      args = [wrapMessageActionTopicIconAndName(options)];
      langPackKey = 'TopicWasCreatedAction';
      return {handled: true, langPackKey, args, icon};
    }
    case MessageActionKind.SET_CHAT_THEME: {
      const isMe = isOut;
      let authorElement;
      if(!isMe) {
        authorElement = getNameDivHTML(message.fromId, plain, options.accountBackend);
      }
      args = authorElement ? [authorElement] : [];
      const theme = action.theme;
      if(backend.model.wallpaper.chatThemeKind(theme) === ChatThemeKind.UNIQUE_GIFT) {
        // unsupported now
      } else if(theme.emoticon) {
        args.push(wrapSomeText(theme.emoticon, plain));
        langPackKey = isMe ? 'ChatThemeChangedYou' : 'ChatThemeChangedTo';
      } else {
        langPackKey = isMe ? 'ChatThemeDisabledYou' : 'ChatThemeDisabled';
      }
      return {handled: true, langPackKey, args, icon};
    }
    case MessageActionKind.PRIZE_STARS: {
      return {handled: true, langPackKey: 'BoostingReceivedGiftNoName', args, icon};
    }
    case MessageActionKind.GIFT_STARS:
    case MessageActionKind.GIFT_CODE:
    case MessageActionKind.GIFT_TON:
    case MessageActionKind.GIFT_PREMIUM: {
      const isGiftCode = actionKind === MessageActionKind.GIFT_CODE;
      if(isGiftCode && !shouldDisplayGiftCodeAsGift(action)) {
        langPackKey = 'BoostingReceivedGiftNoName';
        if(action.boost_peer) {
          langPackKey = 'BoostingReceivedGiftFrom';
          args = [getNameDivHTML(backend.model.peer.peerId(action.boost_peer), plain, options.accountBackend)];
        }
        return {handled: true, langPackKey, args, icon};
      }
      const isMe = isOut && !isGiftCode;
      let authorElement;
      if(!isMe) {
        authorElement = getNameDivHTML(message.fromId, plain, options.accountBackend);
      }
      args = authorElement ? [authorElement] : [];
      args.push(paymentsWrapCurrencyAmount(action.amount, action.currency, false, true, plain));
      langPackKey = isMe ? 'ActionGiftOutbound' : 'ActionGiftInbound';
      return {handled: true, langPackKey, args, icon};
    }
    case MessageActionKind.WEB_VIEW_DATA_SENT: {
      return {handled: true, langPackKey: 'ActionBotWebViewData', args: [wrapSomeText(action.text, plain)], icon};
    }
    case MessageActionKind.REQUESTED_PEER: {
      args = [];
      args.push(
        getSeveralNameDivHTML(action.peers.map((peer) => backend.model.peer.peerId(peer)), plain, args, options.accountBackend),
        getNameDivHTML(message.peerId, plain, options.accountBackend)
      );
      return {handled: true, langPackKey: 'Chat.Service.PeerRequested', args, icon};
    }
    case MessageActionKind.GIVEAWAY_RESULTS: {
      const r = wrapMessageGiveawayResults(action, plain);
      return {handled: true, langPackKey: r.langPackKey, args: r.args, icon};
    }
    case MessageActionKind.SET_CHAT_WALLPAPER: {
      const isUser = message.peerId.isUser();
      args = [getNameDivHTML(isUser ? message.peerId : message.fromId, plain, options.accountBackend)];
      if(isUser) {
        const forBoth = backend.model.message.isActionForBoth(action);
        const same = backend.model.message.isActionSame(action);
        if(isOut) {
          langPackKey = forBoth ?
            'ActionSetWallpaperForThisChatSelfBoth' :
            (same ?
              'ActionSetSameWallpaperForThisChatSelf' :
              'ActionSetWallpaperForThisChatSelf');
        } else {
          langPackKey = forBoth ?
            'ActionSetWallpaperForThisChatBoth' :
            (same ?
              'ActionSetSameWallpaperForThisChat' :
              'ActionSetWallpaperForThisChat');
        }
        return {handled: true, langPackKey, args, icon};
      }
      const isBroadcast = await accountBackend.peers.isBroadcast(message.peerId);
      if(isBroadcast) {
        return {handled: true, langPackKey: 'ActionSetWallpaperForThisChannel', args, icon};
      }
      langPackKey = message.fromId === message.peerId ?
        'ActionSetWallpaperForThisGroup' :
        'ActionSetWallpaperForThisGroupByUser';
      return {handled: true, langPackKey, args, icon};
    }
    case MessageActionKind.PAID_MESSAGES_PRICE: {
      const isBroadcast = await accountBackend.chats.isBroadcast(message.fromId?.toChatId());
      const result = await getPriceChangedActionMessageLangParams(action, isBroadcast, () => getNameDivHTML(message.fromId, plain, options.accountBackend));
      return {handled: true, langPackKey: result.langPackKey, args: result.args, icon};
    }
    case MessageActionKind.PAID_MESSAGES_REFUNDED: {
      return {handled: true, langPackKey: 'PaidMessages.StarsRefundedShort', args: [+action.stars], icon};
    }
    case MessageActionKind.STAR_GIFT: {
      const {direction, fromId} = backend.model.gift.messageTextDetails(message, action, rootScope.myId);
      const upgradeSeparate = backend.model.message.isActionUpgradeSeparate(action);
      if(direction === 'self') {
        langPackKey = 'StarGiftSentMessageSelf';
        args = [action.gift.stars];
      } else if(direction === 'outgoing') {
        langPackKey = upgradeSeparate ? 'StarGiftSentMessagePrepaidOutgoing' : 'StarGiftSentMessageOutgoing';
        args = [action.gift.stars];
      } else {
        langPackKey = upgradeSeparate ? 'StarGiftSentMessagePrepaidIncoming' : 'StarGiftSentMessageIncoming';
        args = [getNameDivHTML(fromId, plain, options.accountBackend), action.gift.stars];
      }
      return {handled: true, langPackKey, args, icon};
    }
    case MessageActionKind.STAR_GIFT_UNIQUE: {
      const isUpgrade = backend.model.message.isActionUpgrade(action);
      if(!isOut && action.resale_amount) {
        langPackKey = backend.model.payment.amountKind(action.resale_amount) === CurrencyAmountKind.TON ? 'StarGiftSentMessageSelfTon' : 'StarGiftSentMessageSelf';
        args = [backend.model.payment.formatStarsAmount(action.resale_amount)];
      } else if(message.peerId === rootScope.myId) {
        langPackKey = isUpgrade ? 'ActionGiftUpgradedSelf' : 'ActionGiftTransferredSelf';
      } else {
        if(isUpgrade) {
          langPackKey = isOut ? 'ActionGiftUpgradedOutbound' : 'ActionGiftUpgradedInbound';
        } else if(isOut && backend.model.message.isActionFromOffer(action)) {
          langPackKey = 'ActionGiftSold';
        } else {
          langPackKey = isOut ? 'ActionGiftTransferredOutbound' : 'ActionGiftTransferredInbound';
        }
        args = [getNameDivHTML(message.peerId, plain, options.accountBackend)];
      }
      return {handled: true, langPackKey, args, icon};
    }
    case MessageActionKind.TODO_APPEND_TASKS: {
      let listMsg = await accountBackend.messages.getMessageByPeer(message.peerId, message.reply_to_mid);
      if(!listMsg) {
        listMsg = await accountBackend.messages.fetchMessageReplyTo(message);
      }
      icon = Icon('checklist_add');
      if(backend.model.message.isRegular(listMsg) && backend.model.media.kind(listMsg.media) === MediaKind.TODO) {
        if(action.list.length === 1) {
          langPackKey = `ChecklistAddedTask${isOut ? 'You' : ''}`;
          args = [
            isOut ? undefined : getNameDivHTML(message.fromId, plain, options.accountBackend),
            wrapSomeText(action.list[0].title.text, plain, action.list[0].title.entities),
            wrapSomeText(listMsg.media.todo.title.text, plain, listMsg.media.todo.title.entities)
          ];
        } else {
          langPackKey = `ChecklistAddedTaskMany${isOut ? 'You' : ''}`;
          args = [
            isOut ? undefined : getNameDivHTML(message.fromId, plain, options.accountBackend),
            joinTexts(action.list.map((it) => wrapSomeText(it.title.text, plain, it.title.entities)), TODO_JOIN_OPTIONS),
            wrapSomeText(listMsg.media.todo.title.text, plain, listMsg.media.todo.title.entities)
          ];
        }
      }
      return {handled: true, langPackKey, args, icon};
    }
    case MessageActionKind.TODO_COMPLETIONS: {
      let listMsg = await accountBackend.messages.getMessageByPeer(message.peerId, message.reply_to_mid);
      if(!listMsg) {
        listMsg = await accountBackend.messages.fetchMessageReplyTo(message);
      }
      if(backend.model.message.isRegular(listMsg) && backend.model.media.kind(listMsg.media) === MediaKind.TODO) {
        const list = listMsg.media.todo;
        const itemsMap = new Map();
        for(const it of list.list) {
          itemsMap.set(it.id, it.title);
        }
        const completed = action.completed.map((it) => itemsMap.get(it)).filter(Boolean);
        const incompleted = action.incompleted.map((it) => itemsMap.get(it)).filter(Boolean);
        if(completed.length === 0) {
          icon = Icon('checklist_undone');
          langPackKey = `ChecklistMarkedUndone${isOut ? 'You' : ''}`;
          args = [
            isOut ? undefined : getNameDivHTML(message.fromId, plain, options.accountBackend),
            joinTexts(incompleted.map((it) => wrapSomeText(it.text, plain, it.entities)), TODO_JOIN_OPTIONS)
          ];
          return {handled: true, langPackKey, args, icon};
        }
        if(incompleted.length === 0) {
          icon = Icon('checklist_done');
          langPackKey = `ChecklistMarkedDone${isOut ? 'You' : ''}`;
          args = [
            isOut ? undefined : getNameDivHTML(message.fromId, plain, options.accountBackend),
            joinTexts(completed.map((it) => wrapSomeText(it.text, plain, it.entities)), TODO_JOIN_OPTIONS)
          ];
          return {handled: true, langPackKey, args, icon};
        }
        icon = Icon('checklist_done');
        langPackKey = `ChecklistMarkedMixed${isOut ? 'You' : ''}`;
        args = [
          isOut ? undefined : getNameDivHTML(message.fromId, plain, options.accountBackend),
          joinTexts(completed.map((it) => wrapSomeText(it.text, plain, it.entities)), TODO_JOIN_OPTIONS),
          joinTexts(incompleted.map((it) => wrapSomeText(it.text, plain, it.entities)), TODO_JOIN_OPTIONS)
        ];
      }
      return {handled: true, langPackKey, args, icon};
    }
    case MessageActionKind.CHANNEL_CREATE: {
      const chat = message?.peerId ? apiManagerProxy.getChat(message.peerId) : undefined;
      if(backend.model.peer.isMonoforum(chat)) {
        langPackKey = 'ActionCreateDirectMessages';
      }
      return {handled: true, langPackKey, args, icon};
    }
    case MessageActionKind.SUGGESTED_POST_APPROVAL: {
      if(backend.model.message.isActionBalanceTooLow(action)) {
        langPackKey = 'SuggestedPosts.BalanceTooLow';
        args = [wrapEmojiText('❌')];
      } else if(backend.model.message.isActionRejected(action)) {
        langPackKey = 'SuggestedPosts.GenericRejectedPost';
        args = [wrapEmojiText('❌')];
      } else {
        langPackKey = 'SuggestedPosts.AgreementReached';
        args = [wrapEmojiText('🤝')];
      }
      return {handled: true, langPackKey, args, icon};
    }
    case MessageActionKind.SUGGESTED_POST_SUCCESS: {
      return {
        handled: true,
        langPackKey: 'SuggestedPosts.PostSuccess',
        args: [wrapEmojiText('✅'), i18n('Stars', [numberThousandSplitterForStars(action.price.amount)])],
        icon
      };
    }
    case MessageActionKind.SUGGESTED_POST_REFUND: {
      return {handled: true, langPackKey: 'SuggestedPosts.GenericRefund', args, icon};
    }
    case MessageActionKind.SUGGEST_BIRTHDAY: {
      return {
        handled: true,
        langPackKey: isOut ? 'BirthdaySuggestOutgoing' : 'BirthdaySuggestIncoming',
        args: [getNameDivHTML(message.peerId, plain, options.accountBackend)],
        icon
      };
    }
    case MessageActionKind.STAR_GIFT_PURCHASE_OFFER: {
      return {
        handled: true,
        langPackKey: isOut ? 'StarGiftOffer.Outgoing' : 'StarGiftOffer.Incoming',
        args: [
          getNameDivHTML(message.peerId, plain, options.accountBackend),
          i18n('Stars', [numberThousandSplitterForStars(action.price.amount)]),
          backend.model.gift.collectibleName(action.gift)
        ],
        icon
      };
    }
    case MessageActionKind.STAR_GIFT_PURCHASE_OFFER_DECLINED: {
      if(backend.model.message.isActionExpired(action)) {
        langPackKey = 'StarGiftOffer.ExpiredFull';
      } else {
        langPackKey = isOut ? 'StarGiftOffer.RejectedFullOutgoing' : 'StarGiftOffer.RejectedFullIncoming';
      }
      args = [
        getNameDivHTML(message.peerId, plain, options.accountBackend),
        i18n('Stars', [numberThousandSplitterForStars(action.price.amount)]),
        backend.model.gift.collectibleName(action.gift)
      ];
      return {handled: true, langPackKey, args, icon};
    }
    case MessageActionKind.NEW_CREATOR_PENDING: {
      return {
        handled: true,
        langPackKey: 'Chat.Service.NewCreatorPending',
        args: [
          getNameDivHTML(action.new_creator_id.toPeerId(), plain, options.accountBackend),
          getNameDivHTML(message.fromId, plain, options.accountBackend)
        ],
        icon
      };
    }
    case MessageActionKind.CHANGE_CREATOR: {
      return {
        handled: true,
        langPackKey: 'Chat.Service.ChangeCreator',
        args: [
          getNameDivHTML(message.fromId, plain, options.accountBackend),
          getNameDivHTML(action.new_creator_id.toPeerId(), plain, options.accountBackend)
        ],
        icon
      };
    }
    case MessageActionKind.BOOST_APPLY: {
      return {
        handled: true,
        langPackKey: 'UserBoostedGroup',
        args: [getNameDivHTML(message.fromId, plain, options.accountBackend), action.boosts],
        icon
      };
    }
    case MessageActionKind.NO_FORWARDS_TOGGLE: {
      if(action.new_value === action.prev_value) {
        langPackKey = action.new_value ? 'SharingStillEnabled' : 'SharingStillDisabled';
      } else {
        langPackKey = `Chat.Service.NoForwardsToggle${isOut ? '.You' : ''}.${action.new_value ? 'Enabled' : 'Disabled'}`;
      }
      return {handled: true, langPackKey, args: [getNameDivHTML(message.fromId, plain, options.accountBackend)], icon};
    }
    case MessageActionKind.NO_FORWARDS_REQUEST: {
      if(backend.model.message.isActionExpired(action)) {
        langPackKey = 'EnableSharingRequested.Expired';
      } else {
        langPackKey = `Chat.Service.NoForwardsRequest${isOut ? '.You' : ''}.${action.new_value ? 'Enable' : 'Disable'}`;
        args = [getNameDivHTML(message.fromId, plain, options.accountBackend)];
      }
      return {handled: true, langPackKey, args, icon};
    }
    case MessageActionKind.POLL_APPEND_ANSWER: {
      const truncatedAnswerText = wrapTruncatedText(action.answer.text.text, action.answer.text.entities, MAX_ANSWER_TEXT_LENGTH, plain);
      if(isOut) {
        langPackKey = 'Chat.Poll.OptionAddedMe';
        args = [truncatedAnswerText];
      } else {
        langPackKey = 'Chat.Poll.OptionAdded';
        args = [getNameDivHTML(message.fromId, plain, options.accountBackend), truncatedAnswerText];
      }
      return {handled: true, langPackKey, args, icon};
    }
    case MessageActionKind.POLL_DELETE_ANSWER: {
      const truncatedAnswerText = wrapTruncatedText(action.answer.text.text, action.answer.text.entities, MAX_ANSWER_TEXT_LENGTH, plain);
      if(isOut) {
        langPackKey = 'Chat.Poll.OptionDeletedMe';
        args = [truncatedAnswerText];
      } else {
        langPackKey = 'Chat.Poll.OptionDeleted';
        args = [getNameDivHTML(message.fromId, plain, options.accountBackend), truncatedAnswerText];
      }
      return {handled: true, langPackKey, args, icon};
    }
    case MessageActionKind.MANAGED_BOT_CREATED: {
      return {
        handled: true,
        langPackKey: 'CreateBot.BotWasCreated',
        args: [getNameDivHTML(action.bot_id.toPeerId(), plain, options.accountBackend)],
        icon
      };
    }
    case MessageActionKind.CHANGE_COMMUNITY: {
      const communityId = action.community_id &&
        action.community_id !== '0' &&
        action.community_id !== 0 ?
        action.community_id.toChatId() :
        undefined;
      const community = communityId ? apiManagerProxy.getChat(communityId) : undefined;
      const communityTitle = getCommunityServiceTitle(community);
      const peer = apiManagerProxy.getPeer(message.peerId);
      const peerKind = message.peerId.isUser() ?
        'bot' :
        (backend.model.peer.isBroadcastChannel(peer) ?
          'channel' :
          'group');
      const authorKind = message.fromId === rootScope.myId ?
        'self' :
        (message.fromId?.isUser() ? 'user' : 'unknown');
      langPackKey = getCommunityServiceMessageKey({
        isAdded: !!communityId,
        peerKind,
        authorKind
      });
      args = [];
      if(peerKind === 'group' &&
        authorKind !== 'self' &&
        (!communityId || authorKind === 'user')) {
        if(authorKind === 'unknown') {
          args.push('');
        } else if(noLinks && !plain) {
          args.push(getPeerTitle({
            peerId: message.fromId,
            plainText: true,
            accountBackend: options.accountBackend,
            useManagers: !!options.accountBackend
          }).then((title) => {
            const bold = document.createElement('b');
            bold.textContent = title;
            return bold;
          }));
        } else {
          args.push(getNameDivHTML(message.fromId, plain, options.accountBackend));
        }
      }
      if(communityId) {
        if(plain) {
          args.push(communityTitle || '');
        } else {
          const bold = document.createElement('b');
          bold.textContent = communityTitle || '';
          args.push(bold);
        }
      }
      return {handled: true, langPackKey, args, icon};
    }
    default:
      return {handled: false};
  }
}
