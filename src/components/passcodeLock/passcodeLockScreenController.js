import {mountVueRegion, VueRegionMode} from '@/vue';
import {MOUNT_CLASS_TO} from '@config/debug';
import appNavigationController from '@components/appNavigationController';
import {getOverlayRoot} from '@helpers/appWindow';
import deferredPromise from '@helpers/cancellablePromise';
import {doubleRaf} from '@helpers/schedulers';
import pause from '@helpers/schedulers/pause';
import backend from '@backend';
import host from '@/host';
import DeferredIsUsingPasscode from '@lib/passcode/deferredIsUsingPasscode';
import {takeEncryptionKeyHandoff} from '@lib/passcode/keyHandoff';
import EncryptionKeyStore from '@lib/passcode/keyStore';
import StaticUtilityClass from '@lib/staticUtilityClass';

class PasscodeLockScreenController extends StaticUtilityClass {
  static getIsLocked() {
    return this.isLocked;
  }

  static async tryGetStoredEncryptionHash() {
    const storedBase64Key = takeEncryptionKeyHandoff();
    if(!storedBase64Key || typeof storedBase64Key !== 'string') return false;
    const keyAsBuffer = new Uint8Array(atob(storedBase64Key).split('').map((character) => character.charCodeAt(0)));
    const importedKey = await crypto.subtle.importKey('raw', keyAsBuffer, {name: 'AES-GCM'}, true, ['encrypt', 'decrypt']);
    await host.security.saveEncryptionKey(importedKey);
    EncryptionKeyStore.save(importedKey);
    return true;
  }

  static async checkLockState(isLockedCallback) {
    const hasStoredEncryptionHash = await this.tryGetStoredEncryptionHash();
    let isLocked = false;
    if(!hasStoredEncryptionHash) {
      // Main thread already reads `settings.passcode.enabled` from commonStateStorage
      // at module load. Only wait on the MTProto worker's `isLocked` RPC when passcode
      // lock is actually enabled, avoiding a 1-2s cold-boot stall waiting on worker init.
      const isUsingPasscode = await DeferredIsUsingPasscode.isUsingPasscode();
      isLocked = isUsingPasscode ? await host.security.isLocked() : false;
    }
    this.isLocked = isLocked;
    if(isLocked) {
      await isLockedCallback();
      await this.lock();
      return;
    }
    this.appStartupDeferred.resolve();
    this.appStartupDeferred = undefined;
  }

  static async waitForUnlock(isLockedCallback) {
    void this.checkLockState(isLockedCallback);
    await this.appStartupDeferred;
    this.isLocked = false;
  }

  static async lockOtherTabs() {
    await host.security.toggleLockOtherTabs(true);
  }

  static async lock(fromLockIcon, onAnimationEnd) {
    if(this.mountedElement) return;
    this.isLocked = true;
    if(fromLockIcon && backend.supports('account.deviceLock')) {
      void backend.account.setNotificationLockDelay(1);
    }
    if(this.appStartupDeferred) {
      this.savedHash = window.location.hash;
      window.location.hash = '';
    }
    const shouldAnimateIn = !!fromLockIcon;
    const importPasscodeLockScreen = () => import('./PasscodeLockScreen.vue');
    await Promise.race([pause(100), importPasscodeLockScreen()]);

    const overlay = document.createElement('div');
    overlay.classList.add('passcode-lock-screen');
    const host = document.createElement('div');
    host.className = 'passcode-lock-screen__vue-host';
    overlay.append(host);
    const clonedLockIcon = fromLockIcon instanceof HTMLElement ? this.cloneLockIcon(fromLockIcon) : undefined;
    if(clonedLockIcon) overlay.append(clonedLockIcon);
    if(shouldAnimateIn) overlay.classList.add('passcode-lock-screen--hidden');
    getOverlayRoot().append(overlay);

    const {default: PasscodeLockScreen} = await importPasscodeLockScreen();
    this.mountedElement = overlay;
    this.mount = mountVueRegion({
      component: PasscodeLockScreen,
      target: host,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        fromLockIcon: clonedLockIcon,
        onAnimationEnd,
        onUnlock: () => this.unlock()
      }
    });
    if(!shouldAnimateIn) return;
    await doubleRaf();
    overlay.classList.remove('passcode-lock-screen--hidden');
    if(!clonedLockIcon) {
      await pause(200);
      onAnimationEnd?.();
    }
  }

  static cloneLockIcon(icon) {
    const clonedLockIcon = icon.cloneNode(true);
    clonedLockIcon.classList.add('passcode-lock-screen__animated-lock-icon');
    const rect = icon.getBoundingClientRect();
    clonedLockIcon.style.setProperty('--x', `${rect.left + rect.width / 2}px`);
    clonedLockIcon.style.setProperty('--y', `${rect.top + rect.height / 2}px`);
    return clonedLockIcon;
  }

  static unlock() {
    const element = this.mountedElement;
    const mount = this.mount;
    this.mountedElement = undefined;
    this.mount = undefined;
    this.isLocked = false;
    if(this.savedHash) appNavigationController.overrideHash(this.savedHash, true);
    if(element) {
      void (async() => {
        element.style.setProperty('transition-time', '.12s');
        await pause(120);
        const remove = async() => {
          await pause(250);
          element.classList.add('passcode-lock-screen--hidden');
          await pause(120);
          mount?.unmount();
          element.remove();
        };
        if(document.startViewTransition && document.visibilityState === 'visible') {
          const ignoreSkipped = (err) => {
            if(err?.name !== 'AbortError') {
              throw err;
            }
          };
          const transition = document.startViewTransition(remove);
          transition.ready.catch(ignoreSkipped);
          transition.updateCallbackDone.catch(ignoreSkipped);
          transition.finished.catch(ignoreSkipped);
        } else {
          void remove();
        }
      })();
    }
    this.appStartupDeferred?.resolve();
    this.appStartupDeferred = undefined;
  }
}

PasscodeLockScreenController.appStartupDeferred = deferredPromise();
PasscodeLockScreenController.savedHash = '';

export default PasscodeLockScreenController;
MOUNT_CLASS_TO.PasscodeLockScreenControler = PasscodeLockScreenController;
