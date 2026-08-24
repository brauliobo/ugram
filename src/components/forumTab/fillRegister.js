import apiManagerProxy from '@lib/apiManagerProxy';
import { BotforumTab } from '@components/forumTab/botforumTab';
import { ForumTab } from '@components/forumTab/forumTab';
import { GroupForumTab } from '@components/forumTab/groupForumTab';
import { MonoforumTab } from '@components/forumTab/monoforumTab';
export function fillForumTabRegister() {
    ForumTab.register.addEntry({
        check: (peerId) => {
            var _a;
            const peer = apiManagerProxy.getPeer(peerId);
            return !!((peer === null || peer === void 0 ? void 0 : peer._) === 'channel' && ((_a = peer === null || peer === void 0 ? void 0 : peer.pFlags) === null || _a === void 0 ? void 0 : _a.forum));
        },
        payload: GroupForumTab
    });
    ForumTab.register.addEntry({
        check: (peerId) => {
            var _a;
            const peer = apiManagerProxy.getPeer(peerId);
            return !!((peer === null || peer === void 0 ? void 0 : peer._) === 'channel' && ((_a = peer === null || peer === void 0 ? void 0 : peer.pFlags) === null || _a === void 0 ? void 0 : _a.monoforum));
        },
        payload: MonoforumTab
    });
    ForumTab.register.addEntry({
        check: (peerId) => {
            var _a;
            const peer = apiManagerProxy.getPeer(peerId);
            return !!((peer === null || peer === void 0 ? void 0 : peer._) === 'user' && ((_a = peer === null || peer === void 0 ? void 0 : peer.pFlags) === null || _a === void 0 ? void 0 : _a.bot_forum_view));
        },
        payload: BotforumTab
    });
}
