import {describe, expect, it} from 'vitest';
import {
  chatPreviewAnchorFromDialogRow,
  getChatPreviewGeometry,
  getChatPreviewUnreadAction,
  resolveChatPreviewBackground
} from '@components/popups/chatPreviewModel';

describe('chat preview model', () => {
  it('anchors to the sidebar edge and preserves the dialog row bounds', () => {
    const column = {getBoundingClientRect: () => ({right: 320})};
    const row = {
      closest: () => column,
      getBoundingClientRect: () => ({bottom: 180, height: 60, left: 12, right: 300, top: 120})
    };
    expect(chatPreviewAnchorFromDialogRow(row)).toEqual({
      bottom: 180,
      left: 12,
      right: 320,
      top: 120,
      x: 320,
      y: 150
    });
  });

  it('fits beside the anchor and flips to its other side near the viewport edge', () => {
    expect(getChatPreviewGeometry({
      anchor: {left: 20, right: 300, x: 300, y: 300},
      mobile: false,
      viewportHeight: 700,
      viewportWidth: 1000
    })).toEqual({height: 540, left: 308, top: 30, width: 432});
    expect(getChatPreviewGeometry({
      anchor: {left: 520, right: 800, x: 800, y: 90},
      mobile: false,
      viewportHeight: 700,
      viewportWidth: 900
    })).toEqual({height: 540, left: 80, top: 8, width: 432});
  });

  it('centers and fits the surface on phone and unanchored viewports', () => {
    expect(getChatPreviewGeometry({
      anchor: {left: 0, right: 390, x: 390, y: 200},
      mobile: true,
      viewportHeight: 844,
      viewportWidth: 390
    })).toEqual({height: 540, left: 8, top: 152, width: 374});
    expect(getChatPreviewGeometry({
      mobile: false,
      viewportHeight: 600,
      viewportWidth: 800
    })).toEqual({height: 540, left: 184, top: 30, width: 432});
  });

  it('selects peer themes without competing wallpaper overrides', () => {
    const theme = {emoticon: '🌙'};
    expect(resolveChatPreviewBackground(
      {theme_emoticon: '🌙', wallpaper: {slug: 'peer'}},
      {themes: [theme]}
    )).toEqual({theme, wallPaper: undefined});
    expect(resolveChatPreviewBackground(
      {wallpaper: {slug: 'peer'}},
      {themes: [theme]}
    )).toEqual({theme: undefined, wallPaper: {slug: 'peer'}});
  });

  it('maps every unread state to the established manager action', () => {
    const peerId = 7;
    expect(getChatPreviewUnreadAction({dialog: {}, isUnread: false, monoforumThreadId: 12, peerId}))
      .toEqual({method: 'markDialogUnread', params: {monoforumThreadId: 12, peerId, read: false}});
    expect(getChatPreviewUnreadAction({dialog: {}, isUnread: true, peerId}))
      .toEqual({method: 'markDialogUnread', params: {peerId, read: true}});
    expect(getChatPreviewUnreadAction({dialog: {top_message: 44}, isUnread: true, peerId, threadId: 9}))
      .toEqual({method: 'readHistory', params: {maxId: 44, peerId, threadId: 9}});
    expect(getChatPreviewUnreadAction({dialog: {}, isUnread: false, peerId}))
      .toEqual({method: 'markDialogUnread', params: {peerId}});
    expect(getChatPreviewUnreadAction({dialog: {}, isUnread: false, peerId, threadId: 9})).toBeUndefined();
  });
});
