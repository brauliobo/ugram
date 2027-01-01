import {IS_PREVIEW} from '@config/debug';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import rootScope from '@lib/rootScope';
import {appStateSource} from '@stores/appStateSource';
import {foldersSidebarSource} from '@stores/foldersSidebar';
import {
  useDismissedSuggestions,
  usePendingSuggestions,
  usePromoDataLoaded
} from '@stores/promo';
import backend from '@backend';

export const BIRTHDAY_CONTACTS_TODAY_SUGGESTION_KEY = 'BIRTHDAY_CONTACTS_TODAY';
export const BIRTHDAY_SETUP_SUGGESTION_KEY = 'BIRTHDAY_SETUP';

const TEST_BIRTHDAY_CONTACTS = IS_PREVIEW && true;
const TEST_BIRTHDAY_CONTACTS_TODAY_COUNT = 1;
const TEST_BIRTHDAY_CONTACTS_INCLUDE_NEARBY = true;
const TEST_BIRTHDAY_CONTACT_PEER_IDS = [];
const EMPTY_CONTACT_BIRTHDAYS = Object.freeze({
  contacts: [],
  yesterday: [],
  today: [],
  tomorrow: []
});

function getTestBirthdayContact(peerId, dayOffset) {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);
  return {
    peerId,
    birthday: backend.model.input.birthday({
      day: date.getDate(),
      month: date.getMonth() + 1
    })
  };
}

async function getTestContactBirthdays(state) {
  const nearbyCount = TEST_BIRTHDAY_CONTACTS_INCLUDE_NEARBY ? 2 : 0;
  const requiredCount = TEST_BIRTHDAY_CONTACTS_TODAY_COUNT + nearbyCount;
  const peerIds = [...new Set(TEST_BIRTHDAY_CONTACT_PEER_IDS)];

  if(peerIds.length < requiredCount) {
    const contactPeers = await backend.contacts.list({
      query: '',
      includeSaved: false,
      sortBy: 'none',
      limit: Math.max(requiredCount * 4, 20)
    });
    const contactPeerIds = contactPeers.map((p) => backend.model.peer.id(p).toPeerId(false));
    const candidates = [...new Set([
      ...state.contacts.map(({peerId}) => peerId),
      ...contactPeerIds
    ])].slice(0, Math.max(requiredCount * 4, 20));
    const regularUsers = await Promise.all(candidates.map(
      (peerId) => backend.peers.isRegularUser(peerId)
    ));

    for(let index = 0; index < candidates.length && peerIds.length < requiredCount; ++index) {
      const peerId = candidates[index];
      if(regularUsers[index] && !peerIds.includes(peerId)) {
        peerIds.push(peerId);
      }
    }
  }

  const today = peerIds
    .slice(0, TEST_BIRTHDAY_CONTACTS_TODAY_COUNT)
    .map((peerId) => getTestBirthdayContact(peerId, 0));
  const yesterdayPeerId = peerIds[TEST_BIRTHDAY_CONTACTS_TODAY_COUNT];
  const tomorrowPeerId = peerIds[TEST_BIRTHDAY_CONTACTS_TODAY_COUNT + 1];
  const yesterday = TEST_BIRTHDAY_CONTACTS_INCLUDE_NEARBY && yesterdayPeerId ?
    [getTestBirthdayContact(yesterdayPeerId, -1)] : [];
  const tomorrow = TEST_BIRTHDAY_CONTACTS_INCLUDE_NEARBY && tomorrowPeerId ?
    [getTestBirthdayContact(tomorrowPeerId, 1)] : [];

  return {
    contacts: [...today, ...yesterday, ...tomorrow],
    yesterday,
    today,
    tomorrow
  };
}

function areBirthdaySnapshotsEqual(prev, next) {
  return prev.collapsed === next.collapsed &&
    prev.contactBirthdays === next.contactBirthdays &&
    prev.firstName === next.firstName &&
    prev.loading === next.loading &&
    prev.premiumPurchaseBlocked === next.premiumPurchaseBlocked &&
    prev.promoDataLoaded === next.promoDataLoaded &&
    prev.dismissedSuggestions === next.dismissedSuggestions &&
    prev.pendingSuggestions === next.pendingSuggestions;
}

