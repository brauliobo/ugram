/**
 * Telegram implementation of the local cache record codec interface.
 *
 * Preserves the exact IndexedDB signatures, search tokens, media-kind tags,
 * thread ids, empty search counters, and outbox snapshot patches produced at
 * baseline da7f214d9 so existing users keep their cache with zero rebuild.
 */

import filterMessagesByInputFilter from '@appManagers/utils/messages/filterMessagesByInputFilter';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import matchUrl from '@lib/richTextProcessor/matchUrl';
import {GENERAL_TOPIC_ID} from '@appManagers/constants';
import {validateRecordCodec} from '@/ugram/storage/recordCodec';

const FILTER_TO_MEDIA_KINDS = Object.freeze({
  inputMessagesFilterPhotos: ['photo'],
  inputMessagesFilterVideo: ['video'],
  inputMessagesFilterPhotoVideo: ['photo', 'video'],
  inputMessagesFilterDocument: ['doc'],
  inputMessagesFilterUrl: ['url'],
  inputMessagesFilterMusic: ['music'],
  inputMessagesFilterVoice: ['voice'],
  inputMessagesFilterRoundVideo: ['round'],
  inputMessagesFilterRoundVoice: ['round', 'voice'],
  inputMessagesFilterGif: ['gif']
});

export function extractDialogIndexKey(dialog) {
  if(!dialog || typeof dialog !== 'object') {
    return 0;
  }
  const folderId = dialog.folder_id ?? 0;
  const folderKey = `index_${folderId}`;
  if(typeof dialog[folderKey] === 'number') {
    return dialog[folderKey];
  }
  if(typeof dialog.index_0 === 'number') {
    return dialog.index_0;
  }
  if(typeof dialog.topMessage?.date === 'number') {
    return dialog.topMessage.date;
  }
  return 0;
}

export function computeDialogSignature(dialog, indexKey) {
  const pFlags = dialog.pFlags;
  const topMsg = dialog.topMessage;
  const draft = dialog.draft;
  const extraIndexes = [];
  for(const key in dialog) {
    if(key.startsWith('index_') && typeof dialog[key] === 'number') {
      extraIndexes.push(`${key}=${dialog[key]}`);
    }
  }
  extraIndexes.sort();
  return `${dialog.folder_id ?? 0}|${indexKey}|${extraIndexes.join(',')}|${dialog.top_message ?? 0}|${dialog.unread_count ?? 0}|${dialog.read_inbox_max_id ?? 0}|${dialog.read_outbox_max_id ?? 0}|${dialog.unread_mentions_count ?? 0}|${dialog.unread_reactions_count ?? 0}|${pFlags?.pinned ? 1 : 0}|${pFlags?.unread_mark ? 1 : 0}|${draft?.date ?? 0}|${draft?.message?.length ?? 0}|${topMsg?.mid ?? topMsg?.id ?? 0}|${topMsg?.date ?? 0}|${topMsg?.edit_date ?? 0}|${topMsg?.message?.length ?? 0}`;
}

export function computePeerSignature(peer) {
  const pFlags = peer.pFlags;
  return `${peer._ ?? ''}|${peer.access_hash ?? ''}|${peer.first_name ?? ''}|${peer.last_name ?? ''}|${peer.title ?? ''}|${peer.username ?? ''}|${peer.photo?.photo_id ?? ''}|${peer.status?._ ?? ''}|${peer.status?.was_online ?? ''}|${peer.participants_count ?? ''}|${pFlags?.verified ? 1 : 0}|${pFlags?.premium ? 1 : 0}`;
}

export function computeMessageSignature(msg) {
  // Intentionally omit volatile views/forwards counters so active channel view ticks
  // do not trigger continuous multiEntry `by_token` re-indexing and LevelDB compaction spikes.
  return `${msg.date ?? 0}|${msg.edit_date ?? 0}|${msg.message?.length ?? 0}|${msg.reactions?.results?.length ?? 0}|${msg.media?._ ?? ''}`;
}

