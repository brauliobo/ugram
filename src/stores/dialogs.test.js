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

  it('memoizes folder dialogs and per-peer forum topics and notifies via peerIdsSet', () => {
    const store = createDialogsStore();
    store.reconcileDialogs({
      101: {_: 'dialog', folder_id: 0, index_0: 20, peerId: 101, unread_count: 1},
      102: {_: 'dialog', folder_id: 0, index_0: 10, peerId: 102, unread_count: 0}
    });

    const firstFolderRead = store.getFolderDialogs(0);
    expect(store.getFolderDialogs(0)).toBe(firstFolderRead);

    // Unrelated folderLoaded or topic updates do not invalidate folder dialogs cache
    store.setFolderLoaded(0, true);
    store.reconcileDialogList('topics', '201_1', {_: 'forumTopic', id: 1, index_0: 5, peerId: 201});
    store.reconcileDialogList('topics', '201_2', {_: 'forumTopic', id: 2, index_0: 15, peerId: 201});
    store.reconcileDialogList('topics', '201_3', {_: 'forumTopic', id: 3, index_0: 25, peerId: 201, pFlags: {hidden: true}});
    store.reconcileDialogList('topics', '202_1', {_: 'forumTopic', id: 1, index_0: 50, peerId: 202});
    expect(store.getFolderDialogs(0)).toBe(firstFolderRead);

    const topics201 = store.getForumTopics(201);
    expect(topics201.map(({id}) => id)).toEqual([2, 1]);
    expect(store.getForumTopics(201)).toBe(topics201);

    // Deleting a topic invalidates only that peer's cache
    const topics202 = store.getForumTopics(202);
    store.reconcileDialogList('topics', '201_2', undefined);
    expect(store.getForumTopics(201).map(({id}) => id)).toEqual([1]);
    expect(store.getForumTopics(202)).toBe(topics202);

    // Dialog accessor uses O(1) peerIdsSet and ignores unrelated peers in batch
    let calls101 = 0;
    let calls102 = 0;
    store.getDialogAccessor(101).subscribe(() => calls101++);
    store.getDialogAccessor(102).subscribe(() => calls102++);
    store.reconcileDialogs({
      101: {_: 'dialog', folder_id: 0, index_0: 30, peerId: 101, unread_count: 5},
      102: {_: 'dialog', folder_id: 0, index_0: 10, peerId: 102, unread_count: 0}
    });
    expect(calls101).toBe(1);
    expect(calls102).toBe(0);
    expect(store.getFolderDialogs(0)).not.toBe(firstFolderRead);
  });
});
