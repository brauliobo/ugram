import {FOLDER_ID_ALL} from '@appManagers/constants';

/**
 * Returns a deduplicated copy of a top-to-bottom pinned peer/topic ID order,
 * preserving first-occurrence order.
 */
export function normalizePinnedOrder(order) {
  if(!Array.isArray(order) || !order.length) {
    return [];
  }
  const seen = new Set();
  const normalized = [];
  for(let i = 0; i < order.length; ++i) {
    const id = order[i];
    if(id === undefined || id === null || seen.has(id)) {
      continue;
    }
    seen.add(id);
    normalized.push(id);
  }
  return normalized;
}

/**
 * Extracts the authoritative top-to-bottom pinned peer ID order for `folderId`
 * from an MTProto dialogs array (`messages.getDialogs` or `messages.getPinnedDialogs`).
 *
 * Filters out `dialogFolder` pseudo-entries and dialogs belonging to a different folder
 * (e.g. Telegram returns folder 0 pinned dialogs inside folder 1 `messages.getDialogs`).
 */
export function extractPinnedOrderFromDialogs(dialogs, {folderId = FOLDER_ID_ALL, isSaved = false, getPeerId}) {
  if(!Array.isArray(dialogs) || !dialogs.length) {
    return [];
  }
  const order = [];
  for(let i = 0; i < dialogs.length; ++i) {
    const dialog = dialogs[i];
    if(!dialog) {
      continue;
    }
    if(isSaved) {
      if(dialog._ === 'savedDialog') {
        order.push(dialog.savedPeerId ?? getPeerId(dialog.peer));
      }
      continue;
    }
    if(!dialog.pFlags?.pinned) {
      continue;
    }
    if(dialog._ === 'dialog') {
      const dialogFolderId = dialog.folder_id ?? FOLDER_ID_ALL;
      if(folderId !== undefined && dialogFolderId !== folderId) {
        continue;
      }
      order.push(dialog.peerId ?? getPeerId(dialog.peer));
    } else if(dialog._ === 'dialogCommunity') {
      if(folderId !== undefined && folderId !== FOLDER_ID_ALL) {
        continue;
      }
      order.push(dialog.community_id.toPeerId(true));
    }
  }
  return normalizePinnedOrder(order);
}

export function isSamePinnedOrder(a, b) {
  if(!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
    return false;
  }
  for(let i = 0; i < a.length; ++i) {
    if(a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}
