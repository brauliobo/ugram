import {DocumentKind, ParticipantRole} from '@backend/model/kinds.js';

export function deepFreeze(value) {
  if(value === null || typeof value !== 'object') {
    return value;
  }
  if(Object.isFrozen(value)) {
    return value;
  }
  Object.freeze(value);
  for(const key of Object.keys(value)) {
    deepFreeze(value[key]);
  }
  return value;
}

export const MEMORY_ENTITY_TYPES = Object.freeze({
  USER: 'mem:user',
  GROUP: 'mem:group',
  CHANNEL: 'mem:channel',
  EMPTY_PEER: 'mem:emptyPeer',
  PEER_REF: 'mem:peerRef',
  USER_FULL: 'mem:userFull',
  CHAT_FULL: 'mem:chatFull',
  DIALOG: 'mem:dialog',
  MESSAGE: 'mem:message',
  SERVICE_MESSAGE: 'mem:serviceMessage',
  EMPTY_MESSAGE: 'mem:emptyMessage',
  MEDIA_ENVELOPE: 'mem:mediaEnvelope',
  GIFT: 'mem:gift',
  WEB_PAGE: 'mem:webPage',
  PHOTO: 'mem:photo',
  DOCUMENT: 'mem:document',
  AUTH_STATE: 'mem:authState',
  FORMAT_RUN: 'mem:formatRun',
  RICH_TEXT_BUNDLE: 'mem:richTextBundle',
  TYPING_ACTION: 'mem:typingAction',
  PARTICIPANT: 'mem:participant',
  PEER_SETTINGS: 'mem:peerSettings',
  PHOTO_SIZE: 'mem:photoSize',
  FILE_LOCATION: 'mem:fileLocation',
  REPLY_HEADER: 'mem:replyHeader',
  SEARCH_FILTER: 'mem:searchFilter',
  PARTICIPANTS_FILTER: 'mem:participantsFilter',
  INPUT_MEDIA: 'mem:inputMedia',
  DRAFT: 'mem:draft',
  NOTIFY_TARGET: 'mem:notifyTarget',
  NOTIFY_SETTINGS: 'mem:notifySettings',
  NOTIFY_SETTINGS_UPDATE: 'mem:notifySettingsUpdate'
});

export function makeMemoryUser({
  id,
  firstName = '',
  lastName = '',
  handle = '',
  status = 'recently',
  avatar = null,
  colorIndex = Math.abs(Number(id) || 0) % 7,
  bio = '',
  flags = {}
}) {
  return deepFreeze({
    entityType: MEMORY_ENTITY_TYPES.USER,
    id,
    firstName,
    lastName,
    handle,
    status,
    avatar,
    colorIndex,
    bio,
    flags: {
      self: Boolean(flags.self),
      bot: Boolean(flags.bot),
      contact: Boolean(flags.contact),
      deleted: Boolean(flags.deleted),
      verified: Boolean(flags.verified),
      premium: Boolean(flags.premium),
      scam: Boolean(flags.scam),
      fake: Boolean(flags.fake),
      support: Boolean(flags.support),
      restricted: Boolean(flags.restricted)
    }
  });
}

export function makeMemoryChat({
  id,
  title = '',
  handle = '',
  kind = 'group',
  memberCount = 0,
  avatar = null,
  colorIndex = Math.abs(Number(id) || 0) % 7,
  about = '',
  flags = {}
}) {
  const entityType = kind === 'channel' ? MEMORY_ENTITY_TYPES.CHANNEL : MEMORY_ENTITY_TYPES.GROUP;
  return deepFreeze({
    entityType,
    id,
    title,
    handle,
    memberCount,
    avatar,
    colorIndex,
    about,
    flags: {
      megagroup: Boolean(flags.megagroup),
      broadcast: Boolean(flags.broadcast ?? (kind === 'channel' && !flags.megagroup)),
      forum: Boolean(flags.forum),
      creator: Boolean(flags.creator),
      left: Boolean(flags.left),
      kicked: Boolean(flags.kicked),
      deactivated: Boolean(flags.deactivated),
      verified: Boolean(flags.verified),
      scam: Boolean(flags.scam),
      fake: Boolean(flags.fake),
      restricted: Boolean(flags.restricted),
      noForwards: Boolean(flags.noForwards)
    }
  });
}

export function makeMemoryFullPeer({id, isUser = true, bio = '', about = '', memberCount = 0, flags = {}}) {
  return deepFreeze({
    entityType: isUser ? MEMORY_ENTITY_TYPES.USER_FULL : MEMORY_ENTITY_TYPES.CHAT_FULL,
    id,
    bio,
    about,
    memberCount,
    flags: {
      blocked: Boolean(flags.blocked),
      canViewParticipants: Boolean(flags.canViewParticipants),
      noForwards: Boolean(flags.noForwards),
      translationsDisabled: Boolean(flags.translationsDisabled)
    }
  });
}

