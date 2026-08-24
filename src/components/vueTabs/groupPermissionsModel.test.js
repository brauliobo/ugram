var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { describe, expect, it } from 'vitest';
import { createGroupPermissionsController } from '@components/vueTabs/groupPermissionsModel';
function createChannel() {
    return {
        _: 'channel',
        id: 10,
        access_hash: 1,
        title: 'Preview channel',
        photo: { _: 'chatPhotoEmpty' },
        date: 1,
        version: 1,
        participants_count: 10,
        pFlags: { creator: true, megagroup: true },
        default_banned_rights: { _: 'chatBannedRights', until_date: 0, pFlags: { send_plain: true } },
        send_paid_messages_stars: 0
    };
}
function createFull() {
    return {
        _: 'channelFull',
        id: 10,
        about: '',
        slowmode_seconds: 0,
        boosts_unrestrict: 1,
        participants_count: 10,
        pFlags: {}
    };
}
function createHarness() {
    const calls = {
        rights: [],
        paid: [],
        slowMode: [],
        boosters: [],
        close: 0
    };
    let permissionChanged = () => { };
    const rights = { _: 'chatBannedRights', until_date: 0, pFlags: { send_plain: true } };
    const permissions = {
        fields: [{ flags: ['send_plain'], exceptionText: 'UserRestrictionsNoSend' }],
        takeOut: () => rights,
        dispose: () => undefined
    };
    const makeRange = (initialValue, onValue) => {
        let enabled = initialValue !== undefined;
        const value = initialValue;
        return {
            getValue: () => enabled ? value : undefined,
            setEnabled: (next) => {
                enabled = next;
                onValue(enabled ? value : undefined);
            },
            dispose: () => { }
        };
    };
    const bridges = {
        createPermissions: (options) => {
            permissionChanged = options.onChange;
            return permissions;
        },
        createRange: (options) => makeRange(options.initialValue, options.onValue),
        createExceptions: (options) => {
            options.onCountChange(2);
            return { setChatId: () => { }, dispose: () => undefined };
        },
        subscribeToMigration: () => () => { },
        handleChannelsTooMuch: (callback) => callback(),
        convertToGigagroup: () => { }
    };
    const managers = {
        appChatsManager: {
            getChat: () => __awaiter(this, void 0, void 0, function* () { return createChannel(); }),
            isChannel: () => __awaiter(this, void 0, void 0, function* () { return true; }),
            editChatDefaultBannedRights: (...args) => __awaiter(this, void 0, void 0, function* () { return calls.rights.push(args); }),
            updateChannelPaidMessagesPrice: (_chatId, stars) => __awaiter(this, void 0, void 0, function* () { return calls.paid.push(stars); }),
            toggleSlowMode: (_chatId, seconds) => __awaiter(this, void 0, void 0, function* () { return calls.slowMode.push(seconds); }),
            setBoostsToUnblockRestrictions: (_chatId, boosts) => __awaiter(this, void 0, void 0, function* () { return calls.boosters.push(boosts); })
        },
        appProfileManager: {
            getChatFull: () => __awaiter(this, void 0, void 0, function* () { return createFull(); }),
            getParticipant: () => __awaiter(this, void 0, void 0, function* () { return ({}); }),
            getChannelParticipants: () => __awaiter(this, void 0, void 0, function* () { return ({ participants: [], count: 0 }); })
        },
        getAppConfig: () => __awaiter(this, void 0, void 0, function* () { return ({ megagroup_size_max: 1000 }); })
    };
    const tab = {
        middleware: () => true,
        slider: {},
        managers: {}
    };
    const controller = createGroupPermissionsController({
        tab,
        payload: { chatId: 10 },
        managers,
        bridges,
        openPermissions: () => { },
        close: () => {
            calls.close++;
            return true;
        }
    });
    return { controller, calls, permissionChanged };
}
describe('groupPermissionsModel', () => {
    it('loads the bounded state and saves manager-backed changes in order', () => __awaiter(void 0, void 0, void 0, function* () {
        const harness = createHarness();
        const snapshots = [];
        harness.controller.subscribe((snapshot) => snapshots.push(snapshot.isReady));
        yield harness.controller.start({
            permissions: document.createElement('div'),
            slowMode: document.createElement('div'),
            boosters: document.createElement('div'),
            exceptionsAdd: document.createElement('div'),
            exceptionsList: document.createElement('div')
        });
        expect(snapshots).toContain(true);
        harness.controller.setPaidMessageStars(5);
        expect(harness.controller.getSnapshot().hasChanges).toBe(true);
        yield harness.controller.save();
        expect(harness.calls.paid).toEqual([5]);
        expect(harness.calls.close).toBe(1);
        expect(harness.controller.getSnapshot().hasChanges).toBe(false);
    }));
    it('keeps booster exceptions disabled until explicitly enabled', () => __awaiter(void 0, void 0, void 0, function* () {
        const harness = createHarness();
        yield harness.controller.start({
            permissions: document.createElement('div'),
            slowMode: document.createElement('div'),
            boosters: document.createElement('div'),
            exceptionsAdd: document.createElement('div'),
            exceptionsList: document.createElement('div')
        });
        expect(harness.controller.getSnapshot().exceptionCount).toBe(2);
        harness.controller.setBoostersEnabled(false);
        expect(harness.controller.getSnapshot().boostersUnrestrict).toBeUndefined();
    }));
});