export function computeFullPeerSignature(fullPeer) {
  return `${fullPeer._ ?? ''}|${fullPeer.about ?? ''}|${fullPeer.pinned_msg_id ?? 0}|${fullPeer.participants_count ?? 0}|${fullPeer.admins_count ?? 0}|${fullPeer.kicked_count ?? 0}|${fullPeer.banned_count ?? 0}|${fullPeer.folder_id ?? 0}|${fullPeer.chat_photo?.id ?? fullPeer.profile_photo?.id ?? ''}|${fullPeer.notify_settings?.mute_until ?? 0}|${fullPeer.notify_settings?.silent ? 1 : 0}|${fullPeer.read_inbox_max_id ?? 0}|${fullPeer.read_outbox_max_id ?? 0}|${fullPeer.unread_count ?? 0}`;
}

export function computeForumTopicSignature(topic) {
  return `${topic.id ?? ''}|${topic.title ?? ''}|${topic.icon_emoji_id ?? ''}|${topic.icon_color ?? ''}|${topic.top_message ?? 0}|${topic.unread_count ?? 0}|${topic.read_inbox_max_id ?? 0}|${topic.read_outbox_max_id ?? 0}|${topic.unread_mentions_count ?? 0}|${topic.unread_reactions_count ?? 0}|${topic.date ?? 0}|${topic.pFlags?.pinned ? 1 : 0}|${topic.pFlags?.closed ? 1 : 0}`;
}

function resolveDocumentType(doc) {
  if(!doc) {
    return undefined;
  }
  if(doc.type) {
    return doc.type;
  }
  const attrs = Array.isArray(doc.attributes) ? doc.attributes : [];
  let isVideo = false;
  let isRound = false;
  let isAnimated = false;
  let isSticker = false;
  let isVoice = false;
  let isAudio = false;
  for(const attr of attrs) {
    if(!attr) continue;
    switch(attr._) {
      case 'documentAttributeSticker':
        isSticker = true;
        break;
      case 'documentAttributeAnimated':
        isAnimated = true;
        break;
      case 'documentAttributeVideo':
        isVideo = true;
        if(attr.pFlags?.round_message || attr.round_message) {
          isRound = true;
        }
        break;
      case 'documentAttributeAudio':
        if(attr.pFlags?.voice || attr.voice) {
          isVoice = true;
        } else {
          isAudio = true;
        }
        break;
    }
  }
  if(isSticker) return 'sticker';
  if(isRound) return 'round';
  if(isAnimated) return 'gif';
  if(isVideo) return 'video';
  if(isVoice) return 'voice';
  if(isAudio) return 'audio';
  if(doc.mime_type === 'application/pdf') return 'pdf';
  return undefined;
}

function extractPollText(value) {
  if(!value) {
    return '';
  }
  if(typeof value === 'string') {
    return value;
  }
  if(typeof value.text === 'string') {
    return value.text;
  }
  return '';
}

export function extractMessageSearchText(message) {
  if(!message || typeof message !== 'object' || message._ === 'messageEmpty') {
    return '';
  }
  const parts = [];
  if(typeof message.message === 'string' && message.message) {
    parts.push(message.message);
  }
  const media = message.media;
  if(media && typeof media === 'object') {
    if(media.document) {
      const doc = media.document;
      if(doc.file_name) {
        parts.push(doc.file_name);
      }
      if(Array.isArray(doc.attributes)) {
        for(const attr of doc.attributes) {
          if(!attr) continue;
          if(attr._ === 'documentAttributeFilename' && attr.file_name) {
            parts.push(attr.file_name);
          } else if(attr._ === 'documentAttributeAudio') {
            if(attr.title) parts.push(attr.title);
            if(attr.performer) parts.push(attr.performer);
          }
        }
      }
    }
    if(media.webpage && media.webpage._ !== 'webPageEmpty') {
      const wp = media.webpage;
      if(wp.title) parts.push(wp.title);
      if(wp.site_name) parts.push(wp.site_name);
      if(wp.url) parts.push(wp.url);
      if(wp.display_url && wp.display_url !== wp.url) parts.push(wp.display_url);
    }
    if(media.poll) {
      const question = extractPollText(media.poll.question);
      if(question) parts.push(question);
      if(Array.isArray(media.poll.answers)) {
        for(const answer of media.poll.answers) {
          const answerText = extractPollText(answer?.text);
          if(answerText) parts.push(answerText);
        }
      }
    }
  }
  return parts.join(' ');
}

