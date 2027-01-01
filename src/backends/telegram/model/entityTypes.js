import schema from '@/scripts/out/schema.json';
import localSchema from '@/scripts/in/schema_additional_params.json';

// * app-local constructors that no schema declares
const LOCAL_CONSTRUCTORS = {
  AuthState: ['authStateSignIn', 'authStateSignQr', 'authStateSignImport', 'authStateAuthCode', 'authStatePassword',
    'authStateSignUp', 'authStateSignedIn'],
  ChatInvite: ['chatInviteJoinWebView'],
  Dialog: ['communityDialog'],
  MessageMedia: ['messageMediaPending']
};

const ENTITY_TYPES = {
  peer: ['User', 'Chat'],
  timezone: ['Timezone'],
  fullPeer: ['UserFull', 'ChatFull'],
  peerRef: ['Peer', 'InputPeer', 'InputUser', 'InputChannel'],
  message: ['Message'],
  messageMedia: ['MessageMedia'],
  inputMedia: ['InputMedia'],
  mediaAsset: ['Document', 'WebDocument', 'InputWebFileLocation', 'Photo', 'WebPage', 'Game', 'InputGroupCall'],
  document: ['Document', 'WebDocument'],
  photo: ['Photo'],
  webPage: ['WebPage'],
  dialog: ['Dialog', 'ForumTopic', 'SavedDialog'],
  dialogFilter: ['DialogFilter'],
  draft: ['DraftMessage'],
  messageAction: ['MessageAction'],
  replyHeader: ['MessageReplyHeader', 'InputReplyTo'],
  forwardInfo: ['MessageFwdHeader'],
  messageReplies: ['MessageReplies'],
  messageEntity: ['MessageEntity'],
  typingAction: ['SendMessageAction'],
  searchFilter: ['MessagesFilter'],
  reportResult: ['ReportResult', 'channels.SponsoredMessageReportResult'],
  urlAuthResult: ['UrlAuthResult'],
  searchPostsFlood: ['SearchPostsFlood'],
  sponsoredMessages: ['messages.SponsoredMessages'],
  sponsoredMessage: ['SponsoredMessage'],
  composeTone: ['AiComposeTone'],
  messagesResult: ['messages.Messages'],
  userStatus: ['UserStatus'],
  emojiStatus: ['EmojiStatus'],
  emojiGroup: ['EmojiGroup'],
  businessSchedule: ['BusinessAwayMessageSchedule'],
  businessAwayMessage: ['BusinessAwayMessage'],
  peerSettings: ['PeerSettings'],
  connectedBot: ['ConnectedBot'],
  businessBotRights: ['BusinessBotRights'],
  businessRecipients: ['BusinessRecipients', 'BusinessBotRecipients', 'InputBusinessRecipients', 'InputBusinessBotRecipients'],
  username: ['Username'],
  attachMenuBot: ['AttachMenuBot'],
  attachMenuPeerType: ['AttachMenuPeerType'],
  boost: ['Boost'],
  boostsStatus: ['premium.BoostsStatus'],
  peerPhoto: ['UserProfilePhoto', 'ChatPhoto', 'Photo'],
  channelLocation: ['ChannelLocation'],
  peerColor: ['PeerColor'],
  communityRequest: ['CommunityPeerRequest'],
  profileTab: ['ProfileTab'],
  stats: ['StatsGraph', 'StatsAbsValueAndPrev', 'StatsPercentValue', 'StatsDateRangeDays', 'stats.BroadcastStats', 'stats.MegagroupStats',
    'stats.MessageStats', 'stats.StoryStats', 'stats.PollStats', 'StatsGroupTopPoster', 'StatsGroupTopAdmin', 'StatsGroupTopInviter', 'PostInteractionCounters'],
  sendAsPeer: ['SendAsPeer'],
  webPageAttribute: ['WebPageAttribute'],
  photoSize: ['PhotoSize', 'VideoSize'],
  fileLocation: ['InputFileLocation', 'InputWebFileLocation'],
  extendedMedia: ['MessageExtendedMedia'],
  geoPoint: ['GeoPoint', 'InputGeoPoint'],
  stickerSet: ['StickerSet', 'StickerSetCovered'],
  stickerSetRef: ['InputStickerSet'],
  stickersResult: ['messages.AllStickers'],
  todoList: ['TodoList'],
  todoCompletion: ['TodoCompletion'],
  giveawayInfo: ['payments.GiveawayInfo'],
  richBlock: ['PageBlock'],
  richText: ['RichText'],
  richListItem: ['PageListItem', 'PageListOrderedItem'],
  richCell: ['PageTableCell'],
  richPage: ['Page', 'RichMessage'],
  reaction: ['Reaction', 'AvailableReaction'],
  chatReactions: ['ChatReactions'],
  messageReactions: ['MessageReactions'],
  paidReactionPrivacy: ['PaidReactionPrivacy'],
  messagePeerReaction: ['MessagePeerReaction', 'ReactionCount', 'MessageReactor'],
  availableEffect: ['AvailableEffect'],
  participant: ['ChatParticipant', 'ChannelParticipant'],
  chatParticipants: ['ChatParticipants', 'channels.ChannelParticipants'],
  adminLogEvent: ['ChannelAdminLogEvent'],
  adminLogAction: ['ChannelAdminLogEventAction'],
  chatRights: ['ChatAdminRights', 'ChatBannedRights', 'BusinessBotRights'],
  privacyRule: ['PrivacyRule', 'InputPrivacyRule'],
  privacyKey: ['PrivacyKey', 'InputPrivacyKey'],
  contactRequirement: ['RequirementToContact'],
  globalPrivacy: ['GlobalPrivacySettings'],
  contentSettings: ['account.ContentSettings'],
  autoDownloadSettings: ['AutoDownloadSettings'],
  story: ['StoryItem'],
  storiesResult: ['stories.AllStories', 'stories.Stories', 'stories.PeerStories'],
  gift: ['StarGift'],
  savedGift: ['SavedStarGift'],
  disallowedGifts: ['DisallowedGiftsSettings'],
  starGiftValue: ['payments.UniqueStarGiftValueInfo'],
  premiumGiftOption: ['PremiumSubscriptionOption', 'PremiumGiftCodeOption'],
  starsTopupOption: ['StarsTopupOption'],
  starsAmount: ['StarsAmount'],
  paymentForm: ['payments.PaymentForm'],
  paymentReceipt: ['payments.PaymentReceipt'],
  paymentResult: ['payments.PaymentResult'],
  invoice: ['Invoice'],
  starsSubscription: ['StarsSubscription'],
  starsRevenueStatus: ['StarsRevenueStatus'],
  starsTransaction: ['StarsTransaction'],
  transactionPeer: ['StarsTransactionPeer'],
  phoneCall: ['PhoneCall'],
  callDiscardReason: ['PhoneCallDiscardReason'],
  groupCall: ['GroupCall', 'InputGroupCall'],
  groupCallParticipant: ['GroupCallParticipant'],
  phoneConnection: ['PhoneConnection'],
  replyMarkup: ['ReplyMarkup'],
  keyboardButton: ['KeyboardButton'],
  requestPeerType: ['RequestPeerType'],
  inlineQueryPeerType: ['InlineQueryPeerType'],
  inlineResult: ['BotInlineResult', 'BotInlineMessage'],
  callbackAnswer: ['messages.BotCallbackAnswer'],
  inlineResults: ['messages.BotResults'],
  webViewResult: ['WebViewResult'],
  authState: ['AuthState'],
  authResult: ['auth.Authorization'],
  loginToken: ['auth.LoginToken'],
  sentCode: ['auth.SentCode', 'account.SentEmailCode', 'auth.PasswordRecovery'],
  sentCodeType: ['auth.SentCodeType'],
  resetPasswordResult: ['account.ResetPasswordResult'],
  passwordState: ['account.Password'],
  authorization: ['Authorization', 'WebAuthorization'],
  langPackLanguage: ['LangPackLanguage'],
  langPackDifference: ['LangPackDifference'],
  langPackString: ['LangPackString'],
  country: ['help.Country'],
  poll: ['Poll'],
  pollResults: ['PollResults'],
  notificationSound: ['NotificationSound'],
  notifySettings: ['PeerNotifySettings', 'InputPeerNotifySettings'],
  notifyPeer: ['NotifyPeer', 'InputNotifyPeer'],
  chatInvite: ['ChatInvite', 'ExportedChatInvite'],
  chatlistInvite: ['chatlists.ChatlistInvite'],
  chatlistUpdates: ['chatlists.ChatlistUpdates'],
  wallPaper: ['WallPaper', 'WallPaperSettings'],
  chatTheme: ['Theme', 'ChatTheme'],
  baseTheme: ['BaseTheme'],
  reactionsNotifySettings: ['ReactionsNotifySettings'],
  passkey: ['Passkey'],
  botInfo: ['BotInfo'],
  relatedArticle: ['PageRelatedArticle'],
  giftCollection: ['StarGiftCollection'],
  giftAttribute: ['StarGiftAttribute'],
  stealthMode: ['StoriesStealthMode'],
  storyAlbum: ['StoryAlbum'],
  peerStories: ['PeerStories'],
  themeSettings: ['ThemeSettings'],
  peerColorOption: ['help.PeerColorOption'],
  checkedGiftCode: ['payments.CheckedGiftCode'],
  participantUpdate: ['Update'],
  notifySettingsUpdate: ['Update'],
  joinWebViewUpdate: ['Update'],
  chatInviteImporter: ['ChatInviteImporter']
};

