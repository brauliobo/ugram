var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {render} from 'solid-js/web';
import {createStore} from 'solid-js/store';
import '@helpers/peerIdPolyfill';
const mocks = vi.hoisted(() => ({
    community: undefined,
    communityDialog: undefined,
    full: undefined,
    peers: {},
    setItems: vi.fn(),
    toggleAsOne: vi.fn(),
    getChatFull: vi.fn(),
    pendingRequests: undefined
}));
vi.mock('@lib/langPack', () => ({
    i18n: (key, args) => document.createTextNode(args ? `${key}:${args.join(',')}` : key)
}));
vi.mock('@lib/apiManagerProxy', () => ({
    default: {
        getPeer: (peerId) => mocks.peers[peerId],
        getMessageByPeer: () => ({date: 1})
    }
}));
vi.mock('@stores/communities', () => ({
    useCommunity: () => () => mocks.community,
    useCommunityDialog: () => () => mocks.communityDialog,
    useCommunityFull: () => () => mocks.full,
    useCommunityPendingRequestsCount: () => () => {
        var _a, _b, _c, _d;
        return (_d = (_b = (_a = mocks.pendingRequests) === null || _a === void 0 ? void 0 : _a.totalCount) !== null && _b !== void 0 ? _b : (_c = mocks.full) === null || _c === void 0 ? void 0 : _c.peer_link_requests_pending) !== null && _d !== void 0 ? _d : 0;
    },
    useCommunityPeerLinkRequests: () => () => mocks.pendingRequests
}));
vi.mock('@helpers/solid/peers', () => ({
    usePeers: () => mocks.peers
}));
vi.mock('@components/checkboxFieldTsx', () => ({
    default: (props) => (<input type="checkbox" data-testid="show-as-one" data-checked={String(props.checked)} checked={props.checked} disabled={props.disabled} onChange={(event) => props.onChange(event.currentTarget.checked)}/>)
}));
vi.mock('@components/rowTsx', () => {
    const Row = (props) => <label class="row">{props.children}</label>;
    Row.CheckboxFieldToggle = (props) => props.children;
    Row.Title = (props) => <span>{props.children}</span>;
    return {default: Row};
});
vi.mock('@components/communities/communityAvatar', () => ({
    default: () => <div data-testid="community-avatar"/>
}));
vi.mock('@components/iconTsx', () => ({
    IconTsx: (props) => (<span class={props.class} data-icon={props.icon}/>)
}));
vi.mock('@components/communities/communityShared', () => ({
    CommunityPendingRequestsRow: (props) => (<button data-testid="pending-requests" onClick={props.onClick}>
      {props.count}
    </button>)
}));
vi.mock('@components/communities/communityPeerDialogList', () => ({
    default: (props) => {
        var _a;
        return (<div data-avatar-size={props.avatarSize} data-community-section={((_a = props.items) === null || _a === void 0 ? void 0 : _a.length) && props.getClass ? '' : undefined}>
      {props.items.map((item) => {
                var _a, _b, _c;
                return (<div data-peer-id={props.getPeerId(item)} onClick={(event) => { var _a; return (_a = props.onClick) === null || _a === void 0 ? void 0 : _a.call(props, item, event); }}>
          <span data-testid="peer-title-accessory">
            {(_a = props.getTitleAccessory) === null || _a === void 0 ? void 0 : _a.call(props, item)}
          </span>
          <span data-testid="peer-subtitle">
            {(_b = props.getSubtitle) === null || _b === void 0 ? void 0 : _b.call(props, item)}
          </span>
          <span data-testid="peer-right">{(_c = props.getRight) === null || _c === void 0 ? void 0 : _c.call(props, item)}</span>
        </div>);
            })}
    </div>);
    }
}));
vi.mock('@components/communities/communityPendingRequest', () => ({
    CommunityPendingRequestRow: (props) => (<div data-testid="pending-request-row">
      {props.request.peer.channel_id}
    </div>),
    createCommunityPendingRequestActions: () => ({
        stage: vi.fn(),
        flush: vi.fn(),
        stagedPeerIds: () => new Set()
    })
}));
vi.mock('@components/communities/communityPendingRequestError', () => ({
    default: vi.fn()
}));
import CommunityChats from '@components/forumTab/communityChats';
let dispose;
afterEach(() => {
    dispose === null || dispose === void 0 ? void 0 : dispose();
    dispose = undefined;
    document.body.replaceChildren();
});
describe('CommunityChats', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.toggleAsOne.mockResolvedValue(undefined);
        mocks.getChatFull.mockResolvedValue(undefined);
        const joinedId = 1..toPeerId(true);
        const viewableId = 2..toPeerId(true);
        const botId = 3;
        const requestableId = 4..toPeerId(true);
        const hiddenId = 5..toPeerId(true);
        mocks.community = {
            _: 'community',
            id: 123,
            pFlags: {},
            title: 'Community'
        };
        mocks.full = {
            linked_peers: [{
                    _: 'communityPeer',
                    pFlags: {},
                    peer: {_: 'peerChannel', channel_id: 1},
                    visible: true
                }, {
                    _: 'communityPeer',
                    pFlags: {can_view_history: true},
                    peer: {_: 'peerChannel', channel_id: 2},
                    visible: true
                }, {
                    _: 'communityPeer',
                    pFlags: {},
                    peer: {_: 'peerUser', user_id: 3},
                    visible: false
                }, {
                    _: 'communityPeer',
                    pFlags: {},
                    peer: {_: 'peerChannel', channel_id: 4},
                    visible: true
                }, {
                    _: 'communityPeer',
                    pFlags: {},
                    peer: {_: 'peerChannel', channel_id: 5},
                    visible: false
                }]
        };
        const [communityDialog] = createStore({
            mutedPeerIds: [joinedId],
            dialogs: [{
                    _: 'dialog',
                    peerId: joinedId,
                    pFlags: {},
                    top_message: 1,
                    index_0: 10
                }]
        });
        mocks.communityDialog = communityDialog;
        mocks.peers = {
            [joinedId]: {
                _: 'channel',
                pFlags: {}
            },
            [viewableId]: {
                _: 'channel',
                pFlags: {left: true}
            },
            [botId]: {
                _: 'user',
                pFlags: {bot: true}
            },
            [requestableId]: {
                _: 'channel',
                pFlags: {left: true, megagroup: true},
                participants_count: 42
            },
            [hiddenId]: {
                _: 'channel',
                pFlags: {left: true, megagroup: true},
                participants_count: 7
            }
        };
        mocks.pendingRequests = undefined;
    });
    it('uses shared Sections and keeps Show as One Chat first', () => __awaiter(void 0, void 0, void 0, function* () {
        var _a, _b;
        const botPeerId = 3;
        const requestablePeerId = 4..toPeerId(true);
        const hiddenPeerId = 5..toPeerId(true);
        const lists = {
            joined: document.createElement('ul'),
            viewable: document.createElement('ul')
        };
        const tab = {
            peerId: 123..toPeerId(true),
            headerAvatar: document.createElement('div'),
            title: document.createElement('div'),
            subtitle: document.createElement('div'),
            toggleAsOne: mocks.toggleAsOne,
            openLinkedChat: vi.fn(),
            openAddChat: vi.fn(),
            openPendingRequests: vi.fn(),
            loadPendingRequests: vi.fn().mockResolvedValue(undefined),
            managers: {
                appProfileManager: {getChatFull: mocks.getChatFull},
                appCommunitiesManager: {
                    togglePeerLinkRequestApproval: vi.fn()
                }
            },
            xd: {
                getList: (kind) => lists[kind],
                setItems: mocks.setItems
            }
        };
        const container = document.createElement('div');
        document.body.append(container);
        dispose = render(() => <CommunityChats tab={tab}/>, container);
        expect(tab.headerAvatar.querySelector('[data-testid="community-avatar"]'))
            .not.toBeNull();
        expect(tab.title.textContent).toBe('Community');
        expect(tab.subtitle.textContent).toBe('Community.ChatsCount:5');
        // no wrapper element around either — it would break the header text-overflow
        expect(tab.title.children).toHaveLength(0);
        expect(tab.subtitle.children).toHaveLength(0);
        const sections = [...container.querySelectorAll('.sidebar-left-section-container')];
        expect(sections).toHaveLength(5);
        expect(sections[0].textContent).toContain('Community.ShowAsOne');
        expect(sections[0].textContent).toContain('Community.ShowAsOneInfo');
        expect(sections.slice(1).map((section) => {
            var _a;
            return (_a = section.querySelector('.sidebar-left-section-name')) === null || _a === void 0 ? void 0 : _a.textContent;
        })).toEqual([
            'Community.ChatsJoined',
            'Community.ChatsVisible',
            'Community.ChatsRequestable',
            'Community.ChatsHidden'
        ]);
        expect(sections[1].contains(lists.joined)).toBe(true);
        expect(sections[2].contains(lists.viewable)).toBe(true);
        expect(mocks.setItems).toHaveBeenCalledWith(expect.arrayContaining([
            expect.objectContaining({
                peerId: 1..toPeerId(true),
                muted: true
            }),
            expect.objectContaining({
                peerId: botPeerId,
                kind: 'viewable'
            })
        ]));
        const projectedItems = mocks.setItems.mock.calls[0][0];
        expect(() => structuredClone(projectedItems[0].dialog)).not.toThrow();
        expect(container.querySelector('h2')).toBeNull();
        expect((_a = container.querySelector(`[data-peer-id="${requestablePeerId}"] [data-testid="peer-subtitle"]`)) === null || _a === void 0 ? void 0 : _a.textContent).toBe('Members:42');
        expect((_b = container.querySelector(`[data-peer-id="${hiddenPeerId}"] [data-testid="peer-subtitle"]`)) === null || _b === void 0 ? void 0 : _b.textContent).toBe('Members:7');
        expect(container.querySelector(`[data-peer-id="${hiddenPeerId}"] ` +
            '[data-testid="peer-title-accessory"] [data-icon="eye2"]')).not.toBeNull();
        expect(container.querySelector(`[data-peer-id="${hiddenPeerId}"] ` +
            '[data-testid="peer-right"] [data-icon="eye2"]')).toBeNull();
        expect(container.querySelector(`[data-peer-id="${requestablePeerId}"] [data-icon="eye2"]`)).toBeNull();
        expect(container.querySelectorAll('[data-avatar-size="abitbigger"]')).toHaveLength(2);
        container.querySelector(`[data-peer-id="${requestablePeerId}"]`).click();
        expect(tab.openLinkedChat).toHaveBeenCalledWith({
            peerId: requestablePeerId,
            kind: 'requestable',
            visible: true
        });
        const addChat = [...container.querySelectorAll('button')].find((button) => {
            return button.textContent.includes('Community.AddChatButton');
        });
        expect(addChat).toBeDefined();
        addChat.click();
        expect(tab.openAddChat).toHaveBeenCalledOnce();
        container.querySelector('[data-testid="show-as-one"]').click();
        yield vi.waitFor(() => {
            expect(mocks.toggleAsOne).toHaveBeenCalledWith(true);
        });
    }));
    it('shows one pending request inline and more as a navigation row', () => {
        mocks.full.peer_link_requests_pending = 1;
        mocks.community.pFlags.creator = true;
        mocks.pendingRequests = {
            loaded: true,
            totalCount: 1,
            requests: [9].map((channelId) => ({
                _: 'communityPeerRequest',
                pFlags: {visible: true},
                peer: {_: 'peerChannel', channel_id: channelId},
                requested_by: 10,
                date: 1
            }))
        };
        const tab = {
            peerId: 123..toPeerId(true),
            headerAvatar: document.createElement('div'),
            title: document.createElement('div'),
            subtitle: document.createElement('div'),
            toggleAsOne: mocks.toggleAsOne,
            openLinkedChat: vi.fn(),
            openAddChat: vi.fn(),
            openPendingRequests: vi.fn(),
            loadPendingRequests: vi.fn().mockResolvedValue(undefined),
            managers: {
                appProfileManager: {getChatFull: mocks.getChatFull},
                appCommunitiesManager: {
                    togglePeerLinkRequestApproval: vi.fn()
                }
            },
            xd: {
                getList: () => document.createElement('ul'),
                setItems: mocks.setItems
            }
        };
        const container = document.createElement('div');
        document.body.append(container);
        dispose = render(() => <CommunityChats tab={tab}/>, container);
        expect(container.querySelectorAll('[data-testid="pending-request-row"]'))
            .toHaveLength(1);
        expect(container.querySelector('[data-testid="pending-requests"]'))
            .toBeNull();
        expect(tab.loadPendingRequests).not.toHaveBeenCalled();
        dispose();
        tab.loadPendingRequests.mockClear();
        mocks.pendingRequests = {
            loaded: true,
            totalCount: 3,
            requests: []
        };
        dispose = render(() => <CommunityChats tab={tab}/>, container);
        const pendingRequests = container.querySelector('[data-testid="pending-requests"]');
        expect(pendingRequests.textContent).toContain('3');
        expect(pendingRequests.querySelector('[data-icon="next"]')).toBeNull();
        pendingRequests.click();
        expect(tab.openPendingRequests).toHaveBeenCalledOnce();
        expect(tab.loadPendingRequests).not.toHaveBeenCalled();
    });
    it('replaces a failed initial load with a retry action', () => __awaiter(void 0, void 0, void 0, function* () {
        mocks.full = undefined;
        mocks.getChatFull
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce(undefined);
        const tab = {
            peerId: 123..toPeerId(true),
            headerAvatar: document.createElement('div'),
            title: document.createElement('div'),
            subtitle: document.createElement('div'),
            managers: {
                appProfileManager: {getChatFull: mocks.getChatFull},
                appCommunitiesManager: {
                    togglePeerLinkRequestApproval: vi.fn()
                }
            },
            xd: {
                getList: () => document.createElement('ul'),
                setItems: mocks.setItems
            }
        };
        const container = document.createElement('div');
        document.body.append(container);
        dispose = render(() => <CommunityChats tab={tab}/>, container);
        yield vi.waitFor(() => {
            expect(container.querySelector('[role="alert"]')).not.toBeNull();
        });
        expect(tab.subtitle.textContent).toBe('Community.Title');
        const retry = [...container.querySelectorAll('button')].find((button) => {
            return button.textContent === 'Community.Retry';
        });
        expect(retry).toBeDefined();
        yield vi.waitFor(() => {
            expect(retry.disabled).toBe(false);
        });
        retry.click();
        yield vi.waitFor(() => {
            expect(mocks.getChatFull).toHaveBeenCalledTimes(2);
            expect(container.querySelector('[role="alert"]')).toBeNull();
            expect(container.querySelector('.preloader')).not.toBeNull();
        });
    }));
});
