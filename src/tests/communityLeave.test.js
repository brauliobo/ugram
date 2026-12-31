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
    confirm: vi.fn(),
    getPeerTitle: vi.fn(),
    leaveCommunity: vi.fn(),
    toast: vi.fn()
}));
vi.mock('@components/confirmationPopup', () => ({
    default: mocks.confirm
}));
vi.mock('@components/toast', () => ({
    toastNew: mocks.toast
}));
vi.mock('@components/wrappers/getPeerTitle', () => ({
    default: mocks.getPeerTitle
}));
import leaveCommunityWithConfirmation, { canLeaveCommunity } from '@components/communities/leaveCommunity';
import {mockBackend} from '@/tests/helpers/mockBackend';
describe('Community leave flow', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.confirm.mockResolvedValue(undefined);
        mocks.getPeerTitle.mockResolvedValue('QA Community');
        mocks.leaveCommunity.mockResolvedValue(undefined);
    });
    it('allows joined non-creators, including admins, to leave', () => {
        expect(canLeaveCommunity({
            _: 'community',
            id: 1,
            access_hash: '1',
            title: 'Community',
            photo: { _: 'chatPhotoEmpty' },
            date: 1,
            pFlags: {}
        })).toBe(true);
        expect(canLeaveCommunity({
            _: 'community',
            id: 1,
            access_hash: '1',
            title: 'Community',
            photo: { _: 'chatPhotoEmpty' },
            date: 1,
            pFlags: {},
            admin_rights: {
                _: 'chatAdminRights',
                pFlags: { change_info: true }
            }
        })).toBe(true);
        expect(canLeaveCommunity({
            _: 'community',
            id: 1,
            access_hash: '1',
            title: 'Community',
            photo: { _: 'chatPhotoEmpty' },
            date: 1,
            pFlags: { creator: true }
        })).toBe(false);
        expect(canLeaveCommunity({
            _: 'community',
            id: 1,
            access_hash: '1',
            title: 'Community',
            photo: { _: 'chatPhotoEmpty' },
            date: 1,
            pFlags: { left: true }
        })).toBe(false);
    });
    it('confirms with a danger action and leaves only the Community', () => __awaiter(void 0, void 0, void 0, function* () {
        const managers = ((__m) => { mockBackend({chats: {...__m.appChatsManager}}); return __m; })({
            appChatsManager: {
                leave: mocks.leaveCommunity
            }
        });
        yield expect(leaveCommunityWithConfirmation({
            communityId: 123,
            managers
        })).resolves.toBe(true);
        expect(mocks.confirm).toHaveBeenCalledWith({
            titleLangKey: 'Community.Leave',
            descriptionLangKey: 'Community.LeaveConfirm',
            descriptionLangArgs: ['QA Community'],
            button: {
                langKey: 'Community.Leave',
                isDanger: true
            }
        });
        expect(mocks.leaveCommunity).toHaveBeenCalledWith(123);
    }));
    it('does not leave after canceling the confirmation', () => __awaiter(void 0, void 0, void 0, function* () {
        mocks.confirm.mockRejectedValue(undefined);
        yield expect(leaveCommunityWithConfirmation({
            communityId: 123,
            managers: ((__m) => { mockBackend({chats: {...__m.appChatsManager}}); return __m; })({
                appChatsManager: {
                    leave: mocks.leaveCommunity
                }
            })
        })).resolves.toBe(false);
        expect(mocks.leaveCommunity).not.toHaveBeenCalled();
    }));
    it('reports a failed leave without closing the surface', () => __awaiter(void 0, void 0, void 0, function* () {
        const error = new Error('LEAVE_FAILED');
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => { });
        mocks.leaveCommunity.mockRejectedValue(error);
        yield expect(leaveCommunityWithConfirmation({
            communityId: 123,
            managers: ((__m) => { mockBackend({chats: {...__m.appChatsManager}}); return __m; })({
                appChatsManager: {
                    leave: mocks.leaveCommunity
                }
            })
        })).resolves.toBe(false);
        expect(consoleError).toHaveBeenCalledWith('leave community error', error);
        expect(mocks.toast).toHaveBeenCalledWith({
            langPackKey: 'Error.AnError'
        });
        consoleError.mockRestore();
    }));
});
