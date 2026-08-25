import {afterEach, describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
const mocks = vi.hoisted(() => {
    const communityAccessor = () => ({
        _: 'community',
        id: 123,
        pFlags: {},
        title: 'Community'
    });
    communityAccessor.subscribe = vi.fn(() => vi.fn());
    const communityDialogAccessor = () => mocks.communityDialog;
    communityDialogAccessor.subscribe = vi.fn(() => vi.fn());
    return {
        communityDialog: undefined,
        communityDialogAccessor,
        communityAccessor,
        getMessageByPeer: vi.fn()
    };
});
vi.mock('@components/communities/communityAvatar', () => ({
    default: () => <span data-community-avatar="true"/>
}));
vi.mock('@components/communities/communityChildBadge', () => ({
    default: () => <span />
}));
vi.mock('@lib/apiManagerProxy', () => ({
    default: {
        getChat: () => ({title: 'Community'}),
        getPeer: () => ({_: 'channel', pFlags: {}, title: 'Community'}),
        getMessageByPeer: mocks.getMessageByPeer
    }
}));
vi.mock('@lib/langPack', () => ({
    i18n: (key) => document.createTextNode(key)
}));
vi.mock('@stores/communities', () => ({
    communitiesStore: {
        useCommunity: () => mocks.communityAccessor,
        useCommunityDialog: () => mocks.communityDialogAccessor
    },
    useCommunity: () => mocks.communityAccessor,
    useCommunityDialog: () => mocks.communityDialogAccessor
}));
import {createCommunityDialogListElement} from '@components/communities/communityDialog';
function createManager() {
    const destroyCallbacks = [];
    const listEl = document.createElement('a');
    listEl.classList.add('chatlist-chat');
    const lastMessageSpan = document.createElement('span');
    const lastTimeSpan = document.createElement('span');
    const titleSpan = document.createElement('span');
    titleSpan.classList.add('peer-title');
    listEl.append(titleSpan, lastMessageSpan, lastTimeSpan);
    const dialogElement = {
        dom: {
            lastMessageSpan,
            lastTimeSpan,
            listEl
        },
        middlewareHelper: {
            onDestroy: (callback) => destroyCallbacks.push(callback)
        },
        setBadgeState: vi.fn(),
        updateTitle: vi.fn((title) => {
            titleSpan.textContent = title;
        }),
        destroy: vi.fn()
    };
    const manager = {
        addDialogNew: vi.fn((options) => {
            listEl.prepend(options.avatarElement);
            titleSpan.textContent = options.fromName;
            return dialogElement;
        }),
        setLastMessageN: vi.fn().mockResolvedValue(undefined)
    };
    return {destroyCallbacks, dialogElement, manager};
}
afterEach(() => {
    document.body.replaceChildren();
    mocks.communityDialog = undefined;
    vi.clearAllMocks();
});
describe('Community dialog projection', () => {
    it('adapts the ordinary DialogElement instead of defining a custom row', () => {
        var _a;
        const {dialogElement, manager} = createManager();
        const result = createCommunityDialogListElement(manager, 123);
        expect(result).toBe(dialogElement);
        expect(manager.addDialogNew).toHaveBeenCalledWith(expect.objectContaining({
            controlled: true,
            dontSetActive: true,
            fromName: 'Community',
            isMainList: true,
            peerId: 123..toPeerId(true)
        }));
        expect(dialogElement.dom.listEl.tagName).toBe('A');
        expect(dialogElement.dom.listEl.dataset.communityDialog).toBe('true');
        expect(dialogElement.dom.listEl.dataset.communityId).toBe('123');
        expect((_a = dialogElement.dom.listEl.querySelector('.peer-title')) === null || _a === void 0 ? void 0 : _a.textContent).toBe('Community');
        expect(dialogElement.updateTitle).toHaveBeenCalledWith('Community');
        expect(customElements.get('community-dialog-list-element')).toBeUndefined();
        expect(dialogElement.dom.lastMessageSpan.textContent).toBe('Chats');
    });
    it('maps the aggregate preview and badges onto DialogElement APIs', () => {
        const childDialog = {
            _: 'dialog',
            peerId: (-10),
            pFlags: {},
            top_message: 7
        };
        const message = {_: 'message', mid: 7};
        mocks.communityDialog = {
            pFlags: {pinned: true},
            dialogs: [childDialog],
            lastDialogs: [childDialog],
            unreadCount: 2,
            unreadMarked: false,
            unreadMentionsCount: 2,
            unreadReactionsCount: 1,
            unreadPollVotesCount: 1,
            unreadUnmutedCount: 0
        };
        mocks.getMessageByPeer.mockReturnValue(message);
        const {dialogElement, manager} = createManager();
        createCommunityDialogListElement(manager, 123);
        expect(manager.setLastMessageN).toHaveBeenCalledWith({
            dialog: childDialog,
            dialogElement,
            lastMessage: message,
            setMessageId: false,
            subtitlePeerId: childDialog.peerId
        });
        expect(dialogElement.setBadgeState).toHaveBeenCalledWith({
            muted: true,
            pinned: true,
            unread: true,
            unreadText: '2',
            unreadMention: false,
            unreadAvatar: false,
            mentions: true,
            reactions: true,
            pollVotes: true,
            transitionDuration: 0
        });
    });
});
