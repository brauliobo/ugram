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

  it('paints custom folders from stamped indexes and respects localId indexKey overrides', () => {
    const store = createDialogsStore();
    store.reconcileDialog(101, {_: 'dialog', folder_id: 0, index_0: 20, index_4: 30, peerId: 101});
    store.reconcileDialog(102, {_: 'dialog', folder_id: 0, index_0: 10, index_12: 25, peerId: 102});
    store.reconcileDialog(103, {_: 'dialog', folder_id: 0, index_0: 5, index_5: 15, peerId: 103});
    expect(store.getFolderDialogs(5).map(({peerId}) => peerId)).toEqual([103]);
    // Folder with server id=12 and localId=4 ('index_4') must not read another folder's localId=12 ('index_12').
    expect(store.getFolderDialogs(12, undefined, 'index_4').map(({peerId}) => peerId)).toEqual([101]);
    expect(store.getFolderDialogs(3, undefined, 'index_12').map(({peerId}) => peerId)).toEqual([102]);
  });

  it('mirrors forum, saved and monoforum lists', () => {
    const store = createDialogsStore();
    store.reconcileDialogList('topics', '201_3', {_: 'forumTopic', id: 3, index_0: 9, peerId: 201, unread_count: 2});
    store.reconcileDialogList('saved', '77', {_: 'savedDialog', savedPeerId: 77, index_0: 4});
    store.reconcileDialogList('monoforum', '9_8', {_: 'monoForumDialog', parentPeerId: 9, peerId: 8, index_0: 6});
    expect(store.getForumTopics(201).map(({id}) => id)).toEqual([3]);
    expect(store.getSavedDialogs().map(({savedPeerId}) => savedPeerId)).toEqual([77]);
    expect(store.getMonoforumDialog(9, 8).peerId).toBe(8);
  });
});
