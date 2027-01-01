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
