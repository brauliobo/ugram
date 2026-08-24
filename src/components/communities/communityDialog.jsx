import { createEffect, createRoot } from 'solid-js';
import { render } from 'solid-js/web';
import createCommunityAvatarElement from '@components/communities/communityAvatarElement';
import CommunityChildBadge from '@components/communities/communityChildBadge';
import apiManagerProxy from '@lib/apiManagerProxy';
import { i18n } from '@lib/langPack';
import formatNumber from '@helpers/number/formatNumber';
import getDialogMentionBadgeState from '@helpers/dialogMentionBadgeState';
import { useCommunity, useCommunityDialog } from '@stores/communities';
import styles from '@components/communities/communityDialog.module.scss';
export function createCommunityDialogListElement(manager, communityId) {
    var _a;
    const peerId = communityId.toPeerId(true);
    const avatar = createCommunityAvatarElement(communityId, 54);
    const dialogElement = manager.addDialogNew({
        peerId,
        avatarElement: avatar.element,
        controlled: true,
        dontSetActive: true,
        fromName: ((_a = apiManagerProxy.getChat(communityId)) === null || _a === void 0 ? void 0 : _a.title) || '',
        isMainList: true,
        wrapOptions: {}
    });
    const { dom } = dialogElement;
    dom.listEl.dataset.communityDialog = 'true';
    dom.listEl.dataset.communityId = '' + communityId;
    dialogElement.middlewareHelper.onDestroy(avatar.dispose);
    const disposeState = createRoot((dispose) => {
        const community = useCommunity(() => communityId);
        const dialog = useCommunityDialog(() => communityId);
        createEffect(() => {
            var _a;
            void dialogElement.updateTitle(((_a = community()) === null || _a === void 0 ? void 0 : _a.title) || '');
        });
        createEffect(() => {
            var _a;
            const value = dialog();
            const latestDialog = value === null || value === void 0 ? void 0 : value.lastDialogs[0];
            const lastMessage = (latestDialog === null || latestDialog === void 0 ? void 0 : latestDialog.top_message) ?
                apiManagerProxy.getMessageByPeer(latestDialog.peerId, latestDialog.top_message) :
                undefined;
            delete dom.listEl.dataset.mid;
            if (latestDialog) {
                void manager.setLastMessageN({
                    dialog: latestDialog,
                    dialogElement,
                    lastMessage,
                    setMessageId: false,
                    subtitlePeerId: latestDialog.peerId
                });
            }
            else {
                (_a = dom.setLastMessagePromise) === null || _a === void 0 ? void 0 : _a.reject();
                dom.lastMessageSpan.replaceChildren(i18n('Chats', [(value === null || value === void 0 ? void 0 : value.dialogs.length) || 0]));
                dom.lastTimeSpan.replaceChildren();
            }
            const unreadCount = (value === null || value === void 0 ? void 0 : value.unreadCount) || 0;
            const unreadMarked = !!(value === null || value === void 0 ? void 0 : value.unreadMarked);
            const unread = unreadCount > 0 || unreadMarked;
            const { isMention: unreadMention, hasMentionsBadge } = getDialogMentionBadgeState({
                unreadCount,
                unreadMessagesCount: (value === null || value === void 0 ? void 0 : value.unreadMessagesCount) || 0,
                unreadMentionsCount: (value === null || value === void 0 ? void 0 : value.unreadMentionsCount) || 0,
                hasUnreadBadge: unread
            });
            const unreadText = !unread ? undefined :
                unreadCount === 1 && unreadMarked ? '' :
                    unreadMention ? '@' : formatNumber(unreadCount, 1);
            dialogElement.setBadgeState({
                muted: unread && !(value === null || value === void 0 ? void 0 : value.unreadUnmutedCount),
                pinned: !!(value === null || value === void 0 ? void 0 : value.pFlags.pinned),
                unread,
                unreadText,
                unreadMention,
                unreadAvatar: false,
                mentions: hasMentionsBadge,
                reactions: !!(value === null || value === void 0 ? void 0 : value.unreadReactionsCount),
                pollVotes: !!(value === null || value === void 0 ? void 0 : value.unreadPollVotesCount),
                transitionDuration: 0
            });
        });
        return dispose;
    });
    dialogElement.middlewareHelper.onDestroy(disposeState);
    return dialogElement;
}
// The badge sits on EVERY row of the main chat list, so its lifetime is tied to
// the dialog element rather than to DOM connectedness: the virtual list detaches
// and re-attaches rows on every scroll pass, and a custom element would tear the
// reactive root down and rebuild it each time — ~20us per row per pass, ~93% of
// the row's whole mount cost, paid by every user whether or not they are in a
// single community.
export function attachCommunityChildBadge(dialogElement, peerId) {
    const host = document.createElement('div');
    host.classList.add(styles.ChildBadgeHost);
    const dispose = render(() => <CommunityChildBadge peerId={peerId}/>, host);
    dialogElement.middlewareHelper.onDestroy(dispose);
    dialogElement.dom.listEl.append(host);
}
