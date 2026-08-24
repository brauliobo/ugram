var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@helpers/peerIdPolyfill';
const mocks = vi.hoisted(() => ({
    confirmationPopup: vi.fn(() => Promise.resolve()),
    openAdd: vi.fn(),
    openCommunity: vi.fn(),
    sectionProps: undefined,
    setUser: undefined,
    toastNew: vi.fn()
}));
vi.mock('@components/communities/communityLinkSection', () => ({
    default: (props) => {
        mocks.sectionProps = props;
        return (<div data-linked-community-id={props.linkedCommunityId || ''}>
        <button type="button" data-testid="add" onClick={props.onAdd}/>
        <button type="button" data-testid="open" onClick={() => props.onOpenCommunity(props.linkedCommunityId)}/>
        <button type="button" data-testid="remove" onClick={() => props.onRemove(props.linkedCommunityId)}/>
      </div>);
    }
}));
vi.mock('@components/confirmationPopup', () => ({
    default: mocks.confirmationPopup
}));
vi.mock('@components/solidJsTabs/tabs', () => ({
    AppAddGroupToCommunityTab: class {
    }
}));
vi.mock('@components/toast', () => ({
    toastNew: mocks.toastNew
}));
vi.mock('@lib/appDialogsManager', () => ({
    default: {
        toggleForumTabByPeerId: mocks.openCommunity
    }
}));
vi.mock('@stores/peers', () => __awaiter(void 0, void 0, void 0, function* () {
    const { createSignal } = yield import('solid-js');
    const [user, setUser] = createSignal();
    mocks.setUser = setUser;
    return {
        useUser: () => user
    };
}));
import EditBotCommunitySection from '@components/communities/editBotCommunitySection';
describe('EditBotCommunitySection', () => {
    let container;
    let dispose;
    let getJoinedCommunities;
    let getChatFull;
    let tab;
    let togglePeerLink;
    beforeEach(() => {
        vi.clearAllMocks();
        container = document.createElement('div');
        document.body.append(container);
        getJoinedCommunities = vi.fn();
        getChatFull = vi.fn().mockResolvedValue(undefined);
        togglePeerLink = vi.fn().mockResolvedValue(undefined);
        tab = {
            managers: {
                appProfileManager: { getChatFull },
                appCommunitiesManager: {
                    getJoinedCommunities,
                    togglePeerLink
                }
            },
            middlewareHelper: {
                get: () => (() => true)
            },
            slider: {
                createTab: vi.fn(() => ({ open: mocks.openAdd }))
            }
        };
    });
    afterEach(() => {
        dispose === null || dispose === void 0 ? void 0 : dispose();
        dispose = undefined;
        document.body.replaceChildren();
    });
    it('reacts to the bot link and delegates add, open and remove actions', () => __awaiter(void 0, void 0, void 0, function* () {
        const botId = 10;
        const peerId = botId.toPeerId(false);
        const communityId = 20;
        const initialUser = {
            _: 'user',
            id: botId,
            pFlags: { bot: true, bot_can_edit: true },
            first_name: 'Test Bot'
        };
        const linkedUser = Object.assign(Object.assign({}, initialUser), { linked_community_id: communityId.toPeerId(true) });
        const community = {
            _: 'community',
            id: communityId.toPeerId(true),
            pFlags: {},
            title: 'Test Community'
        };
        getJoinedCommunities.mockResolvedValue([community]);
        mocks.setUser(initialUser);
        dispose = render(() => (<EditBotCommunitySection tab={tab} peerId={peerId} initialUser={initialUser} initialCommunities={[]}/>), container);
        container.querySelector('[data-testid="add"]').click();
        expect(mocks.openAdd).toHaveBeenCalledWith({ peerId });
        mocks.setUser(linkedUser);
        yield vi.waitFor(() => {
            var _a;
            expect(getJoinedCommunities).toHaveBeenCalledWith(true);
            expect((_a = container.firstElementChild) === null || _a === void 0 ? void 0 : _a.getAttribute('data-linked-community-id')).toBe(String(communityId));
        });
        expect(getChatFull).toHaveBeenCalledWith(communityId);
        container.querySelector('[data-testid="open"]').click();
        expect(mocks.openCommunity).toHaveBeenCalledWith(communityId.toPeerId(true), true, false);
        container.querySelector('[data-testid="remove"]').click();
        yield vi.waitFor(() => {
            expect(togglePeerLink).toHaveBeenCalledWith({
                communityId,
                peerId,
                action: 'deleted'
            });
        });
        expect(mocks.confirmationPopup).toHaveBeenCalledWith(expect.objectContaining({
            descriptionLangArgs: ['Test Bot']
        }));
        expect(mocks.toastNew).toHaveBeenCalledWith({
            langPackKey: 'Community.BotRemoved'
        });
    }));
});
