import {
  CollectibleKind,
  GroupCallRefKind,
  NotifyScopeKind,
  ParticipantsFilterKind,
  PeerFromMessageKind,
  StickerSetRefKind,
  WebFileKind
} from '@backend/model/input.js';
import getDocumentInput from '@appManagers/utils/docs/getDocumentInput';
import {getInputPasskeyCredential} from '@appManagers/utils/account/getInputPasskeyResponse';
import {getStickerSetInputByStickerSet} from '@appManagers/utils/stickers/getStickerSetInput';
import {ProfileTabKind, ReactionKind, TypingActionKind} from '@backend/model/kinds.js';
import {mapRightFlagsToTelegram} from '../../rights';

const PARTICIPANTS_FILTER_MAP = Object.freeze({
  [ParticipantsFilterKind.ADMINS]: 'channelParticipantsAdmins',
  [ParticipantsFilterKind.RECENT]: 'channelParticipantsRecent',
  [ParticipantsFilterKind.SEARCH]: 'channelParticipantsSearch',
  [ParticipantsFilterKind.KICKED]: 'channelParticipantsKicked',
  [ParticipantsFilterKind.BANNED]: 'channelParticipantsBanned',
  [ParticipantsFilterKind.BOTS]: 'channelParticipantsBots',
  [ParticipantsFilterKind.MENTIONS]: 'channelParticipantsMentions',
  [ParticipantsFilterKind.CONTACTS]: 'channelParticipantsContacts'
});

const NOTIFY_SCOPE_MAP = Object.freeze({
  [NotifyScopeKind.USERS]: 'inputNotifyUsers',
  [NotifyScopeKind.CHATS]: 'inputNotifyChats',
  [NotifyScopeKind.BROADCASTS]: 'inputNotifyBroadcasts'
});

export function groupCallRef(spec) {
  if(!spec || !spec.kind) {
    throw new Error('groupCallRef requires a neutral spec with kind');
  }
  switch(spec.kind) {
    case GroupCallRefKind.CALL: {
      if(!spec.call) {
        throw new Error('groupCallRef(call) requires a resolved group call entity');
      }
      return {
        _: 'inputGroupCall',
        id: spec.call.id,
        access_hash: spec.call.access_hash
      };
    }
    case GroupCallRefKind.INVITE_MESSAGE:
      return {
        _: 'inputGroupCallInviteMessage',
        msg_id: spec.msgId
      };
    case GroupCallRefKind.SLUG:
      return {
        _: 'inputGroupCallSlug',
        slug: spec.slug
      };
    case GroupCallRefKind.STREAM: {
      const call = spec.call?._ === 'inputGroupCall' ?
        spec.call :
        groupCallRef({kind: GroupCallRefKind.CALL, call: spec.call});
      return {
        _: 'inputGroupCallStream',
        call,
        time_ms: spec.timeMs,
        scale: spec.scale,
        video_channel: spec.videoChannel,
        video_quality: spec.videoQuality
      };
    }
    default:
      throw new Error(`Unknown groupCallRef kind: ${spec.kind}`);
  }
}

export function geoPoint(spec) {
  if(!spec) {
    throw new Error('geoPoint requires lat and long');
  }
  const out = {
    _: 'inputGeoPoint',
    lat: spec.lat,
    long: spec.long
  };
  if(spec.accuracyRadius !== undefined) {
    out.accuracy_radius = spec.accuracyRadius;
  }
  return out;
}

export function collectible(spec) {
  if(!spec || !spec.kind) {
    throw new Error('collectible requires a neutral spec with kind');
  }
  switch(spec.kind) {
    case CollectibleKind.USERNAME:
      return {
        _: 'inputCollectibleUsername',
        username: spec.username
      };
    case CollectibleKind.PHONE:
      return {
        _: 'inputCollectiblePhone',
        phone: '+' + String(spec.phone || '').replace(/^\+/, '')
      };
    default:
      throw new Error(`Unknown collectible kind: ${spec.kind}`);
  }
}

