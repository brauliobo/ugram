/** Model functions a provider implements when it declares the feature. */
export const FEATURE_MODEL = {
  'account.export': {
    message: ['createRange']
  },
  'account.notificationsExtra': {
    notification: [
      'soundKind', 'isNotifyPeer', 'isSavedRingtones', 'isReactionNotificationsFromAll', 'createSound',
      'createReactionNotifyFrom', 'createReactionsNotifySettings', 'toPeerNotifySettings', 'toInputNotifySettings',
      'notifyPeerInputKey'
    ],
    input: ['notifyScope', 'notifySettings']
  },
  'account.passkeys': {
    auth: ['createPasskeyCredential'],
    input: ['passkeyCredential']
  },
  'account.sessions': {
    auth: ['isCurrentAuthorization', 'withAuthorizationCallRequestsDisabled']
  },
  ads: {
    peer: ['isSponsoredPeer'],
    message: ['isSponsored', 'isSponsoredRecommended', 'showSponsoredPeerPhoto', 'isSponsoredMessagesEmpty']
  },
  ai: {
    message: ['isComposeTone', 'isComposeToneCreator']
  },
  'auth.phone': {
    auth: [
      'resultKind', 'loginTokenKind', 'sentCodeKind', 'sentCodeDeliveryKind', 'createSentCode', 'sentCodeTypeName',
      'resultTypeName', 'attachAuthCodePhone', 'mapAuthCodeError', 'isCountryHidden'
    ]
  },
  bots: {
    peer: [
      'isBot', 'isBotCanEdit', 'isBotCanManageEmojiStatus', 'isBotGuard', 'isBotGuestChat', 'isBotNoChats',
      'addBotToChatAction', 'botAdminRightsForChat', 'hasBotAdminRights', 'mergeBotAdminRights',
      'canOpenBotAdminEditor', 'isBotAttachMenu', 'isBotHasMainApp', 'isAttachMenuBotInactive', 'showInAttachMenu',
      'showInSideMenu', 'hasAttachMenuSettings', 'needsSideMenuDisclaimer', 'attachMenuPeerKind',
      'supportsAttachMenuPeerType'
    ],
    message: [
      'isCurrentlyTyping', 'urlAuthResultKind', 'isUrlAuthRequestWriteAccess', 'isActionAttachMenu',
      'isActionFromRequest'
    ],
    media: ['isGame', 'attachMenuBotIcon'],
    keyboard: [
      'markupKind', 'buttonKind', 'requestPeerKind', 'inlineQueryPeerKind', 'inlineResultKind', 'isHidden', 'isUsed',
      'isButtonSamePeer', 'isButtonDanger', 'isButtonPrimary', 'isButtonSuccess', 'isCallbackAlert',
      'isInlineGallery', 'isInlineSwitchPm', 'isBotMenuButton', 'isRequestPeerBotParticipant',
      'isRequestPeerCreatorOnly', 'isWebViewResultUrl', 'isWebViewFullscreen', 'isWebViewSameOrigin', 'inlineQueryId',
      'matchesInlinePeerTypes', 'resolveEphemeralCommand'
    ]
  },
  business: {
    peer: [
      'businessScheduleKind', 'isBusinessAwayOfflineOnly', 'isBusinessBotCanReply', 'isBusinessBotPaused',
      'isBusinessRecipientsContacts', 'isBusinessRecipientsNonContacts', 'isBusinessRecipientsExistingChats',
      'isBusinessRecipientsNewChats', 'isBusinessRecipientsExcludeSelected', 'createBusinessBotRights', 'isBoolFalse'
    ],
    input: ['businessBotRecipients']
  },
  calls: {
    peer: ['hasPhoneCallsAvailable', 'hasPhoneCallsPrivate', 'hasVideoCallsAvailable', 'isCallRequestsDisabled'],
    message: ['buildCallMedia', 'isActionMissed', 'isActionVideo'],
    call: [
      'kind', 'discardReason', 'isPhoneCall', 'isRequested', 'isAccepted', 'isDiscarded', 'isP2pAllowed',
      'needsDebug', 'isWebrtcConnection', 'isConnectionStun', 'isConnectionTurn'
    ]
  },
  'calls.group': {
    peer: ['hasCallActive', 'hasCallNotEmpty'],
    call: [
      'groupCallKind', 'isGroupCall', 'isGroupCallDiscarded', 'isGroupCallMessage', 'isRtmpStream',
      'isRecordVideoActive', 'areMessagesEnabled', 'canChangeMessagesEnabled', 'isScheduleStartSubscribed',
      'isParticipantMuted', 'isParticipantMutedByYou', 'canParticipantSelfUnmute', 'isParticipantSelf',
      'isInputGroupCall', 'inputGroupCallAccessHash', 'isJoinMuted', 'isParticipantLeft', 'isCallActive',
      'cloneGroupCall'
    ],
    input: ['groupCallRef']
  },
  'calls.history': {
    message: ['isMessagesNotModified', 'isMessagesComplete']
  },
  'chats.admin': {
    peer: [
      'isCreator', 'hasAdminRight', 'hasBannedRight', 'hasDefaultBannedRight', 'hasRights', 'hasRightsFlag',
      'combineBannedRights', 'limitBotAdminRights', 'buildAdminRights', 'adminRightsKeys', 'canViewParticipants',
      'canSetLocation', 'canSetStickers', 'hasHiddenPrehistory', 'hasSignatures', 'hasSignatureProfiles',
      'isSlowmodeEnabled', 'areParticipantsHidden', 'canDeleteChannel', 'isAntispam', 'isChannelLocation',
      'createChannelLocation', 'canClearHistory', 'botExistingAdminRights'
    ],
    participant: [
      'role', 'isCreator', 'isAdmin', 'isBanned', 'isLeft', 'isSelf', 'canEdit', 'isParticipantsForbidden',
      'isCanViewMessages', 'peerId', 'rank', 'adminLogActionKind', 'isAdminLogEvent', 'canEditAdmin', 'createMissing',
      'isChannelParticipant', 'isBannedRecord', 'isRegularChannelMember', 'isRegularMember', 'promotedByUserId',
      'createAdmin', 'createMember', 'removeChatBannedRights', 'rightsFlags', 'combineBannedRights', 'hasRightFlag',
      'createBanned', 'adminLogActionType'
    ],
    input: ['participantsFilter', 'chatBannedRights', 'chatAdminRights']
  },
  'chats.boosts': {
    peer: ['isBoostMine', 'isBoostUnclaimed']
  },
  'chats.channels': {
    peer: [
      'isMegagroup', 'isBroadcastChannel', 'isBroadcastGroup', 'isLikeGroup', 'isDeactivated', 'isLeft', 'isKicked'
    ],
    message: ['isPost']
  },
  'chats.invites': {
    peer: ['isJoinToSend', 'isJoinRequest'],
    chatInvite: [
      'kind', 'joinBotResultKind', 'isChannel', 'isBroadcast', 'isPublic', 'isMegagroup', 'isRequestNeeded',
      'isVerified', 'isScam', 'isFake', 'isRevoked', 'canRefulfillSubscription', 'isExported', 'toTitlePeer'
    ]
  },
  communities: {
    peer: [
      'isCommunity', 'isHidden', 'linkedCommunityId', 'communityLinkedPeerKind', 'isCommunityRequestVisible',
      'communityAddMode', 'isCommunityAdminCandidate', 'isCollapsedInDialogs'
    ]
  },
  contacts: {
    peer: ['isContact']
  },
  'dialogs.folders': {
    dialog: [
      'folderKind', 'isFolderTitleNoAnimate', 'hasFolderMyInvites', 'isChatlistUpdates', 'isChatlistInviteAlready',
      'folderFlags', 'createChatlistInviteAlready', 'hasFolderFlag', 'createEmptyFolder', 'toggleFolderFlag',
      'applyFolderCategoryFlags', 'toChatlistFilter'
    ],
    input: ['dialogFilter']
  },
  'dialogs.pin': {
    dialog: ['isPinned']
  },
  'dialogs.saved': {
    dialog: ['isSavedDialog']
  },
  'dialogs.unreadMark': {
    dialog: ['isUnreadMark']
  },
  'files.altMedia': {
    media: [
      'choosePhotoSize', 'photoSizeKind', 'createPhotoSize', 'createPlaceholderPhoto', 'createStrippedPhoto',
      'canVideoBeAnimated', 'createPreviewDocumentMessage'
    ]
  },
  'files.audioMetadata': {
    media: ['musicAttribute', 'audioAttribute']
  },
  'files.autoDownload': {
    privacy: ['isAutoDownloadDisabled', 'setAutoDownloadDisabled']
  },
  'files.lookup': {
    media: [
      'documentUrl', 'downloadDetails', 'photoDownloadOptions', 'documentDownloadOptions', 'hasFileReference',
      'fileLocationKind', 'isWebDocument', 'isWebFileLocation'
    ]
  },
  forums: {
    peer: ['isForum', 'isForumTabs', 'isBotForumView'],
    message: ['isForumTopicReply'],
    dialog: ['isForumTopic', 'isForumTopicDeleted', 'isHidden', 'isClosed', 'isViewForumAsMessages', 'key']
  },
  gifs: {
    media: ['isAnimated']
  },
  'i18n.remoteLangPack': {
    auth: ['isLanguageBeta', 'isLanguageOfficial', 'isLanguageRtl']
  },
  'messages.albums': {
    message: ['isSingle', 'mainGrouped', 'groupedText']
  },
  'messages.checklist': {
    media: ['isTodoOthersCanAppend', 'isTodoOthersCanComplete'],
    input: ['todoItem']
  },
  'messages.dateEntities': {
    entity: [
      'isRelativeDate', 'isShortDate', 'isLongDate', 'isShortTime', 'isLongTime', 'isDayOfWeek', 'hasDateFormat',
      'dateFormatFlags', 'sameDateFormat'
    ]
  },
  'messages.drafts': {
    dialog: ['isDraft', 'isDraftNoWebpage', 'draftsAreEqual'],
    input: ['draft']
  },
  'messages.ephemeral': {
    message: ['isEphemeral', 'isEphemeralId', 'isEphemeralReplyTarget', 'canSeeMedia']
  },
  'messages.forward': {
    peer: ['hasNoForwards', 'isNoForwardsPeerEnabled'],
    message: ['isNoForwards', 'fwdFromName', 'isSavedOutForward', 'isForwardOfForward', 'canSaveMedia']
  },
  'messages.links': {
    message: ['isInvertMedia', 'buildWebPagePreview'],
    media: [
      'webPageKind', 'webPageAttributeKind', 'isWebPage', 'hasLargeMedia', 'isForceLargeMedia', 'isForceSmallMedia',
      'isInputWebPage', 'isSafe'
    ],
    input: ['webPagePreview']
  },
  'messages.location': {
    media: ['isGeoEmpty', 'isLocationBig'],
    input: ['geoPoint', 'webFileLocation']
  },
  'messages.mediaInput': {
    input: ['media']
  },
  'messages.paidMedia': {
    peer: ['isPaidMediaAllowed'],
    media: ['extendedMediaKind', 'extendedPreviewPhoto']
  },
  'messages.pin': {
    peer: ['canPinMessage'],
    message: ['isPinned']
  },
  'messages.quotes': {
    message: ['isQuoteReply'],
    entity: ['isCollapsed', 'expandBlockquotes']
  },
  'messages.readReceipts': {
    message: ['isMediaUnread', 'isOutAlwaysRead', 'isUnreadByReadCursor', 'isMentionUnread']
  },
  'messages.report': {
    peer: ['canReportBot', 'hasSettingFlag'],
    message: ['canReport', 'reportResultKind', 'isReportOptionOptional']
  },
  'messages.richDocuments': {
    richDocument: [
      'blockKind', 'blockTypeName', 'textKind', 'listItemKind', 'isRtl', 'isPart', 'isFullWidth', 'isAllowScrolling',
      'isBordered', 'isStriped', 'isOpen', 'isReversed', 'isCellHeader', 'isCellAlignCenter', 'isCellAlignRight',
      'isCellValignMiddle', 'isCellValignBottom', 'isListItemCheckbox', 'isListItemChecked', 'dateFormatFlags',
      'createText', 'createBlock', 'createListItem', 'createTableRow', 'createTableCell', 'createPage',
      'createAudioMessage'
    ]
  },
  'messages.schedule': {
    message: ['isScheduled']
  },
  'messages.search': {
    message: ['searchFilterKind', 'searchFilterType', 'isEmptySearchFilter', 'serviceActionLabel'],
    input: ['searchFilter', 'searchCounter', 'searchFilterFromName']
  },
  'messages.threads': {
    message: ['replyHeaderKind', 'hasComments', 'threadId', 'createReplyMediaStub'],
    input: ['replyTarget']
  },
  monoforums: {
    peer: ['isMonoforum', 'isMonoforumDisabled', 'canManageDirectMessages'],
    message: ['isSuggestedPostAccepted', 'isSuggestedPostRejected', 'isActionRejected', 'isActionBalanceTooLow'],
    media: ['makeMessageMediaInputForSuggestedPost'],
    dialog: ['isMonoforumDialog']
  },
  payments: {
    peer: ['paidMessagesStars', 'displayGiftsButton', 'areAllGiftsDisallowed'],
    message: [
      'isSearchQueryFree', 'isActionAccepted', 'isActionDeclined', 'isActionExpired', 'isActionFromOffer',
      'isActionStars', 'isActionUpgrade', 'isActionUpgraded', 'isActionUpgradeSeparate', 'isActionPrepaidUpgrade',
      'isActionViaGiveaway', 'isActionUnclaimed', 'isActionRecurringInit', 'isActionRecurringUsed'
    ],
    media: ['isGiveawayOnlyNewSubscribers', 'isGiveawayParticipating', 'isGiveawayRefunded', 'isGiveawayWinner'],
    dialog: ['hasNoPaidMessagesException'],
    privacy: ['isDisplayGiftsButton', 'isGiftDisallowed'],
    gift: [
      'kind', 'isUnique', 'isRegular', 'isAuction', 'isBirthday', 'isCrafted', 'isRequirePremium', 'isResaleTonOnly',
      'isLastSaleOnFragment', 'isSavedUnsaved', 'isSavedNameHidden', 'isSavedPinnedToTop', 'canUpgrade',
      'isPrepaidGiveaway', 'isPrepaidStarsGiveaway', 'isCheckedGiftCode', 'isGiveawayInfoResults',
      'isPremiumGiftCodeOption', 'isOptionExtended', 'collectibleName', 'sendPolicy', 'isSaved', 'messageTextDetails',
      'equalsInput', 'applyUpdate', 'withSavedPinned'
    ],
    payment: [
      'amountKind', 'formKind', 'receiptKind', 'resultKind', 'canSaveCredentials', 'isInvoiceTest',
      'isInvoiceRecurring', 'isNameRequested', 'isPhoneRequested', 'isEmailRequested', 'isShippingAddressRequested',
      'isSubscriptionCanceled', 'isTransactionGift', 'isTransactionReaction', 'isDataJson', 'transactionPeerKind',
      'formatStarsAmount', 'createDataJson', 'buildGiftStarsTransaction'
    ],
    input: ['invoice', 'storePayment', 'paymentCredentials', 'paymentRequestedInfo', 'currencyAmount', 'collectible']
  },
  'peers.badges': {
    peer: ['isVerified', 'isScam', 'isFake', 'isSupport']
  },
  polls: {
    message: ['cloneWithClosedPoll'],
    poll: [
      'isClosed', 'isPublicVoters', 'isMultipleChoice', 'isQuiz', 'isCreator', 'isOpenAnswers', 'isRevotingDisabled',
      'isShuffleAnswers', 'isHideResultsUntilClose', 'isSubscribersOnly', 'isPollAnswer', 'canViewResultsStats',
      'voteRestrictionPeerId', 'isRegularPollMessage', 'buildPollMedia', 'activeVoteRestriction',
      'isExpiringVoteRestriction', 'isVoteRestrictionActive', 'parseVoteRestrictionError', 'voteRestrictionExpiryMs'
    ]
  },
  'privacy.contentFilter': {
    peer: ['isRestricted'],
    message: ['isRestricted', 'isSensitive'],
    privacy: ['isSensitiveEnabled', 'canChangeSensitive']
  },
  'privacy.rules': {
    peer: ['isVoiceMessagesForbidden'],
    privacy: [
      'ruleKind', 'contactRequirementKind', 'isArchiveAndMuteNonContacts', 'isKeepArchivedUnmuted',
      'isKeepArchivedFolders', 'isHideReadMarks', 'isNewNonContactsRequirePremium', 'toGlobalPrivacyDraft',
      'rulesDetails', 'applyGlobalSettings', 'privacyKeyInputName'
    ],
    input: ['privacyKey', 'privacyRule', 'globalPrivacySettings']
  },
  'privacy.twoFactor': {
    auth: ['hasPassword', 'hasRecovery', 'samePasswordAlgo', 'createSentEmailCode', 'resetPasswordResultKind'],
    input: ['emailVerificationCode', 'emailVerifyPurpose']
  },
  'profile.edit': {
    peer: ['profileTabKind'],
    input: ['birthday', 'profileTab']
  },
  'profile.photos': {
    peer: ['isPhotoEmpty', 'isUserProfilePhoto', 'isPhotoPersonal', 'hasPhotoVideo'],
    media: ['chooseProfileVideoSize']
  },
  'profile.savedMusic': {
    message: ['isFakeForSavedMusic'],
    input: ['document']
  },
  reactions: {
    peer: ['isPaidReactionsAvailable'],
    message: ['isEditHide', 'areReactionsPossible', 'unreadReactions'],
    reaction: [
      'kind', 'chatReactionsKind', 'paidPrivacyKind', 'isEmpty', 'isEmoji', 'isCustomEmoji', 'isPaid',
      'isAvailableReaction', 'isInactive', 'isAllowCustom', 'canSeeList', 'areReactionsAsTags', 'isMy', 'isUnread',
      'isAnonymous', 'equals', 'isEffectPremiumRequired', 'createChatReactions'
    ],
    input: ['reaction', 'reactionCount']
  },
  'session.config': {
    peer: ['appConfigLimit']
  },
  'session.premium': {
    peer: ['isPremium', 'isPremiumRequired', 'isSendAsPremiumRequired'],
    media: ['isNoPremium'],
    privacy: ['isPremiumRequiredForPm', 'isPremiumWouldAllowInvite']
  },
  statistics: {
    peer: ['canViewStats', 'statsKind', 'isStatsValueAverage', 'createAbsStats']
  },
  stickers: {
    peer: ['emojiGroupKind', 'groupStickerSet'],
    message: ['uniqueCustomEmojis', 'buildDocumentMedia'],
    media: [
      'isSticker', 'stickerEffectThumb', 'isStickerSetEmojis', 'isStickerTextColor', 'isStickerThumbConverted',
      'stickerSetRefKey', 'isStickerSetIdRef', 'isAllStickersResult', 'isCustomEmoji', 'customEmojiStickerSet',
      'isCustomEmojiTextColor', 'createPlaceholderDocument'
    ],
    input: ['stickerSetRef', 'stickerSetBySet']
  },
  stories: {
    peer: ['hasStoriesPinnedAvailable'],
    media: ['isViaMention'],
    story: [
      'kind', 'isItem', 'isDeleted', 'isSkipped', 'isEmpty', 'isPinned', 'isNoForwards', 'isOut', 'isPublic',
      'isCloseFriends', 'isContacts', 'isSelectedContacts', 'isEdited', 'hasMore'
    ]
  },
  'telegram.messageIds': {
    message: ['serverId', 'clearId', 'isTempId']
  },
  'telegram.partialPeers': {
    peer: ['isMin'],
    input: ['peerFromMessage', 'emptyPeer']
  },
  themes: {
    peer: ['colors', 'colorIndex', 'defaultColorIndex', 'isColorCollectible'],
    message: ['isActionForBoth', 'isActionSame'],
    wallpaper: [
      'kind', 'baseThemeKind', 'chatThemeKind', 'isPattern', 'isBlur', 'isDark', 'isDefaultTheme',
      'createSyntheticTheme', 'createColorWallPaper', 'withBlur'
    ]
  },
  translations: {
    peer: ['isTranslationsDisabled', 'hasAutotranslation']
  },
  'users.block': {
    peer: ['isBlocked']
  },
  'users.emojiStatus': {
    peer: ['emojiStatusKind'],
    input: ['emojiStatus', 'emojiStatusCollectible']
  },
  'users.presence': {
    peer: ['statusKind']
  },
  'users.usernames': {
    peer: ['isUsernameActive', 'isUsernameEditable', 'isUsernameDisabled', 'editableUsername', 'isCollectibleUsername']
  }
};
