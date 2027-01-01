import {DIALOG_LIST_AVATAR_SIZE} from '@components/autonomousDialogList/constants';
import createCommunityAvatarElement from '@components/communities/communityAvatarElement';
import mountCommunityChildBadge from '@components/communities/communityChildBadge';
import {i18n} from '@lib/langPack';
import formatNumber from '@helpers/number/formatNumber';
import getDialogMentionBadgeState from '@helpers/dialogMentionBadgeState';
import {getPeerAccessor} from '@stores/peers';
import {communitiesStore} from '@stores/communities';
import styles from '@components/communities/communityDialog.module.scss';
import backend from '@backend';

export function createCommunityDialogListElement(manager, communityId) {
  const peerId = communityId.toPeerId(true);
  const avatar = createCommunityAvatarElement(communityId, DIALOG_LIST_AVATAR_SIZE);
  const dialogElement = manager.addDialogNew({
    peerId,
    avatarElement: avatar.element,
    controlled: true,
    dontSetActive: true,
    fromName: backend.peers.peek(communityId.toPeerId(true))?.title || '',
    isMainList: true,
    wrapOptions: {}
  });
  const {dom} = dialogElement;
  dom.listEl.dataset.communityDialog = 'true';
  dom.listEl.dataset.communityId = '' + communityId;
  dialogElement.middlewareHelper.onDestroy(avatar.dispose);

  const community = communitiesStore.useCommunity(communityId);
  const dialog = communitiesStore.useCommunityDialog(communityId);
  const updateTitle = () => {
    void dialogElement.updateTitle(community()?.title || '');
  };
  const updateDialog = () => {
    const value = dialog();
    const latestDialog = value?.lastDialogs[0];
    const topMsgId = backend.model.dialog.topMessageId(latestDialog);
    const lastMessage = topMsgId ?
      backend.messages.peek(latestDialog.peerId, topMsgId) :
      undefined;
    delete dom.listEl.dataset.mid;
    if(latestDialog) {
      void manager.setLastMessageN({
        dialog: latestDialog,
        dialogElement,
        lastMessage,
        setMessageId: false,
        subtitlePeerId: latestDialog.peerId
      });
    }
    else {
      dom.setLastMessagePromise?.reject();
      dom.lastMessageSpan.replaceChildren(i18n('Chats', [value?.dialogs.length || 0]));
      dom.lastTimeSpan.replaceChildren();
    }
    const unreadCount = value?.unreadCount || 0;
    const unreadMarked = !!value?.unreadMarked;
    const unread = unreadCount > 0 || unreadMarked;
    const {isMention: unreadMention, hasMentionsBadge} = getDialogMentionBadgeState({
      unreadCount,
      unreadMessagesCount: value?.unreadMessagesCount || 0,
      unreadMentionsCount: value?.unreadMentionsCount || 0,
      hasUnreadBadge: unread
    });
    const unreadText = !unread ? undefined :
      unreadCount === 1 && unreadMarked ? '' :
        unreadMention ? '@' : formatNumber(unreadCount, 1);
    dialogElement.setBadgeState({
      muted: unread && !value?.unreadUnmutedCount,
      pinned: backend.model.dialog.isPinned(value),
      unread,
      unreadText,
      unreadMention,
      unreadAvatar: false,
      mentions: hasMentionsBadge,
      reactions: !!value?.unreadReactionsCount,
      pollVotes: !!value?.unreadPollVotesCount,
      transitionDuration: 0
    });
  };
  const unsubscribeCommunity = community.subscribe(updateTitle);
  const unsubscribeDialog = dialog.subscribe(updateDialog);
  updateTitle();
  updateDialog();
  dialogElement.middlewareHelper.onDestroy(() => {
    unsubscribeCommunity();
    unsubscribeDialog();
  });
  return dialogElement;
}

function mountChildBadge(listEl, peerId, communityId) {
  const host = document.createElement('div');
  host.classList.add(styles.ChildBadgeHost);
  const mount = mountCommunityChildBadge(host, peerId, communityId);
  listEl.append(host);
  return () => {
    mount.unmount();
    host.remove();
  };
}

export function attachCommunityChildBadge(dialogElement, peerId) {
  const peer = getPeerAccessor(peerId);
  let communityId;
  let dispose;
  const update = (value) => {
    const next = backend.model.peer.linkedCommunityId(value);
    if(next === communityId) return;
    dispose?.();
    communityId = next;
    dispose = next && mountChildBadge(dialogElement.dom.listEl, peerId, next);
  };
  const unsubscribe = peer.subscribe(update);
  update(peer());
  dialogElement.middlewareHelper.onDestroy(() => {
    unsubscribe();
    dispose?.();
  });
}
