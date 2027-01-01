import {PRIVACY_NAVIGATION_TARGETS} from '@components/vueTabs/privacyAndSecurityNavigationTargets';
import backend from '@backend';
import host from '@/host';

export {PRIVACY_NAVIGATION_TARGETS};

const privacyTargets = Object.freeze({
  about          : PRIVACY_NAVIGATION_TARGETS.privacyAbout,
  addToGroups    : PRIVACY_NAVIGATION_TARGETS.privacyAddToGroups,
  birthday       : PRIVACY_NAVIGATION_TARGETS.privacyBirthday,
  calls          : PRIVACY_NAVIGATION_TARGETS.privacyCalls,
  forwardMessages: PRIVACY_NAVIGATION_TARGETS.privacyForwards,
  gifts          : PRIVACY_NAVIGATION_TARGETS.privacyGifts,
  lastSeen       : PRIVACY_NAVIGATION_TARGETS.privacyLastSeen,
  messages       : PRIVACY_NAVIGATION_TARGETS.privacyMessages,
  phoneNumber    : PRIVACY_NAVIGATION_TARGETS.privacyPhone,
  profilePhoto   : PRIVACY_NAVIGATION_TARGETS.privacyPhoto,
  savedMusic     : PRIVACY_NAVIGATION_TARGETS.privacySavedMusic,
  voices         : PRIVACY_NAVIGATION_TARGETS.privacyVoices
});

export function createPrivacyAndSecurityNavigationController(options) {
  const subscriptions = new Set();
  let disposed = false;

  const listen = (tab, event, callback) => {
    const guarded = (...args) => {
      if(!disposed) callback(...args);
    };
    tab.eventListener.addEventListener(event, guarded);
    const unsubscribe = () => tab.eventListener.removeEventListener(event, guarded);
    subscriptions.add(unsubscribe);
    return guarded;
  };

  const finishOpen = (tab, payload, listeners) => {
    if(disposed) return;
    if(listeners) {
      for(const [event, callback] of Object.entries(listeners)) listen(tab, event, callback);
    }
    void tab.open(payload);
    return tab;
  };

  const open = (target, payload, listeners) => {
    if(disposed) return;
    const tab = options.navigation.createTab(target);
    if(tab instanceof Promise) {
      void tab.then((resolvedTab) => finishOpen(resolvedTab, payload, listeners));
      return;
    }
    return finishOpen(tab, payload, listeners);
  };

  return {
    openBlockedUsers(peerIds) {
      open(PRIVACY_NAVIGATION_TARGETS.blockedUsers, {peerIds});
    },
    openTwoFactor(state) {
      const unconfirmedEmailPattern = backend.model.auth.passwordDetails(state)?.unconfirmedEmailPattern;
      if(backend.model.auth.hasPassword(state)) {
        open(PRIVACY_NAVIGATION_TARGETS.twoFactorEnter, {state});
      } else if(unconfirmedEmailPattern) {
        void backend.privacy.resendRecoveryEmail();
        open(PRIVACY_NAVIGATION_TARGETS.twoFactorConfirm, {
          state,
          email  : options.formatEmailPattern(unconfirmedEmailPattern),
          length : 6,
          isFirst: true
        });
      } else {
        open(PRIVACY_NAVIGATION_TARGETS.twoFactorSetup, {state});
      }
    },
    openPasscode(enabled) {
      if(!enabled) {
        open(PRIVACY_NAVIGATION_TARGETS.passcodeLock);
        return;
      }
      open(PRIVACY_NAVIGATION_TARGETS.passcodeEnter, {
        buttonText: 'PasscodeLock.Next',
        inputLabel: 'PasscodeLock.EnterYourPasscode',
        async onSubmit(passcode) {
          const isCorrect = await host.security.verifyPasscode(passcode);
          passcode = '';
          if(!isCorrect) throw {};
          open(PRIVACY_NAVIGATION_TARGETS.passcodeLock);
        }
      });
    },
    openActiveWebSessions(authorizations, onDestroyed) {
      open(PRIVACY_NAVIGATION_TARGETS.activeWebSessions, authorizations, {destroy: onDestroyed});
    },
    openAutoDelete(period, onSaved) {
      open(PRIVACY_NAVIGATION_TARGETS.autoDelete, {period, onSaved});
    },
    openChangeLoginEmail(isInitialSetup) {
      open(PRIVACY_NAVIGATION_TARGETS.changeLoginEmail, {isInitialSetup});
    },
    openPasskeys(controller) {
      open(PRIVACY_NAVIGATION_TARGETS.passkeys, controller);
    },
    openPrivacy(tabId, globalPrivacy, onSaved) {
      const target = privacyTargets[tabId];
      if(tabId === 'lastSeen' || tabId === 'gifts') {
        open(target, globalPrivacy, {
          privacy: (promise) => void Promise.resolve(promise).then(onSaved)
        });
      } else if(tabId === 'messages') {
        open(target, {
          onSaved: (promise) => void Promise.resolve(promise).then(onSaved)
        });
      } else {
        open(target);
      }
    },
    dispose() {
      if(disposed) return;
      disposed = true;
      for(const unsubscribe of subscriptions) unsubscribe();
      subscriptions.clear();
    }
  };
}
