import type {GlobalPrivacySettings, InputPrivacyRule, InputUser, PrivacyRule} from '@layer';
import deepEqual from '@helpers/object/deepEqual';
import setBooleanFlag from '@helpers/object/setBooleanFlag';
import type {PrivacyTabBridge} from '@components/vueTabs/privacyTabsModel';
import {
  defaultPrivacyRules,
  MessagesPrivacyOption,
  MessagesTabStateStore,
  privacyRulesInputKey
} from '@components/sidebarLeft/tabs/privacy/messages/config';
import {getUserId} from '@components/sidebarLeft/tabs/privacy/messages/utils';

export const DEFAULT_STARS_AMOUNT = 10;

export const starsPerUnits: ReadonlyArray<readonly [units: number, stars: number]> = [
  [10, 1],
  [10, 2],
  [14, 5],
  [10, 10],
  [12, 25],
  [10, 50],
  [15, 100],
  [20, 250],
  [5, 500]
];

export const totalUnits = starsPerUnits.reduce((total, [units]) => total + units, 0);

export function unitsToStars(units: number) {
  let stars = 0;
  let remainingUnits = units;

  for(const [availableUnits, starsPerUnit] of starsPerUnits) {
    stars += Math.min(remainingUnits, availableUnits) * starsPerUnit;
    remainingUnits -= availableUnits;

    if(remainingUnits <= 0) break;
  }

  return stars;
}

export const totalStars = unitsToStars(totalUnits);

export function starsToUnits(stars: number) {
  let units = 0;
  let remainingStars = stars;

  for(const [availableUnits, starsPerUnit] of starsPerUnits) {
    const unitsInRange = Math.min(availableUnits, Math.floor(remainingStars / starsPerUnit));

    remainingStars -= unitsInRange * starsPerUnit;
    units += unitsInRange;
  }

  return units;
}

export function getStarsRangeState(stars: number, startFromZero = false) {
  const min = startFromZero ? 0 : 1;
  const units = Math.min(Math.max(starsToUnits(stars), min), totalUnits);
  const normalized = (units - min) / (totalUnits - min);

  return {min, units, normalized};
}

export type StarsPriceConfig = Pick<MTAppConfig, 'stars_paid_message_commission_permille' | 'stars_usd_withdraw_rate_x1000'>;

type StarsPriceOptions = {
  commissionKey?: keyof MTAppConfig,
  withdrawRateKey?: keyof MTAppConfig
};

export function calculateStarsCommissionAndWithdrawalPrice(
  stars: number,
  appConfig: Partial<MTAppConfig>,
  {commissionKey = 'stars_paid_message_commission_permille', withdrawRateKey = 'stars_usd_withdraw_rate_x1000'}: StarsPriceOptions = {}
) {
  const commission = (+appConfig[commissionKey] || 0) / 1000;
  const centsPerStar = (+appConfig[withdrawRateKey] || 0) / 1000;

  return {
    commissionPercents: Math.round(commission * 100),
    willReceiveDollars: Math.max(
      0.01 * Number(!!stars),
      Math.round(commission * centsPerStar * stars) / 100
    )
  };
}

export type MessagesPrivacyAppConfig = Partial<StarsPriceConfig>;

export type MessagesPrivacyManagers = {
  getPrivacy: (inputKey: typeof privacyRulesInputKey) => MaybePromise<PrivacyRule[]>,
  getGlobalPrivacySettings: () => MaybePromise<GlobalPrivacySettings>,
  setGlobalPrivacySettings: (settings: GlobalPrivacySettings) => MaybePromise<GlobalPrivacySettings>,
  setPrivacy: (inputKey: typeof privacyRulesInputKey, rules: InputPrivacyRule[]) => MaybePromise<unknown>,
  getUserInput: (userId: UserId) => MaybePromise<InputUser>,
  getAppConfig?: () => MaybePromise<MessagesPrivacyAppConfig>
};

export type MessagesPrivacyTabBridge = PrivacyTabBridge & {
  onSaved: (promise: Promise<GlobalPrivacySettings>) => void
};

export type ChosenMessagesPeers = {
  chats: (string | number)[],
  users: PeerId[]
};

