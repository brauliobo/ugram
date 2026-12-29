import DialogsPlaceholder from '@helpers/dialogsPlaceholder';
import {fastRaf} from '@helpers/schedulers';

export const HISTORY_SKELETON_DELAY_MS = 180;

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

export function attachHistorySkeleton(bubbles, options = {}) {
  detachHistorySkeleton(bubbles);
  const placeholder = bubbles.historySkeleton = createHistorySkeleton();
  const delay = options.delay ?? HISTORY_SKELETON_DELAY_MS;
  placeholder.canvas?.classList?.add('history-skeleton-canvas');
  const mount = () => {
    if(bubbles.historySkeleton !== placeholder || !bubbles.container) {
      return;
    }
    placeholder.attach({container: bubbles.container, getRectFrom: bubbles.container});
    fastRaf(() => {
      if(bubbles.historySkeleton === placeholder) {
        placeholder.canvas?.classList?.add('is-visible');
      }
    });
  };
  if(delay > 0) {
    const timer = setTimeout(() => {
      if(bubbles.historySkeletonTimer === timer) {
        bubbles.historySkeletonTimer = undefined;
      }
      mount();
    }, delay);
    bubbles.historySkeletonTimer = timer;
  } else {
    mount();
  }
  return placeholder;
}

export function detachHistorySkeleton(bubbles, length = 0) {
  if(bubbles.historySkeletonTimer !== undefined) {
    clearTimeout(bubbles.historySkeletonTimer);
    bubbles.historySkeletonTimer = undefined;
  }
  const placeholder = bubbles.historySkeleton;
  if(!placeholder) return;
  bubbles.historySkeleton = undefined;
  placeholder.detach(length);
  placeholder.remove?.();
}
