var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { MOUNT_CLASS_TO } from '@config/debug';
import App from '@config/app';
import tsNow from '@helpers/tsNow';
import sessionStorage from '@lib/sessionStorage';
import DeferredIsUsingPasscode from '@lib/passcode/deferredIsUsingPasscode';
import StaticUtilityClass from '@lib/staticUtilityClass';
import { MAX_ACCOUNTS } from '@lib/accounts/constants';
import bytesToHex from '@helpers/bytes/bytesToHex';
import randomize from '@helpers/array/randomize';
export class AccountController extends StaticUtilityClass {
    static getTotalAccounts() {
        return __awaiter(this, void 0, void 0, function* () {
            const promises = [1, 2, 3, 4].map((accountNumber) => this.get(accountNumber));
            const allAccountsData = yield Promise.all(promises);
            return allAccountsData.filter((accountData) => !!accountData.userId).length;
        });
    }
    static getUnencryptedTotalAccounts() {
        return __awaiter(this, void 0, void 0, function* () {
            return sessionStorage.get('number_of_accounts');
        });
    }
    static getUserIds() {
        return __awaiter(this, void 0, void 0, function* () {
            const promises = [1, 2, 3, 4].map((accountNumber) => this.get(accountNumber));
            const allAccountsData = yield Promise.all(promises);
            return allAccountsData.map((accountData) => accountData.userId).filter(Boolean);
        });
    }
    static get(accountNumber, updating) {
        return __awaiter(this, void 0, void 0, function* () {
            const data = (yield sessionStorage.get(`account${accountNumber}`)) || {};
            if (!updating && this.fillMissingData(data)) {
                yield this.update(accountNumber, data);
            }
            return data;
        });
    }
    static fillMissingData(data) {
        return [
            this.fillFingerprint(data),
            this.fillPushKey(data)
        ].some(Boolean);
    }
    static fillFingerprint(data) {
        if (!data.auth_key_fingerprint) {
            const authKey = data[`dc${App.baseDcId}_auth_key`];
            if (!authKey) {
                return false;
            }
            data.auth_key_fingerprint = authKey ? authKey.slice(0, 8) : undefined;
            return true;
        }
        return false;
    }
    static fillPushKey(data) {
        if (!data.push_key && data.userId) {
            data.push_key = bytesToHex(randomize(new Uint8Array(256)));
            return true;
        }
        return false;
    }
    static update(accountNumber_1, data_1) {
        return __awaiter(this, arguments, void 0, function* (accountNumber, data, overrideAll = false) {
            const prevData = yield this.get(accountNumber, true);
            const updatedData = Object.assign(Object.assign({}, (overrideAll ? {} : prevData)), data);
            this.fillMissingData(updatedData);
            yield sessionStorage.set({
                [`account${accountNumber}`]: updatedData
            });
            if (accountNumber === 1) {
                yield this.updateStorageForLegacy(updatedData);
            }
            (() => __awaiter(this, void 0, void 0, function* () {
                sessionStorage.set({
                    number_of_accounts: yield this.getTotalAccounts()
                });
            }))();
            return updatedData;
        });
    }
    /**
     * Shifts 4 -> 3, 3 -> 2 ... depending on which account you need to delete
     * @param upTo Account to delete basically
     */
    static shiftAccounts(upTo) {
        return __awaiter(this, void 0, void 0, function* () {
            for (let i = upTo; i <= MAX_ACCOUNTS; i++) {
                yield sessionStorage.delete(`account${i}`);
                if (i < MAX_ACCOUNTS) {
                    const toMove = yield this.get((i + 1));
                    toMove.userId && (yield this.update(i, toMove, true));
                }
            }
        });
    }
    /**
     * Use `null` when needing to remove the values (e.g. when enabling passcode)
     */
    static updateStorageForLegacy(accountData) {
        return __awaiter(this, void 0, void 0, function* () {
            if (accountData !== null && (yield DeferredIsUsingPasscode.isUsingPasscode()))
                return; // We can't expose keys if there's a passcode set
            if (accountData === null)
                accountData = {};
            const obj = {};
            const toClear = [];
            const set = (key, value) => {
                if (value)
                    obj[key] = value;
                else
                    toClear.push(key);
            };
            for (let i = 1; i <= 5; i++) {
                const authKeyKey = `dc${i}_auth_key`;
                const serverSaltKey = `dc${i}_server_salt`;
                set(authKeyKey, accountData[authKeyKey]);
                set(serverSaltKey, accountData[serverSaltKey]);
            }
            accountData['auth_key_fingerprint'] && set('auth_key_fingerprint', accountData['auth_key_fingerprint']);
            set('user_auth', accountData['userId'] && {
                date: tsNow(true),
                id: accountData.userId,
                dcID: accountData.dcId || 0
            });
            set('dc', accountData.dcId);
            yield Promise.all([
                sessionStorage.set(obj),
                Promise.all(toClear.map((key) => sessionStorage.delete(key)))
            ]);
        });
    }
}
MOUNT_CLASS_TO.AccountController = AccountController;
export default AccountController;
