import bytesCmpConstTime from '@helpers/bytes/bytesCmpConstTime';
import AccountController from '@lib/accounts/accountController';
import commonStateStorage from '@lib/commonStateStorage';
import CacheStorageController from '@lib/files/cacheStorage';
import DeferredIsUsingPasscode from '@lib/passcode/deferredIsUsingPasscode';
import EncryptionKeyStore from '@lib/passcode/keyStore';
import { createEncryptionArtifactsForPasscode, deriveEncryptionKey, hashPasscode } from '@lib/passcode/utils';
import {events} from '@/host/events';
import {HOST_EVENTS} from '@/host/eventNames';
import {getServiceMessagePort, requireHostProxy} from '@/host/runtime';

function invokeServicePort(operation, method, payload) {
    const servicePort = getServiceMessagePort(operation);
    return servicePort ? servicePort.invoke(method, payload) : Promise.resolve();
}

export function createPasscodeActions({ setAppSettings } = {}) {
    async function disableCacheStorages() {
        const proxy = requireHostProxy('passcode.disableCacheStorages');
        CacheStorageController.temporarilyToggle(false);
        await proxy.invoke('toggleCacheStorage', false);
        await invokeServicePort('passcode.disableCacheStorages', 'toggleCacheStorage', false);
    }
    async function enableCacheStorages() {
        const proxy = requireHostProxy('passcode.enableCacheStorages');
        CacheStorageController.temporarilyToggle(true);
        await proxy.invoke('toggleCacheStorage', true);
        await invokeServicePort('passcode.enableCacheStorages', 'toggleCacheStorage', true);
    }
    async function clearCacheStorages() {
        const proxy = requireHostProxy('passcode.clearCacheStorages');
        await CacheStorageController.clearEncryptableStorages();
        CacheStorageController.resetOpenEncryptableCacheStorages();
        await Promise.all([
            proxy.invoke('resetEncryptableCacheStorages', void 0),
            invokeServicePort('passcode.clearCacheStorages', 'resetEncryptableCacheStorages', void 0)
        ]);
    }
    async function enablePasscode(passcode) {
        const proxy = requireHostProxy('passcode.enablePasscode');
        const { verificationHash, verificationSalt, encryptionSalt, encryptionKey } = await createEncryptionArtifactsForPasscode(passcode);
        passcode = ''; // forget
        await commonStateStorage.set({
            passcode: {
                verificationHash,
                verificationSalt,
                encryptionSalt
            }
        });
        await setAppSettings('passcode', 'enabled', true);
        await disableCacheStorages();
        await clearCacheStorages();
        const togglePayload = {
            isUsingPasscode: true,
            encryptionKey
        };
        await proxy.invoke('toggleUsingPasscode', togglePayload);
        await invokeServicePort('passcode.enablePasscode', 'toggleUsingPasscode', Object.assign({ type: 'full' }, togglePayload));
        events.emit(HOST_EVENTS.TOGGLE_USING_PASSCODE, true);
        // The session storage should first get encrypted in the mtproto worker, then we can use start using the encrypted proxy here
        DeferredIsUsingPasscode.resolveDeferred(true);
        EncryptionKeyStore.save(encryptionKey);
        await enableCacheStorages();
        await AccountController.updateStorageForLegacy(null); // remove access keys from unencrypted local storage
    }
    async function isMyPasscode(passcode) {
        const passcodeData = await commonStateStorage.get('passcode', false);
        if (!(passcodeData === null || passcodeData === void 0 ? void 0 : passcodeData.verificationHash) || !(passcodeData === null || passcodeData === void 0 ? void 0 : passcodeData.verificationSalt))
            return false;
        const hashed = await hashPasscode(passcode, passcodeData.verificationSalt);
        passcode = ''; // forget
        return bytesCmpConstTime(hashed, passcodeData.verificationHash);
    }
    async function disablePasscode() {
        const proxy = requireHostProxy('passcode.disablePasscode');
        await setAppSettings('passcode', 'enabled', false);
        events.emit(HOST_EVENTS.TOGGLE_USING_PASSCODE, false);
        await disableCacheStorages();
        await clearCacheStorages();
        await proxy.invoke('toggleUsingPasscode', { isUsingPasscode: false });
        await invokeServicePort('passcode.disablePasscode', 'toggleUsingPasscode', { type: 'full', isUsingPasscode: false });
        EncryptionKeyStore.save(null);
        DeferredIsUsingPasscode.resolveDeferred(false);
        await enableCacheStorages();
        await commonStateStorage.delete('passcode');
    }
    /**
     * Note: Re-encrypts everything with a different hash even if the passcode is the same
     */
    async function changePasscode(passcode) {
        const proxy = requireHostProxy('passcode.changePasscode');
        const { verificationHash, verificationSalt, encryptionSalt, encryptionKey } = await createEncryptionArtifactsForPasscode(passcode);
        passcode = ''; // forget
        const toStore = {
            verificationHash,
            verificationSalt,
            encryptionSalt
        };
        await disableCacheStorages();
        await clearCacheStorages();
        await proxy.invoke('changePasscode', {
            toStore,
            encryptionKey
        });
        await invokeServicePort('passcode.changePasscode', 'saveEncryptionKey', encryptionKey);
        EncryptionKeyStore.save(encryptionKey);
        await enableCacheStorages();
        // Just to set local cache, not really needed)
        await commonStateStorage.set({
            passcode: toStore
        }, true);
    }
    /**
     * Warning! don't call on an unverified password
     */
    async function unlockWithPasscode(passcode) {
        const proxy = requireHostProxy('passcode.unlockWithPasscode');
        const passcodeData = await commonStateStorage.get('passcode', false);
        if (!(passcodeData === null || passcodeData === void 0 ? void 0 : passcodeData.encryptionSalt))
            throw new Error('No encryption salt found in storage');
        const encryptionKey = await deriveEncryptionKey(passcode, passcodeData.encryptionSalt);
        passcode = ''; // forget;
        EncryptionKeyStore.save(encryptionKey);
        await proxy.invoke('saveEncryptionKey', encryptionKey);
        // Make sure we resolve the DeferredIsUsingPasscode as there is no storage available in SW to get the value
        await invokeServicePort('passcode.unlockWithPasscode', 'toggleUsingPasscode', { type: 'full', isUsingPasscode: true, encryptionKey });
        proxy.invokeVoid('toggleLockOthers', false);
    }
    return {
        enablePasscode,
        isMyPasscode,
        disablePasscode,
        changePasscode,
        unlockWithPasscode
    };
}
