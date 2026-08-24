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
import { getMiddleware } from '@helpers/middleware';
import { mountVue } from '@/vue';
import GroupPermissionsTab from '@components/vueTabs/GroupPermissionsTab.vue';
function createChat() {
    return {
        _: 'channel',
        id: 10,
        access_hash: 1,
        title: 'Preview group',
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
function createRange(options) {
    var _a;
    let enabled = options.initialValue !== undefined || !options.allowDisable;
    let value = (_a = options.initialValue) !== null && _a !== void 0 ? _a : options.values[0];
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = String(options.values.length - 1);
    input.value = String(Math.max(0, options.values.indexOf(value)));
    input.dataset.testid = options.allowDisable ? 'group-permissions-booster-range' : 'group-permissions-slowmode-input';
    input.addEventListener('input', () => {
        value = options.values[Number(input.value)];
        options.onValue(enabled ? value : undefined);
    });
    options.appendTo.append(input);
    return {
        getValue: () => enabled ? value : undefined,
        setEnabled(nextEnabled) {
            enabled = nextEnabled;
            options.onValue(enabled ? value : undefined);
        },
        dispose: () => input.remove()
    };
}
export function mountGroupPermissionsE2E() {
    const host = document.createElement('div');
    host.className = 'group-permissions-e2e-host';
    const target = document.createElement('div');
    const header = document.createElement('div');
    const content = document.createElement('div');
    const middlewareHelper = getMiddleware();
    host.append(target, header, content);
    document.body.append(host);
    let mount;
    const state = {
        rightsCalls: 0,
        paidCalls: [],
        slowModeCalls: [],
        boosterCalls: [],
        conversionCalls: 0,
        exceptionOpens: 0,
        destroy: () => {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            middlewareHelper.destroy();
            host.remove();
            delete window.__groupPermissionsVueE2E;
        }
    };
    const managers = {
        appChatsManager: {
            getChat: () => __awaiter(this, void 0, void 0, function* () { return createChat(); }),
            isChannel: () => __awaiter(this, void 0, void 0, function* () { return true; }),
            editChatDefaultBannedRights: () => __awaiter(this, void 0, void 0, function* () {
                state.rightsCalls++;
            }),
            updateChannelPaidMessagesPrice: (_chatId, stars) => __awaiter(this, void 0, void 0, function* () {
                state.paidCalls.push(stars);
            }),
            toggleSlowMode: (_chatId, seconds) => __awaiter(this, void 0, void 0, function* () {
                state.slowModeCalls.push(seconds);
            }),
            setBoostsToUnblockRestrictions: (_chatId, boosts) => __awaiter(this, void 0, void 0, function* () {
                state.boosterCalls.push(boosts);
            })
        },
        appProfileManager: {
            getChatFull: () => __awaiter(this, void 0, void 0, function* () { return createFull(); }),
            getParticipant: () => __awaiter(this, void 0, void 0, function* () { return ({}); }),
            getChannelParticipants: () => __awaiter(this, void 0, void 0, function* () { return ({ participants: [], count: 0 }); })
        },
        getAppConfig: () => __awaiter(this, void 0, void 0, function* () {
            return ({
                megagroup_size_max: 1000,
                stars_paid_message_commission_permille: 850,
                stars_usd_withdraw_rate_x1000: 1000
            });
        })
    };
    let rights = { _: 'chatBannedRights', until_date: 0, pFlags: { send_plain: true } };
    const bridges = {
        createPermissions: (options) => {
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.checked = true;
            input.dataset.testid = 'group-permissions-send-plain';
            input.addEventListener('change', () => {
                rights = Object.assign(Object.assign({}, rights), { pFlags: Object.assign(Object.assign({}, rights.pFlags), { send_plain: input.checked }) });
                options.onChange();
            });
            options.appendTo.append(input);
            return {
                fields: [{ flags: ['send_plain'], exceptionText: 'UserRestrictionsNoSend' }],
                takeOut: () => rights,
                dispose: () => input.remove()
            };
        },
        createRange,
        createExceptions: (options) => {
            const add = document.createElement('button');
            add.type = 'button';
            add.textContent = 'Add exception';
            add.dataset.testid = 'group-permissions-exception-add-button';
            add.addEventListener('click', () => options.onCountChange(1));
            options.addTo.append(add);
            const row = document.createElement('button');
            row.type = 'button';
            row.textContent = 'Exception preview';
            row.dataset.testid = 'group-permissions-exception-row';
            row.addEventListener('click', () => options.onOpen(21));
            options.listTo.append(row);
            options.onCountChange(1);
            return { setChatId: () => { }, dispose: () => { add.remove(); row.remove(); } };
        },
        subscribeToMigration: () => () => { },
        handleChannelsTooMuch: (callback) => callback(),
        convertToGigagroup: () => {
            state.conversionCalls++;
        }
    };
    const tab = {
        header,
        close: () => true,
        setConfirmationGuard: () => { },
        container: host,
        content,
        scrollable: { container: document.createElement('div') },
        middleware: middlewareHelper.get(),
        listenerSetter: {},
        slider: {},
        managers: {}
    };
    mount = mountVue({
        component: GroupPermissionsTab,
        target,
        props: {
            tab,
            payload: { chatId: 10 },
            managers,
            bridges,
            openPermissions: () => {
                state.exceptionOpens++;
            }
        }
    });
    window.__groupPermissionsVueE2E = state;
    return state;
}