function messageHasUrl(message) {
  const entities = message.totalEntities || message.entities;
  if(Array.isArray(entities)) {
    for(const entity of entities) {
      if(entity && (entity._ === 'messageEntityUrl' || entity._ === 'messageEntityTextUrl')) {
        return true;
      }
    }
  }
  return !!(typeof message.message === 'string' && message.message && matchUrl(message.message));
}

export function classifyMessageMediaKind(message) {
  if(!message || typeof message !== 'object' || message._ === 'messageEmpty') {
    return null;
  }
  const media = message.media;
  if(message._ === 'message' && media && !media.ttl_seconds) {
    if(media._ === 'messageMediaPhoto') {
      return 'photo';
    }
    if(media._ === 'messageMediaDocument' && media.document) {
      const docType = resolveDocumentType(media.document);
      if(docType === 'video') return 'video';
      if(docType === 'round') return 'round';
      if(docType === 'gif') return 'gif';
      if(docType === 'voice') return 'voice';
      if(docType === 'audio') return 'music';
      if(docType === 'sticker') return null;
      return 'doc';
    }
    if(media._ === 'messageMediaWebPage' && media.webpage?._ !== 'webPageEmpty') {
      return 'url';
    }
  }
  if(message._ === 'message' && messageHasUrl(message)) {
    return 'url';
  }
  if(message.pFlags?.pinned) {
    return 'pinned';
  }
  return null;
}

export function getMediaKindsForInputFilter(inputFilter) {
  const filterName = typeof inputFilter === 'string' ? inputFilter : inputFilter?._;
  if(!filterName || filterName === 'inputMessagesFilterEmpty') {
    return null;
  }
  return FILTER_TO_MEDIA_KINDS[filterName] || null;
}

export function extractMessageThreadId(message) {
  if(!message || typeof message !== 'object') {
    return 0;
  }
  if(message.saved_peer_id) {
    return getPeerId(message.saved_peer_id) || 0;
  }
  const replyTo = message.reply_to;
  if(replyTo?._ === 'messageReplyHeader') {
    if(replyTo.reply_to_top_id) {
      return replyTo.reply_to_top_id;
    }
    if(replyTo.pFlags?.forum_topic && replyTo.reply_to_msg_id) {
      return replyTo.reply_to_msg_id;
    }
  }
  if(message._ === 'messageService' && message.action?._ === 'messageActionTopicCreate') {
    return message.mid ?? message.id ?? 0;
  }
  return 0;
}

function messageMatchesThread(message, threadId, options = {}) {
  const target = String(threadId);
  const extracted = extractMessageThreadId(message);
  if(extracted && String(extracted) === target) {
    return true;
  }
  const replyTo = message.reply_to;
  if(replyTo?._ === 'messageReplyHeader') {
    if(replyTo.reply_to_top_id && String(replyTo.reply_to_top_id) === target) {
      return true;
    }
    if(replyTo.reply_to_msg_id && String(replyTo.reply_to_msg_id) === target) {
      return true;
    }
  }
  if(String(message.mid ?? message.id) === target) {
    return true;
  }
  if(options.isForum && Number(threadId) === GENERAL_TOPIC_ID && !extracted) {
    return true;
  }
  return false;
}

