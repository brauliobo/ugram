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
import { createEditContactController, isEditContactDirty, loadEditContactData, shouldSharePhone } from '@components/vueTabs/editContactModel';
function createUser() {
    return {
        _: 'user',
        id: 7,
        access_hash: 1,
        first_name: 'Initial',
        last_name: 'Contact',
        phone: '15551234567',
        pFlags: {}
    };
}
function createFullUser(note) {
    return {
        _: 'userFull',
        id: 7,
        about: '',
        settings: { _: 'peerSettings' },
        pFlags: {},
        note
    };
}
function createManagers(overrides = {}) {
    const managers = {
        usersManager: {
            isContact: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return true; })),
            getUser: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return createUser(); })),
            addContact: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; })),
            deleteContacts: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; }))
        },
        privacyManager: {
            getPrivacy: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return []; }))
        },
        profileManager: {
            getProfile: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return createFullUser(); })),
            refreshFullPeer: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; })),
            updateUserNote: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; })),
            uploadContactProfilePhoto: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; }))
        },
        notificationsManager: {
            isPeerLocalMuted: vi.fn(() => false),
            isMuted: vi.fn(() => false)
        },
        messagesManager: {
            togglePeerMute: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; }))
        }
    };
    return Object.assign(Object.assign({}, managers), overrides);
}
function loadData(managers_1) {
    return __awaiter(this, arguments, void 0, function* (managers, peerId = 7..toPeerId(false)) {
        return loadEditContactData(peerId, managers);
    });
}
describe('editContactModel', () => {
    it('loads contact state and distinguishes a phone-sharing exception', () => __awaiter(void 0, void 0, void 0, function* () {
        const managers = createManagers({
            privacyManager: {
                getPrivacy: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return [{ _: 'privacyValueDisallowAll' }]; }))
            },
            usersManager: {
                isContact: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return false; })),
                getUser: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return createUser(); })),
                addContact: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; })),
                deleteContacts: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; }))
            }
        });
        const data = yield loadData(managers);
        expect(data).toMatchObject({
            userId: 7,
            isNew: true,
            originalFirstName: '',
            originalLastName: '',
            notificationsEnabled: true
        });
        expect(shouldSharePhone(data)).toBe(true);
        expect(managers.privacyManager.getPrivacy).toHaveBeenCalledWith('inputPrivacyKeyPhoneNumber');
    }));
    it('saves changed contact fields and note through domain managers', () => __awaiter(void 0, void 0, void 0, function* () {
        const managers = createManagers();
        const data = yield loadData(managers);
        const close = vi.fn();
        const controller = createEditContactController({ managers, data, close });
        const note = { _: 'textWithEntities', text: 'private note', entities: [] };
        expect(isEditContactDirty({ firstName: 'Initial', lastName: 'Contact' }, data)).toBe(false);
        expect(yield controller.save({ firstName: 'Updated', lastName: 'Contact', note }, data)).toBe(true);
        expect(managers.usersManager.addContact).toHaveBeenCalledWith(7, 'Updated', 'Contact', '15551234567', undefined);
        expect(managers.profileManager.updateUserNote).toHaveBeenCalledWith(7, note);
        expect(close).toHaveBeenCalledOnce();
    }));
    it('does not call save managers for an unchanged contact and handles mute/delete actions', () => __awaiter(void 0, void 0, void 0, function* () {
        const managers = createManagers();
        const data = yield loadData(managers);
        const controller = createEditContactController({ managers, data, close: vi.fn() });
        expect(yield controller.save({ firstName: 'Initial', lastName: 'Contact' }, data)).toBe(false);
        yield controller.toggleNotifications();
        expect(yield controller.deleteContact()).toBe(true);
        expect(managers.usersManager.addContact).not.toHaveBeenCalled();
        expect(managers.messagesManager.togglePeerMute).toHaveBeenCalledWith({ peerId: data.peerId });
        expect(managers.usersManager.deleteContacts).toHaveBeenCalledWith([7]);
    }));
    it('stops manager work after disposal', () => __awaiter(void 0, void 0, void 0, function* () {
        const managers = createManagers();
        const data = yield loadData(managers);
        const controller = createEditContactController({ managers, data, close: vi.fn() });
        controller.dispose();
        expect(yield controller.save({ firstName: 'Updated', lastName: 'Contact' }, data)).toBe(false);
        expect(yield controller.deleteContact()).toBe(false);
        yield controller.toggleNotifications();
        expect(managers.usersManager.addContact).not.toHaveBeenCalled();
        expect(managers.usersManager.deleteContacts).not.toHaveBeenCalled();
        expect(managers.messagesManager.togglePeerMute).not.toHaveBeenCalled();
    }));
});
