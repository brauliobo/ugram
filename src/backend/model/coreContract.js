/** What every chat network needs for its chat list, conversations, profiles, members and attachments. */
export const CORE_MODEL = {
  error: ['kind', 'retryAfterSeconds'],
  peer: [
    'kind', 'refKind', 'fullKind', 'id', 'peerId', 'isEmpty', 'isUser', 'isChat', 'isChannel', 'isBroadcast', 'isBroadcastChannel', 'isForum',
    'isAnyGroup', 'isSelf', 'isDeleted', 'isForbidden', 'isUnavailable', 'isRegularUser', 'canSend', 'title', 'firstName', 'lastName',
    'activeUsernames', 'hasPhoto', 'photo', 'avatarColor', 'participantsCount', 'hasRights', 'canViewParticipants',
    'canClearHistory', 'isLikeGroup', 'isLeft', 'isKicked', 'hasSettingFlag', 'colorIndex', 'defaultColorIndex',
    'reportedParticipantsCount', 'notifySettings', 'photoId'
  ],
  message: [
    'kind', 'isEmpty', 'isService', 'isRegular', 'serviceAction', 'actionKind', 'attachment', 'typingActionKind', 'isOut', 'isOutgoing', 'isPending',
    'isClientOnly', 'canDelete', 'isUnread', 'date', 'id', 'isOwn', 'text', 'contentDetails', 'media', 'mediaDuration', 'peerId', 'senderPeerId', 'senderPeerIdOrName', 'buildLocal',
    'linkTargetId', 'createHistoryStorage', 'historyStorageKey', 'historyStorageType', 'canSeeMedia', 'canSaveMedia',
    'isOutAlwaysRead', 'isUnreadByReadCursor', 'isMentionUnread', 'searchFilterKind', 'searchFilterType',
    'isEmptySearchFilter', 'filterMessages', 'serviceActionLabel', 'replyHeaderKind', 'serverId', 'clearId', 'isTempId', 'pendingId',
    'actionDetails', 'typingActionDetails', 'editDate', 'replyInfo'
  ],
  media: [
    'kind', 'isEmpty', 'isUnsupported', 'isPhoto', 'isDocument', 'documentKind', 'isVideo', 'isAudio', 'isVoice',
    'isRound', 'hasVideo', 'dimensions', 'duration', 'fileName', 'documentName', 'isSpoiler', 'previewLabel', 'choosePhotoSize',
    'photoSizeKind', 'createPhotoSize', 'createStrippedPhoto', 'canVideoBeAnimated', 'createPreviewDocumentMessage',
    'documentUrl', 'downloadDetails', 'photoDownloadOptions', 'documentDownloadOptions', 'fileLocationKind',
    'isAnimated', 'fileLocationKey', 'isSticker', 'isCustomEmoji', 'mimeType'
  ],
  gift: ['wrap', 'fromMessage', 'fromWebPage'],
  dialog: [
    'kind', 'isDialog', 'isUnread', 'getIndex', 'getIndexKey', 'pinnedIndex', 'key', 'draftsAreEqual', 'topMessageId', 'unreadCount',
    'readInboxMaxId', 'readOutboxMaxId', 'folderId', 'notifySettings'
  ],
  entity: ['kind', 'create', 'createTextWithEntities', 'isInPassMap', 'expandBlockquotes', 'mentionPeerId'],
  auth: [
    'stateKind', 'createState', 'createLangPack', 'langPackDetails', 'createLangPackString',
    'resolveLangPackString', 'countryTranslation'
  ],
  notification: [
    'isMuted', 'isNotifyPeer', 'toPeerNotifySettings', 'toInputNotifySettings', 'notifyScopeKind', 'mutedUntil',
    'notifySettings'
  ],
  input: [
    'textWithEntities', 'typingAction', 'dialogPlaceholder', 'participantsFilter', 'draft', 'media', 'searchFilter',
    'replyTarget'
  ],
  participant: ['role', 'isSelf', 'peerId', 'isRegularChannelMember', 'isRegularMember'],
  privacy: ['isAutoDownloadDisabled', 'setAutoDownloadDisabled'],
  localSettings: ['defaults'],
  wallpaper: [
    'defaultTheme', 'presetToThemeSettings', 'blendWallpaperForTinted',
    'kind', 'baseThemeKind', 'isPattern', 'isBlur', 'isDark', 'isDefaultTheme', 'themeSettings', 'backgroundColors',
    'createSyntheticTheme', 'createColorWallPaper', 'withBlur'
  ]
};
