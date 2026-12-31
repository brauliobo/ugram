/**
 * Telegram record-shape codec for local cache signatures, empty search
 * counters, and offline outbox message snapshot patching.
 *
 * Keeps the exact persisted IndexedDB record shapes and signature strings
 * byte-identical for existing users. Moves to src/backends/telegram/ in
 * phase 3.
 */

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

export function createEmptySearchCounter(filter) {
  return {_: 'messages.searchCounter', pFlags: {}, filter, count: 0};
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
