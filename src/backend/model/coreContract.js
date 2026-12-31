/** What every chat network needs for its chat list, conversations, profiles and attachments. */
export const CORE_MODEL = {
  peer: [
    'kind', 'refKind', 'fullKind', 'id', 'peerId', 'isEmpty', 'isUser', 'isChat', 'isChannel', 'isBroadcast',
    'isAnyGroup', 'isSelf', 'isDeleted', 'isForbidden', 'isUnavailable', 'canSend', 'title', 'firstName', 'lastName',
    'activeUsernames', 'hasPhoto', 'photo', 'avatarColor', 'participantsCount'
  ],
  message: [
    'kind', 'isEmpty', 'isService', 'isRegular', 'actionKind', 'typingActionKind', 'isOut', 'isOutgoing', 'isPending',
    'isClientOnly', 'isUnread', 'isOwn', 'media', 'mediaDuration', 'senderPeerId', 'senderPeerIdOrName', 'buildLocal',
    'createHistoryStorage', 'historyStorageKey', 'historyStorageType'
  ],
  media: [
    'kind', 'isEmpty', 'isUnsupported', 'isPhoto', 'isDocument', 'documentKind', 'isVideo', 'isAudio', 'isVoice',
    'isRound', 'hasVideo', 'dimensions', 'duration', 'fileName', 'isSpoiler', 'previewLabel'
  ],
  dialog: ['kind', 'isDialog', 'getIndex', 'getIndexKey'],
  entity: ['kind', 'create', 'createTextWithEntities', 'isInPassMap'],
  auth: ['stateKind', 'createState'],
  notification: ['isMuted'],
  input: ['textWithEntities', 'typingAction', 'dialogPlaceholder']
};
