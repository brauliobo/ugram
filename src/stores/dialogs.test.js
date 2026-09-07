import {describe, expect, it} from 'vitest';
import {createDialogsStore} from './dialogs';

describe('dialogs store', () => {
  it('reconciles dialogs and paints a folder page from the snapshot', () => {
    const store = createDialogsStore();
    store.reconcileDialog(101, {_: 'dialog', folder_id: 0, index_0: 20, peerId: 101, unread_count: 2});
    store.reconcileDialog(102, {_: 'dialog', folder_id: 0, index_0: 10, peerId: 102, unread_count: 0});
    store.reconcileDialog(201, {_: 'dialog', folder_id: 1, index_1: 5, peerId: 201});
    expect(store.getFolderDialogs(0).map(({peerId}) => peerId)).toEqual([101, 102]);
    expect(store.getDialog(101).unread_count).toBe(2);
    store.reconcileDialog(101, {_: 'dialog', folder_id: 0, index_0: 20, peerId: 101, unread_count: 3});
    expect(store.getDialog(101).unread_count).toBe(3);
    expect(store.getFolderDialogs(1)).toHaveLength(1);
  });
});
