var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {
    createEditProfileConnectedBotController,
    createEditProfileController,
    createEditProfileUsernameController,
    createEditProfileUsernamesController,
    isEditProfileDirty,
    loadEditProfileData
} from '@components/vueTabs/editProfileModel';
import {mockBackend} from '@/tests/helpers/mockBackend';
function profileData(overrides = {}) {
    return Object.assign({ bioMaxLength: 128, user: {
            _: 'user',
            id: 10,
            first_name: 'Ada',
            last_name: 'Lovelace',
            username: 'ada',
            pFlags: {}
        }, userFull: {
            _: 'userFull',
            about: 'Initial bio',
            pFlags: {}
        } }, overrides);
}
describe('edit profile model', () => {
    it('loads promised profile payload values together', () => __awaiter(void 0, void 0, void 0, function* () {
        const data = yield loadEditProfileData({
            bioMaxLength: Promise.resolve(64),
            user: Promise.resolve(profileData().user),
            userFull: Promise.resolve(profileData().userFull),
            connectedBot: undefined
        });
        expect(data.bioMaxLength).toBe(64);
        expect(data.user.first_name).toBe('Ada');
        expect(data.userFull.about).toBe('Initial bio');
    }));
    it('counts fields, username, channel, and avatar as dirty sources', () => {
        const data = profileData();
        const draft = { firstName: 'Ada', lastName: 'Lovelace', bio: 'Initial bio' };
        expect(isEditProfileDirty(draft, data, false, false, false)).toBe(false);
        expect(isEditProfileDirty(Object.assign(Object.assign({}, draft), { bio: 'Changed' }), data, false, false, false)).toBe(true);
        expect(isEditProfileDirty(draft, data, true, false, false)).toBe(true);
        expect(isEditProfileDirty(draft, data, false, true, false)).toBe(true);
        expect(isEditProfileDirty(draft, data, false, false, true)).toBe(true);
    });
    it('saves all changed profile domains through manager methods and closes once', () => __awaiter(void 0, void 0, void 0, function* () {
        const data = profileData();
        const file = Promise.resolve({ _: 'inputFile', id: 1 });
        const video = Promise.resolve({ _: 'inputFile', id: 2 });
        const uploadAvatar = {
            file: () => file,
            video: () => video,
            videoStartTs: 3
        };
        const managers = ((__m) => { mockBackend({users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}, profile: {...__m.appProfileManager}, business: {...__m.appBusinessManager}}); return __m; })({
            appUsersManager: {
                updateUsername: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { })),
                checkUsername: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return true; }))
            },
            appProfileManager: {
                updateProfile: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { })),
                uploadProfilePhoto: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { })),
                updatePersonalChannel: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { })),
                getProfile: vi.fn(),
                getAdminedPersonalChannels: vi.fn()
            },
            appBusinessManager: { getConnectedBot: vi.fn() }
        });
        const close = vi.fn();
        const onAvatarUpload = vi.fn();
        const controller = createEditProfileController({
            data,
            managers,
            initialPersonalChannelId: 4,
            close,
            onAvatarUpload
        });
        yield expect(controller.save({
            draft: { firstName: 'Ada', lastName: 'Byron', bio: 'Changed' },
            username: 'ada-new',
            usernameChanged: true,
            personalChannelId: 8,
            uploadAvatar
        })).resolves.toBe(true);
        expect(managers.appProfileManager.updateProfile).toHaveBeenCalledWith('Ada', 'Byron', 'Changed');
        expect(managers.appUsersManager.updateUsername).toHaveBeenCalledWith('ada-new');
        expect(managers.appProfileManager.updatePersonalChannel).toHaveBeenCalledWith(8);
        expect(managers.appProfileManager.uploadProfilePhoto).toHaveBeenCalledWith({
            file: yield file,
            video: yield video,
            videoStartTs: 3
        });
        expect(onAvatarUpload).toHaveBeenCalledWith({ file, video });
        expect(close).toHaveBeenCalledOnce();
    }));
    it('does not close or save again after disposal', () => __awaiter(void 0, void 0, void 0, function* () {
        const data = profileData();
        const updateProfile = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { }));
        const close = vi.fn();
        const controller = createEditProfileController({
            data,
            managers: ((__m) => { mockBackend({users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}, profile: {...__m.appProfileManager}, business: {...__m.appBusinessManager}}); return __m; })({
                appUsersManager: { updateUsername: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { })), checkUsername: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return true; })) },
                appProfileManager: {
                    updateProfile,
                    uploadProfilePhoto: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { })),
                    updatePersonalChannel: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { })),
                    getProfile: vi.fn(),
                    getAdminedPersonalChannels: vi.fn()
                },
                appBusinessManager: { getConnectedBot: vi.fn() }
            }),
            initialPersonalChannelId: 0,
            close
        });
        controller.dispose();
        yield expect(controller.save({
            draft: { firstName: 'Changed', lastName: 'Lovelace', bio: 'Initial bio' },
            username: 'ada',
            usernameChanged: false,
            personalChannelId: 0
        })).resolves.toBe(false);
        expect(updateProfile).not.toHaveBeenCalled();
        expect(close).not.toHaveBeenCalled();
    }));
    it('ignores stale connected-bot loads and accepts live updates', () => __awaiter(void 0, void 0, void 0, function* () {
        let resolveFirst = () => { };
        const first = new Promise((resolve) => {
            resolveFirst = resolve;
        });
        const controller = createEditProfileConnectedBotController(first);
        const snapshots = [];
        const unsubscribe = controller.subscribe((snapshot) => snapshots.push(snapshot));
        const secondBot = { _: 'connectedBot', bot_id: 22, date: 1 };
        yield controller.load(Promise.resolve(secondBot));
        resolveFirst(undefined);
        yield Promise.resolve();
        expect(controller.getSnapshot().bot).toBe(secondBot);
        controller.update(undefined);
        expect(controller.getSnapshot()).toMatchObject({ loaded: true, failed: false, bot: undefined });
        expect(snapshots.length).toBeGreaterThan(1);
        unsubscribe();
        controller.dispose();
    }));
    it('validates usernames deterministically and exposes purchasable names', async() => {
        const checkUsername = vi.fn(async(username) => {
            if(username === 'for_sale')
                throw {type: 'USERNAME_PURCHASE_AVAILABLE'};
            return username === 'available_name';
        });
        const controller = createEditProfileUsernameController({
            original: 'ada',
            checkUsername,
            isValid: (value) => value.length >= 5,
            delay: 0
        });
        controller.setValue('bad');
        expect(controller.getSnapshot()).toMatchObject({status: 'invalid', changed: false});
        controller.setValue('available_name');
        await controller.checkNow();
        expect(controller.getSnapshot()).toMatchObject({status: 'available', changed: true});
        controller.setValue('for_sale');
        await controller.checkNow();
        expect(controller.getSnapshot()).toMatchObject({status: 'taken', changed: false, purchaseUsername: 'for_sale'});
        controller.setValue('');
        expect(controller.getSnapshot()).toMatchObject({status: 'neutral', changed: true});
        controller.dispose();
    });
    it('toggles and reorders active usernames through neutral actions', async() => {
        const toggleUsername = vi.fn(async() => {});
        const reorderUsernames = vi.fn(async() => {});
        const controller = createEditProfileUsernamesController({
            usernames: [
                {username: 'ada', pFlags: {editable: true, active: true}},
                {username: 'engine', pFlags: {active: true}},
                {username: 'notes', pFlags: {}}
            ],
            toggleUsername,
            reorderUsernames
        });
        await expect(controller.toggle('notes')).resolves.toBe(true);
        expect(toggleUsername).toHaveBeenCalledWith({username: 'notes', active: true});
        await expect(controller.reorder('notes', -1)).resolves.toBe(true);
        expect(reorderUsernames).toHaveBeenCalledWith(['ada', 'notes', 'engine']);
        expect(controller.getSnapshot().usernames.map(({username}) => username)).toEqual(['ada', 'notes', 'engine']);
        controller.dispose();
    });
});