const LIST_TYPES = {messageList: 'message', messageEntityList: 'messageEntity', privacyRuleList: 'privacyRule'};

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

export function buildTelegramEntityTypes() {
  const constructors = [...schema.API.constructors, ...localSchema.filter((entry) => entry.type)];
  const byType = new Map(Object.entries(LOCAL_CONSTRUCTORS).map(([type, names]) => [type, [...names]]));
  for(const {type, predicate} of constructors) {
    if(!byType.has(type)) byType.set(type, []);
    byType.get(type).push(predicate);
  }

  const checks = {
    any: isObject,
    missingInvitee: (value) => value?.peerId !== undefined && typeof value.premiumRequiredForPm === 'boolean',
    // * the app's own wrapper around a StarGift
    myStarGift: (value) => Boolean(value?.raw)
  };
  for(const [name, types] of Object.entries(ENTITY_TYPES)) {
    const accepted = new Set(types.flatMap((type) => {
      if(!byType.has(type)) throw new Error(`Telegram entity types: no TL type "${type}"`);
      return byType.get(type);
    }));
    checks[name] = (value) => accepted.has(value?._);
  }
  for(const [name, itemType] of Object.entries(LIST_TYPES)) {
    const isItem = checks[itemType];
    checks[name] = (value) => Array.isArray(value) && value.every((item) => !item || isItem(item));
  }
  return checks;
}
