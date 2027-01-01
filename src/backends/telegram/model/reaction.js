import {
  ChatReactionsKind,
  PaidReactionPrivacyKind,
  ReactionKind
} from '@backend/model/kinds.js';
import reactionsEqual from '@appManagers/utils/reactions/reactionsEqual';
import {EMPTY_LIST, refPeerId} from './values';

const REACTION_KIND_MAP = Object.freeze({
  reactionEmoji: ReactionKind.EMOJI,
  reactionCustomEmoji: ReactionKind.CUSTOM_EMOJI,
  reactionPaid: ReactionKind.PAID,
  reactionEmpty: ReactionKind.EMPTY
});

const CHAT_REACTIONS_KIND_MAP = Object.freeze({
  chatReactionsAll: ChatReactionsKind.ALL,
  chatReactionsSome: ChatReactionsKind.SOME,
  chatReactionsNone: ChatReactionsKind.NONE
});

const PAID_PRIVACY_KIND_MAP = Object.freeze({
  paidReactionPrivacyDefault: PaidReactionPrivacyKind.DEFAULT,
  paidReactionPrivacyAnonymous: PaidReactionPrivacyKind.ANONYMOUS,
  paidReactionPrivacyPeer: PaidReactionPrivacyKind.PEER
});

export default Object.freeze({
  kind: (reaction) => (reaction && REACTION_KIND_MAP[reaction._]) || ReactionKind.EMPTY,
  chatReactionsKind: (reactions) => (reactions && CHAT_REACTIONS_KIND_MAP[reactions._]) || ChatReactionsKind.UNKNOWN,
  paidPrivacyKind: (privacy) => (privacy && PAID_PRIVACY_KIND_MAP[privacy._]) || PaidReactionPrivacyKind.UNKNOWN,
  isSet: (reaction) => !!reaction && reaction._ !== 'reactionEmpty',
  isEmoji: (reaction) => reaction?._ === 'reactionEmoji',
  isCustomEmoji: (reaction) => reaction?._ === 'reactionCustomEmoji',
  isPaid: (reaction) => reaction?._ === 'reactionPaid',
  isAvailableReaction: (entity) => entity?._ === 'availableReaction',
  isInactive: (reaction) => !!reaction?.pFlags?.inactive,
  isAllowCustom: (reactions) => !!reactions?.pFlags?.allow_custom,
  canSeeList: (reactions) => !!reactions?.pFlags?.can_see_list,
  areReactionsAsTags: (reactions) => !!reactions?.pFlags?.reactions_as_tags,
  isMy: (reactor) => !!reactor?.pFlags?.my,
  isUnread: (reactor) => !!reactor?.pFlags?.unread,
  isAnonymous: (reactor) => !!reactor?.pFlags?.anonymous,
  equals: (a, b) => !!reactionsEqual(a, b),
  isEffectPremiumRequired: (effect) => !!effect?.pFlags?.premium_required,
  createChatReactions: ({kind, allowCustom = false, reactions = []} = {}) => {
    switch(kind) {
      case ChatReactionsKind.ALL:
        return {
          _: 'chatReactionsAll',
          pFlags: allowCustom ? {allow_custom: true} : {}
        };
      case ChatReactionsKind.SOME:
        return {
          _: 'chatReactionsSome',
          reactions
        };
      case ChatReactionsKind.NONE:
      default:
        return {_: 'chatReactionsNone'};
    }
  },
  peerId: (reactor) => refPeerId(reactor?.peer_id),
  recentReactions: (reactions) => reactions?.recent_reactions || EMPTY_LIST,
  topReactors: (reactions) => reactions?.top_reactors || EMPTY_LIST,
  isChosen: (reactionCount) => reactionCount?.chosen_order !== undefined,
  assets: (availableReaction) => availableReaction && {
    centerIcon: availableReaction.center_icon,
    staticIcon: availableReaction.static_icon,
    selectAnimation: availableReaction.select_animation,
    aroundAnimation: availableReaction.around_animation,
    appearAnimation: availableReaction.appear_animation
  }
});