export function makeMemoryParticipant({peerId, role = ParticipantRole.MEMBER, flags = {}}) {
  return deepFreeze({entityType: MEMORY_ENTITY_TYPES.PARTICIPANT, peerId, role, flags: {self: Boolean(flags.self)}});
}

export function makeMemoryPeerSettings(flags = {}) {
  return deepFreeze({entityType: MEMORY_ENTITY_TYPES.PEER_SETTINGS, flags: {...flags}});
}

export function makeMemoryNotifyTarget({scope = 'peer', peer}) {
  return deepFreeze({entityType: MEMORY_ENTITY_TYPES.NOTIFY_TARGET, scope, peer});
}

export function makeMemoryNotifySettingsUpdate({target, notifySettings}) {
  return deepFreeze({entityType: MEMORY_ENTITY_TYPES.NOTIFY_SETTINGS_UPDATE, target, notifySettings});
}

export function makeMemoryPeerRef(peerId) {
  const numeric = Number(peerId);
  if(!numeric) {
    return deepFreeze({entityType: MEMORY_ENTITY_TYPES.PEER_REF, refKind: 'empty', targetId: 0});
  }
  if(numeric > 0) {
    return deepFreeze({entityType: MEMORY_ENTITY_TYPES.PEER_REF, refKind: 'user', targetId: numeric});
  }
  return deepFreeze({entityType: MEMORY_ENTITY_TYPES.PEER_REF, refKind: 'chat', targetId: Math.abs(numeric)});
}

export function makeMemoryPhoto({id, width = 640, height = 480, url = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='}) {
  return deepFreeze({
    entityType: MEMORY_ENTITY_TYPES.PHOTO,
    id,
    width,
    height,
    url
  });
}

export function makeMemoryDocument({id, fileName, mimeType, documentKind = DocumentKind.FILE, width, height, duration, url}) {
  const entityType = MEMORY_ENTITY_TYPES.DOCUMENT;
  return deepFreeze({entityType, id, fileName, mimeType, documentKind, width, height, duration, url});
}

export function makeMemoryMediaEnvelope({
  mediaKind = 'photo',
  asset = null,
  spoiler = false,
  ttlSeconds = null
}) {
  return deepFreeze({
    entityType: MEMORY_ENTITY_TYPES.MEDIA_ENVELOPE,
    mediaKind,
    asset,
    ttlSeconds,
    flags: {
      spoiler: Boolean(spoiler)
    }
  });
}

export function makeMemoryFormatRun({runKind, start, len, extra = null}) {
  return deepFreeze({
    entityType: MEMORY_ENTITY_TYPES.FORMAT_RUN,
    runKind,
    start,
    len,
    extra
  });
}

export function makeMemoryMessage({
  id,
  peerId,
  senderId,
  sentAt = Math.floor(Date.now() / 1000),
  editedAt = null,
  body = '',
  formatRuns = [],
  replyTo,
  attachment = null,
  flags = {}
}) {
  return deepFreeze({
    entityType: MEMORY_ENTITY_TYPES.MESSAGE,
    id,
    peerId,
    senderId,
    sentAt,
    editedAt,
    body,
    formatRuns,
    replyTo,
    attachment,
    flags: {
      outgoing: Boolean(flags.outgoing),
      unread: Boolean(flags.unread),
      pinned: Boolean(flags.pinned),
      post: Boolean(flags.post),
      scheduled: Boolean(flags.scheduled),
      pending: Boolean(flags.pending),
      noForwards: Boolean(flags.noForwards),
      local: Boolean(flags.local)
    }
  });
}

export function makeMemoryServiceMessage({
  id,
  peerId,
  senderId,
  sentAt = Math.floor(Date.now() / 1000),
  actionType = 'chatCreate',
  actionData = {},
  flags = {}
}) {
  return deepFreeze({
    entityType: MEMORY_ENTITY_TYPES.SERVICE_MESSAGE,
    id,
    peerId,
    senderId,
    sentAt,
    serviceAction: {
      actionType,
      ...actionData
    },
    flags: {
      outgoing: Boolean(flags.outgoing),
      unread: Boolean(flags.unread)
    }
  });
}

export function makeMemoryDialog({
  peerId,
  folderId = 0,
  topMessageId = 0,
  unreadCount = 0,
  readInboxMaxId = 0,
  readOutboxMaxId = 0,
  notifyMuted = false,
  draft = null,
  flags = {}
}) {
  return deepFreeze({
    entityType: MEMORY_ENTITY_TYPES.DIALOG,
    peerId,
    folderId,
    topMessageId,
    unreadCount,
    readInboxMaxId,
    readOutboxMaxId,
    notifyMuted: Boolean(notifyMuted),
    draft,
    flags: {
      pinned: Boolean(flags.pinned),
      unreadMark: Boolean(flags.unreadMark),
      hidden: Boolean(flags.hidden)
    }
  });
}

/** Sort position in a dialog list: pinned chats first, then the newest message. */
export function memoryDialogIndex(dialog) {
  return (dialog.flags.pinned ? Number.MAX_SAFE_INTEGER / 2 : 0) + dialog.topMessageId;
}
