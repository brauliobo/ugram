import DialogsPlaceholder from '@helpers/dialogsPlaceholder';

export const HISTORY_SKELETON_SIZES = {
  avatarMarginRight: 8,
  avatarSize: 32,
  marginLeft: 16,
  marginVertical: 10,
  noSecondLine: false,
  statusWidth: 0,
  totalHeight: 68
};

export function createHistorySkeleton() {
  return new DialogsPlaceholder(HISTORY_SKELETON_SIZES);
}

export function attachHistorySkeleton(bubbles) {
  detachHistorySkeleton(bubbles);
  const placeholder = bubbles.historySkeleton = createHistorySkeleton();
  placeholder.attach({container: bubbles.container, getRectFrom: bubbles.container});
  return placeholder;
}

export function detachHistorySkeleton(bubbles, length = 0) {
  const placeholder = bubbles.historySkeleton;
  if(!placeholder) return;
  placeholder.detach(length);
  bubbles.historySkeleton = undefined;
}
