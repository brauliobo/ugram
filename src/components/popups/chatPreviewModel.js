import backend from '@backend';

export const CHAT_PREVIEW_WIDTH = 432;
export const CHAT_PREVIEW_HEIGHT = 540;
export const CHAT_PREVIEW_MARGIN = 8;

export function chatPreviewAnchorFromDialogRow(row) {
  const rect = row.getBoundingClientRect();
  const column = row.closest('#column-left, .sidebar-left');
  const columnRight = column?.getBoundingClientRect().right ?? rect.right;
  return {
    x: columnRight,
    y: rect.top + rect.height / 2,
    left: rect.left,
    right: columnRight,
    top: rect.top,
    bottom: rect.bottom
  };
}

function anchorGeometry(anchor, viewportWidth, viewportHeight) {
  if(!anchor) {
    return {
      x: viewportWidth / 2,
      y: viewportHeight / 2,
      left: viewportWidth / 2,
      centered: true
    };
  }
  if(typeof anchor.getBoundingClientRect === 'function') {
    const rect = anchor.getBoundingClientRect();
    return {x: rect.right, y: rect.top + rect.height / 2, left: rect.left};
  }
  if('left' in anchor) return {x: anchor.right, y: anchor.y, left: anchor.left};
  return {x: anchor.x, y: anchor.y, left: anchor.x};
}

export function getChatPreviewGeometry({anchor, mobile, viewportHeight, viewportWidth}) {
  const width = viewportWidth > CHAT_PREVIEW_MARGIN * 2 ?
    Math.min(CHAT_PREVIEW_WIDTH, viewportWidth - CHAT_PREVIEW_MARGIN * 2) : CHAT_PREVIEW_WIDTH;
  const height = viewportHeight > CHAT_PREVIEW_MARGIN * 2 ?
    Math.min(CHAT_PREVIEW_HEIGHT, viewportHeight - CHAT_PREVIEW_MARGIN * 2) : CHAT_PREVIEW_HEIGHT;
  const resolvedAnchor = anchorGeometry(anchor, viewportWidth, viewportHeight);
  let left;
  let top;

  if(mobile || resolvedAnchor.centered) {
    left = Math.max(CHAT_PREVIEW_MARGIN, (viewportWidth - width) / 2);
    top = Math.max(CHAT_PREVIEW_MARGIN, (viewportHeight - height) / 2);
  } else {
    left = resolvedAnchor.x + CHAT_PREVIEW_MARGIN;
    top = resolvedAnchor.y - height / 2;
    const maxLeft = viewportWidth > CHAT_PREVIEW_MARGIN * 2 ?
      viewportWidth - width - CHAT_PREVIEW_MARGIN : Infinity;
    const maxTop = viewportHeight > CHAT_PREVIEW_MARGIN * 2 ?
      viewportHeight - height - CHAT_PREVIEW_MARGIN : Infinity;
    if(left > maxLeft) left = Math.max(CHAT_PREVIEW_MARGIN, resolvedAnchor.left - width - CHAT_PREVIEW_MARGIN);
    if(top < CHAT_PREVIEW_MARGIN) top = CHAT_PREVIEW_MARGIN;
    if(top > maxTop) top = maxTop;
  }

  return {height, left, top, width};
}

export function applyChatPreviewGeometry(container, geometry) {
  for(const [name, value] of Object.entries(geometry)) {
    container.style.setProperty(`--preview-${name}`, `${value}px`);
    container.style[name] = `${value}px`;
  }
  container.style.minWidth = container.style.maxWidth = `${geometry.width}px`;
  container.style.minHeight = container.style.maxHeight = `${geometry.height}px`;
}

export function resolveChatPreviewBackground(fullPeer, accountThemes) {
  if(!fullPeer) return {};
  let wallPaper = fullPeer.wallpaper;
  const emoticon = backend.model.peer.chatThemeEmoji(fullPeer) || fullPeer.theme?.emoticon || wallPaper?.settings?.emoticon;
  const theme = emoticon && accountThemes?.themes?.find((candidate) => candidate.emoticon === emoticon);
  if(theme) wallPaper = undefined;
  return {theme, wallPaper};
}

export function getChatPreviewUnreadAction({dialog, isUnread, monoforumThreadId, peerId, threadId}) {
  if(monoforumThreadId) {
    return {method: 'markDialogUnread', params: {peerId, monoforumThreadId, read: isUnread}};
  }
  if(isUnread && !threadId) return {method: 'markDialogUnread', params: {peerId, read: true}};
  const topMessageId = backend.model.dialog.topMessageId(dialog);
  if(isUnread && topMessageId) {
    return {method: 'readHistory', params: {peerId, maxId: topMessageId, threadId}};
  }
  if(!isUnread && !threadId) return {method: 'markDialogUnread', params: {peerId}};
}
