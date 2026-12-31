/**
 * Model functions a provider implements when it declares the feature. Each is either a fact, listed under what it
 * answers on a network without the feature (`false`, `undefined`, `emptyList`), or a `build` function, which
 * creates provider input and throws there.
 */
export const FEATURE_MODEL = {
  'account.export': {
    message: {build: ['createRange']}
  },
  'account.notificationsExtra': {
    notification: {
      false: ['isSavedRingtones', 'isReactionNotificationsFromAll'],
      undefined: ['soundKind'],
      build: ['createSound', 'createReactionNotifyFrom', 'createReactionsNotifySettings']
    },
    input: {build: ['notifyScope', 'notifySettings']}
  },
  'account.passkeys': {
    auth: {build: ['createPasskeyCredential']},
    input: {build: ['passkeyCredential']}
  },
  'account.sessions': {
    auth: {false: ['isCurrentAuthorization'], build: ['withAuthorizationCallRequestsDisabled']}
  },
  ads: {
    peer: {false: ['isSponsoredPeer']},
    message: {false: ['isSponsored', 'isSponsoredRecommended', 'showSponsoredPeerPhoto', 'hasSponsoredMessages']}
  },
  ai: {
    message: {false: ['isComposeTone', 'isComposeToneCreator']}
  },
  'auth.phone': {
    auth: {
      false: ['isCountryHidden'],
      undefined: [
        'resultKind', 'loginTokenKind', 'sentCodeKind', 'sentCodeDeliveryKind', 'sentCodeTypeName',
        'resultTypeName'
      ],
      build: ['createSentCode', 'attachAuthCodePhone', 'mapAuthCodeError']
    }
  },
  bots: {
    peer: {
      false: [
        'isBot', 'isBotCanEdit', 'isBotCanManageEmojiStatus', 'isBotGuard', 'isBotGuestChat', 'isBotNoChats',
        'hasBotAdminRights', 'canOpenBotAdminEditor', 'isBotAttachMenu', 'isBotHasMainApp',
        'isAttachMenuBotInactive', 'showInAttachMenu', 'showInSideMenu', 'hasAttachMenuSettings',
        'needsSideMenuDisclaimer', 'supportsAttachMenuPeerType'
      ],
      undefined: ['addBotToChatAction', 'botAdminRightsForChat', 'attachMenuPeerKind'],
      build: ['mergeBotAdminRights']
    },
    message: {
      false: ['isCurrentlyTyping', 'isUrlAuthRequestWriteAccess', 'isActionAttachMenu', 'isActionFromRequest'],
      undefined: ['urlAuthResultKind']
    },
    media: {false: ['isGame'], undefined: ['attachMenuBotIcon']},
    keyboard: {
      false: [
        'isHidden', 'isUsed', 'isButtonSamePeer', 'isButtonDanger', 'isButtonPrimary', 'isButtonSuccess',
        'isCallbackAlert', 'isInlineGallery', 'isInlineSwitchPm', 'isBotMenuButton', 'isRequestPeerBotParticipant',
        'isRequestPeerCreatorOnly', 'isWebViewResultUrl', 'isWebViewFullscreen', 'isWebViewSameOrigin',
        'matchesInlinePeerTypes'
      ],
      undefined: [
        'markupKind', 'buttonKind', 'requestPeerKind', 'inlineQueryPeerKind', 'inlineResultKind',
        'resolveEphemeralCommand'
      ],
      build: ['inlineQueryId']
    }
  },
  business: {
    peer: {
      false: [
        'isBusinessAwayOfflineOnly', 'isBusinessBotCanReply', 'isBusinessBotPaused', 'isBusinessRecipientsContacts',
        'isBusinessRecipientsNonContacts', 'isBusinessRecipientsExistingChats', 'isBusinessRecipientsNewChats',
        'isBusinessRecipientsExcludeSelected', 'isBoolFalse'
      ],
      undefined: ['businessScheduleKind'],
      build: ['createBusinessBotRights']
    },
    input: {build: ['businessBotRecipients']}
  },
  calls: {
    peer: {
      false: ['hasPhoneCallsAvailable', 'hasPhoneCallsPrivate', 'hasVideoCallsAvailable', 'isCallRequestsDisabled']
    },
    message: {false: ['isActionMissed', 'isActionVideo'], build: ['buildCallMedia']},
    call: {
      false: [
        'isPhoneCall', 'isRequested', 'isAccepted', 'isDiscarded', 'isP2pAllowed', 'needsDebug',
        'isWebrtcConnection', 'isConnectionStun', 'isConnectionTurn'
      ],
      undefined: ['kind', 'discardReason']
    }
  },
  'calls.group': {
    peer: {false: ['hasCallActive', 'hasCallNotEmpty']},
    call: {
      false: [
        'isGroupCall', 'isGroupCallDiscarded', 'isGroupCallMessage', 'isRtmpStream', 'isRecordVideoActive',
        'areMessagesEnabled', 'canChangeMessagesEnabled', 'isScheduleStartSubscribed', 'isParticipantMuted',
        'isParticipantMutedByYou', 'canParticipantSelfUnmute', 'isParticipantSelf', 'isInputGroupCall',
        'isJoinMuted', 'isParticipantLeft', 'isCallActive'
      ],
      undefined: ['groupCallKind', 'inputGroupCallAccessHash'],
      build: ['cloneGroupCall']
    },
    input: {build: ['groupCallRef']}
  },
  'calls.history': {
    message: {false: ['isMessagesNotModified', 'isMessagesComplete']}
  },
  'chats.admin': {
    peer: {
      false: [
        'isCreator', 'hasAdminRight', 'hasBannedRight', 'hasDefaultBannedRight', 'hasRightsFlag', 'canSetLocation',
        'canSetStickers', 'hasHiddenPrehistory', 'hasSignatures', 'hasSignatureProfiles', 'isSlowmodeEnabled',
        'areParticipantsHidden', 'canDeleteChannel', 'isAntispam', 'isChannelLocation'
      ],
      undefined: ['botExistingAdminRights'],
      emptyList: ['adminRightsKeys'],
      build: ['combineBannedRights', 'limitBotAdminRights', 'buildAdminRights', 'createChannelLocation']
    },
    participant: {
      false: [
        'isCreator', 'isAdmin', 'isBanned', 'isLeft', 'canEdit', 'isParticipantsForbidden', 'isViewMessagesBanned',
        'isAdminLogEvent', 'canEditAdmin', 'isChannelParticipant', 'isBannedRecord', 'hasRightFlag'
      ],
      undefined: ['rank', 'adminLogActionKind', 'promotedByUserId', 'rightsFlags', 'adminLogActionType'],
      build: [
        'createMissing', 'createAdmin', 'createMember', 'removeChatBannedRights', 'combineBannedRights',
        'createBanned'
      ]
    },
    input: {build: ['chatBannedRights', 'chatAdminRights']}
  },
  'chats.boosts': {
    peer: {false: ['isBoostMine', 'isBoostUnclaimed']}
  },
  'chats.channels': {
    peer: {false: ['isMegagroup', 'isBroadcastChannel', 'isBroadcastGroup', 'isDeactivated']},
    message: {false: ['isPost']}
  },
  'chats.invites': {
    peer: {false: ['isJoinToSend', 'isJoinRequest']},
    chatInvite: {
      false: [
        'isChannel', 'isBroadcast', 'isPublic', 'isMegagroup', 'isRequestNeeded', 'isVerified', 'isScam', 'isFake',
        'isRevoked', 'canRefulfillSubscription', 'isExported'
      ],
      undefined: ['kind', 'joinBotResultKind'],
      build: ['toTitlePeer']
    }
  },
  communities: {
    peer: {
      false: [
        'isCommunity', 'isHidden', 'isCommunityRequestVisible', 'isCommunityAdminCandidate', 'isCollapsedInDialogs'
      ],
      undefined: ['linkedCommunityId', 'communityLinkedPeerKind', 'communityAddMode']
    }
  },
  contacts: {
    peer: {false: ['isContact']}
  },
  'dialogs.folders': {
    dialog: {
      false: [
        'isFolderTitleNoAnimate', 'hasFolderMyInvites', 'isChatlistUpdates', 'isChatlistInviteAlready',
        'hasFolderFlag'
      ],
      undefined: ['folderKind', 'folderFlags'],
      build: [
        'createChatlistInviteAlready', 'createEmptyFolder', 'toggleFolderFlag', 'applyFolderCategoryFlags',
        'toChatlistFilter'
      ]
    },
    input: {build: ['dialogFilter']}
  },
  'dialogs.pin': {
    dialog: {false: ['isPinned']}
  },
  'dialogs.saved': {
    dialog: {false: ['isSavedDialog']}
  },
  'dialogs.unreadMark': {
    dialog: {false: ['isUnreadMark']}
  },
  'files.altMedia': {
    media: {build: ['createPlaceholderPhoto']}
  },
  'files.audioMetadata': {
    media: {undefined: ['musicAttribute', 'audioAttribute']}
  },
  'files.autoDownload': {

  },
  'files.lookup': {
    media: {false: ['hasFileReference', 'isWebDocument', 'isWebFileLocation']}
  },
  forums: {
    peer: {false: ['isForum', 'isForumTabs', 'isBotForumView']},
    message: {false: ['isForumTopicReply']},
    dialog: {false: ['isForumTopic', 'isForumTopicDeleted', 'isHidden', 'isClosed', 'isViewForumAsMessages']}
  },
  gifs: {

  },
  'i18n.remoteLangPack': {
    auth: {false: ['isLanguageBeta', 'isLanguageOfficial', 'isLanguageRtl']}
  },
  'messages.albums': {
    message: {false: ['isSingle'], undefined: ['mainGrouped', 'groupedText']}
  },
  'messages.checklist': {
    media: {false: ['isTodoOthersCanAppend', 'isTodoOthersCanComplete']},
    input: {build: ['todoItem']}
  },
  'messages.dateEntities': {
    entity: {
      false: [
        'isRelativeDate', 'isShortDate', 'isLongDate', 'isShortTime', 'isLongTime', 'isDayOfWeek', 'hasDateFormat',
        'sameDateFormat'
      ],
      undefined: ['dateFormatFlags']
    }
  },
  'messages.drafts': {
    dialog: {false: ['isDraft', 'isDraftNoWebpage']}
  },
  'messages.ephemeral': {
    message: {false: ['isEphemeral', 'isEphemeralId', 'isEphemeralReplyTarget']}
  },
  'messages.forward': {
    peer: {false: ['hasNoForwards', 'isNoForwardsPeerEnabled']},
    message: {false: ['isNoForwards', 'isSavedOutForward', 'isForwardOfForward'], undefined: ['fwdFromName']}
  },
  'messages.links': {
    message: {false: ['isInvertMedia'], build: ['buildWebPagePreview']},
    media: {
      false: ['isWebPage', 'hasLargeMedia', 'isForceLargeMedia', 'isForceSmallMedia', 'isInputWebPage', 'isSafe'],
      undefined: ['webPageKind', 'webPageAttributeKind']
    },
    input: {build: ['webPagePreview']}
  },
  'messages.location': {
    media: {false: ['hasGeoPoint']},
    input: {build: ['geoPoint', 'webFileLocation']}
  },
  'messages.mediaInput': {

  },
  'messages.paidMedia': {
    peer: {false: ['isPaidMediaAllowed']},
    media: {undefined: ['extendedMediaKind'], build: ['extendedPreviewPhoto']}
  },
  'messages.pin': {
    peer: {false: ['canPinMessage']},
    message: {false: ['isPinned']}
  },
  'messages.quotes': {
    message: {false: ['isQuoteReply']},
    entity: {false: ['isCollapsed']}
  },
  'messages.readReceipts': {
    message: {false: ['isMediaUnread']}
  },
  'messages.report': {
    peer: {false: ['canReportBot']},
    message: {false: ['canReport', 'isReportOptionOptional'], undefined: ['reportResultKind']}
  },
  'messages.richDocuments': {
    richDocument: {
      false: [
        'isRtl', 'isPart', 'isFullWidth', 'isAllowScrolling', 'isBordered', 'isStriped', 'isOpen', 'isReversed',
        'isCellHeader', 'isCellAlignCenter', 'isCellAlignRight', 'isCellValignMiddle', 'isCellValignBottom',
        'isListItemCheckbox', 'isListItemChecked'
      ],
      undefined: ['blockKind', 'blockTypeName', 'textKind', 'listItemKind', 'dateFormatFlags'],
      build: [
        'createText', 'createBlock', 'createListItem', 'createTableRow', 'createTableCell', 'createPage',
        'createAudioMessage'
      ]
    }
  },
  'messages.schedule': {
    message: {false: ['isScheduled']}
  },
  'messages.search': {
    input: {build: ['searchCounter', 'searchFilterFromName']}
  },
  'messages.threads': {
    message: {false: ['hasComments'], undefined: ['threadId'], build: ['createReplyMediaStub']}
  },
  monoforums: {
    peer: {false: ['isMonoforum', 'isMonoforumDisabled', 'canManageDirectMessages']},
    message: {
      false: ['isSuggestedPostAccepted', 'isSuggestedPostRejected', 'isActionRejected', 'isActionBalanceTooLow']
    },
    media: {build: ['makeMessageMediaInputForSuggestedPost']},
    dialog: {false: ['isMonoforumDialog']}
  },
  payments: {
    peer: {false: ['displayGiftsButton', 'areAllGiftsDisallowed'], undefined: ['paidMessagesStars']},
    message: {
      false: [
        'isSearchQueryPaid', 'isActionAccepted', 'isActionDeclined', 'isActionExpired', 'isActionFromOffer',
        'isActionStars', 'isActionUpgrade', 'isActionUpgraded', 'isActionUpgradeSeparate', 'isActionPrepaidUpgrade',
        'isActionViaGiveaway', 'isActionUnclaimed', 'isActionRecurringInit', 'isActionRecurringUsed'
      ]
    },
    media: {
      false: ['isGiveawayOnlyNewSubscribers', 'isGiveawayParticipating', 'isGiveawayRefunded', 'isGiveawayWinner']
    },
    dialog: {false: ['hasNoPaidMessagesException']},
    privacy: {false: ['isDisplayGiftsButton', 'isGiftDisallowed']},
    gift: {
      false: [
        'isUnique', 'isRegular', 'isAuction', 'isBirthday', 'isCrafted', 'isRequirePremium', 'isResaleTonOnly',
        'isLastSaleOnFragment', 'isSavedUnsaved', 'isSavedNameHidden', 'isSavedPinnedToTop', 'canUpgrade',
        'isPrepaidGiveaway', 'isPrepaidStarsGiveaway', 'isCheckedGiftCode', 'isGiveawayInfoResults',
        'isPremiumGiftCodeOption', 'isOptionExtended', 'isSaved', 'equalsInput'
      ],
      undefined: ['kind', 'collectibleName', 'sendPolicy', 'messageTextDetails'],
      build: ['applyUpdate', 'withSavedPinned']
    },
    payment: {
      false: [
        'canSaveCredentials', 'isInvoiceTest', 'isInvoiceRecurring', 'isNameRequested', 'isPhoneRequested',
        'isEmailRequested', 'isShippingAddressRequested', 'isSubscriptionCanceled', 'isTransactionGift',
        'isTransactionReaction', 'isDataJson'
      ],
      undefined: ['amountKind', 'formKind', 'receiptKind', 'resultKind', 'transactionPeerKind'],
      build: ['formatStarsAmount', 'createDataJson', 'buildGiftStarsTransaction']
    },
    input: {
      build: [
        'invoice', 'storePayment', 'paymentCredentials', 'paymentRequestedInfo', 'currencyAmount', 'collectible'
      ]
    }
  },
  'peers.badges': {
    peer: {false: ['isVerified', 'isScam', 'isFake', 'isSupport']}
  },
  polls: {
    message: {build: ['cloneWithClosedPoll']},
    poll: {
      false: [
        'isClosed', 'isPublicVoters', 'isMultipleChoice', 'isQuiz', 'isCreator', 'isOpenAnswers',
        'isRevotingDisabled', 'isShuffleAnswers', 'isHideResultsUntilClose', 'isSubscribersOnly', 'isPollAnswer',
        'canViewResultsStats', 'isRegularPollMessage', 'isExpiringVoteRestriction', 'isVoteRestrictionActive'
      ],
      undefined: [
        'voteRestrictionPeerId', 'activeVoteRestriction', 'parseVoteRestrictionError', 'voteRestrictionExpiryMs'
      ],
      build: ['buildPollMedia']
    }
  },
  'privacy.contentFilter': {
    peer: {false: ['isRestricted']},
    message: {false: ['isRestricted', 'isSensitive']},
    privacy: {false: ['isSensitiveEnabled', 'canChangeSensitive']}
  },
  'privacy.rules': {
    peer: {false: ['isVoiceMessagesForbidden']},
    privacy: {
      false: [
        'isArchiveAndMuteNonContacts', 'isKeepArchivedUnmuted', 'isKeepArchivedFolders', 'isHideReadMarks',
        'isNewNonContactsRequirePremium'
      ],
      undefined: ['ruleKind', 'contactRequirementKind', 'rulesDetails'],
      build: ['toGlobalPrivacyDraft', 'applyGlobalSettings', 'privacyKeyInputName']
    },
    input: {build: ['privacyKey', 'privacyRule', 'globalPrivacySettings']}
  },
  'privacy.twoFactor': {
    auth: {
      false: ['hasPassword', 'hasRecovery', 'samePasswordAlgo'],
      undefined: ['resetPasswordResultKind'],
      build: ['createSentEmailCode']
    },
    input: {build: ['emailVerificationCode', 'emailVerifyPurpose']}
  },
  'profile.edit': {
    peer: {undefined: ['profileTabKind']},
    input: {build: ['birthday', 'profileTab']}
  },
  'profile.photos': {
    peer: {false: ['isPhotoSet', 'isPhotoPersonal', 'hasPhotoVideo']},
    media: {undefined: ['chooseProfileVideoSize']}
  },
  'profile.savedMusic': {
    message: {false: ['isFakeForSavedMusic']},
    input: {build: ['document']}
  },
  reactions: {
    peer: {false: ['isPaidReactionsAvailable']},
    message: {false: ['isEditHide', 'areReactionsPossible'], undefined: ['unreadReactions']},
    reaction: {
      false: [
        'isSet', 'isEmoji', 'isCustomEmoji', 'isPaid', 'isAvailableReaction', 'isInactive', 'isAllowCustom',
        'canSeeList', 'areReactionsAsTags', 'isMy', 'isUnread', 'isAnonymous', 'equals', 'isEffectPremiumRequired'
      ],
      undefined: ['kind', 'chatReactionsKind', 'paidPrivacyKind'],
      build: ['createChatReactions']
    },
    input: {build: ['reaction', 'reactionCount']}
  },
  'session.config': {
    peer: {undefined: ['appConfigLimit']}
  },
  'session.premium': {
    peer: {false: ['isPremium', 'isPremiumRequired', 'isSendAsPremiumRequired']},
    media: {false: ['isNoPremium']},
    privacy: {false: ['isPremiumRequiredForPm', 'isPremiumWouldAllowInvite']}
  },
  statistics: {
    peer: {false: ['canViewStats', 'isStatsValueAverage'], undefined: ['statsKind'], build: ['createAbsStats']}
  },
  stickers: {
    peer: {undefined: ['emojiGroupKind', 'groupStickerSet']},
    message: {emptyList: ['uniqueCustomEmojis'], build: ['buildDocumentMedia']},
    media: {
      false: [
        'isStickerSetEmojis', 'isStickerTextColor', 'isStickerThumbConverted', 'isStickerSetIdRef',
        'isAllStickersResult', 'isCustomEmojiTextColor'
      ],
      undefined: ['stickerEffectThumb', 'stickerSetRefKey', 'customEmojiStickerSet'],
      build: ['createPlaceholderDocument']
    },
    input: {build: ['stickerSetRef', 'stickerSetBySet']}
  },
  stories: {
    peer: {false: ['hasStoriesPinnedAvailable']},
    media: {false: ['isViaMention']},
    story: {
      false: [
        'isItem', 'isDeleted', 'isSkipped', 'isPinned', 'isNoForwards', 'isOut', 'isPublic', 'isCloseFriends',
        'isContacts', 'isSelectedContacts', 'isEdited', 'hasMore'
      ],
      undefined: ['kind']
    }
  },
  'telegram.partialPeers': {
    peer: {false: ['isMin']},
    input: {build: ['peerFromMessage', 'emptyPeer']}
  },
  'telegram.specialPeers': {
    peer: {false: ['isReservedLinkName'], undefined: ['specialKind']}
  },
  themes: {
    peer: {false: ['isColorCollectible'], undefined: ['colors']},
    message: {false: ['isActionForBoth', 'isActionSame']},
    wallpaper: {false: ['isDark', 'isDefaultTheme'], undefined: ['chatThemeKind']}
  },
  translations: {
    peer: {false: ['isTranslationsDisabled', 'hasAutotranslation']}
  },
  'users.block': {
    peer: {false: ['isBlocked']}
  },
  'users.emojiStatus': {
    peer: {undefined: ['emojiStatusKind']},
    input: {build: ['emojiStatus', 'emojiStatusCollectible']}
  },
  'users.presence': {
    peer: {undefined: ['statusKind']}
  },
  'users.usernames': {
    peer: {
      false: ['isUsernameActive', 'isUsernameEditable', 'isUsernameDisabled', 'isCollectibleUsername'],
      undefined: ['editableUsername']
    }
  }
};