export function webFileLocation(spec) {
  if(!spec || !spec.kind) {
    throw new Error('webFileLocation requires a neutral spec with kind');
  }
  switch(spec.kind) {
    case WebFileKind.URL: {
      if(spec.webDocument) {
        return {
          _: 'inputWebFileLocation',
          url: spec.webDocument.url,
          access_hash: spec.webDocument.access_hash
        };
      }
      if(typeof spec.url === 'string') {
        return {
          _: 'inputWebFileLocation',
          url: spec.url,
          access_hash: spec.accessHash ?? ''
        };
      }
      throw new Error('webFileLocation(url) requires a resolved webDocument entity or url');
    }
    case WebFileKind.GEO_POINT: {
      const geo = spec.geo;
      if(!geo) {
        throw new Error('webFileLocation(geo_point) requires a resolved geo entity');
      }
      return {
        _: 'inputWebFileGeoPointLocation',
        access_hash: geo.access_hash,
        geo_point: geoPoint({
          lat: geo.lat,
          long: geo.long,
          accuracyRadius: geo.accuracy_radius
        }),
        w: spec.width,
        h: spec.height,
        zoom: spec.zoom,
        scale: spec.scale
      };
    }
    default:
      throw new Error(`Unknown webFileLocation kind: ${spec.kind}`);
  }
}

export function notifyScope(kind) {
  const _ = NOTIFY_SCOPE_MAP[kind];
  if(!_) {
    throw new Error(`Unknown notifyScope kind: ${kind}`);
  }
  return {_};
}

export function notifySettings(spec = {}) {
  const out = {_: 'inputPeerNotifySettings'};
  if(spec.showPreviews !== undefined) out.show_previews = spec.showPreviews;
  if(spec.silent !== undefined) out.silent = spec.silent;
  if(spec.muteUntil !== undefined) out.mute_until = spec.muteUntil;
  if(spec.sound !== undefined) out.sound = spec.sound;
  if(spec.storiesMuted !== undefined) out.stories_muted = spec.storiesMuted;
  if(spec.storiesHideSender !== undefined) out.stories_hide_sender = spec.storiesHideSender;
  if(spec.storiesSound !== undefined) out.stories_sound = spec.storiesSound;
  return out;
}

export function stickerSetRef(spec) {
  if(!spec || !spec.kind) {
    throw new Error('stickerSetRef requires a neutral spec with kind');
  }
  switch(spec.kind) {
    case StickerSetRefKind.ID: {
      const set = spec.stickerSet;
      if(!set) {
        throw new Error('stickerSetRef(id) requires a resolved stickerSet entity');
      }
      return {
        _: 'inputStickerSetID',
        id: set.id,
        access_hash: set.access_hash
      };
    }
    case StickerSetRefKind.EMOJI_DEFAULT_STATUSES:
      return {_: 'inputStickerSetEmojiDefaultStatuses'};
    case StickerSetRefKind.DEFAULT_TOPIC_ICONS:
      return {_: 'inputStickerSetEmojiDefaultTopicIcons'};
    case StickerSetRefKind.TON_GIFTS:
      return {_: 'inputStickerSetTonGifts'};
    default:
      throw new Error(`Unknown stickerSetRef kind: ${spec.kind}`);
  }
}

export function emojiStatusCollectible(gift) {
  if(!gift) {
    throw new Error('emojiStatusCollectible requires a gift entity');
  }
  return {
    _: 'inputEmojiStatusCollectible',
    collectible_id: gift.id
  };
}

export function peerFromMessage(spec) {
  if(!spec || !spec.kind) {
    throw new Error('peerFromMessage requires a neutral spec with kind');
  }
  switch(spec.kind) {
    case PeerFromMessageKind.USER:
      return {
        _: 'inputUserFromMessage',
        ...(spec.peer !== undefined ? {peer: spec.peer} : {}),
        ...(spec.peerId !== undefined ? {peerId: spec.peerId} : {}),
        msg_id: spec.msgId,
        user_id: spec.userId
      };
    case PeerFromMessageKind.CHANNEL:
      return {
        _: 'inputChannelFromMessage',
        ...(spec.peer !== undefined ? {peer: spec.peer} : {}),
        ...(spec.peerId !== undefined ? {peerId: spec.peerId} : {}),
        msg_id: spec.msgId,
        channel_id: spec.channelId
      };
    default:
      throw new Error(`Unknown peerFromMessage kind: ${spec.kind}`);
  }
}

