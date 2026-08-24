import '@helpers/peerIdPolyfill';
import type {GlobalPrivacySettings, InputPrivacyRule, InputUser, PrivacyRule} from '@layer';
import {mountVue, type VueMountHandle} from '@/vue';
import PrivacyMessagesTab from '@components/vueTabs/PrivacyMessagesTab.vue';
import type {
  MessagesPrivacyManagers,
  MessagesPrivacyTabBridge
} from '@components/vueTabs/privacyMessagesModel';

type PrivacyMessagesE2EState = {
  closed: boolean,
  exceptionPickerCalls: number,
  selectedPeerCount: number,
  savedGlobalStars?: string | number,
  savedPremiumRequired?: boolean,
  savedRuleKinds: string[],
  savedChatIds: number[],
  savedUserIds: number[],
  destroy: () => void
};

const userPeerId = (11 as UserId).toPeerId();
const chatPeerId = (42 as ChatId).toPeerId(true);

function createUserInput(userId: UserId) {
  return {
    _: 'inputUser',
    user_id: userId,
    access_hash: 1
  } as InputUser.inputUser;
}

function createPrivacyRules(): PrivacyRule[] {
  return [{
    _: 'privacyValueAllowUsers',
    users: [11]
  } as PrivacyRule, {
    _: 'privacyValueAllowChatParticipants',
    chats: [42]
  } as PrivacyRule];
}

function createGlobalPrivacySettings(): GlobalPrivacySettings {
  return {
    _: 'globalPrivacySettings',
    pFlags: {},
    noncontact_peers_paid_stars: 250
  };
}

export function mountPrivacyMessagesE2E() {
  const host = document.createElement('div');
  host.className = 'privacy-messages-e2e-host';
  document.body.append(host);

  const header = document.createElement('div');
  header.className = 'privacy-messages-e2e-header';
  host.append(header);
  const mountTarget = document.createElement('div');
  host.append(mountTarget);

  const savedRuleKinds: string[] = [];
  const savedChatIds: number[] = [];
  const savedUserIds: number[] = [];
  let closed = false;
  let exceptionPickerCalls = 0;
  let selectedPeerCount = 2;
  let mount: VueMountHandle | undefined;

  const state: PrivacyMessagesE2EState = {
    closed,
    exceptionPickerCalls,
    selectedPeerCount,
    savedRuleKinds,
    savedChatIds,
    savedUserIds,
    destroy: () => {
      mount?.unmount();
      mount = undefined;
      host.remove();
      delete (window as any).__privacyMessagesVueE2E;
    }
  };

  const managers: MessagesPrivacyManagers = {
    getPrivacy: async() => createPrivacyRules(),
    getGlobalPrivacySettings: async() => createGlobalPrivacySettings(),
    setGlobalPrivacySettings: async(settings) => {
      state.savedGlobalStars = settings.noncontact_peers_paid_stars;
      state.savedPremiumRequired = !!settings.pFlags.new_noncontact_peers_require_premium;
      return settings;
    },
    setPrivacy: async(_inputKey, rules: InputPrivacyRule[]) => {
      savedRuleKinds.splice(0, savedRuleKinds.length, ...rules.map((rule) => rule._));
      savedChatIds.splice(0, savedChatIds.length, ...rules
        .filter((rule): rule is Extract<InputPrivacyRule, {_: 'inputPrivacyValueAllowChatParticipants'}> => rule._ === 'inputPrivacyValueAllowChatParticipants')
        .flatMap((rule) => rule.chats.map(Number)));
      savedUserIds.splice(0, savedUserIds.length, ...rules
        .filter((rule): rule is Extract<InputPrivacyRule, {_: 'inputPrivacyValueAllowUsers'}> => rule._ === 'inputPrivacyValueAllowUsers')
        .flatMap((rule) => rule.users.map((user) => Number((user as InputUser.inputUser).user_id))));
    },
    getUserInput: async(userId) => createUserInput(userId)
  };

  const tab: MessagesPrivacyTabBridge = {
    header,
    close: () => {
      closed = true;
      state.closed = closed;
      return true;
    },
    setConfirmationGuard: () => {},
    container: host,
    openException: (options) => {
      exceptionPickerCalls++;
      state.exceptionPickerCalls = exceptionPickerCalls;
      const nextPeerIds = [userPeerId];
      selectedPeerCount = nextPeerIds.length;
      state.selectedPeerCount = selectedPeerCount;
      options.onSelected(nextPeerIds, new Set);
    },
    onSaved: () => {}
  };

  mount = mountVue({
    component: PrivacyMessagesTab,
    target: mountTarget,
    props: {
      tab,
      managers,
      premium: true,
      appConfig: {
        stars_paid_message_commission_permille: 100,
        stars_usd_withdraw_rate_x1000: 1000
      }
    }
  });

  (window as any).__privacyMessagesVueE2E = state;
  return state;
}
