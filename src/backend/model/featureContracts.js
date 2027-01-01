/**
 * Model functions a provider implements when it declares the feature. Each is either a fact, listed under what it
 * answers on a network without the feature (`false`, `undefined`, `emptyList`), or a `build` function, which
 * creates provider input and throws there.
 */
export const FEATURE_MODEL = {
  'history.import': {peer: {false: ['isMutualContact']}},
  'account.export': {
    message: {build: ['createRange']},
    peer: {undefined: ['exportContact']}
  },
  'account.notificationsExtra': {
    notification: {
      false: ['isSavedRingtones', 'isReactionNotificationsFromAll'],
      undefined: ['soundKind', 'details', 'reactionDetails', 'pushTarget', 'pushPayload'],
      build: ['createSound', 'createReactionNotifyFrom', 'createReactionsNotifySettings']
    },
    input: {build: ['notifyScope', 'notifySettings']}
  },
  'account.passkeys': {
    auth: {
      build: ['createPasskeyCredential'],
      undefined: ['passkeyDetails']
    },
    input: {build: ['passkeyCredential']}
  },
  'account.sessions': {
    auth: {
      false: ['isCurrentAuthorization'], build: ['withAuthorizationCallRequestsDisabled'],
      undefined: ['sessionDetails']
    }
  },
  ads: {
    peer: {false: ['isSponsoredPeer']},
    message: {
      false: ['isSponsored', 'isSponsoredRecommended', 'showSponsoredPeerPhoto', 'hasSponsoredMessages'],
      undefined: ['sponsoredDetails', 'sponsoredInterval']
    }
  },
  ai: {
    message: {
      false: ['isComposeTone', 'isComposeToneCreator'],
      undefined: ['summaryLanguage', 'composeToneDetails']
    },
    entity: {undefined: ['replacedText']}
  },
  'auth.phone': {
    auth: {
      false: ['isCountryHidden', 'needsCountriesRefresh'],
      undefined: [
        'resultKind', 'loginTokenKind', 'sentCodeKind', 'sentCodeDeliveryKind', 'sentCodeTypeName', 'resultTypeName',
        'sentCodeDetails', 'countryDialCode', 'countryLabel', 'countryDefaultName'
      ],
      emptyList: ['countryCodes'],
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
      undefined: [
        'addBotToChatAction', 'botAdminRightsForChat', 'attachMenuPeerKind', 'guardBotPeerId', 'botActiveUsers',
        'inlinePlaceholder', 'botProfile', 'botAppColors', 'attachMenuBot', 'botAddToChatScope'
      ],
      build: ['mergeBotAdminRights', 'parseBotAdminRights'],
      emptyList: ['botInfos']
    },
    message: {
      false: [
        'isCurrentlyTyping', 'isUrlAuthRequestWriteAccess', 'isActionAttachMenu', 'isActionFromRequest',
        'isViaGuestChat'
      ],
      undefined: ['loginMatch', 'urlAuthResultKind', 'replyMarkup', 'guestChatViaPeerId']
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
        'resolveEphemeralCommand', 'buttonDetails', 'requestPeerRules', 'webViewQueryId', 'preparedMessageDetails',
        'webViewButtonPatch', 'webViewDownload',
        'inlineResultDetails', 'inlineResultsDetails', 'inlineSwitchDetails'
      ],
      build: ['inlineQueryId']
    }
  },
  business: {
    peer: {
      false: [
        'isBusinessAwayOfflineOnly', 'isBusinessBotCanReply', 'isBusinessBotPaused', 'isBusinessRecipientsContacts',
        'isBusinessRecipientsNonContacts', 'isBusinessRecipientsExistingChats', 'isBusinessRecipientsNewChats',
        'isBusinessRecipientsExcludeSelected', 'isBoolFalse', 'hasBusinessBotRight'
      ],
      undefined: ['timezoneOffsetMinutes', 'businessScheduleKind', 'businessProfile', 'connectedBot', 'businessScheduleDetails', 'businessRecipientsDetails'],
      build: ['createBusinessBotRights']
    },
    input: {build: ['businessBotRecipients']},
    message: {undefined: ['viaBusinessBotPeerId']}
  },
  calls: {
    peer: {
      false: ['hasPhoneCallsAvailable', 'hasPhoneCallsPrivate', 'hasVideoCallsAvailable', 'isCallRequestsDisabled']
    },
    message: {false: ['isActionMissed', 'isActionVideo', 'isActiveConference'], build: ['buildCallMedia']},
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
        'isParticipantMutedByYou', 'canParticipantSelfUnmute', 'isParticipantSelf', 'isInputGroupCall', 'isJoinMuted',
        'isParticipantLeft', 'isCallActive', 'isHandRaised'
      ],
      undefined: [
        'groupCallKind', 'inputGroupCallAccessHash', 'participantsCount', 'recordingStartedAt', 'scheduledAt',
        'messageSenderPeerId', 'defaultSender', 'groupCallStarsDetails', 'participantVideo', 'linkTarget'
      ],
      build: ['cloneGroupCall', 'joinUrl']
    },
    input: {build: ['groupCallRef']}
  },
  'calls.livestream': {
    call: {build: ['livestreamShareUrl']}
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
      undefined: [
        'botExistingAdminRights', 'adminsCount', 'removedCount', 'slowModeSeconds', 'defaultBannedRights',
        'channelLocationDetails'
      ],
      emptyList: ['adminRightsKeys'],
      build: ['combineBannedRights', 'limitBotAdminRights', 'buildAdminRights', 'createChannelLocation']
    },
    participant: {
      false: [
        'isCreator', 'isAdmin', 'isBanned', 'isLeft', 'canEdit', 'isParticipantsForbidden', 'isViewMessagesBanned',
        'isAdminLogEvent', 'canEditAdmin', 'isChannelParticipant', 'isBannedRecord', 'hasRightFlag'
      ],
      undefined: [
        'rank', 'adminLogActionKind', 'promotedByUserId', 'rightsFlags', 'adminLogActionType', 'adminRights',
        'bannedRights', 'bannedUntil', 'removedByPeerId', 'adminLogChange'
      ],
      build: [
        'createMissing', 'removeChatBannedRights', 'combineBannedRights',
        'createBanned'
      ]
    },
    input: {build: ['chatBannedRights', 'chatAdminRights']}
  },
  'chats.boosts': {
    peer: {
      false: ['isBoostMine', 'isBoostUnclaimed'],
      undefined: ['appliedBoosts', 'boostsToUnrestrict', 'prepaidGiveaways', 'boostDetails', 'boostsStatusDetails']
    },
    message: {undefined: ['senderBoosts']}
  },
  'chats.channels': {
    peer: {
      false: ['isMegagroup', 'isBroadcastGroup', 'isDeactivated'],
      undefined: ['linkedDiscussionPeerId', 'migratedToPeerId', 'defaultSendAsPeerId', 'onlineCount']
    },
    message: {
      false: ['isPost'],
      undefined: ['postAuthor']
    }
  },
  'chats.invites': {
    peer: {
      false: ['isJoinToSend', 'isJoinRequest'],
      undefined: ['joinRequests', 'primaryInviteLink', 'primaryInvite']
    },
    chatInvite: {
      false: [
        'isChannel', 'isBroadcast', 'isPublic', 'isMegagroup', 'isRequestNeeded', 'isVerified', 'isScam', 'isFake',
        'isRevoked', 'canRefulfillSubscription', 'isExported'
      ],
      undefined: ['kind', 'joinBotResultKind', 'participantsCount', 'linkDetails', 'subscriptionFormId', 'importerPeerId', 'joinWebViewDecisionDetails'],
      build: ['toTitlePeer']
    }
  },
  communities: {
    peer: {
      false: [
        'isCommunity', 'isHidden', 'isCommunityRequestVisible', 'isCommunityAdminCandidate', 'isCollapsedInDialogs',
        'canRemoveCommunityPeer'
      ],
      undefined: [
        'linkedCommunityId', 'communityLinkedPeerKind', 'communityAddMode', 'pendingLinkRequestsCount',
        'requestedByPeerId'
      ],
      emptyList: ['communityLinkedPeers']
    }
  },
  contacts: {
    peer: {
      false: ['isContact'],
      undefined: ['commonChatsCount', 'unknownSenderInfo', 'contactSearchResults']
    },
    media: {undefined: ['contact']}
  },
  'dialogs.folders': {
    dialog: {
      false: [
        'isFolderTitleNoAnimate', 'hasFolderMyInvites', 'isChatlistUpdates', 'isChatlistInviteAlready',
        'hasFolderFlag', 'isPinnedInFolder'
      ],
      emptyList: ['chatlistMissingPeers'],
      undefined: ['folderKind', 'folderFlags', 'folderPeers', 'chatlistInviteDetails'],
      build: [
        'createChatlistInviteAlready', 'createEmptyFolder', 'toggleFolderFlag', 'applyFolderCategoryFlags',
        'toChatlistFilter', 'withFolderPeers'
      ]
    },
    input: {build: ['dialogFilter']}
  },
  'dialogs.pin': {
    dialog: {false: ['isPinned']}
  },
  'dialogs.saved': {
    dialog: {false: ['isSavedDialog']},
    message: {undefined: ['savedPeerId']}
  },
  'dialogs.unreadMark': {
    dialog: {false: ['isUnreadMark']}
  },
  'files.altMedia': {
    media: {
      build: ['createPlaceholderPhoto'],
      emptyList: ['alternativeDocuments']
    }
  },
  'files.audioMetadata': {
    media: {undefined: ['musicAttribute', 'audioAttribute']}
  },
  'files.autoDownload': {
    privacy: {undefined: ['autoDownloadLimits']}
  },
  'files.lookup': {
    media: {
      false: ['hasFileReference', 'isWebDocument', 'isWebFileLocation']
    }
  },
  'files.thumbnails': {
    media: {
      emptyList: ['videoThumbs'],
      undefined: ['strippedThumb']
    }
  },
  forums: {
    peer: {false: ['isForumTabs', 'isBotForumView', 'canManageBotforumTopics']},
    message: {false: ['isForumTopicReply']},
    dialog: {
      false: ['isForumTopic', 'isForumTopicDeleted', 'isHidden', 'isClosed', 'isViewForumAsMessages', 'canManageTopic'],
      undefined: ['topicIcon']
    }
  },
  gifs: {

  },
  'i18n.remoteLangPack': {
    auth: {false: ['isLanguageBeta', 'isLanguageOfficial', 'isLanguageRtl']}
  },
  'messages.albums': {
    message: {false: ['isSingle'], undefined: ['mainGrouped', 'groupedText', 'groupedId']}
  },
  'messages.autoDelete': {
    peer: {undefined: ['autoDeletePeriod']},
    message: {undefined: ['autoDeletePeriod']},
    dialog: {undefined: ['autoDeletePeriod']},
    media: {undefined: ['selfDestructSeconds']}
  },
  'messages.checklist': {
    media: {
      false: ['isTodoOthersCanAppend', 'isTodoOthersCanComplete'],
      undefined: ['todoCompletedByPeerId']
    },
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
    peer: {
      false: ['hasNoForwards', 'isNoForwardsPeerEnabled'],
      undefined: ['privateForwardName']
    },
    message: {
      false: ['canForward', 'isNoForwards', 'isSavedOutForward', 'isForwardOfForward', 'isForwarded', 'isForwardFromSenderChannel'],
      undefined: ['fwdFromName', 'forwardInfo']
    }
  },
  'messages.links': {
    message: {false: ['isInvertMedia'], build: ['buildWebPagePreview']},
    media: {
      false: ['isWebPage', 'hasLargeMedia', 'isForceLargeMedia', 'isForceSmallMedia', 'isInputWebPage', 'isSafe'],
      undefined: ['webPageKind', 'webPageAttributeKind', 'webPageDetails']
    },
    input: {build: ['webPagePreview']}
  },
  'messages.location': {
    media: {
      false: ['hasGeoPoint'],
      undefined: ['locationAccuracy']
    },
    input: {build: ['geoPoint', 'webFileLocation']}
  },
  'messages.mediaInput': {
    media: {undefined: ['videoCover']}
  },
  'messages.mentions': {
    dialog: {undefined: ['unreadMentionsCount']}
  },
  'messages.paidMedia': {
    peer: {false: ['isPaidMediaAllowed']},
    media: {undefined: ['extendedMediaKind', 'extendedMedia', 'extendedDuration', 'paidStars'], build: ['extendedPreviewPhoto']}
  },
  'messages.pin': {
    peer: {
      false: ['canPinMessage'],
      undefined: ['pinnedMessageId']
    },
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
      undefined: [
        'blockKind', 'blockTypeName', 'textKind', 'listItemKind', 'dateFormatFlags', 'mediaIds', 'publishedAt'
      ],
      build: [
        'createText', 'createBlock', 'createListItem', 'createTableRow', 'createTableCell', 'createPage',
        'createAudioMessage'
      ]
    },
    message: {undefined: ['richDocument']}
  },
  'messages.schedule': {
    message: {
      false: ['isScheduled'],
      undefined: ['scheduleRepeatPeriod']
    }
  },
  'messages.search': {
    input: {build: ['searchCounter']}
  },
  'messages.threads': {
    message: {false: ['hasComments'], undefined: ['threadId', 'repliesInfo'], build: ['createReplyMediaStub']}
  },
  monoforums: {
    peer: {
      false: ['isMonoforum', 'isMonoforumDisabled', 'canManageDirectMessages'],
      undefined: ['linkedMonoforumPeerId']
    },
    message: {
      false: ['isSuggestedPostAccepted', 'isSuggestedPostRejected', 'isActionRejected', 'isActionBalanceTooLow'],
      undefined: ['suggestedPost']
    },
    media: {build: ['makeMessageMediaInputForSuggestedPost']},
    dialog: {false: ['isMonoforumDialog']}
  },
  payments: {
    peer: {
      false: ['displayGiftsButton', 'areAllGiftsDisallowed'], undefined: [
        'paidMessagesStars', 'subscriptionUntil', 'chargedMessageStars', 'giftsCount', 'disallowedGifts',
        'starsRating'
      ]
    },
    message: {
      false: [
        'isSearchQueryPaid', 'isActionAccepted', 'isActionDeclined', 'isActionExpired', 'isActionFromOffer',
        'isActionStars', 'isActionUpgrade', 'isActionUpgraded', 'isActionUpgradeSeparate', 'isActionPrepaidUpgrade',
        'isActionViaGiveaway', 'isActionUnclaimed', 'isActionRecurringInit', 'isActionRecurringUsed'
      ],
      undefined: ['paidStars', 'searchPostsFloodDetails', 'paidSearchLimit']
    },
    media: {
      false: ['isGiveawayOnlyNewSubscribers', 'isGiveawayParticipating', 'isGiveawayRefunded', 'isGiveawayWinner'],
      undefined: ['receiptMessageId', 'gameOutcome', 'invoiceAmount', 'giveawayDetails']
    },
    dialog: {false: ['hasNoPaidMessagesException']},
    privacy: {
      false: ['isDisplayGiftsButton', 'isGiftDisallowed'],
      undefined: ['nonContactPaidStars']
    },
    gift: {
      false: [
        'isUnique', 'isRegular', 'isAuction', 'isBirthday', 'isCrafted', 'isRequirePremium', 'isResaleTonOnly',
        'isLastSaleOnFragment', 'isSavedUnsaved', 'isSavedNameHidden', 'isSavedPinnedToTop', 'canUpgrade',
        'isPrepaidGiveaway', 'isPrepaidStarsGiveaway', 'isCheckedGiftCode', 'isGiveawayInfoResults',
        'isPremiumGiftCodeOption', 'isSingleUserOption', 'isOptionExtended', 'isSaved', 'equalsInput'
      ],
      undefined: [
        'kind', 'collectibleName', 'sendPolicy', 'messageTextDetails', 'details', 'savedDetails', 'collectionId',
        'backdropColors', 'giveawayStatus', 'checkedCodeDetails', 'valueDetails', 'auctionStateDetails',
        'upgradePreviewDetails'
      ],
      build: ['applyUpdate', 'withSavedPinned']
    },
    payment: {
      false: [
        'canSaveCredentials', 'isInvoiceTest', 'isInvoiceRecurring', 'isNameRequested', 'isPhoneRequested',
        'isEmailRequested', 'isShippingAddressRequested', 'isTransactionGift',
        'isTransactionRefund', 'isTransactionReaction', 'isWithdrawalEnabled', 'isDataJson'
      ],
      undefined: [
        'amountKind', 'formKind', 'receiptKind', 'resultKind', 'transactionPeerKind',
        'transactionSubscriptionPeriod', 'formDetails', 'invoiceDetails', 'requestedInfoDetails',
        'validatedInfoDetails', 'temporaryPasswordDetails', 'revenueStatusDetails', 'starRefBots',
        'starsSubscriptionsPage', 'starsTransactionsPage', 'boostsStatusDetails', 'myBoostsList', 'starsGiveawayOptionDetails',
        'premiumPromoDetails'
      ],
      build: ['formatStarsAmount', 'createDataJson', 'buildGiftStarsTransaction']
    },
    input: {
      build: [
        'invoice', 'storePayment', 'paymentCredentials', 'paymentRequestedInfo', 'currencyAmount', 'collectible'
      ]
    },
    participant: {undefined: ['subscriptionUntil']}
  },
  'peers.badges': {
    peer: {
      false: ['isVerified', 'isScam', 'isFake', 'isSupport'],
      undefined: ['verificationIconId', 'verificationDescription']
    }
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
        'voteRestrictionPeerId', 'activeVoteRestriction', 'parseVoteRestrictionError', 'voteRestrictionExpiryMs',
        'answerAuthor', 'closesAt', 'totalVoters', 'solution', 'attachedMedia'
      ],
      build: ['buildPollMedia'],
      emptyList: ['allowedCountries', 'recentVoterPeerIds']
    },
    dialog: {undefined: ['unreadPollVotesCount']}
  },
  'privacy.contentFilter': {
    peer: {
      false: ['isRestricted'],
      emptyList: ['restrictionReasons']
    },
    message: {
      false: ['isRestricted', 'isSensitive'],
      emptyList: ['restrictionReasons']
    },
    privacy: {false: ['isSensitiveEnabled', 'canChangeSensitive']}
  },
  'privacy.rules': {
    peer: {false: ['isVoiceMessagesForbidden']},
    privacy: {
      false: [
        'isArchiveAndMuteNonContacts', 'isKeepArchivedUnmuted', 'isKeepArchivedFolders', 'isHideReadMarks',
        'isNewNonContactsRequirePremium'
      ],
      undefined: ['ruleKind', 'contactRequirementKind', 'rulesDetails', 'privacyKeyKind'],
      build: ['toGlobalPrivacyDraft', 'applyGlobalSettings']
    },
    input: {build: ['privacyKey', 'privacyRule', 'globalPrivacySettings']}
  },
  'privacy.twoFactor': {
    auth: {
      false: ['hasPassword', 'hasRecovery', 'samePasswordAlgo'],
      undefined: ['resetPasswordResultKind', 'passwordDetails', 'resetPasswordDetails'],
      build: ['withPendingPasswordReset']
    },
    input: {build: ['emailVerificationCode', 'emailVerifyPurpose']}
  },
  'profile.edit': {
    peer: {undefined: ['profileTabKind', 'personalChannel', 'mainProfileTab']},
    input: {build: ['birthday', 'profileTab']}
  },
  'profile.photos': {
    peer: {
      false: ['isPhotoSet', 'isPhotoPersonal', 'hasPhotoVideo'],
      undefined: ['profilePhotos']
    },
    media: {
      undefined: ['chooseProfileVideoSize', 'videoStartSeconds'],
      emptyList: ['videoSizes']
    }
  },
  'profile.savedMusic': {
    message: {false: ['isFakeForSavedMusic']},
    input: {build: ['document']},
    peer: {undefined: ['savedMusic']}
  },
  reactions: {
    peer: {
      false: ['isPaidReactionsAvailable'],
      undefined: ['chatReactions', 'reactionsLimit']
    },
    message: {false: ['isEditHide', 'areReactionsPossible'], undefined: ['unreadReactions']},
    reaction: {
      false: [
        'isSet', 'isEmoji', 'isCustomEmoji', 'isPaid', 'isAvailableReaction', 'isInactive', 'isAllowCustom',
        'canSeeList', 'areReactionsAsTags', 'isMy', 'isUnread', 'isAnonymous', 'equals', 'isEffectPremiumRequired',
        'isChosen'
      ],
      undefined: ['kind', 'chatReactionsKind', 'paidPrivacyKind', 'peerId', 'assets'],
      build: ['createChatReactions'],
      emptyList: ['recentReactions', 'topReactors']
    },
    input: {build: ['reaction', 'reactionCount']},
    dialog: {undefined: ['unreadReactionsCount']}
  },
  'session.premium': {
    peer: {false: ['isPremium', 'isPremiumRequired', 'isSendAsPremiumRequired']},
    media: {false: ['isNoPremium']},
    privacy: {false: ['isPremiumRequiredForPm', 'isPremiumWouldAllowInvite']}
  },
  statistics: {
    peer: {
      false: ['canViewStats', 'isStatsValueAverage'],
      undefined: [
        'statsKind', 'statsPeriod', 'statsGraphDetails', 'statsInteractionDetails', 'statsTopMemberDetails',
        'statsOverviewDetails', 'statsValueDetails'
      ],
      build: ['createAbsStats']
    }
  },
  stickers: {
    peer: {undefined: ['emojiGroupKind', 'groupStickerSet']},
    message: {
      emptyList: ['uniqueCustomEmojis'], build: ['buildDocumentMedia'],
      undefined: ['effectDetails']
    },
    media: {
      false: [
        'hasAttachedPacks', 'isStickerSetEmojis', 'isStickerTextColor', 'isStickerThumbConverted', 'isStickerSetIdRef',
        'isAllStickersResult', 'isCustomEmojiTextColor'
      ],
      undefined: [
        'stickerEffectThumb', 'stickerSetRefKey', 'customEmojiStickerSet', 'customEmojiId', 'stickerSetDetails',
        'stickerSetThumbDownloadOptions'
      ],
      emptyList: ['customEmojiIds'],
      build: ['createPlaceholderDocument', 'withStickerSetInstalled']
    },
    input: {build: ['stickerSetRef', 'stickerSetBySet']}
  },
  stories: {
    peer: {false: ['hasStoriesPinnedAvailable']},
    media: {false: ['isViaMention']},
    story: {
      false: [
        'hasReaction', 'isItem', 'isDeleted', 'isSkipped', 'isPinned', 'isNoForwards', 'isOut', 'isPublic', 'isCloseFriends',
        'isContacts', 'isSelectedContacts', 'isEdited', 'hasMore', 'hasRights'
      ],
      undefined: ['kind', 'liveStream', 'place', 'stealthMode', 'albumId', 'maxReadId', 'linkTarget'],
      build: ['linkParams'],
      lockedStory: ['canModify']
    }
  },
  'telegram.dataCenters': {
    peer: {undefined: ['dataCenterId']}
  },
  'telegram.partialPeers': {
    peer: {false: ['isMin']},
    input: {build: ['peerFromMessage', 'emptyPeer']}
  },
  'telegram.specialPeers': {
    peer: {false: ['isReservedLinkName'], undefined: ['specialKind']}
  },
  themes: {
    peer: {false: ['isColorCollectible'], undefined: ['colors', 'profileColor', 'colorDetails', 'chatThemeEmoji']},
    message: {false: ['isActionForBoth', 'isActionSame']},
    wallpaper: {false: ['isCreator'], undefined: ['chatThemeKind', 'giftTheme']}
  },
  translations: {
    peer: {false: ['isTranslationsDisabled', 'hasAutotranslation']}
  },
  'users.block': {
    peer: {false: ['isBlocked']}
  },
  'users.emojiStatus': {
    peer: {undefined: ['emojiStatusKind', 'emojiStatus']},
    input: {build: ['emojiStatus', 'emojiStatusCollectible']}
  },
  'users.presence': {
    peer: {undefined: ['statusKind', 'statusSortKey', 'lastSeenAt']}
  },
  'users.usernames': {
    peer: {
      false: ['isUsernameActive', 'isUsernameEditable', 'isUsernameDisabled', 'isCollectibleUsername'],
      undefined: ['editableUsername']
    }
  }
};
