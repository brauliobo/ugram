import PasscodeLockScreenController from '@components/passcodeLock/passcodeLockScreenController';
import ListenerSetter from '@helpers/listenerSetter';
import {joinDeepPath} from '@helpers/object/setDeepProperty';
import {addShortcutListener} from '@helpers/shortcutListener';
import {getAppWindow} from '@helpers/appWindow';
import apiManagerProxy from '@lib/apiManagerProxy';
import appImManager from '@lib/appImManager';
import rootScope from '@lib/rootScope';
import backend from '@backend';

export default function useLockScreenShortcut() {
  const listenerSetter = new ListenerSetter();
  let disposed = false;
  let removeShortcut;
  let enabled = false;
  let shortcutEnabled = false;
  let shortcutKeys = [];

  const clearShortcut = () => {
    removeShortcut?.();
    removeShortcut = undefined;
    appImManager.isShiftLockShortcut = false;
  };

  const updateShortcut = () => {
    clearShortcut();
    if(disposed || PasscodeLockScreenController.getIsLocked() || !enabled || !shortcutEnabled || !shortcutKeys.length) {
      return;
    }

    const combo = [...shortcutKeys, 'KeyL'].join('+');
    const isShiftLockShortcut = combo === 'Shift+KeyL';
    appImManager.isShiftLockShortcut = isShiftLockShortcut;
    removeShortcut = addShortcutListener([combo], (_, event) => {
      const activeElement = getAppWindow().document.activeElement;
      if(isShiftLockShortcut && activeElement && (activeElement.isContentEditable || ['INPUT', 'TEXTAREA'].includes(activeElement.tagName))) {
        return;
      }

      event.preventDefault();
      PasscodeLockScreenController.lock(true, () => {
        apiManagerProxy.lock();
      });
    }, false);
  };

  const applySettingsUpdate = ({key, value}) => {
    if(key === joinDeepPath('settings', 'passcode', 'enabled')) {
      enabled = !!value;
    }
    else if(key === joinDeepPath('settings', 'passcode', 'lockShortcut')) {
      shortcutKeys = value || [];
    }
    else if(key === joinDeepPath('settings', 'passcode', 'lockShortcutEnabled')) {
      shortcutEnabled = !!value;
    }
    else {
      return;
    }

    updateShortcut();
  };

  listenerSetter.add(rootScope)('settings_updated', applySettingsUpdate);
  void backend.settings.getState().then((state) => {
    if(disposed) {
      return;
    }

    const passcode = state.settings?.passcode;
    enabled = !!passcode?.enabled;
    shortcutEnabled = !!passcode?.lockShortcutEnabled;
    shortcutKeys = passcode?.lockShortcut || [];
    updateShortcut();
  });

  return {
    dispose() {
      if(disposed) {
        return;
      }

      disposed = true;
      clearShortcut();
      listenerSetter.removeAll();
    }
  };
}
