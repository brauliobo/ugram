var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import '@helpers/peerIdPolyfill';
import { createNewGroupController, validateNewGroupFields } from '@components/vueTabs/newGroupModel';
describe('newGroupModel', () => {
    it('requires a title and a resolved location only for nearby groups', () => {
        expect(validateNewGroupFields('', false)).toEqual({
            titleValid: false,
            locationValid: true,
            canSubmit: false
        });
        expect(validateNewGroupFields('Group', false)).toEqual({
            titleValid: true,
            locationValid: true,
            canSubmit: true
        });
        expect(validateNewGroupFields('Nearby', true, '', 1, 2)).toMatchObject({
            titleValid: true,
            locationValid: false,
            canSubmit: false
        });
        expect(validateNewGroupFields('Nearby', true, 'Recife', 1, 2).canSubmit).toBe(true);
    });
    it('creates a group, uploads an avatar, invokes callbacks, and opens the chat', () => __awaiter(void 0, void 0, void 0, function* () {
        const inputFile = { _: 'inputFile', id: 2, parts: 1, name: 'avatar.jpg', md5_checksum: '' };
        const upload = {
            file: () => Promise.resolve(inputFile)
        };
        const createChat = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return ({ chatId: 42, missingInvitees: [] }); }));
        const editPhoto = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return true; }));
        const onCreate = vi.fn();
        const openChat = vi.fn();
        const close = vi.fn();
        const missingInvitees = vi.fn();
        const controller = createNewGroupController({
            managers: {
                createChat,
                createChannel: vi.fn(),
                inviteToChannel: vi.fn(),
                editPhoto
            },
            handleChannelsTooMuch: (getPromise) => getPromise(),
            navigation: { openChat },
            onCreate,
            close,
            openAfter: true,
            handleMissingInvitees: missingInvitees
        });
        expect(yield controller.submit({
            title: 'Friends',
            userIds: [11, 12],
            uploadAvatar: upload,
            isGeoChat: false,
            asChannel: false
        })).toBe(true);
        yield vi.waitFor(() => expect(editPhoto).toHaveBeenCalledWith(42, inputFile));
        expect(createChat).toHaveBeenCalledWith('Friends', [11, 12]);
        expect(onCreate).toHaveBeenCalledWith(42);
        expect(close).toHaveBeenCalledOnce();
        expect(openChat).toHaveBeenCalledWith(42);
        expect(missingInvitees).toHaveBeenCalledWith(42, []);
        expect(controller.isSubmitting()).toBe(false);
    }));
    it('creates a megagroup and invites the selected peers', () => __awaiter(void 0, void 0, void 0, function* () {
        const createChannel = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return 99; }));
        const inviteToChannel = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return []; }));
        const controller = createNewGroupController({
            managers: {
                createChat: vi.fn(),
                createChannel,
                inviteToChannel,
                editPhoto: vi.fn()
            },
            handleChannelsTooMuch: (getPromise) => getPromise(),
            close: vi.fn(),
            openAfter: false,
            handleMissingInvitees: vi.fn()
        });
        expect(yield controller.submit({
            title: 'Community',
            userIds: [11],
            isGeoChat: false,
            asChannel: true
        })).toBe(true);
        expect(createChannel).toHaveBeenCalledWith({ megagroup: true, title: 'Community', about: '' });
        expect(inviteToChannel).toHaveBeenCalledWith(99, [11]);
    }));
});
