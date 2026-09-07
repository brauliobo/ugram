import {describe, expect, it} from 'vitest';
import {HISTORY_SKELETON_SIZES, createHistorySkeleton} from './historySkeleton';

describe('history skeleton', () => {
  it('reuses DialogsPlaceholder with chat-sized geometry', () => {
    const placeholder = createHistorySkeleton();
    expect(placeholder.avatarSize).toBe(HISTORY_SKELETON_SIZES.avatarSize);
    expect(placeholder.totalHeight).toBe(HISTORY_SKELETON_SIZES.totalHeight);
    expect(placeholder.canvas).toBeTruthy();
  });
});