export type MessagesPrivacyDraft = {
  option: MessagesPrivacyOption,
  stars?: number,
  chosenPeers: PeerId[]
};

export type MessagesPrivacySnapshot = {
  ready: boolean,
  saving: boolean,
  isPaid: boolean,
  hasChanges: boolean,
  draft: MessagesPrivacyDraft
};

function cloneDraft(draft: MessagesPrivacyDraft): MessagesPrivacyDraft {
  return {
    option: draft.option,
    stars: draft.stars,
    chosenPeers: [...draft.chosenPeers]
  };
}

export function getCurrentMessagesPrivacyOption(
  globalPrivacy: GlobalPrivacySettings,
  isPremium: boolean
) {
  if(!isPremium) return MessagesPrivacyOption.Everybody;
  if(globalPrivacy.noncontact_peers_paid_stars) return MessagesPrivacyOption.Paid;
  if(globalPrivacy.pFlags.new_noncontact_peers_require_premium) return MessagesPrivacyOption.ContactsAndPremium;
  return MessagesPrivacyOption.Everybody;
}

export function getAllowedMessagesPeerIds(privacyRules: PrivacyRule[]) {
  const users = privacyRules
    .filter((rule) => rule._ === 'privacyValueAllowUsers')
    .flatMap((rule) => rule.users || [])
    .map((user) => (user as UserId).toPeerId());
  const chats = privacyRules
    .find((rule) => rule._ === 'privacyValueAllowChatParticipants')
    ?.chats
    ?.map((chatId) => chatId.toPeerId(true)) || [];

  return [...users, ...chats];
}

export function createMessagesPrivacyDraft(
  globalPrivacy: GlobalPrivacySettings,
  privacyRules: PrivacyRule[],
  isPremium: boolean
): MessagesPrivacyDraft {
  return {
    option: getCurrentMessagesPrivacyOption(globalPrivacy, isPremium),
    stars: Number(globalPrivacy.noncontact_peers_paid_stars) || undefined,
    chosenPeers: getAllowedMessagesPeerIds(privacyRules)
  };
}

export function getChosenMessagesPeers(chosenPeers: PeerId[]): ChosenMessagesPeers {
  return {
    chats: chosenPeers.filter((peerId) => peerId.isAnyChat()).map((peerId) => peerId.toChatId()),
    users: chosenPeers.filter((peerId) => peerId.isUser())
  };
}

export async function createMessagesPrivacyRules(
  chosenPeers: PeerId[],
  getUserInput: (userId: UserId) => MaybePromise<InputUser>
) {
  const {chats, users} = getChosenMessagesPeers(chosenPeers);
  const rules: InputPrivacyRule[] = [...defaultPrivacyRules];

  if(chats.length) {
    rules.push({
      _: 'inputPrivacyValueAllowChatParticipants',
      chats
    });
  }

  if(users.length) {
    rules.push({
      _: 'inputPrivacyValueAllowUsers',
      users: await Promise.all(users.map((userId) => getUserInput(userId)))
    });
  }

  return rules;
}

export type MessagesPrivacyControllerOptions = {
  managers: MessagesPrivacyManagers,
  isPremium: boolean,
  onSaved: (promise: Promise<GlobalPrivacySettings>) => void,
  close: () => void
};

export class MessagesPrivacyController {
  public readonly ready: Promise<void>;

  private readonly managers: MessagesPrivacyManagers;
  private readonly onSaved: (promise: Promise<GlobalPrivacySettings>) => void;
  private readonly close: () => void;
  private readonly listeners = new Set<(snapshot: MessagesPrivacySnapshot) => void>();
  private isPremium: boolean;
  private isReady = false;
  private isSaving = false;
  private destroyed = false;
  private globalPrivacy?: GlobalPrivacySettings;
  private initialDraft: MessagesPrivacyDraft = {
    option: MessagesPrivacyOption.Everybody,
    chosenPeers: []
  };
  private draft: MessagesPrivacyDraft = {
    option: MessagesPrivacyOption.Everybody,
    chosenPeers: []
  };