function prepareMessageForInputFilter(message) {
  const needsEntities = message._ === 'message' && !Array.isArray(message.totalEntities);
  const needsPFlags = !message.pFlags;
  const doc = message.media?._ === 'messageMediaDocument' ? message.media.document : undefined;
  const needsDocType = doc && !doc.type && resolveDocumentType(doc) !== undefined;
  if(!needsEntities && !needsPFlags && !needsDocType) {
    return message;
  }
  const patched = Object.assign({}, message);
  if(needsPFlags) {
    patched.pFlags = {};
  }
  if(needsEntities) {
    patched.totalEntities = Array.isArray(message.entities) ? message.entities : [];
  }
  if(needsDocType) {
    patched.media = Object.assign({}, message.media, {
      document: Object.assign({}, doc, {type: resolveDocumentType(doc)})
    });
  }
  return patched;
}

export function matchesMessageFilter(message, options = {}) {
  if(!message || typeof message !== 'object' || message._ === 'messageEmpty') {
    return false;
  }

  const {
    peerId,
    threadId,
    fromPeerId,
    inputFilter,
    savedReaction,
    isForum,
    isBotforum
  } = options;

  if(peerId !== undefined && peerId !== null && peerId !== 0) {
    const msgPeerId = message.peerId ?? (message.peer_id ? getPeerId(message.peer_id) : undefined);
    if(msgPeerId === undefined || String(msgPeerId) !== String(peerId)) {
      return false;
    }
  }

  if(threadId !== undefined && threadId !== null && threadId !== 0) {
    if(!messageMatchesThread(message, threadId, {isForum, isBotforum})) {
      return false;
    }
  }

  if(fromPeerId !== undefined && fromPeerId !== null && fromPeerId !== 0) {
    const msgFromId = message.fromId ?? (message.from_id ? getPeerId(message.from_id) : message.peerId);
    if(msgFromId === undefined || String(msgFromId) !== String(fromPeerId)) {
      return false;
    }
  }

  const filterName = typeof inputFilter === 'string' ? inputFilter : inputFilter?._;
  if((filterName && filterName !== 'inputMessagesFilterEmpty') || (savedReaction && savedReaction.length)) {
    const effectiveFilter = filterName || 'inputMessagesFilterEmpty';
    if(effectiveFilter === 'inputMessagesFilterGif') {
      if(classifyMessageMediaKind(message) !== 'gif') {
        return false;
      }
    } else {
      const safeMsg = prepareMessageForInputFilter(message);
      const matched = filterMessagesByInputFilter({
        inputFilter: effectiveFilter,
        messages: [safeMsg],
        limit: 1,
        savedReaction
      });
      if(!matched.length) {
        return false;
      }
    }
  }

  return true;
}

export function createEmptySearchCounter(filter, count = 0) {
  return {_: 'messages.searchCounter', pFlags: {}, filter, count};
}

export function patchOutboxMessageSnapshot(messageSnapshot, cleanPatch) {
  if(!messageSnapshot || typeof messageSnapshot !== 'object') {
    return messageSnapshot;
  }
  const snapshot = Object.assign({}, messageSnapshot);
  if(cleanPatch.text !== undefined) {
    snapshot.message = cleanPatch.text;
  } else if(cleanPatch.caption !== undefined) {
    snapshot.message = cleanPatch.caption;
  }
  if(cleanPatch.entities !== undefined) {
    snapshot.entities = cleanPatch.entities;
  }
  if(cleanPatch.invertMedia !== undefined) {
    snapshot.pFlags = Object.assign({}, snapshot.pFlags);
    if(cleanPatch.invertMedia) {
      snapshot.pFlags.invert_media = true;
    } else {
      delete snapshot.pFlags.invert_media;
    }
  }
  if(cleanPatch.noWebPage && snapshot.media?._ === 'messageMediaWebPage') {
    delete snapshot.media;
  }
  return snapshot;
}

export const telegramRecordCodec = Object.freeze(validateRecordCodec({
  extractDialogIndexKey,
  computeDialogSignature,
  computePeerSignature,
  computeMessageSignature,
  computeFullPeerSignature,
  computeForumTopicSignature,
  extractMessageSearchText,
  classifyMessageMediaKind,
  getMediaKindsForInputFilter,
  extractMessageThreadId,
  matchesMessageFilter,
  createEmptySearchCounter,
  patchOutboxMessageSnapshot
}));

export default telegramRecordCodec;
