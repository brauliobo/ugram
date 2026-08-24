import { ForumTab } from '@components/forumTab/forumTab';
export default function findForumTabByPeerId(history, peerId) {
    return history.find((tab) => {
        return tab instanceof ForumTab && tab.peerId === peerId;
    });
}