export function emptyPeer() {
  return {_: 'inputPeerEmpty'};
}

export function textWithEntities(text, entities = []) {
  return {
    _: 'textWithEntities',
    text,
    entities
  };
}

export function participantsFilter(kind, q) {
  const _ = PARTICIPANTS_FILTER_MAP[kind];
  if(!_) {
    throw new Error(`Unknown participantsFilter kind: ${kind}`);
  }
  return q !== undefined ? {_, q} : {_};
}

export function reaction(spec) {
  if(!spec || !spec.kind) {
    throw new Error('reaction input requires a neutral spec with kind');
  }
  switch(spec.kind) {
    case ReactionKind.PAID:
      return {_: 'reactionPaid'};
    case ReactionKind.CUSTOM_EMOJI:
      return {_: 'reactionCustomEmoji', document_id: spec.documentId};
    case ReactionKind.EMOJI:
      return {_: 'reactionEmoji', emoticon: spec.emoticon};
    case ReactionKind.EMPTY:
      return {_: 'reactionEmpty'};
    default:
      throw new Error(`Unknown reaction kind: ${spec.kind}`);
  }
}

export function reactionCount(spec) {
  if(!spec || !spec.reaction) {
    throw new Error('reactionCount input requires a reaction');
  }
  return {
    _: 'reactionCount',
    reaction: spec.reaction,
    count: spec.count ?? 0
  };
}

export function document(doc) {
  if(!doc) {
    throw new Error('document input requires a resolved document entity');
  }
  return getDocumentInput(doc);
}

export function chatBannedRights({untilDate = 0, flags} = {}) {
  return {
    _: 'chatBannedRights',
    pFlags: flags ? mapRightFlagsToTelegram(flags) : {},
    until_date: untilDate
  };
}

export function emojiStatus({documentId, until, empty} = {}) {
  if(empty) {
    return {_: 'emojiStatusEmpty'};
  }
  const out = {
    _: 'emojiStatus',
    document_id: documentId
  };
  if(until !== undefined) {
    out.until = until;
  }
  return out;
}

const TYPING_ACTION_TL_MAP = Object.freeze({
  [TypingActionKind.TYPING]: 'sendMessageTypingAction',
  [TypingActionKind.CANCEL]: 'sendMessageCancelAction',
  [TypingActionKind.RECORD_VIDEO]: 'sendMessageRecordVideoAction',
  [TypingActionKind.UPLOAD_VIDEO]: 'sendMessageUploadVideoAction',
  [TypingActionKind.RECORD_AUDIO]: 'sendMessageRecordAudioAction',
  [TypingActionKind.UPLOAD_AUDIO]: 'sendMessageUploadAudioAction',
  [TypingActionKind.UPLOAD_PHOTO]: 'sendMessageUploadPhotoAction',
  [TypingActionKind.UPLOAD_DOCUMENT]: 'sendMessageUploadDocumentAction',
  [TypingActionKind.GEO]: 'sendMessageGeoLocationAction',
  [TypingActionKind.CHOOSE_CONTACT]: 'sendMessageChooseContactAction',
  [TypingActionKind.GAME_PLAY]: 'sendMessageGamePlayAction',
  [TypingActionKind.RECORD_ROUND]: 'sendMessageRecordRoundAction',
  [TypingActionKind.UPLOAD_ROUND]: 'sendMessageUploadRoundAction',
  [TypingActionKind.SPEAKING]: 'speakingInGroupCallAction',
  [TypingActionKind.HISTORY_IMPORT]: 'sendMessageHistoryImportAction',
  [TypingActionKind.CHOOSE_STICKER]: 'sendMessageChooseStickerAction',
  [TypingActionKind.EMOJI_INTERACTION]: 'sendMessageEmojiInteraction',
  [TypingActionKind.EMOJI_INTERACTION_SEEN]: 'sendMessageEmojiInteractionSeen'
});

