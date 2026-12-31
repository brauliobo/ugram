import {createObservableSnapshot} from '@helpers/observableSnapshot';
import selectPendingSuggestion from '@components/sidebarLeft/selectPendingSuggestion';
import IS_NOTIFICATION_SUPPORTED from '@environment/notificationSupport';
import IS_WEB_AUTHN_SUPPORTED from '@environment/webAuthn';
import {appSettingsSource, setAppSettings} from '@stores/appSettings';
import {appStateSource} from '@stores/appStateSource';
import {botConnectionReviewsSource} from '@stores/chatAutomation';
import {foldersSidebarSource} from '@stores/foldersSidebar';
import {usePendingSuggestions} from '@stores/promo';
import rootScope from '@lib/rootScope';
import uiNotificationsManager from '@lib/uiNotificationsManager';
import showFrozenPopup from '@components/popups/frozen';
import backend from '@backend';

const PASSKEY_SETUP_KEY = 'SETUP_PASSKEY';

function notificationPermission() {
  return typeof Notification === 'undefined' ? 'denied' : Notification.permission;
}

function isNotificationSuggestionAvailable(settings, supported) {
  return supported && !settings.notifications?.suggested && notificationPermission() !== 'granted';
}

function arePendingSuggestionSnapshotsEqual(prev, next) {
  return prev.kind === next.kind &&
    prev.collapsed === next.collapsed &&
    prev.premiumPurchaseBlocked === next.premiumPurchaseBlocked &&
    prev.botConnectionReviews === next.botConnectionReviews &&
    prev.pendingSuggestions === next.pendingSuggestions;
}

export function createPendingSuggestionController(options = {}) {
  const pendingSuggestions = options.pendingSuggestions || usePendingSuggestions();
  const stateSource = options.appStateSource || appStateSource;
  const settingsSource = options.appSettingsSource || appSettingsSource;
  const sidebarSource = options.foldersSidebarSource || foldersSidebarSource;
  const reviewsSource = options.botConnectionReviewsSource || botConnectionReviewsSource;
  const managers = options.managers;
  const actions = options.actions || {};
  const updateSettings = options.setAppSettings || setAppSettings;
  const notificationSupported = options.notificationSupported ?? IS_NOTIFICATION_SUPPORTED;
  const webAuthnSupported = options.webAuthnSupported ?? IS_WEB_AUTHN_SUPPORTED;
  const ownsBirthdaySuggestions = options.ownsBirthdaySuggestions ?? !options.birthdaySuggestions;
  const birthdaySuggestions = options.birthdaySuggestions || {
    contacts: {available: () => false},
    setup: {available: () => false},
    subscribe: () => () => {},
    dispose: () => {}
  };
  const observable = createObservableSnapshot({
    botConnectionReviews: reviewsSource.getSnapshot(),
    collapsed: sidebarSource.getSnapshot().isSidebarCollapsed,
    kind: undefined,
    pendingSuggestions: pendingSuggestions(),
    premiumPurchaseBlocked: false
  }, {equals: arePendingSuggestionSnapshotsEqual});
  const cleanups = [];
  let disposed = false;

  const getAvailability = () => {
    const state = stateSource.getSnapshot();
    const settings = settingsSource.get();
    const pending = pendingSuggestions();
    const reviews = reviewsSource.getSnapshot();
    return {
      birthdayContacts: birthdaySuggestions.contacts.available(),
      birthdaySetup: birthdaySuggestions.setup.available(),
      frozen: !!state.appConfig?.freeze_since_date,
      notifications: isNotificationSuggestionAvailable(settings, notificationSupported),
      passkey: webAuthnSupported && pending.has(PASSKEY_SETUP_KEY),
      bot: reviews.length > 0
    };
  };

  const update = () => {
    if(disposed) return;
    const reviews = reviewsSource.getSnapshot();
    const availability = getAvailability();
    const nextKind = availability.bot ? 'bot' : selectPendingSuggestion(availability);
    observable.setSnapshot({
      botConnectionReviews: reviews,
      collapsed: sidebarSource.getSnapshot().isSidebarCollapsed,
      kind: nextKind,
      pendingSuggestions: pendingSuggestions(),
      premiumPurchaseBlocked: !!stateSource.getSnapshot().appConfig?.premium_purchase_blocked
    });
  };

  function dismissNotification() {
    void updateSettings('notifications', 'suggested', true);
    if(actions.showNotificationDismissed) actions.showNotificationDismissed();
    else void import('@components/toast').then(({toastNew}) => toastNew({langPackKey: 'Suggestion.Notifications.Dismissed'}));
    update();
  }

  function dismissPasskey() {
    void backend.account.dismissSuggestion(PASSKEY_SETUP_KEY);
    update();
  }

  async function activate(kind) {
    if(disposed) return false;
    if(kind === 'frozen') {
      if(actions.showFrozenPopup) actions.showFrozenPopup();
      else showFrozenPopup();
      return true;
    }
    if(kind === 'notifications') {
      if(!notificationSupported || typeof Notification === 'undefined') {
        dismissNotification();
        return true;
      }
      try {
        const permission = await Notification.requestPermission();
        if(permission === 'granted') {
          await updateSettings('notifications', 'suggested', true);
          if(actions.onNotificationEnabled) actions.onNotificationEnabled();
          else void uiNotificationsManager.onPushConditionsChange();
          update();
        }
        else if(permission === 'denied') {
          dismissNotification();
        }
        return true;
      }
      catch{
        dismissNotification();
        return false;
      }
    }
    if(kind === 'passkey') {
      if(actions.showPasskeyPopup) actions.showPasskeyPopup(dismissPasskey);
      else void import('@components/popups/passkey').then(({default: showPasskeyPopup}) => showPasskeyPopup(dismissPasskey));
      return true;
    }
    return false;
  }

  function dismiss(kind) {
    if(kind === 'notifications') {
      dismissNotification();
      return;
    }
    if(kind === 'passkey') dismissPasskey();
  }

  cleanups.push(sidebarSource.subscribe(update));
  cleanups.push(stateSource.subscribe((_snapshot, change) => {
    if(!change || !Array.isArray(change.keys) || !change.keys.length || change.keys.includes('appConfig')) {
      update();
    }
  }));
  cleanups.push(settingsSource.subscribe((change) => {
    const keys = change?.keys;
    if(!Array.isArray(keys) || !keys.length || keys[0] === 'notifications') {
      update();
    }
  }));
  cleanups.push(pendingSuggestions.subscribe(update));
  cleanups.push(reviewsSource.subscribe(update));
  cleanups.push(birthdaySuggestions.subscribe(update));
  if(options.createEmailSetupSuggestion) {
    cleanups.push(options.createEmailSetupSuggestion({pendingSuggestions, managers}));
  }
  else {
    void import('@components/sidebarLeft/emailSetupSuggestion').then(({default: createEmailSetupSuggestion}) => {
      if(!disposed) cleanups.push(createEmailSetupSuggestion({pendingSuggestions, managers}));
    }).catch(() => {});
  }
  update();

  return {
    activate,
    birthdaySuggestions,
    dismiss,
    dispose() {
      if(disposed) return;
      disposed = true;
      cleanups.splice(0).forEach((cleanup) => cleanup?.());
      if(ownsBirthdaySuggestions) birthdaySuggestions.dispose();
    },
    getSnapshot: observable.getSnapshot,
    subscribe: observable.subscribe
  };
}