  constructor(options: MessagesPrivacyControllerOptions) {
    this.managers = options.managers;
    this.isPremium = options.isPremium;
    this.onSaved = options.onSaved;
    this.close = options.close;
    this.ready = this.load();
  }

  public subscribe(listener: (snapshot: MessagesPrivacySnapshot) => void) {
    if(this.destroyed) return () => {};

    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  public getSnapshot(): MessagesPrivacySnapshot {
    const isPaid = this.draft.option === MessagesPrivacyOption.Paid;
    const ignoredKeys: (keyof MessagesTabStateStore)[] = isPaid ? [] : ['chosenPeers', 'stars'];

    return {
      ready: this.isReady,
      saving: this.isSaving,
      isPaid,
      hasChanges: !deepEqual(this.draft, this.initialDraft, ignoredKeys),
      draft: cloneDraft(this.draft)
    };
  }

  public setPremium(isPremium: boolean) {
    if(this.destroyed || this.isPremium === isPremium) return;

    this.isPremium = isPremium;
    if(this.isReady && this.globalPrivacy) {
      const option = getCurrentMessagesPrivacyOption(this.globalPrivacy, isPremium);
      this.draft = {...this.draft, option};
      this.initialDraft = {...this.initialDraft, option};
      this.emit();
    }
  }

  public setOption(option: MessagesPrivacyOption) {
    if(this.destroyed || (!this.isPremium && option !== MessagesPrivacyOption.Everybody)) return false;

    this.draft = {
      ...this.draft,
      option,
      stars: option === MessagesPrivacyOption.Paid ? this.draft.stars || DEFAULT_STARS_AMOUNT : this.draft.stars
    };
    this.emit();
    return true;
  }

  public setStars(stars: number) {
    if(this.destroyed) return;

    this.draft = {...this.draft, stars};
    this.emit();
  }

  public setChosenPeers(chosenPeers: PeerId[]) {
    if(this.destroyed) return;

    this.draft = {...this.draft, chosenPeers: [...chosenPeers]};
    this.emit();
  }

  public async save() {
    if(this.destroyed || !this.isReady || this.isSaving || !this.getSnapshot().hasChanges || !this.globalPrivacy) return false;

    this.isSaving = true;
    this.emit();

    try {
      const settings = structuredClone(this.globalPrivacy);
      settings.noncontact_peers_paid_stars = this.draft.option === MessagesPrivacyOption.Paid ? this.draft.stars : 0;
      settings.pFlags ??= {};
      setBooleanFlag(
        settings.pFlags,
        'new_noncontact_peers_require_premium',
        this.draft.option === MessagesPrivacyOption.ContactsAndPremium
      );

      const globalPromise = Promise.resolve(this.managers.setGlobalPrivacySettings(settings));
      this.onSaved(globalPromise);
      const privacyPromise = this.draft.option === MessagesPrivacyOption.Paid ?
        this.savePrivacyRules() :
        Promise.resolve();

      await Promise.all([globalPromise, privacyPromise]);
      this.globalPrivacy = settings;
      this.initialDraft = cloneDraft(this.draft);
      this.close();
      return true;
    } finally {
      this.isSaving = false;
      this.emit();
    }
  }

  public destroy() {
    if(this.destroyed) return;

    this.destroyed = true;
    this.listeners.clear();
  }

  private async load() {
    const [privacyRules, globalPrivacy] = await Promise.all([
      this.managers.getPrivacy(privacyRulesInputKey),
      this.managers.getGlobalPrivacySettings()
    ]);
    if(this.destroyed) return;

    this.globalPrivacy = globalPrivacy;
    this.initialDraft = createMessagesPrivacyDraft(globalPrivacy, privacyRules, this.isPremium);
    this.draft = cloneDraft(this.initialDraft);
    this.isReady = true;
    this.emit();
  }

  private async savePrivacyRules() {
    const rules = await createMessagesPrivacyRules(this.draft.chosenPeers, this.managers.getUserInput);
    return this.managers.setPrivacy(privacyRulesInputKey, rules);
  }

  private emit() {
    if(this.destroyed) return;

    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }
}

export {MessagesPrivacyOption};
export {getUserId};
