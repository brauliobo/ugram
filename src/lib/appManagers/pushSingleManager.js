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
import deepEqual from '@helpers/object/deepEqual';
import base64ToBytes from '@helpers/string/base64ToBytes';
import appManagersManager from '@appManagers/appManagersManager';
import { logger } from '@lib/logger';
import DeferredIsUsingPasscode from '@lib/passcode/deferredIsUsingPasscode';
import CryptoWorker from '@lib/crypto/cryptoMessagePort';
import bytesCmp from '@helpers/bytes/bytesCmp';
import bytesCmpConstTime from '@helpers/bytes/bytesCmpConstTime';
import { MessageKeyUtils } from '@lib/mtproto/messageKeyUtils';
import { TLDeserialization } from '@lib/mtproto/tl_utils';
import bytesToBase64 from '@helpers/bytes/bytesToBase64';
import AccountController from '@lib/accounts/accountController';
import bytesFromHex from '@helpers/bytes/bytesFromHex';
import rootScope from '@lib/rootScope';
export class PushSingleManager {
    constructor() {
        this.log = logger('PUSH');
        this.name = 'pushSingleManager';
        rootScope.addEventListener('account_logged_in', () => {
            this.registerAgain();
        });
    }
    getKeys() {
        var _a;
        return (_a = this.keys) !== null && _a !== void 0 ? _a : (this.keys = Promise.all([
            DeferredIsUsingPasscode.isUsingPasscode(),
            this.getLoggedInAccounts()
        ]).then(([isUsingPasscode, accounts]) => {
            return Promise.all(accounts.map(({ accountNumber }) => {
                return this.getKeyForAccountNumber(accountNumber, isUsingPasscode);
            }));
        }));
    }
    getKeyForAccountNumber(accountNumber, isUsingPasscode) {
        return __awaiter(this, void 0, void 0, function* () {
            const accountData = yield AccountController.get(accountNumber);
            const key = isUsingPasscode ? bytesFromHex(accountData.push_key) : new Uint8Array();
            const keyHash = key.length ? yield CryptoWorker.invokeCrypto('sha1', key) : new Uint8Array(), keyId = keyHash.slice(-8);
            // * slice last character because key is not divisible by 3
            // * this way we can easily compare base64 strings
            const keyIdBase64 = bytesToBase64(keyId)
                .replace(/=+$/, '')
                .slice(0, -1);
            return { key: key, id: keyId, idBase64: keyIdBase64 };
        });
    }
    getKeysIdsBase64() {
        return this.getKeys().then((keys) => keys.map((key) => key.idBase64));
    }
    registerAgain() {
        this.keys = undefined;
        if (this.registeredDevice) {
            this.registerDevice(this.registeredDevice, true);
        }
    }
    isRegistered() {
        return !!this.registeredDevice;
    }
    getLoggedInAccounts() {
        return __awaiter(this, void 0, void 0, function* () {
            const managersByAccount = yield appManagersManager.getManagersByAccount();
            const out = [];
            Object.values(managersByAccount).forEach((managers, idx) => {
                const peerId = managers.appPeersManager.peerId;
                if (!!peerId) {
                    out.push({
                        accountNumber: idx + 1,
                        userId: peerId.toUserId(),
                        managers
                    });
                }
            });
            return out;
        });
    }
    registerDevice(tokenData, override) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!override &&
                this.registeredDevice &&
                deepEqual(this.registeredDevice, tokenData)) {
                return false;
            }
            const [accounts, keys] = yield Promise.all([this.getLoggedInAccounts(), this.getKeys()]);
            const userIds = accounts.map((account) => account.userId);
            this.registeredDevice = tokenData;
            this.log('register device', this.registeredDevice, tokenData, userIds);
            const params = {
                token_type: tokenData.tokenType,
                token: tokenData.tokenValue,
                other_uids: userIds,
                app_sandbox: false,
                secret: undefined,
                no_muted: true
            };
            const promises = accounts.map((_a, idx_1) => __awaiter(this, [_a, idx_1], void 0, function* ({ managers }, idx) {
                return managers.apiManager.invokeApi('account.registerDevice', Object.assign(Object.assign({}, params), { secret: keys[idx].key })); /* .then(() => {
                  return managers.apiManager.invokeApi('account.updateDeviceLocked', {
                    period: 5
                  });
                }); */
            }));
            yield Promise.all(promises);
            if (this.registeredDevice !== tokenData) {
                return;
            }
            this.log('registered device');
        });
    }
    unregisterDevice(tokenData) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.registeredDevice || !tokenData) {
                return;
            }
            const accounts = yield this.getLoggedInAccounts();
            const userIds = accounts.map((account) => account.userId);
            this.registeredDevice = undefined;
            this.log('unregister device', tokenData);
            const params = {
                token_type: tokenData.tokenType,
                token: tokenData.tokenValue,
                other_uids: userIds
            };
            const promises = accounts.map(({ managers }) => {
                return managers.apiManager.invokeApi('account.unregisterDevice', params);
            });
            yield Promise.all(promises);
            if (this.registeredDevice) {
                return;
            }
            this.log('unregistered device');
        });
    }
    // * https://github.com/DrKLO/Telegram/blob/3708e9847a96ed681ff811d391749cc4535b03f2/TMessagesProj/src/main/java/org/telegram/messenger/GcmPushListenerService.java#L56
    decryptPush(pString, idBase64) {
        return __awaiter(this, void 0, void 0, function* () {
            const pushKey = yield this.getKeys().then((keys) => keys.find((key) => key.idBase64 === idBase64));
            if (!pushKey) {
                throw new Error('no push key found');
            }
            const { key: authKey, id: authKeyId } = pushKey;
            const bytes = base64ToBytes(pString);
            let deserializer = new TLDeserialization(bytes);
            const inAuthKeyId = deserializer.fetchIntBytes(64, true, 'auth_key_id');
            if (!bytesCmp(inAuthKeyId, authKeyId)) {
                throw new Error('invalid auth key id');
            }
            const messageKey = deserializer.fetchIntBytes(128, true, 'msg_key');
            const messageKeyData = yield MessageKeyUtils.getAesKeyIv(authKey, messageKey, true);
            const decrypted = yield CryptoWorker.invokeCrypto('aes-decrypt', bytes.slice(deserializer.getOffset()), messageKeyData.aesKey, messageKeyData.aesIv);
            const calcMessageKey = yield MessageKeyUtils.getMsgKey(authKey, decrypted, true);
            if (!bytesCmpConstTime(messageKey, calcMessageKey)) {
                throw new Error('server messageKey mismatch');
            }
            deserializer = new TLDeserialization(decrypted);
            const length = deserializer.fetchInt('length');
            const data = deserializer.fetchStringWithLength(length, 'data');
            return JSON.parse(data);
        });
    }
}
const pushSingleManager = new PushSingleManager();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.pushSingleManager = pushSingleManager);
export default pushSingleManager;
