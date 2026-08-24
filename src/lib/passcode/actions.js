var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import bytesCmpConstTime from '@helpers/bytes/bytesCmpConstTime';
import { setAppSettings } from '@stores/appSettings';
import AccountController from '@lib/accounts/accountController';
import commonStateStorage from '@lib/commonStateStorage';
import CacheStorageController from '@lib/files/cacheStorage';
import { useLockScreenHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import DeferredIsUsingPasscode from '@lib/passcode/deferredIsUsingPasscode';
import EncryptionKeyStore from '@lib/passcode/keyStore';
import { createEncryptionArtifactsForPasscode, deriveEncryptionKey, hashPasscode } from '@lib/passcode/utils';
export function createPasscodeActions({ rootScope, apiManagerProxy, setAppSettings }) {
    function disableCacheStorages() {
        return __awaiter(this, void 0, void 0, function* () {
            CacheStorageController.temporarilyToggle(false);
            yield apiManagerProxy.invoke('toggleCacheStorage', false);
            yield apiManagerProxy.serviceMessagePort.invoke('toggleCacheStorage', false);
        });
    }
    function enableCacheStorages() {
        return __awaiter(this, void 0, void 0, function* () {
            CacheStorageController.temporarilyToggle(true);
            yield apiManagerProxy.invoke('toggleCacheStorage', true);
            yield apiManagerProxy.serviceMessagePort.invoke('toggleCacheStorage', true);
        });
    }
    function clearCacheStorages() {
        return __awaiter(this, void 0, void 0, function* () {
            yield CacheStorageController.clearEncryptableStorages();
            CacheStorageController.resetOpenEncryptableCacheStorages();
            yield Promise.all([
                apiManagerProxy.invoke('resetEncryptableCacheStorages', void 0),
                apiManagerProxy.serviceMessagePort.invoke('resetEncryptableCacheStorages', void 0)
            ]);
        });
    }
    function enablePasscode(passcode) {
        return __awaiter(this, void 0, void 0, function* () {
            const { verificationHash, verificationSalt, encryptionSalt, encryptionKey } = yield createEncryptionArtifactsForPasscode(passcode);
            passcode = ''; // forget
            yield commonStateStorage.set({
                passcode: {
                    verificationHash,
                    verificationSalt,
                    encryptionSalt
                }
            });
            yield setAppSettings('passcode', 'enabled', true);
            yield disableCacheStorages();
            yield clearCacheStorages();
            const togglePayload = {
                isUsingPasscode: true,
                encryptionKey
            };
            yield apiManagerProxy.invoke('toggleUsingPasscode', togglePayload);
            yield apiManagerProxy.serviceMessagePort.invoke('toggleUsingPasscode', Object.assign({ type: 'full' }, togglePayload));
            rootScope.dispatchEvent('toggle_using_passcode', true);
            // The session storage should first get encrypted in the mtproto worker, then we can use start using the encrypted proxy here
            DeferredIsUsingPasscode.resolveDeferred(true);
            EncryptionKeyStore.save(encryptionKey);
            yield enableCacheStorages();
            yield AccountController.updateStorageForLegacy(null); // remove access keys from unencrypted local storage
        });
    }
    function isMyPasscode(passcode) {
        return __awaiter(this, void 0, void 0, function* () {
            const passcodeData = yield commonStateStorage.get('passcode', false);
            if (!(passcodeData === null || passcodeData === void 0 ? void 0 : passcodeData.verificationHash) || !(passcodeData === null || passcodeData === void 0 ? void 0 : passcodeData.verificationSalt))
                return false;
            const hashed = yield hashPasscode(passcode, passcodeData.verificationSalt);
            passcode = ''; // forget
            return bytesCmpConstTime(hashed, passcodeData.verificationHash);
        });
    }
    function disablePasscode() {
        return __awaiter(this, void 0, void 0, function* () {
            yield setAppSettings('passcode', 'enabled', false);
            rootScope.dispatchEvent('toggle_using_passcode', false);
            yield disableCacheStorages();
            yield clearCacheStorages();
            yield apiManagerProxy.invoke('toggleUsingPasscode', { isUsingPasscode: false });
            yield apiManagerProxy.serviceMessagePort.invoke('toggleUsingPasscode', { type: 'full', isUsingPasscode: false });
            EncryptionKeyStore.save(null);
            DeferredIsUsingPasscode.resolveDeferred(false);
            yield enableCacheStorages();
            commonStateStorage.delete('passcode');
        });
    }
    /**
     * Note: Re-encrypts everything with a different hash even if the passcode is the same
     */
    function changePasscode(passcode) {
        return __awaiter(this, void 0, void 0, function* () {
            const { verificationHash, verificationSalt, encryptionSalt, encryptionKey } = yield createEncryptionArtifactsForPasscode(passcode);
            passcode = ''; // forget
            const toStore = {
                verificationHash,
                verificationSalt,
                encryptionSalt
            };
            yield disableCacheStorages();
            yield clearCacheStorages();
            yield apiManagerProxy.invoke('changePasscode', {
                toStore,
                encryptionKey
            });
            yield apiManagerProxy.serviceMessagePort.invoke('saveEncryptionKey', encryptionKey);
            EncryptionKeyStore.save(encryptionKey);
            yield enableCacheStorages();
            // Just to set local cache, not really needed)
            yield commonStateStorage.set({
                passcode: toStore
            }, true);
        });
    }
    /**
     * Warning! don't call on an unverified password
     */
    function unlockWithPasscode(passcode) {
        return __awaiter(this, void 0, void 0, function* () {
            const passcodeData = yield commonStateStorage.get('passcode', false);
            if (!(passcodeData === null || passcodeData === void 0 ? void 0 : passcodeData.encryptionSalt))
                throw new Error('No encryption salt found in storage');
            const encryptionKey = yield deriveEncryptionKey(passcode, passcodeData.encryptionSalt);
            passcode = ''; // forget;
            EncryptionKeyStore.save(encryptionKey);
            yield apiManagerProxy.invoke('saveEncryptionKey', encryptionKey);
            // Make sure we resolve the DeferredIsUsingPasscode as there is no storage available in SW to get the value
            yield apiManagerProxy.serviceMessagePort.invoke('toggleUsingPasscode', { type: 'full', isUsingPasscode: true, encryptionKey });
            apiManagerProxy.invokeVoid('toggleLockOthers', false);
        });
    }
    return {
        enablePasscode,
        isMyPasscode,
        disablePasscode,
        changePasscode,
        unlockWithPasscode
    };
}
export function usePasscodeActions() {
    const { rootScope, apiManagerProxy } = useLockScreenHotReloadGuard();
    return createPasscodeActions({ rootScope, apiManagerProxy, setAppSettings });
}
