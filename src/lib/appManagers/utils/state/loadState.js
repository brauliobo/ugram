var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import App from '@config/app';
import DEBUG from '@config/debug';
import { COMMON_STATE_INIT, STATE_INIT } from '@config/state';
import compareVersion from '@helpers/compareVersion';
import copy from '@helpers/object/copy';
import validateInitObject from '@helpers/object/validateInitObject';
import sessionStorage from '@lib/sessionStorage';
import { recordPromiseBound } from '@helpers/recordPromise';
import { logger } from '@lib/logger';
import StateStorage from '@lib/stateStorage';
import AccountController from '@lib/accounts/accountController';
import commonStateStorage from '@lib/commonStateStorage';
import { getOldDatabaseState } from '@config/databases/state';
import { IDB } from '@lib/files/idb';
import createStorages from '@appManagers/utils/storages/createStorages';
import isObject from '@helpers/object/isObject';
import AppStorage from '@lib/storage';
const TEST_MULTI_MIGRATION = false;
const REFRESH_EVERY = 24 * 60 * 60 * 1000; // 1 day
// const REFRESH_EVERY = 1e3;
// const REFRESH_EVERY_WEEK = 24 * 60 * 60 * 1000 * 7; // 7 days
const STATE_VERSION = STATE_INIT.version;
const BUILD = STATE_INIT.build;
const ALL_KEYS = Object.keys(STATE_INIT);
const COMMON_KEYS = Object.keys(COMMON_STATE_INIT);
const REFRESH_KEYS = [
    'contactsListCachedTime',
    'stateCreatedTime',
    'maxSeenMsgId',
    'filtersArr'
];
const RESET_WITH_BUILD = [
    'appConfig',
    'version',
    'build'
];
// const REFRESH_KEYS_WEEK = ['dialogs', 'allDialogsLoaded', 'updates', 'pinnedOrders'] as any as Array<keyof State>;
function AnyStateWriter(log, keys, init) {
    const pushedKeys = new Set();
    const pushToState = (key, value) => {
        state[key] = value;
        pushedKeys.add(key);
    };
    const replaceState = (_state) => {
        pushedKeys.clear();
        state = _state;
        Object.keys(state).forEach((key) => pushedKeys.add(key));
    };
    let state = {};
    const readFromArray = (arr) => {
        // ! then can't store false values
        for (let i = 0, length = keys.length; i < length; ++i) {
            const key = keys[i];
            const value = arr[i];
            if (value !== undefined) {
                // @ts-ignore
                state[key] = value;
            }
            else {
                // @ts-ignore
                pushToState(key, copy(init[key]));
            }
        }
    };
    return {
        push: pushToState,
        replace: replaceState,
        readFromArray,
        get state() {
            return state;
        },
        set state(_state) {
            state = _state;
        },
        pushedKeys,
        log
    };
}
function StateWriter(log) {
    const w = AnyStateWriter(log, ALL_KEYS, STATE_INIT);
    const resetStorages = new Map();
    const resetState = ({ preserveKeys = []
    // preserveCommonKeys = []
     } = {}) => {
        preserveKeys.push('authState' /* , 'stateId' */);
        const preserve = new Map(preserveKeys.map((key) => [key, w.state[key]]));
        w.state = copy(STATE_INIT);
        preserve.forEach((value, key) => {
            // @ts-ignore
            w.state[key] = value;
        });
        const r = ['chats', 'dialogs', 'users'];
        for (const key of r) {
            resetStorages.set(key, []);
        }
        w.replace(w.state);
    };
    return Object.assign(Object.assign({}, w), { get state() {
            return w.state;
        },
        set state(_state) {
            w.state = _state;
        },
        resetStorages, reset: resetState });
}
function CommonStateWriter(log) {
    const w = AnyStateWriter(log, COMMON_KEYS, COMMON_STATE_INIT);
    return w;
}
const STATE_STEPS = {
    REFRESH: (writer) => {
        const time = Date.now();
        if ((writer.state.stateCreatedTime + REFRESH_EVERY) < time) {
            if (DEBUG) {
                writer.log('will refresh state', writer.state.stateCreatedTime, time);
            }
            REFRESH_KEYS.forEach((key) => {
                writer.push(key, copy(STATE_INIT[key]));
            });
        }
    },
    VALIDATE: (writer, init) => {
        const SKIP_VALIDATING_PATHS = new Set([
            'settings.themes'
        ]);
        validateInitObject(init, writer.state, (missingKey) => {
            writer.push(missingKey, writer.state[missingKey]);
        }, undefined, SKIP_VALIDATING_PATHS);
    },
    // Idempotent migration: legacy state stored AppTheme.settings as a single ThemeSettings;
    // the new shape mirrors the MTProto Theme.settings array (one entry per BaseTheme), so
    // switching dark/light keeps a cloud theme's per-base customizations. Wrap any leftover
    // singular settings into a one-element array — getThemeSettings handles the rest.
    MIGRATE_THEMES: (writer) => {
        var _a;
        const themes = (_a = writer.state.settings) === null || _a === void 0 ? void 0 : _a.themes;
        if (!themes)
            return;
        let migrated = false;
        themes.forEach((theme) => {
            if (theme.settings && !Array.isArray(theme.settings)) {
                theme.settings = [theme.settings];
                migrated = true;
            }
        });
        if (migrated) {
            writer.push('settings', writer.state.settings);
        }
    },
    VERSION: (writer) => {
        let newVersion, oldVersion;
        if (writer.state.version !== STATE_VERSION || writer.state.build !== BUILD /*  || true */) {
            if (writer.state.build < 526) { // * drop all previous migrations
                writer.reset();
            }
            else if (writer.state.build < 562) { // * drop filtersArr
                writer.push('filtersArr', copy(STATE_INIT.filtersArr));
            }
            else if (writer.state.build < 646) {
                writer.resetStorages.set('dialogs', []);
                writer.push('allDialogsLoaded', copy(STATE_INIT.allDialogsLoaded));
                writer.push('pinnedOrders', copy(STATE_INIT.pinnedOrders));
                writer.push('botCommands', copy(STATE_INIT.botCommands));
            }
            if (compareVersion(writer.state.version, STATE_VERSION) !== 0) {
                newVersion = STATE_VERSION;
                oldVersion = writer.state.version;
            }
            RESET_WITH_BUILD.forEach((key) => {
                writer.push(key, copy(STATE_INIT[key]));
            });
        }
        return { newVersion, oldVersion };
    },
    CHANGED_AUTH: (writer) => __awaiter(void 0, void 0, void 0, function* () {
        const [authKeyFingerprint, baseDcAuthKey] = yield Promise.all([
            sessionStorage.get('auth_key_fingerprint'),
            sessionStorage.get(`dc${App.baseDcId}_auth_key`)
        ]);
        if (!baseDcAuthKey) {
            return;
        }
        const _authKeyFingerprint = baseDcAuthKey.slice(0, 8);
        if (!authKeyFingerprint) { // * migration, preserve settings
            writer.reset( /* {preserveCommonKeys: ['settings']} */);
        }
        else if (authKeyFingerprint !== _authKeyFingerprint) {
            writer.reset();
        }
        if (authKeyFingerprint !== _authKeyFingerprint) {
            yield sessionStorage.set({
                auth_key_fingerprint: _authKeyFingerprint
            });
        }
    })
    // STATE_ID: async(writer: ReturnType<typeof StateWriter>) => {
    //   const stateId = await sessionStorage.get('state_id');
    //   if(writer.state.stateId !== stateId) {
    //     if(stateId !== undefined) {
    //       writer.reset([]);
    //     }
    //     await sessionStorage.set({
    //       state_id: writer.state.stateId
    //     });
    //   }
    // }
};
function loadStateForAccount(accountNumber) {
    return __awaiter(this, void 0, void 0, function* () {
        const log = logger(`STATE-LOADER-ACCOUNT-${accountNumber}`);
        const stateStorage = new StateStorage(accountNumber);
        const [accountData, ...arr] = yield Promise.all([
            AccountController.get(accountNumber),
            ...COMMON_KEYS.map((key) => commonStateStorage.get(key)),
            ...ALL_KEYS.map((key) => stateStorage.get(key))
        ]);
        const commonWriter = CommonStateWriter(log);
        commonWriter.readFromArray(arr.splice(0, COMMON_KEYS.length));
        const writer = StateWriter(log);
        writer.readFromArray(arr);
        if (accountData.userId) {
            writer.state.authState = { _: 'authStateSignedIn' };
        }
        // await STATE_STEPS.STATE_ID(writer);
        if (accountNumber === 1)
            yield STATE_STEPS.CHANGED_AUTH(writer);
        STATE_STEPS.REFRESH(writer);
        STATE_STEPS.VALIDATE(writer, STATE_INIT);
        STATE_STEPS.VALIDATE(commonWriter, COMMON_STATE_INIT);
        STATE_STEPS.MIGRATE_THEMES(commonWriter);
        const { newVersion, oldVersion } = STATE_STEPS.VERSION(writer);
        return {
            state: writer.state,
            pushedKeys: writer.pushedKeys,
            newVersion,
            oldVersion,
            resetStorages: writer.resetStorages,
            common: commonWriter.state,
            userId: accountData.userId
        };
    });
}
function loadOldState() {
    return __awaiter(this, void 0, void 0, function* () {
        const log = logger('STATE-LOADER');
        const stateStorage = new StateStorage('old');
        const totalPerf = performance.now();
        const recordPromise = recordPromiseBound(log);
        const migrateToStateKeys = [
            'playbackParams',
            'chatContextMenuHintWasShown',
            'seenTooltips',
            'translations'
        ];
        const commonKeys = migrateToStateKeys.concat(COMMON_KEYS);
        const arr = yield Promise.all([
            ...commonKeys.map((key) => stateStorage.get(key)),
            ...ALL_KEYS.map((key) => recordPromise(stateStorage.get(key), 'state ' + key)),
            stateStorage.get('langPack'),
            recordPromise(sessionStorage.get('user_auth'), 'auth')
        ]);
        log.warn('promises', performance.now() - totalPerf);
        const commonWriter = CommonStateWriter(log);
        const migrateToStateSettingsValues = arr.splice(0, migrateToStateKeys.length);
        const settingsKeyIndex = COMMON_KEYS.indexOf('settings');
        if (isObject(arr[settingsKeyIndex])) { // * migrate values to settings
            migrateToStateSettingsValues.forEach((value, i) => {
                arr[settingsKeyIndex][migrateToStateKeys[i]] = value;
            });
        }
        commonWriter.readFromArray(arr.splice(0, COMMON_KEYS.length));
        const writer = StateWriter(log);
        writer.readFromArray(arr.splice(0, ALL_KEYS.length));
        const langPack = arr.shift();
        const auth = arr.shift();
        if (auth) {
            // ! Warning ! DON'T delete this
            writer.state.authState = { _: 'authStateSignedIn' };
        }
        // await STATE_STEPS.STATE_ID(writer);
        yield STATE_STEPS.CHANGED_AUTH(writer);
        STATE_STEPS.REFRESH(writer);
        STATE_STEPS.VALIDATE(writer, STATE_INIT);
        STATE_STEPS.VALIDATE(commonWriter, COMMON_STATE_INIT);
        STATE_STEPS.MIGRATE_THEMES(commonWriter);
        const { newVersion, oldVersion } = STATE_STEPS.VERSION(writer);
        if (DEBUG) {
            log('state res', writer.state, copy(writer.state));
        }
        log.warn('total', performance.now() - totalPerf);
        // * set to pushed keys so it'll migrate to new state
        for (const key in writer.state) {
            writer.push(key, writer.state[key]);
        }
        // * migrate langPack
        if (langPack) {
            yield commonStateStorage.set({ langPack });
        }
        const oldDb = getOldDatabaseState();
        const clearPromises = oldDb.stores.map((store) => {
            const stateStorage = new AppStorage(oldDb, store.name);
            return stateStorage.clear();
        });
        yield Promise.all(clearPromises);
        return {
            state: writer.state,
            pushedKeys: writer.pushedKeys,
            newVersion,
            oldVersion,
            resetStorages: writer.resetStorages,
            common: commonWriter.state,
            userId: typeof (auth) === 'number' ? auth : ((auth === null || auth === void 0 ? void 0 : auth.id) ? +auth.id : undefined)
        };
    });
}
function moveAccessKeysToMultiAccountFormat() {
    return __awaiter(this, void 0, void 0, function* () {
        const data = {};
        const resetKeysPromise = (() => __awaiter(this, void 0, void 0, function* () {
            const callbacks = [];
            for (let i = 1; i <= 5; i++) {
                const authKeyKey = `dc${i}_auth_key`;
                const serverSaltKey = `dc${i}_server_salt`;
                [data[authKeyKey], data[serverSaltKey]] = yield Promise.all([
                    sessionStorage.get(authKeyKey),
                    sessionStorage.get(serverSaltKey)
                ]);
                callbacks.push(() => {
                    return Promise.all([
                        sessionStorage.delete(authKeyKey),
                        sessionStorage.delete(serverSaltKey)
                    ]);
                });
            }
            return () => {
                return Promise.all(callbacks.map((cb) => cb()));
            };
        }))();
        const [userAuth, fingerprint, resetKeys] = yield Promise.all([
            sessionStorage.get(`user_auth`),
            sessionStorage.get(`auth_key_fingerprint`),
            resetKeysPromise
        ]);
        // ! not clearing old keys for legacy
        // * clear old keys
        // await Promise.all([
        //   sessionStorage.delete('user_auth'),
        //   sessionStorage.delete('auth_key_fingerprint'),
        //   resetKeys()
        // ]);
        data['auth_key_fingerprint'] = fingerprint;
        data['userId'] = typeof (userAuth) === 'string' || typeof (userAuth) === 'number' ? +userAuth : ((userAuth === null || userAuth === void 0 ? void 0 : userAuth.id) ? +userAuth.id : undefined);
        yield AccountController.update(1, data, true);
    });
}
function moveStoragesToMultiAccountFormat() {
    return __awaiter(this, void 0, void 0, function* () {
        const storages = createStorages(undefined);
        const storagesNew = createStorages(1);
        const [users, chats, dialogs] = yield Promise.all([
            storages.users.getAll(),
            storages.chats.getAll(),
            storages.dialogs.getAll()
        ]);
        const toObject = (arr, prop) => {
            return arr.reduce((acc, item) => {
                acc[item[prop]] = item;
                return acc;
            }, {});
        };
        yield Promise.all([
            storagesNew.users.set(toObject(users, 'id')),
            storagesNew.chats.set(toObject(chats, 'id')),
            storagesNew.dialogs.set(toObject(dialogs, 'peerId'))
        ]);
    });
}
function checkIfHasMultiAccount() {
    return __awaiter(this, void 0, void 0, function* () {
        return !!(yield AccountController.get(1))[`dc${App.baseDcId}_auth_key`];
    });
}
function deleteOldDatabase() {
    return IDB.deleteDatabaseByName(getOldDatabaseState().name);
}
function applyBuildVersionToStorage() {
    return __awaiter(this, void 0, void 0, function* () {
        const sessionBuild = yield sessionStorage.get('k_build');
        if (sessionBuild !== BUILD && (!sessionBuild || sessionBuild < BUILD)) {
            yield sessionStorage.set({ k_build: BUILD });
        }
    });
}
function loadStateForAllAccounts() {
    return __awaiter(this, void 0, void 0, function* () {
        if (TEST_MULTI_MIGRATION) {
            // * clear all storages to test migration
            yield Promise.all([1, 2, 3, 4].map((i) => __awaiter(this, void 0, void 0, function* () {
                const storages = createStorages(i);
                for (const key in storages) {
                    yield storages[key].clear();
                }
                yield new StateStorage(i).clear();
            })));
            yield commonStateStorage.clear();
        }
        const perf = performance.now();
        const hasMultiAccount = (yield checkIfHasMultiAccount()) && !TEST_MULTI_MIGRATION;
        // await pause(15000);
        let stateForFirstAccount;
        const restPromise = Promise.all([
            loadStateForAccount(2),
            loadStateForAccount(3),
            loadStateForAccount(4)
        ]);
        if (!hasMultiAccount) {
            stateForFirstAccount = yield loadOldState();
            yield Promise.all([
                moveAccessKeysToMultiAccountFormat(),
                moveStoragesToMultiAccountFormat()
            ]);
            stateForFirstAccount.refetchStorages = true;
            if (!TEST_MULTI_MIGRATION) {
                deleteOldDatabase(); // * don't wait for the result
            }
        }
        else {
            stateForFirstAccount = yield loadStateForAccount(1);
        }
        applyBuildVersionToStorage();
        const [...rest] = yield restPromise;
        if (DEBUG) {
            console.log('loadStateForAllAccounts time', performance.now() - perf);
        }
        return {
            1: stateForFirstAccount,
            2: rest[0],
            3: rest[1],
            4: rest[2]
        };
    });
}
let promise;
export default function loadStateForAllAccountsOnce() {
    return promise !== null && promise !== void 0 ? promise : (promise = loadStateForAllAccounts());
}
