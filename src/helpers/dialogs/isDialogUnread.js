import backend from '@backend';

export default async function isDialogUnread(dialog) {
  if(
    backend.model.dialog.isDialog(dialog) &&
    backend.model.peer.isForum(backend.peers.peek(dialog.peerId)) &&
    !backend.model.dialog.isViewForumAsMessages(dialog)
  ) {
    const forumUnread = await backend.forums.getUnreadCount(dialog.peerId);
    if(forumUnread) {
      return Boolean(forumUnread.count || backend.model.dialog.isUnreadMark(dialog));
    }
  }
  return backend.model.dialog.isUnread(dialog);
}
