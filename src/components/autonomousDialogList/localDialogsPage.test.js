import {describe, expect, it} from 'vitest';
import {readForumUnreadCount, readLocalDialogsPage} from './localDialogsPage';

describe('local dialogs page', () => {
  it('pages a local snapshot by index without a manager hop', () => {
    const dialogs = [
      {index_0: 30, peerId: 1},
      {index_0: 20, peerId: 2},
      {index_0: 10, peerId: 3}
    ];
    expect(readLocalDialogsPage(dialogs, {indexKey: 'index_0', limit: 2}).dialogs.map(({peerId}) => peerId)).toEqual([1, 2]);
    expect(readLocalDialogsPage(dialogs, {indexKey: 'index_0', limit: 2, offsetIndex: 30}).dialogs.map(({peerId}) => peerId)).toEqual([2, 3]);
  });

  it('counts forum unread from mirrored topics', () => {
    expect(readForumUnreadCount([
      {notify_settings: {_: 'peerNotifySettings'}, unread_count: 2},
      {notify_settings: {_: 'peerNotifySettings', silent: true}, unread_count: 1},
      {notify_settings: {_: 'peerNotifySettings'}, unread_count: 0}
    ])).toEqual({count: 2, hasUnmuted: true});
  });
});
