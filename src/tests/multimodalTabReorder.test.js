import {describe, expect, it} from 'vitest';
import {
  computeDragTabLayout,
  loadTabOrder,
  MULTIMODAL_TAB_ORDER_STORAGE_KEY,
  normalizeTabOrder,
  reorderArray,
  saveTabOrder
} from '@/ugram/multimodal/tabOrder';

describe('multimodal Chrome-style tab reordering', () => {
  const sampleModes = [
    {id: 'telegram'},
    {id: 'x'},
    {id: 'whatsapp'},
    {id: 'reddit'}
  ];

  const sampleRects = [
    {id: 'telegram', left: 0, width: 88},
    {id: 'x', left: 92, width: 48},
    {id: 'whatsapp', left: 144, width: 96},
    {id: 'reddit', left: 244, width: 72}
  ];

  it('normalizes, saves, and loads persisted tab order cleanly', () => {
    const store = new Map();
    const storage = {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, v)
    };

    expect(loadTabOrder(storage, sampleModes)).toEqual(['telegram', 'x', 'whatsapp', 'reddit']);
    saveTabOrder(['whatsapp', 'telegram', 'unknown', 'telegram'], storage, sampleModes);
    expect(JSON.parse(store.get(MULTIMODAL_TAB_ORDER_STORAGE_KEY))).toEqual(['whatsapp', 'telegram', 'x', 'reddit']);
    expect(loadTabOrder(storage, sampleModes)).toEqual(['whatsapp', 'telegram', 'x', 'reddit']);
    expect(normalizeTabOrder(['reddit'], sampleModes)).toEqual(['reddit', 'telegram', 'x', 'whatsapp']);
  });

  it('slides variable-width neighbor tabs smoothly and computes exact pixel-accurate settle offset', () => {
    // Drag telegram (0..88) right across X (92..140, mid=116): center at dx=80 is 44+80=124 > 116
    const right1 = computeDragTabLayout({rects: sampleRects, gap: 4, fromIndex: 0, deltaX: 80});
    expect(right1.targetIndex).toBe(1);
    expect(right1.offsetsById).toEqual({telegram: 0, x: -92, whatsapp: 0, reddit: 0});
    // Settled telegram sits right after X (48 + 4 = 52), ending at 52 + 88 = 140 (4px before whatsapp@144)
    expect(right1.settleDeltaX).toBe(52);

    // Drag reddit (244..316) left across whatsapp (144..240, mid=192) & x (92..140, mid=116)
    const left2 = computeDragTabLayout({rects: sampleRects, gap: 4, fromIndex: 3, deltaX: -180});
    expect(left2.targetIndex).toBe(1);
    expect(left2.offsetsById).toEqual({telegram: 0, x: 76, whatsapp: 76, reddit: 0});
    expect(left2.settleDeltaX).toBe(92 - 244);

    // Clamps cleanly within strip bounds
    const overflowRight = computeDragTabLayout({rects: sampleRects, gap: 4, fromIndex: 0, deltaX: 999});
    expect(overflowRight.clampedDeltaX).toBe((244 + 72) - 88);
    expect(overflowRight.targetIndex).toBe(3);
  });

  it('reorders arrays immutably', () => {
    expect(reorderArray(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(reorderArray(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
    expect(reorderArray(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'b', 'c']);
  });
});