export function typingAction(kind, details) {
  const _ = TYPING_ACTION_TL_MAP[kind];
  if(!_) {
    throw new Error(`Unknown typingAction kind: ${kind}`);
  }
  if(!details) {
    return {_};
  }
  const out = {_};
  if(details.messageId !== undefined) out.msg_id = details.messageId;
  if(details.emoticon !== undefined) out.emoticon = details.emoticon;
  if(details.interaction !== undefined) out.interaction = details.interaction;
  return out;
}

export function draft({
  date,
  message = '',
  entities,
  noWebpage,
  invertMedia,
  replyTo,
  media,
  effect
} = {}) {
  const pFlags = {};
  if(noWebpage !== undefined) {
    pFlags.no_webpage = noWebpage;
  }
  if(invertMedia !== undefined) {
    pFlags.invert_media = invertMedia;
  }
  const out = {
    _: 'draftMessage',
    date,
    message,
    entities,
    pFlags,
    reply_to: replyTo,
    media
  };
  if(effect !== undefined) {
    out.effect = effect;
  }
  return out;
}

const EMAIL_VERIFY_PURPOSE_MAP = Object.freeze({
  login_change: 'emailVerifyPurposeLoginChange',
  login_setup: 'emailVerifyPurposeLoginSetup'
});

export function emailVerifyPurpose(kind) {
  const _ = EMAIL_VERIFY_PURPOSE_MAP[kind];
  if(!_) {
    throw new Error(`Unknown emailVerifyPurpose kind: ${kind}`);
  }
  return {_};
}

export function emailVerificationCode(code) {
  return {
    _: 'emailVerificationCode',
    code
  };
}

export function passkeyCredential(credential) {
  return getInputPasskeyCredential(credential);
}

export function chatAdminRights(flags) {
  return {
    _: 'chatAdminRights',
    pFlags: flags ? mapRightFlagsToTelegram(flags) : {}
  };
}

export function stickerSetBySet(set) {
  return getStickerSetInputByStickerSet(set);
}

export function birthday({day, month, year} = {}) {
  return {
    _: 'birthday',
    day,
    month,
    year
  };
}

const PROFILE_TAB_TL_MAP = Object.freeze({
  [ProfileTabKind.POSTS]: 'profileTabPosts',
  [ProfileTabKind.GIFTS]: 'profileTabGifts',
  [ProfileTabKind.MEDIA]: 'profileTabMedia',
  [ProfileTabKind.FILES]: 'profileTabFiles',
  [ProfileTabKind.MUSIC]: 'profileTabMusic',
  [ProfileTabKind.VOICE]: 'profileTabVoice',
  [ProfileTabKind.LINKS]: 'profileTabLinks',
  [ProfileTabKind.GIFS]: 'profileTabGifs'
});

export function profileTab(kind) {
  const _ = PROFILE_TAB_TL_MAP[kind];
  if(!_) {
    throw new Error(`Unknown profileTab kind: ${kind}`);
  }
  return {_};
}

export function searchCounter(filter, count = 0) {
  return {
    _: 'messages.searchCounter',
    pFlags: {},
    filter,
    count
  };
}

export function dialogPlaceholder(peerId, extra) {
  return extra ? {_: 'dialog', peerId, ...extra} : {_: 'dialog', peerId};
}

export function webPagePreview({url, displayUrl, description} = {}) {
  const out = {
    _: 'webPage',
    pFlags: {},
    url,
    display_url: displayUrl,
    id: '',
    hash: 0
  };
  if(description !== undefined) {
    out.description = description;
  }
  return out;
}

export function dialogFilter({id} = {}) {
  return {
    _: 'dialogFilter',
    id
  };
}

export function businessBotRecipients({
  existingChats,
  newChats,
  contacts,
  nonContacts,
  excludeSelected,
  users,
  excludeUsers
} = {}) {
  return {
    _: 'businessBotRecipients',
    pFlags: {
      existing_chats: existingChats || undefined,
      new_chats: newChats || undefined,
      contacts: contacts || undefined,
      non_contacts: nonContacts || undefined,
      exclude_selected: excludeSelected || undefined
    },
    users: users?.length ? [...users] : undefined,
    exclude_users: excludeUsers?.length ? excludeUsers : undefined
  };
}