export function createBirthdaySuggestionsController(options = {}) {
  const pendingSuggestions = options.pendingSuggestions || usePendingSuggestions();
  const dismissedSuggestions = options.dismissedSuggestions || useDismissedSuggestions();
  const promoDataLoaded = options.promoDataLoaded || usePromoDataLoaded();
  const stateSource = options.appStateSource || appStateSource;
  const sidebarSource = options.foldersSidebarSource || foldersSidebarSource;
  const actions = options.actions || {};
  const resolvePeerTitle = options.getPeerTitle;
  const initialAppState = stateSource.getSnapshot();
  const observable = createObservableSnapshot({
    collapsed: sidebarSource.getSnapshot().isSidebarCollapsed,
    contactBirthdays: undefined,
    firstName: '',
    loading: false,
    premiumPurchaseBlocked: !!initialAppState.appConfig?.premium_purchase_blocked,
    promoDataLoaded: promoDataLoaded(),
    dismissedSuggestions: dismissedSuggestions(),
    pendingSuggestions: pendingSuggestions()
  }, {equals: areBirthdaySnapshotsEqual});
  const cleanups = [];
  let contactBirthdaysRequest = 0;
  let midnightTimeout;
  let destroyed = false;

  const update = (next) => observable.setSnapshot({...observable.getSnapshot(), ...next});
  const canLoadBirthdayContacts = () => TEST_BIRTHDAY_CONTACTS ||
    !observable.getSnapshot().premiumPurchaseBlocked;
  const canShowBirthdayContacts = () => {
    const snapshot = observable.getSnapshot();
    return TEST_BIRTHDAY_CONTACTS || (
      canLoadBirthdayContacts() &&
      snapshot.promoDataLoaded &&
      !snapshot.dismissedSuggestions.has(BIRTHDAY_CONTACTS_TODAY_SUGGESTION_KEY)
    );
  };

  async function resolveFirstName(state) {
    if(state.today.length !== 1) {
      update({firstName: ''});
      return;
    }
    const firstName = await resolvePeerTitle({
      peerId: state.today[0].peerId,
      plainText: true,
      onlyFirstName: true,
      useManagers: true
    });
    if(!destroyed && observable.getSnapshot().contactBirthdays === state) {
      update({firstName});
    }
  }

  async function loadContactBirthdays(force = false) {
    if(!canLoadBirthdayContacts()) {
      ++contactBirthdaysRequest;
      update({contactBirthdays: undefined, firstName: '', loading: false});
      return;
    }

    const request = ++contactBirthdaysRequest;
    update({loading: true});
    try {
      const liveState = await backend.account.getContactBirthdays(force)
        .catch(() => EMPTY_CONTACT_BIRTHDAYS);
      const state = TEST_BIRTHDAY_CONTACTS ? await getTestContactBirthdays(liveState) : liveState;
      if(destroyed || request !== contactBirthdaysRequest) {
        return;
      }
      update({contactBirthdays: state, loading: false});
      void resolveFirstName(state);
      if(canShowBirthdayContacts() && state.today.length) {
        void backend.payments.getStarGiftOptions().catch(() => {});
      }
    }
    catch(error) {
      if(!destroyed && request === contactBirthdaysRequest) {
        update({contactBirthdays: EMPTY_CONTACT_BIRTHDAYS, loading: false});
      }
    }
  }

  function scheduleMidnightRefresh() {
    const now = new Date();
    const nextMidnight = new Date(now);
    nextMidnight.setHours(24, 0, 0, 0);
    midnightTimeout = window.setTimeout(() => {
      scheduleMidnightRefresh();
      void Promise.all([
        backend.account.getPromoData(true).catch(() => {}),
        loadContactBirthdays(true)
      ]);
    }, nextMidnight.getTime() - now.getTime());
  }

  function openGift(peerId) {
    const state = observable.getSnapshot().contactBirthdays || EMPTY_CONTACT_BIRTHDAYS;
    const birthdayPeerIds = new Set(state.contacts.map((contact) => contact.peerId));
    actions.openGift?.({
      peerId,
      birthday: birthdayPeerIds.has(peerId)
    });
  }

  function openBirthdayContacts() {
    const state = observable.getSnapshot().contactBirthdays || EMPTY_CONTACT_BIRTHDAYS;
    if(state.today.length === 1) {
      openGift(state.today[0].peerId);
      return;
    }

    const nearbyContacts = [...state.today, ...state.yesterday, ...state.tomorrow];
    const birthdayPeerIds = new Set(nearbyContacts.map(({peerId}) => peerId));
    const yesterdayPeerIds = new Set(state.yesterday.map(({peerId}) => peerId));
    const todayPeerIds = new Set(state.today.map(({peerId}) => peerId));
    actions.showRecipientPicker?.({
      titleLangKey: 'SendGiftTo',
      placeholder: 'Chat.Menu.SendGift',
      selfPresence: 'SendGiftSelfCaption',
      meAsSaved: false,
      prependPeerIds: nearbyContacts.map(({peerId}) => peerId),
      getSubtitleForElement: (peerId) => {
        const key = todayPeerIds.has(peerId) ? 'Suggestion.BirthdayContacts.Today' :
          yesterdayPeerIds.has(peerId) ? 'Suggestion.BirthdayContacts.Yesterday' :
            birthdayPeerIds.has(peerId) ? 'Suggestion.BirthdayContacts.Tomorrow' : undefined;
        return key ? options.translate?.(key) : undefined;
      },
      onSelect: ([{peerId}]) => openGift(peerId),
      filterPeerTypeBy: ['isRegularUser', 'isBroadcast']
    });
  }

  function dismissContacts() {
    ++contactBirthdaysRequest;
    update({contactBirthdays: undefined, firstName: '', loading: false});
    if(!TEST_BIRTHDAY_CONTACTS) {
      void backend.account.dismissSuggestion(BIRTHDAY_CONTACTS_TODAY_SUGGESTION_KEY);
    }
    actions.showDismissedToast?.();
  }

  function dismissSetup() {
    void backend.account.dismissSuggestion(BIRTHDAY_SETUP_SUGGESTION_KEY);
  }

  function openSetup() {
    actions.showBirthdaySetup?.({
      onSave: async(date) => {
        if(await actions.saveBirthday(date)) {
          dismissSetup();
          return;
        }
        return false;
      }
    });
  }

  cleanups.push(sidebarSource.subscribe((snapshot) => update({collapsed: snapshot.isSidebarCollapsed})));
  cleanups.push(stateSource.subscribe((snapshot, change) => {
    if(!change || change.keys.includes('appConfig')) {
      const blocked = !!snapshot.appConfig?.premium_purchase_blocked;
      const changed = blocked !== observable.getSnapshot().premiumPurchaseBlocked;
      update({premiumPurchaseBlocked: blocked});
      if(changed) {
        void loadContactBirthdays();
      }
    }
  }));
  cleanups.push(promoDataLoaded.subscribe((value) => update({promoDataLoaded: value})));
  cleanups.push(dismissedSuggestions.subscribe((value) => update({dismissedSuggestions: value})));
  cleanups.push(pendingSuggestions.subscribe((value) => update({pendingSuggestions: value})));
  scheduleMidnightRefresh();
  void loadContactBirthdays();

  return {
    contactAvailable() {
      return canShowBirthdayContacts() && !!observable.getSnapshot().contactBirthdays?.today.length;
    },
    dispose() {
      if(destroyed) return;
      destroyed = true;
      ++contactBirthdaysRequest;
      window.clearTimeout(midnightTimeout);
      cleanups.splice(0).forEach((cleanup) => cleanup());
    },
    dismissContacts,
    dismissSetup,
    getSnapshot: observable.getSnapshot,
    openBirthdayContacts,
    openSetup,
    setupAvailable() {
      return observable.getSnapshot().pendingSuggestions.has(BIRTHDAY_SETUP_SUGGESTION_KEY);
    },
    subscribe: observable.subscribe
  };
}
