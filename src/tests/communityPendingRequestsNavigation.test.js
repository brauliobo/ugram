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
import '@helpers/peerIdPolyfill';
const mocks = vi.hoisted(() => ({
    PendingRequestsTab: class {
    }
}));
vi.mock('@components/solidJsTabs/tabs', () => ({
    AppCommunityPendingRequestsTab: mocks.PendingRequestsTab
}));
import openCommunityPendingRequests from '@components/communities/openCommunityPendingRequests';
describe('openCommunityPendingRequests', () => {
    let closeTabsUntilTab;
    let createTab;
    let open;
    beforeEach(() => {
        closeTabsUntilTab = vi.fn().mockResolvedValue(true);
        open = vi.fn().mockResolvedValue(undefined);
        createTab = vi.fn(() => ({ open }));
    });
    it('slices the stack to an existing tab for the same community', () => __awaiter(void 0, void 0, void 0, function* () {
        const existingTab = new mocks.PendingRequestsTab();
        existingTab.payload = { communityId: 10 };
        const slider = {
            closeTabsUntilTab,
            createTab,
            getHistory: () => [existingTab]
        };
        yield openCommunityPendingRequests({
            slider,
            communityId: 10
        });
        expect(closeTabsUntilTab).toHaveBeenCalledWith(existingTab);
        expect(createTab).not.toHaveBeenCalled();
    }));
    it('opens a tab when only another community has one in the stack', () => __awaiter(void 0, void 0, void 0, function* () {
        const otherTab = new mocks.PendingRequestsTab();
        otherTab.payload = { communityId: 11 };
        const slider = {
            closeTabsUntilTab,
            createTab,
            getHistory: () => [otherTab]
        };
        yield openCommunityPendingRequests({
            slider,
            communityId: 10
        });
        expect(closeTabsUntilTab).not.toHaveBeenCalled();
        expect(createTab).toHaveBeenCalledOnce();
        expect(open).toHaveBeenCalledWith({ communityId: 10 });
    }));
});
