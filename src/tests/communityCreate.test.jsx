var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import '@helpers/peerIdPolyfill';
import { getMiddleware } from '@helpers/middleware';
const mocks = vi.hoisted(() => ({
    tab: undefined,
    createCommunity: vi.fn(),
    editDefaultBannedRightsMode: vi.fn(),
    editPhoto: vi.fn(),
    editTitle: vi.fn(),
    togglePeerLink: vi.fn(),
    createTab: vi.fn(),
    getTab: vi.fn(),
    sliceTabsUntilTab: vi.fn(),
    openEdit: vi.fn(),
    toast: vi.fn()
}));
vi.mock('@lib/langPack', () => ({
    i18n: (key) => document.createTextNode(key)
}));
vi.mock('@components/avatarEdit', () => ({
    default: class {
        constructor() {
            this.container = document.createElement('div');
            this.container.append(document.createElement('canvas'));
        }
        clear() { }
    }
}));
vi.mock('@components/buttonTsx', () => ({
    default: (props) => (<button type="button" data-testid="create" disabled={props.disabled} onClick={props.onClick}>
      {props.text}
    </button>)
}));
vi.mock('@components/inputFieldTsx', () => ({
    InputFieldTsx: (props) => (<input name={props.name} maxLength={props.maxLength} value={props.value} onInput={(event) => props.onRawInput(event.currentTarget.value)}/>)
}));
vi.mock('@components/section', () => ({
    default: (props) => <section>{props.children}</section>
}));
vi.mock('@components/toast', () => ({
    toastNew: mocks.toast
}));
vi.mock('@components/solidJsTabs/superTabProvider', () => ({
    useSuperTab: () => [mocks.tab]
}));
vi.mock('@components/solidJsTabs/tabs', () => ({
    AppCommunityChatSettingsTab: Symbol('AppCommunityChatSettingsTab'),
    AppCreateCommunityTab: Symbol('AppCreateCommunityTab'),
    AppEditChatTab: Symbol('AppEditChatTab'),
    AppEditCommunityTab: Symbol('AppEditCommunityTab')
}));
vi.mock('@components/communities/communityAvatar', () => ({
    default: () => <div />,
    CommunityAvatarEditor: () => <div />
}));
vi.mock('@components/communities/communityShared', () => ({
    CommunityRadioOption: (props) => (<button type="button" onClick={() => props.onSelect(props.value)}>
      {props.value}
    </button>),
    communitySharedStyles: {
        root: 'root',
        hero: 'hero',
        editorFields: 'editorFields',
        primaryButton: 'primaryButton'
    }
}));
vi.mock('@components/communities/communityPeerDialogList', () => ({
    default: (props) => (<button type="button" data-testid="source-chat" onClick={(event) => { var _a; return (_a = props.onClick) === null || _a === void 0 ? void 0 : _a.call(props, props.items[0], event); }}/>)
}));
import CreateCommunity from '@components/communities/createCommunity';
describe('CreateCommunity', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.createCommunity.mockResolvedValue(123);
        mocks.editDefaultBannedRightsMode.mockResolvedValue(undefined);
        mocks.editPhoto.mockResolvedValue(undefined);
        mocks.editTitle.mockResolvedValue(undefined);
        mocks.togglePeerLink.mockResolvedValue({ status: 'linked' });
        mocks.openEdit.mockResolvedValue(undefined);
        mocks.createTab.mockReturnValue({ open: mocks.openEdit });
        const middlewareHelper = getMiddleware();
        mocks.tab = {
            payload: {
                peerId: 456..toPeerId(true)
            },
            managers: {
                appCommunitiesManager: {
                    createCommunity: mocks.createCommunity,
                    editDefaultBannedRightsMode: mocks.editDefaultBannedRightsMode,
                    editPhoto: mocks.editPhoto,
                    editTitle: mocks.editTitle,
                    togglePeerLink: mocks.togglePeerLink
                }
            },
            slider: {
                createTab: mocks.createTab,
                getTab: mocks.getTab,
                sliceTabsUntilTab: mocks.sliceTabsUntilTab
            },
            middlewareHelper
        };
    });
    it('opens Edit Community after an ordinary first create', () => __awaiter(void 0, void 0, void 0, function* () {
        const container = document.createElement('div');
        document.body.append(container);
        const dispose = render(() => <CreateCommunity />, container);
        const input = container.querySelector('input[name="community-name"]');
        expect(input.maxLength).toBe(128);
        input.value = 'New Community';
        input.dispatchEvent(new InputEvent('input', { bubbles: true }));
        container.querySelector('[data-testid="create"]').click();
        yield vi.waitFor(() => {
            expect(mocks.openEdit).toHaveBeenCalledWith({ communityId: 123 });
        });
        expect(mocks.createCommunity).toHaveBeenCalledOnce();
        expect(mocks.createCommunity).toHaveBeenCalledWith({
            title: 'New Community',
            peerId: 456..toPeerId(true),
            hidden: false
        });
        expect(mocks.editDefaultBannedRightsMode).toHaveBeenCalledWith(123, 'all');
        expect(mocks.editTitle).not.toHaveBeenCalled();
        expect(mocks.togglePeerLink).not.toHaveBeenCalled();
        expect(mocks.editPhoto).not.toHaveBeenCalled();
        expect(mocks.toast).toHaveBeenCalledOnce();
        expect(mocks.createTab).toHaveBeenCalledOnce();
        dispose();
        container.remove();
    }));
    it('does not continue into edits or navigation after the source tab is destroyed', () => __awaiter(void 0, void 0, void 0, function* () {
        let resolveCreate;
        mocks.createCommunity.mockReturnValue(new Promise((resolve) => {
            resolveCreate = resolve;
        }));
        const container = document.createElement('div');
        document.body.append(container);
        const dispose = render(() => <CreateCommunity />, container);
        const input = container.querySelector('input[name="community-name"]');
        input.value = 'Created in flight';
        input.dispatchEvent(new InputEvent('input', { bubbles: true }));
        container.querySelector('[data-testid="create"]').click();
        yield vi.waitFor(() => {
            expect(mocks.createCommunity).toHaveBeenCalledOnce();
        });
        mocks.tab.middlewareHelper.destroy();
        resolveCreate(123);
        yield Promise.resolve();
        yield Promise.resolve();
        expect(mocks.editDefaultBannedRightsMode).not.toHaveBeenCalled();
        expect(mocks.editPhoto).not.toHaveBeenCalled();
        expect(mocks.editTitle).not.toHaveBeenCalled();
        expect(mocks.togglePeerLink).not.toHaveBeenCalled();
        expect(mocks.toast).not.toHaveBeenCalled();
        expect(mocks.createTab).not.toHaveBeenCalled();
        expect(mocks.openEdit).not.toHaveBeenCalled();
        dispose();
        container.remove();
    }));
    it('finishes creation when changing source visibility creates a request', () => __awaiter(void 0, void 0, void 0, function* () {
        let resolveCreate;
        mocks.createCommunity.mockReturnValue(new Promise((resolve) => {
            resolveCreate = resolve;
        }));
        mocks.togglePeerLink.mockResolvedValue({ status: 'requested' });
        const container = document.createElement('div');
        document.body.append(container);
        const dispose = render(() => <CreateCommunity />, container);
        const input = container.querySelector('input[name="community-name"]');
        input.value = 'Requested Community';
        input.dispatchEvent(new InputEvent('input', { bubbles: true }));
        container.querySelector('[data-testid="create"]').click();
        yield vi.waitFor(() => {
            expect(mocks.createCommunity).toHaveBeenCalledOnce();
        });
        container.querySelector('[data-testid="source-chat"]')
            .click();
        const visibilityPayload = mocks.openEdit.mock.calls[0][0];
        visibilityPayload.onSave('hidden');
        mocks.openEdit.mockClear();
        mocks.createTab.mockClear();
        resolveCreate(123);
        yield vi.waitFor(() => {
            expect(mocks.openEdit).toHaveBeenCalledWith({ communityId: 123 });
        });
        expect(mocks.togglePeerLink).toHaveBeenCalledWith({
            communityId: 123,
            peerId: 456..toPeerId(true),
            action: 'hidden'
        });
        expect(mocks.toast).toHaveBeenCalledWith({
            langPackKey: 'Community.RequestSent'
        });
        expect(mocks.toast).not.toHaveBeenCalledWith({
            langPackKey: 'Error.AnError'
        });
        dispose();
        container.remove();
    }));
});
