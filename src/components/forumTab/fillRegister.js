import apiManagerProxy from '@lib/apiManagerProxy';
import {BotforumTab} from '@components/forumTab/botforumTab';
import {ForumTab} from '@components/forumTab/forumTab';
import {GroupForumTab} from '@components/forumTab/groupForumTab';
import {MonoforumTab} from '@components/forumTab/monoforumTab';
import backend from '@backend';

export function fillForumTabRegister() {
  ForumTab.register.addEntry({
    check: (peerId) => {
      const peer = apiManagerProxy.getPeer(peerId);
      return backend.model.peer.isChannel(peer) &&
        !backend.model.peer.isForbidden(peer) &&
        backend.model.peer.isForum(peer);
    },
    payload: GroupForumTab
  });
  ForumTab.register.addEntry({
    check: (peerId) => {
      const peer = apiManagerProxy.getPeer(peerId);
      return backend.model.peer.isMonoforum(peer);
    },
    payload: MonoforumTab
  });
  ForumTab.register.addEntry({
    check: (peerId) => {
      const peer = apiManagerProxy.getPeer(peerId);
      return backend.model.peer.isUser(peer) && backend.model.peer.isBotForumView(peer);
    },
    payload: BotforumTab
  });
}
