import {ChatInviteKind, JoinChatBotResultKind} from '@backend/model/kinds.js';
import {refPeerId, userPeerId} from './values';

const CHAT_INVITE_KIND_MAP = Object.freeze({
  chatInvite: ChatInviteKind.INVITE,
  chatInviteAlready: ChatInviteKind.ALREADY,
  chatInvitePeek: ChatInviteKind.PEEK,
  chatInviteJoinWebView: ChatInviteKind.WEB_VIEW
});

const JOIN_BOT_RESULT_MAP = Object.freeze({
  joinChatBotResultApproved: JoinChatBotResultKind.APPROVED,
  joinChatBotResultDeclined: JoinChatBotResultKind.DECLINED,
  joinChatBotResultWebView: JoinChatBotResultKind.WEB_VIEW
});

export default Object.freeze({
  kind: (invite) => (invite && CHAT_INVITE_KIND_MAP[invite._]) || ChatInviteKind.UNKNOWN,
  joinBotResultKind: (result) => (result && JOIN_BOT_RESULT_MAP[result._]) || JoinChatBotResultKind.UNKNOWN,
  isChannel: (invite) => !!invite?.pFlags?.channel,
  isBroadcast: (invite) => !!invite?.pFlags?.broadcast,
  isPublic: (invite) => !!invite?.pFlags?.public,
  isMegagroup: (invite) => !!invite?.pFlags?.megagroup,
  isRequestNeeded: (invite) => !!invite?.pFlags?.request_needed,
  isVerified: (invite) => !!invite?.pFlags?.verified,
  isScam: (invite) => !!invite?.pFlags?.scam,
  isFake: (invite) => !!invite?.pFlags?.fake,
  isRevoked: (invite) => !!invite?.pFlags?.revoked,
  canRefulfillSubscription: (invite) => !!invite?.pFlags?.can_refulfill_subscription,
  isExported: (invite) => invite?._ === 'chatInviteExported',
  toTitlePeer: (chatInvite) => ({
    _: 'channel',
    pFlags: {
      verified: chatInvite?.pFlags?.verified,
      scam: chatInvite?.pFlags?.scam,
      fake: chatInvite?.pFlags?.fake
    },
    date: 0,
    id: 0,
    photo: undefined,
    title: ''
  }),
  participantsCount: (invite) => invite?.participants_count,
  linkDetails: (invite) => invite && {
    adminPeerId: userPeerId(invite.admin_id),
    usage: invite.usage,
    usageLimit: invite.usage_limit,
    expiresAt: invite.expire_date,
    subscription: invite.subscription_pricing && {
      amount: +invite.subscription_pricing.amount,
      period: invite.subscription_pricing.period
    }
  },
  subscriptionFormId: (invite) => invite?.subscription_form_id,
  importerPeerId: (importer) => userPeerId(importer?.user_id),
  joinWebViewDecisionDetails: (update) => update && {
    queryId: update.query_id,
    peerId: refPeerId(update.peer),
    result: update.result,
    url: update.result?.url
  }
});
