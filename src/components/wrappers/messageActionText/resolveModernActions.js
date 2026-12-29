import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {i18n} from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import rootScope from '@lib/rootScope';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import shouldDisplayGiftCodeAsGift from '@helpers/shouldDisplayGiftCodeAsGift';
import apiManagerProxy from '@lib/apiManagerProxy';
import Icon from '@components/icon';
import formatStarsAmount from '@appManagers/utils/payments/formatStarsAmount';
import {getPriceChangedActionMessageLangParams} from '@lib/lang';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {getCollectibleName} from '@appManagers/utils/gifts/getCollectibleName';
import getStarGiftMessageTextDetails from '@appManagers/utils/gifts/getStarGiftMessageTextDetails';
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

export async function resolveModernMessageAction(options, action, managers) {
  const {plain, message, noLinks} = options;
  let langPackKey;
  let icon;
  let args;

  switch(action._) {
    case 'messageActionTopicEdit': {
      let iconElement;
      let titleElement;
      let authorElement;
      const isMe = !!message.pFlags.out;
      const isIconChanged = action.icon_emoji_id !== undefined;
      const isIconRemoved = isIconChanged && !+action.icon_emoji_id;
      const isTitleChanged = action.title !== undefined;
      const isHiddenChanged = action.hidden !== undefined;
      if(!isMe) {
        authorElement = getNameDivHTML(message.fromId, plain);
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
    case 'messageActionTopicCreate': {
      args = [wrapMessageActionTopicIconAndName(options)];
      langPackKey = 'TopicWasCreatedAction';
      return {handled: true, langPackKey, args, icon};
    }
    case 'messageActionSetChatTheme': {
      const isMe = !!message.pFlags.out;
      let authorElement;
      if(!isMe) {
        authorElement = getNameDivHTML(message.fromId, plain);
      }
      args = authorElement ? [authorElement] : [];
      const theme = action.theme;
      if(theme._ === 'chatThemeUniqueGift') {
        // unsupported now
      } else if(theme.emoticon) {
        args.push(wrapSomeText(theme.emoticon, plain));
        langPackKey = isMe ? 'ChatThemeChangedYou' : 'ChatThemeChangedTo';
      } else {
        langPackKey = isMe ? 'ChatThemeDisabledYou' : 'ChatThemeDisabled';
      }
      return {handled: true, langPackKey, args, icon};
    }
    case 'messageActionPrizeStars': {
      return {handled: true, langPackKey: 'BoostingReceivedGiftNoName', args, icon};
    }
    case 'messageActionGiftStars':
    case 'messageActionGiftCode':
    case 'messageActionGiftTon':
    case 'messageActionGiftPremium': {
      const isGiftCode = action._ === 'messageActionGiftCode';
      if(isGiftCode && !shouldDisplayGiftCodeAsGift(action)) {
        langPackKey = 'BoostingReceivedGiftNoName';
        if(action.boost_peer) {
          langPackKey = 'BoostingReceivedGiftFrom';
          args = [getNameDivHTML(getPeerId(action.boost_peer), plain)];
        }
        return {handled: true, langPackKey, args, icon};
      }
      const isMe = !!message.pFlags.out && !isGiftCode;
      let authorElement;
      if(!isMe) {
        authorElement = getNameDivHTML(message.fromId, plain);
      }
      args = authorElement ? [authorElement] : [];
      args.push(paymentsWrapCurrencyAmount(action.amount, action.currency, false, true, plain));
      langPackKey = isMe ? 'ActionGiftOutbound' : 'ActionGiftInbound';
      return {handled: true, langPackKey, args, icon};
    }
    case 'messageActionWebViewDataSent': {
      return {handled: true, langPackKey: 'ActionBotWebViewData', args: [wrapSomeText(action.text, plain)], icon};
    }
    case 'messageActionRequestedPeer': {
      args = [];
      args.push(
        getSeveralNameDivHTML(action.peers.map((peer) => getPeerId(peer)), plain, args),
        getNameDivHTML(message.peerId, plain)
      );
      return {handled: true, langPackKey: 'Chat.Service.PeerRequested', args, icon};
    }
    case 'messageActionGiveawayResults': {
      const r = wrapMessageGiveawayResults(action, plain);
      return {handled: true, langPackKey: r.langPackKey, args: r.args, icon};
    }
    case 'messageActionSetChatWallPaper': {
      const isUser = message.peerId.isUser();
      args = [getNameDivHTML(isUser ? message.peerId : message.fromId, plain)];
      if(isUser) {
        if(message.pFlags.out) {
          langPackKey = action.pFlags.for_both ?
            'ActionSetWallpaperForThisChatSelfBoth' :
            (action.pFlags.same ?
              'ActionSetSameWallpaperForThisChatSelf' :
              'ActionSetWallpaperForThisChatSelf');
        } else {
          langPackKey = action.pFlags.for_both ?
            'ActionSetWallpaperForThisChatBoth' :
            (action.pFlags.same ?
              'ActionSetSameWallpaperForThisChat' :
              'ActionSetWallpaperForThisChat');
        }
        return {handled: true, langPackKey, args, icon};
      }
      const isBroadcast = await managers.appPeersManager.isBroadcast(message.peerId);
      if(isBroadcast) {
        return {handled: true, langPackKey: 'ActionSetWallpaperForThisChannel', args, icon};
      }
      langPackKey = message.fromId === message.peerId ?
        'ActionSetWallpaperForThisGroup' :
        'ActionSetWallpaperForThisGroupByUser';
      return {handled: true, langPackKey, args, icon};
    }
    case 'messageActionPaidMessagesPrice': {
      const isBroadcast = await managers.appChatsManager.isBroadcast(message.fromId?.toChatId());
      const result = await getPriceChangedActionMessageLangParams(action, isBroadcast, () => getNameDivHTML(message.fromId, plain));
      return {handled: true, langPackKey: result.langPackKey, args: result.args, icon};
    }
    case 'messageActionPaidMessagesRefunded': {
      return {handled: true, langPackKey: 'PaidMessages.StarsRefundedShort', args: [+action.stars], icon};
    }
    case 'messageActionStarGift': {
      const {direction, fromId} = getStarGiftMessageTextDetails(message, action, rootScope.myId);
      if(direction === 'self') {
        langPackKey = 'StarGiftSentMessageSelf';
        args = [action.gift.stars];
      } else if(direction === 'outgoing') {
        langPackKey = action.pFlags.upgrade_separate ? 'StarGiftSentMessagePrepaidOutgoing' : 'StarGiftSentMessageOutgoing';
        args = [action.gift.stars];
      } else {
        langPackKey = action.pFlags.upgrade_separate ? 'StarGiftSentMessagePrepaidIncoming' : 'StarGiftSentMessageIncoming';
        args = [getNameDivHTML(fromId, plain), action.gift.stars];
      }
      return {handled: true, langPackKey, args, icon};
    }
    case 'messageActionStarGiftUnique': {
      if(!message.pFlags.out && action.resale_amount) {
        langPackKey = action.resale_amount._ === 'starsTonAmount' ? 'StarGiftSentMessageSelfTon' : 'StarGiftSentMessageSelf';
        args = [formatStarsAmount(action.resale_amount)];
      } else if(message.peerId === rootScope.myId) {
        langPackKey = action.pFlags.upgrade ? 'ActionGiftUpgradedSelf' : 'ActionGiftTransferredSelf';
      } else {
        if(action.pFlags.upgrade) {
          langPackKey = message.pFlags.out ? 'ActionGiftUpgradedOutbound' : 'ActionGiftUpgradedInbound';
        } else if(message.pFlags.out && action.pFlags.from_offer) {
          langPackKey = 'ActionGiftSold';
        } else {
          langPackKey = message.pFlags.out ? 'ActionGiftTransferredOutbound' : 'ActionGiftTransferredInbound';
        }
        args = [getNameDivHTML(message.peerId, plain)];
      }
      return {handled: true, langPackKey, args, icon};
    }
    case 'messageActionTodoAppendTasks': {
      let listMsg = await managers.appMessagesManager.getMessageByPeer(message.peerId, message.reply_to_mid);
      if(!listMsg) {
        listMsg = await managers.appMessagesManager.fetchMessageReplyTo(message);
      }
      icon = Icon('checklist_add');
      if(listMsg?._ === 'message' && listMsg.media._ === 'messageMediaToDo') {
        if(action.list.length === 1) {
          langPackKey = `ChecklistAddedTask${message.pFlags.out ? 'You' : ''}`;
          args = [
            message.pFlags.out ? undefined : getNameDivHTML(message.fromId, plain),
            wrapSomeText(action.list[0].title.text, plain, action.list[0].title.entities),
            wrapSomeText(listMsg.media.todo.title.text, plain, listMsg.media.todo.title.entities)
          ];
        } else {
          langPackKey = `ChecklistAddedTaskMany${message.pFlags.out ? 'You' : ''}`;
          args = [
            message.pFlags.out ? undefined : getNameDivHTML(message.fromId, plain),
            joinTexts(action.list.map((it) => wrapSomeText(it.title.text, plain, it.title.entities)), TODO_JOIN_OPTIONS),
            wrapSomeText(listMsg.media.todo.title.text, plain, listMsg.media.todo.title.entities)
          ];
        }
      }
      return {handled: true, langPackKey, args, icon};
    }
    case 'messageActionTodoCompletions': {
      let listMsg = await managers.appMessagesManager.getMessageByPeer(message.peerId, message.reply_to_mid);
      if(!listMsg) {
        listMsg = await managers.appMessagesManager.fetchMessageReplyTo(message);
      }
      if(listMsg?._ === 'message' && listMsg.media._ === 'messageMediaToDo') {
        const list = listMsg.media.todo;
        const itemsMap = new Map();
        for(const it of list.list) {
          itemsMap.set(it.id, it.title);
        }
        const completed = action.completed.map((it) => itemsMap.get(it)).filter(Boolean);
        const incompleted = action.incompleted.map((it) => itemsMap.get(it)).filter(Boolean);
        if(completed.length === 0) {
          icon = Icon('checklist_undone');
          langPackKey = `ChecklistMarkedUndone${message.pFlags.out ? 'You' : ''}`;
          args = [
            message.pFlags.out ? undefined : getNameDivHTML(message.fromId, plain),
            joinTexts(incompleted.map((it) => wrapSomeText(it.text, plain, it.entities)), TODO_JOIN_OPTIONS)
          ];
          return {handled: true, langPackKey, args, icon};
        }
        if(incompleted.length === 0) {
          icon = Icon('checklist_done');
          langPackKey = `ChecklistMarkedDone${message.pFlags.out ? 'You' : ''}`;
          args = [
            message.pFlags.out ? undefined : getNameDivHTML(message.fromId, plain),
            joinTexts(completed.map((it) => wrapSomeText(it.text, plain, it.entities)), TODO_JOIN_OPTIONS)
          ];
          return {handled: true, langPackKey, args, icon};
        }
        icon = Icon('checklist_done');
        langPackKey = `ChecklistMarkedMixed${message.pFlags.out ? 'You' : ''}`;
        args = [
          message.pFlags.out ? undefined : getNameDivHTML(message.fromId, plain),
          joinTexts(completed.map((it) => wrapSomeText(it.text, plain, it.entities)), TODO_JOIN_OPTIONS),
          joinTexts(incompleted.map((it) => wrapSomeText(it.text, plain, it.entities)), TODO_JOIN_OPTIONS)
        ];
      }
      return {handled: true, langPackKey, args, icon};
    }
    case 'messageActionChannelCreate': {
      const chat = message?.peerId ? apiManagerProxy.getChat(message.peerId) : undefined;
      if(chat?._ === 'channel' && chat?.pFlags?.monoforum) {
        langPackKey = 'ActionCreateDirectMessages';
      }
      return {handled: true, langPackKey, args, icon};
    }
    case 'messageActionSuggestedPostApproval': {
      if(action.pFlags.balance_too_low) {
        langPackKey = 'SuggestedPosts.BalanceTooLow';
        args = [wrapEmojiText('❌')];
      } else if(action.pFlags.rejected) {
        langPackKey = 'SuggestedPosts.GenericRejectedPost';
        args = [wrapEmojiText('❌')];
      } else {
        langPackKey = 'SuggestedPosts.AgreementReached';
        args = [wrapEmojiText('🤝')];
      }
      return {handled: true, langPackKey, args, icon};
    }
    case 'messageActionSuggestedPostSuccess': {
      return {
        handled: true,
        langPackKey: 'SuggestedPosts.PostSuccess',
        args: [wrapEmojiText('✅'), i18n('Stars', [numberThousandSplitterForStars(action.price.amount)])],
        icon
      };
    }
    case 'messageActionSuggestedPostRefund': {
      return {handled: true, langPackKey: 'SuggestedPosts.GenericRefund', args, icon};
    }
    case 'messageActionSuggestBirthday': {
      return {
        handled: true,
        langPackKey: message.pFlags.out ? 'BirthdaySuggestOutgoing' : 'BirthdaySuggestIncoming',
        args: [getNameDivHTML(message.peerId, plain)],
        icon
      };
    }
    case 'messageActionStarGiftPurchaseOffer': {
      return {
        handled: true,
        langPackKey: message.pFlags.out ? 'StarGiftOffer.Outgoing' : 'StarGiftOffer.Incoming',
        args: [
          getNameDivHTML(message.peerId, plain),
          i18n('Stars', [numberThousandSplitterForStars(action.price.amount)]),
          getCollectibleName(action.gift)
        ],
        icon
      };
    }
    case 'messageActionStarGiftPurchaseOfferDeclined': {
      if(action.pFlags.expired) {
        langPackKey = 'StarGiftOffer.ExpiredFull';
      } else {
        langPackKey = message.pFlags.out ? 'StarGiftOffer.RejectedFullOutgoing' : 'StarGiftOffer.RejectedFullIncoming';
      }
      args = [
        getNameDivHTML(message.peerId, plain),
        i18n('Stars', [numberThousandSplitterForStars(action.price.amount)]),
        getCollectibleName(action.gift)
      ];
      return {handled: true, langPackKey, args, icon};
    }
    case 'messageActionNewCreatorPending': {
      return {
        handled: true,
        langPackKey: 'Chat.Service.NewCreatorPending',
        args: [
          getNameDivHTML(action.new_creator_id.toPeerId(), plain),
          getNameDivHTML(message.fromId, plain)
        ],
        icon
      };
    }
    case 'messageActionChangeCreator': {
      return {
        handled: true,
        langPackKey: 'Chat.Service.ChangeCreator',
        args: [
          getNameDivHTML(message.fromId, plain),
          getNameDivHTML(action.new_creator_id.toPeerId(), plain)
        ],
        icon
      };
    }
    case 'messageActionBoostApply': {
      return {
        handled: true,
        langPackKey: 'UserBoostedGroup',
        args: [getNameDivHTML(message.fromId, plain), action.boosts],
        icon
      };
    }
    case 'messageActionNoForwardsToggle': {
      if(action.new_value === action.prev_value) {
        langPackKey = action.new_value ? 'SharingStillEnabled' : 'SharingStillDisabled';
      } else {
        langPackKey = `Chat.Service.NoForwardsToggle${message.pFlags.out ? '.You' : ''}.${action.new_value ? 'Enabled' : 'Disabled'}`;
      }
      return {handled: true, langPackKey, args: [getNameDivHTML(message.fromId, plain)], icon};
    }
    case 'messageActionNoForwardsRequest': {
      if(action.pFlags.expired) {
        langPackKey = 'EnableSharingRequested.Expired';
      } else {
        langPackKey = `Chat.Service.NoForwardsRequest${message.pFlags.out ? '.You' : ''}.${action.new_value ? 'Enable' : 'Disable'}`;
        args = [getNameDivHTML(message.fromId, plain)];
      }
      return {handled: true, langPackKey, args, icon};
    }
    case 'messageActionPollAppendAnswer': {
      const truncatedAnswerText = wrapTruncatedText(action.answer.text.text, action.answer.text.entities, MAX_ANSWER_TEXT_LENGTH, plain);
      if(message.pFlags.out) {
        langPackKey = 'Chat.Poll.OptionAddedMe';
        args = [truncatedAnswerText];
      } else {
        langPackKey = 'Chat.Poll.OptionAdded';
        args = [getNameDivHTML(message.fromId, plain), truncatedAnswerText];
      }
      return {handled: true, langPackKey, args, icon};
    }
    case 'messageActionPollDeleteAnswer': {
      const truncatedAnswerText = wrapTruncatedText(action.answer.text.text, action.answer.text.entities, MAX_ANSWER_TEXT_LENGTH, plain);
      if(message.pFlags.out) {
        langPackKey = 'Chat.Poll.OptionDeletedMe';
        args = [truncatedAnswerText];
      } else {
        langPackKey = 'Chat.Poll.OptionDeleted';
        args = [getNameDivHTML(message.fromId, plain), truncatedAnswerText];
      }
      return {handled: true, langPackKey, args, icon};
    }
    case 'messageActionManagedBotCreated': {
      return {
        handled: true,
        langPackKey: 'CreateBot.BotWasCreated',
        args: [getNameDivHTML(action.bot_id.toPeerId(), plain)],
        icon
      };
    }
    case 'messageActionChangeCommunity': {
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
        (((peer?._ === 'channel' || peer?._ === 'channelForbidden') && !peer.pFlags.megagroup) ?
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
            plainText: true
          }).then((title) => {
            const bold = document.createElement('b');
            bold.textContent = title;
            return bold;
          }));
        } else {
          args.push(getNameDivHTML(message.fromId, plain));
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
