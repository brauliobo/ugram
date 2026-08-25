var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {createSignal} from 'solid-js';
import {render} from 'solid-js/web';
import {afterEach, describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
const mocks = vi.hoisted(() => ({
    onAdd: vi.fn(),
    onOpenCommunity: vi.fn(),
    onRemove: vi.fn(() => Promise.resolve())
}));
vi.mock('@components/buttonTsx', () => ({
    default: (props) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.testid = props.text;
        button.textContent = props.text || '';
        button.addEventListener('click', props.onClick);
        return button;
    }
}));
vi.mock('@components/communities/communityPeerDialogList', () => ({
    CommunityDialogList: (props) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.testid = 'community-dialog';
        button.addEventListener('click', () => props.onClick(props.communities[0]));
        return button;
    }
}));
vi.mock('@components/rowTsx', () => {
    let active;
    const Row = (props) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.addEventListener('click', props.clickable);
        const previous = active;
        active = button;
        props.children?.();
        active = previous;
        return button;
    };
    Row.Icon = () => {
        const icon = document.createElement('span');
        active?.append(icon);
        return icon;
    };
    Row.Title = (props) => {
        const title = document.createElement('span');
        title.append(props.children);
        active?.append(title);
        return title;
    };
    return {default: Row};
});
vi.mock('@lib/langPack', () => ({
    i18n: (key) => document.createTextNode(key)
}));
import CommunityLinkSection from '@components/communities/communityLinkSection';
describe('CommunityLinkSection', () => {
    let dispose;
    afterEach(() => {
        dispose === null || dispose === void 0 ? void 0 : dispose();
        dispose = undefined;
        document.body.replaceChildren();
        vi.clearAllMocks();
    });
    it('uses Section and reacts to the linked Community id', () => __awaiter(void 0, void 0, void 0, function* () {
        const communityId = 30;
        const community = {
            _: 'community',
            id: communityId.toPeerId(true),
            pFlags: {},
            title: 'Test Community'
        };
        const [linkedCommunityId, setLinkedCommunityId] = createSignal();
        const container = document.createElement('div');
        document.body.append(container);
        dispose = render(() => (<CommunityLinkSection linkedCommunityId={linkedCommunityId()} communities={[community]} middleware={{}} caption="Community.Description" addIcon="newgroup" addText="Community.AddGroup" removeText="Community.RemoveGroup" onAdd={mocks.onAdd} onOpenCommunity={mocks.onOpenCommunity} onRemove={mocks.onRemove}/>), container);
        expect(container.querySelector('.sidebar-left-section-container')).not.toBeNull();
        expect(container.textContent).toContain('Community.AddGroup');
        setLinkedCommunityId(communityId);
        yield vi.waitFor(() => {
            expect(container.querySelector('[data-testid="community-dialog"]'))
                .not.toBeNull();
            expect(container.textContent).toContain('Community.RemoveGroup');
        });
        container.querySelector('[data-testid="community-dialog"]').click();
        expect(mocks.onOpenCommunity).toHaveBeenCalledWith(communityId);
    }));
});
