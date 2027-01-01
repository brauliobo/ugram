import {describe, expect, it} from 'vitest';
import SlicedArray, {SliceEnd} from '@helpers/slicedArray';
import {hasLocalHistoryPaint, readLocalHistoryForRequest, readLocalHistorySlice, readUnreadFromDialog} from './localHistory';

describe('local history', () => {
  it('paints a local slice without a manager hop', () => {
    const history = new SlicedArray();
    history.insertSlice([30, 20, 10]);
    history.first.setEnd(SliceEnd.Bottom);
    const storage = {count: 3, history};
    expect(hasLocalHistoryPaint(storage)).toBe(true);
    const slice = readLocalHistorySlice(storage, {limit: 2});
    expect(slice.history).toEqual([30, 20]);
    expect(slice.isEnd.bottom).toBe(true);
  });

  it('does not claim a paint on an empty unfilled storage', () => {
    const history = new SlicedArray();
    expect(hasLocalHistoryPaint({history})).toBe(false);
    expect(readLocalHistorySlice({history}, {limit: 20})).toBeUndefined();
  });

  it('maps a history request and unread landing from local snapshots', () => {
    const history = new SlicedArray();
    history.insertSlice([30, 20, 10]);
    history.first.setEnd(SliceEnd.Bottom);
    const storage = {count: 3, history, maxId: 30};
    expect(readLocalHistoryForRequest(storage, {limit: 2}).history).toEqual([30, 20]);
    expect(readUnreadFromDialog({read_inbox_max_id: 10, top_message: 30, unread_count: 4}, storage).readMaxId).toBe(10);
    expect(readUnreadFromDialog({read_inbox_max_id: 30, top_message: 30, unread_count: 0}, storage).readMaxId).toBe(0);
  });
});
