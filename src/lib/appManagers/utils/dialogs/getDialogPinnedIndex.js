import {FOLDER_ID_ALL} from '@appManagers/constants';

export const PINNED_DATE_BASE = 0x7fff0000;
export const MAX_PINNED_INDEX = 0xFFFE;
export const HIDDEN_GENERAL_TOPIC_PINNED_DATE = PINNED_DATE_BASE + 0xFFFF;

/**
 * Computes a descending-sortable pinned timestamp from a 0-based top-to-bottom
 * pinned position (`0` = topmost pinned chat).
 *
 * Unlike `order.length - 1 - position`, this mapping is independent of list length,
 * so adding or removing a pinned chat never shifts or collides with other pins'
 * indices when new messages arrive.
 */
export function getPinnedDateByPosition(position) {
  const clamped = Math.min(Math.max(0, position | 0), MAX_PINNED_INDEX);
  return PINNED_DATE_BASE + (MAX_PINNED_INDEX - clamped);
}

/**
 * Full 48-bit dialog sort index for a 0-based top-to-bottom pinned position.
 */
export function getPinnedIndexByPosition(position) {
  return getPinnedDateByPosition(position) * 0x10000;
}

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
