var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { render } from 'solid-js/web';
import { getOverlayRoot } from '@helpers/appWindow';
import appNavigationController from '@components/appNavigationController';
import { MOUNT_CLASS_TO } from '@config/debug';
import deferredPromise from '@helpers/cancellablePromise';
import { doubleRaf } from '@helpers/schedulers';
import pause from '@helpers/schedulers/pause';
import apiManagerProxy from '@lib/apiManagerProxy';
import { takeEncryptionKeyHandoff } from '@lib/passcode/keyHandoff';
import EncryptionKeyStore from '@lib/passcode/keyStore';
import LockScreenHotReloadGuardProvider from '@lib/solidjs/lockScreenHotReloadGuardProvider';
import StaticUtilityClass from '@lib/staticUtilityClass';
class PasscodeLockScreenController extends StaticUtilityClass {
    static getIsLocked() {
        return this.isLocked;
    }
    static tryGetStoredEncryptionHash() {
        return __awaiter(this, void 0, void 0, function* () {
            const storedBase64Key = takeEncryptionKeyHandoff();
            if (storedBase64Key) {
                const isValid = typeof storedBase64Key === 'string'; // storedEncryptionHash instanceof Array && storedEncryptionHash.every((num) => typeof num === 'number');
                if (!isValid)
                    return false;
                const keyAsBuffer = new Uint8Array(atob(storedBase64Key).split('').map(c => c.charCodeAt(0)));
                const importedKey = yield crypto.subtle.importKey('raw', keyAsBuffer, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);
                yield apiManagerProxy.invoke('saveEncryptionKey', importedKey);
                EncryptionKeyStore.save(importedKey);
                return true;
            }
            return false;
        });
    }
    static checkLockState(isLockedCallback) {
        return __awaiter(this, void 0, void 0, function* () {
            const hasStoredEncryptionHash = yield this.tryGetStoredEncryptionHash();
            const isLocked = hasStoredEncryptionHash ?
                false :
                yield apiManagerProxy.invoke('isLocked', undefined);
            this.isLocked = isLocked;
            if (isLocked) {
                yield isLockedCallback();
                yield this.lock();
            }
            else {
                this.appStartupDeferred.resolve();
                this.appStartupDeferred = undefined;
            }
        });
    }
    static waitForUnlock(isLockedCallback) {
        return __awaiter(this, void 0, void 0, function* () {
            this.checkLockState(isLockedCallback);
            yield this.appStartupDeferred;
            this.isLocked = false;
        });
    }
    static lockOtherTabs() {
        return __awaiter(this, void 0, void 0, function* () {
            yield apiManagerProxy.invoke('toggleLockOthers', true);
        });
    }
    static lock(fromLockIcon, onAnimationEnd) {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.mountedElement)
                return;
            this.isLocked = true;
            if (this.appStartupDeferred) {
                this.savedHash = window.location.hash;
                window.location.hash = '';
            }
            const shouldAnimateIn = !!fromLockIcon;
            const importPasscodeLockScreen = () => import('./passcodeLockScreen');
            yield Promise.race([pause(100), importPasscodeLockScreen()]);
            this.mountedElement = document.createElement('div');
            this.mountedElement.classList.add('passcode-lock-screen');
            const clonedLockIcon = fromLockIcon instanceof HTMLElement ? this.cloneLockIcon(fromLockIcon) : undefined;
            if (clonedLockIcon)
                this.mountedElement.append(clonedLockIcon);
            if (shouldAnimateIn) {
                this.mountedElement.classList.add('passcode-lock-screen--hidden');
            }
            getOverlayRoot().append(this.mountedElement);
            const { default: PasscodeLockScreen } = yield importPasscodeLockScreen();
            this.dispose = render(() => (<LockScreenHotReloadGuardProvider>
        <PasscodeLockScreen onUnlock={() => this.unlock()} fromLockIcon={clonedLockIcon} onAnimationEnd={onAnimationEnd}/>
      </LockScreenHotReloadGuardProvider>), this.mountedElement);
            if (shouldAnimateIn) {
                doubleRaf().then(() => __awaiter(this, void 0, void 0, function* () {
                    this.mountedElement.classList.remove('passcode-lock-screen--hidden');
                    if (!clonedLockIcon)
                        pause(200).then(() => {
                            onAnimationEnd();
                        });
                }));
            }
        });
    }
    static cloneLockIcon(icon) {
        const clonedLockIcon = icon.cloneNode(true);
        clonedLockIcon.classList.add('passcode-lock-screen__animated-lock-icon');
        const rect = icon.getBoundingClientRect();
        clonedLockIcon.style.setProperty('--x', (rect.left + rect.width / 2) + 'px');
        clonedLockIcon.style.setProperty('--y', (rect.top + rect.height / 2) + 'px');
        return clonedLockIcon;
    }
    static unlock() {
        var _a;
        const element = this.mountedElement;
        this.mountedElement = undefined;
        this.isLocked = false;
        if (this.savedHash) {
            // window.location.hash = this.savedHash;
            appNavigationController.overrideHash(this.savedHash, true);
        }
        if (element)
            (() => __awaiter(this, void 0, void 0, function* () {
                element.style.setProperty('transition-time', '.12s');
                yield pause(120);
                const next = () => __awaiter(this, void 0, void 0, function* () {
                    var _a;
                    yield pause(250);
                    element.classList.add('passcode-lock-screen--hidden');
                    yield pause(120);
                    (_a = this.dispose) === null || _a === void 0 ? void 0 : _a.call(this);
                    element === null || element === void 0 ? void 0 : element.remove();
                });
                if (document.startViewTransition)
                    document.startViewTransition(next);
                else
                    next();
            }))();
        (_a = this.appStartupDeferred) === null || _a === void 0 ? void 0 : _a.resolve();
        this.appStartupDeferred = undefined;
    }
}
PasscodeLockScreenController.appStartupDeferred = deferredPromise();
PasscodeLockScreenController.savedHash = '';
export default PasscodeLockScreenController;
MOUNT_CLASS_TO['PasscodeLockScreenControler'] = PasscodeLockScreenController;
