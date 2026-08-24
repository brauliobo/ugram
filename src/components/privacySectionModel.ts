import type {InputPrivacyKey, InputPrivacyRule, InputUser, PrivacyRule} from '@layer';
import type {FormatterArguments, LangPackKey} from '@lib/langPack';
import getPrivacyRulesDetails from '@appManagers/utils/privacy/getPrivacyRulesDetails';
import PrivacyType from '@appManagers/utils/privacy/privacyType';

export type PrivacyKey = InputPrivacyKey['_'];
export type PrivacyExceptionKey = 'allow' | 'disallow';

export type PrivacySectionCaption = LangPackKey | '' | {
  kind: 'premium',
  key: LangPackKey
} | {
  kind: 'phone',
  phone: string
};

export type PrivacySummaryPart = {
  key: LangPackKey,
  args?: FormatterArguments
};

export type PrivacySectionManager = {
  getPrivacy: (inputKey: PrivacyKey) => Promise<PrivacyRule[]>,
  setPrivacy: (inputKey: PrivacyKey, rules: InputPrivacyRule[]) => Promise<unknown>,
  getUserInput: (userId: UserId) => MaybePromise<InputUser>
};

export type PrivacyPremiumSource = {
  get: () => boolean,
  subscribe: (listener: (premium: boolean) => void) => () => void
};

export type PrivacyExceptionPickerOptions = {
  title: LangPackKey,
  selectedPeerIds: PeerId[],
  selectedExtras: Set<string>,
  allowMiniApps?: boolean,
  onSelected: (peerIds: PeerId[], extras?: Set<string>) => void
};

export type PrivacyRadioOption = {
  type: PrivacyType,
  label: LangPackKey
};

export type PrivacyExceptionSnapshot = {
  peerIds: PeerId[],
  extras: string[],
  visible: boolean,
  summary: PrivacySummaryPart[]
};

export type PrivacySectionSnapshot<Caption> = {
  type: PrivacyType,
  ready: boolean,
  locked: boolean,
  caption: Caption | undefined,
  radioOptions: PrivacyRadioOption[],
  showExceptions: boolean,
  exceptions: Record<PrivacyExceptionKey, PrivacyExceptionSnapshot>
};

export type PrivacySectionControllerOptions<Caption> = {
  title: LangPackKey,
  inputKey?: PrivacyKey,
  captions?: [Caption, Caption, Caption, Caption?],
  noExceptions?: boolean,
  onRadioChange?: (value: PrivacyType) => any,
  skipTypes?: PrivacyType[],
  exceptionTexts?: [LangPackKey, LangPackKey],
  managers: PrivacySectionManager,
  premium?: PrivacyPremiumSource,
  premiumOnly?: boolean,
  premiumCaption?: Caption,
  premiumError?: LangPackKey,
  myContactsAndPremium?: boolean,
  privacyType?: PrivacyType,
  allowMiniApps?: boolean
};

const DEFAULT_EXCEPTION_TEXTS: [LangPackKey, LangPackKey] = [
  'PrivacySettingsController.NeverAllow',
  'PrivacySettingsController.AlwaysAllow'
];

const PRIVACY_RADIO_OPTIONS: PrivacyRadioOption[] = [{
  type: PrivacyType.Everybody,
  label: 'PrivacySettingsController.Everbody'
}, {
  type: PrivacyType.Contacts,
  label: 'PrivacySettingsController.MyContacts'
}, {
  type: PrivacyType.Nobody,
  label: 'PrivacySettingsController.Nobody'
}];

export default class PrivacySectionController<Caption = PrivacySectionCaption> {
  public type = PrivacyType.Everybody;
  public peerIds: Record<PrivacyExceptionKey, PeerId[]> = {
    allow: [],
    disallow: []
  };
  public extras: Record<PrivacyExceptionKey, Set<string>> = {
    allow: new Set,
    disallow: new Set
  };

  public readonly ready: Promise<void>;
  public readonly radioOptions: PrivacyRadioOption[];

  private readonly listeners = new Set<(snapshot: PrivacySectionSnapshot<Caption>) => void>();
  private readonly captions?: Caption[];
  private readonly originalType: {value: PrivacyType};
  private readonly premiumCleanup?: () => void;
  private isPremium: boolean;
  private isReady = false;
  private destroyed = false;
  private savePromise?: Promise<void>;

  constructor(public readonly options: PrivacySectionControllerOptions<Caption>) {
    this.captions = options.captions ? [...options.captions].reverse() : undefined;
    this.originalType = {value: options.privacyType ?? PrivacyType.Everybody};
    this.isPremium = options.premium?.get() ?? true;
    this.radioOptions = PRIVACY_RADIO_OPTIONS
      .filter((option) => !options.skipTypes?.includes(option.type))
      .map((option) => options.myContactsAndPremium && option.type === PrivacyType.Contacts ? {
        ...option,
        label: 'PrivacyMessagesContactsAndPremium'
      } : option);

    if(options.premiumOnly && options.premium) {
      this.premiumCleanup = options.premium.subscribe((premium) => {
        this.setPremium(premium);
      });
    }

    this.ready = this.load();
  }

  public subscribe(listener: (snapshot: PrivacySectionSnapshot<Caption>) => void) {
    if(this.destroyed) {
      return () => {};
    }

    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): PrivacySectionSnapshot<Caption> {
    const locked = this.isLocked();
    return {
      type: this.type,
      ready: this.isReady,
      locked,
      caption: locked ? this.options.premiumCaption : this.captions?.[this.type],
      radioOptions: this.radioOptions,
      showExceptions: !this.options.noExceptions && !locked,
      exceptions: {
        allow: this.getExceptionSnapshot('allow', this.type !== PrivacyType.Everybody && !locked),
        disallow: this.getExceptionSnapshot('disallow', this.type !== PrivacyType.Nobody && !locked)
      }
    };
  }

  public isLocked() {
    return !!this.options.premiumOnly && !this.isPremium;
  }

  public setType(type: PrivacyType, force = false) {
    if(this.destroyed || !this.radioOptions.some((option) => option.type === type)) {
      return false;
    }

    if(!force && this.isLocked() && type !== PrivacyType.Everybody) {
      return false;
    }

    this.type = type;
    this.options.onRadioChange?.(type);
    this.emit();
    return true;
  }

  public setExceptionSelection(key: PrivacyExceptionKey, peerIds: PeerId[], extras?: Set<string>) {
    if(this.destroyed) {
      return;
    }

    this.peerIds[key].splice(0, this.peerIds[key].length, ...peerIds);
    this.extras[key].clear();
    extras?.forEach((extra) => this.extras[key].add(extra));
    this.options.onRadioChange?.(this.type);
    this.emit();
  }

  public getExceptionSelection(key: PrivacyExceptionKey) {
    return {
      peerIds: [...this.peerIds[key]],
      extras: new Set(this.extras[key])
    };
  }

  public getExceptionSummary(key: PrivacyExceptionKey): PrivacySummaryPart[] {
    const peerIds = this.peerIds[key];
    const parts: PrivacySummaryPart[] = [];
    let userCount = 0;
    let chatCount = 0;

    peerIds.forEach((peerId) => {
      if(peerId.isAnyChat()) chatCount++;
      else userCount++;
    });

    if(userCount) parts.push({key: 'Users', args: [userCount]});
    if(chatCount) parts.push({key: 'Chats', args: [chatCount]});
    if(this.options.allowMiniApps && this.extras[key].has('miniapps')) {
      parts.push({key: 'PrivacyMiniApps'});
    }

    if(parts.length) return parts;
    return [{key: 'PrivacySettingsController.AddUsers'}];
  }

  public async destroy() {
    if(this.destroyed) {
      return this.savePromise;
    }

    this.destroyed = true;
    this.premiumCleanup?.();
    this.listeners.clear();

    if(!this.isReady || this.isLocked() || !this.options.inputKey) {
      return;
    }

    this.savePromise = this.save();
    return this.savePromise;
  }

  private async load() {
    const rules = this.options.inputKey ? await this.options.managers.getPrivacy(this.options.inputKey) : undefined;
    if(this.destroyed) {
      return;
    }

    const details = rules ? getPrivacyRulesDetails(rules) : undefined;
    this.originalType.value = this.options.privacyType ?? details?.type ?? PrivacyType.Everybody;

    if(!this.options.noExceptions) {
      (['allow', 'disallow'] as PrivacyExceptionKey[]).forEach((key) => {
        const from = key === 'allow' ? details?.allowPeers : details?.disallowPeers;
        const peerIds = this.peerIds[key];
        peerIds.splice(0, peerIds.length);
        peerIds.push(...(from?.users || []).map((id) => id.toPeerId()));
        peerIds.push(...(from?.chats || []).map((id) => id.toPeerId(true)));

        this.extras[key].clear();
        if(this.options.allowMiniApps && (key === 'allow' ? details?.allowMiniApps : details?.disallowMiniApps)) {
          this.extras[key].add('miniapps');
        }
      });
    }

    this.setType(this.isLocked() ? PrivacyType.Everybody : this.originalType.value, true);
    this.isReady = true;
    this.emit();
  }

  private setPremium(premium: boolean) {
    if(this.destroyed || this.isPremium === premium) {
      return;
    }

    this.isPremium = premium;
    this.setType(this.isLocked() ? PrivacyType.Everybody : this.originalType.value, true);
    this.emit();
  }

  private getExceptionSnapshot(key: PrivacyExceptionKey, visible: boolean): PrivacyExceptionSnapshot {
    return {
      peerIds: [...this.peerIds[key]],
      extras: [...this.extras[key]],
      visible,
      summary: this.getExceptionSummary(key)
    };
  }

  private async save() {
    const rules: InputPrivacyRule[] = [];
    switch(this.type) {
      case PrivacyType.Everybody:
        rules.push({_: 'inputPrivacyValueAllowAll'});
        break;
      case PrivacyType.Contacts:
        rules.push({_: 'inputPrivacyValueAllowContacts'});
        break;
      case PrivacyType.Nobody:
        rules.push({_: 'inputPrivacyValueDisallowAll'});
        break;
    }

    if(!this.options.noExceptions) {
      const exceptionRules = [
        ['allow', 'inputPrivacyValueAllowChatParticipants', 'inputPrivacyValueAllowUsers', 'inputPrivacyValueAllowBots'],
        ['disallow', 'inputPrivacyValueDisallowChatParticipants', 'inputPrivacyValueDisallowUsers', 'inputPrivacyValueDisallowBots']
      ] as const;

      for(const [key, chatRule, userRule, botsRule] of exceptionRules) {
        const visible = key === 'allow' ? this.type !== PrivacyType.Everybody : this.type !== PrivacyType.Nobody;
        if(!visible) continue;

        const peers = this.splitPeersByType(this.peerIds[key]);
        if(peers.chats.length) {
          rules.push({_: chatRule, chats: peers.chats});
        }

        if(peers.users.length) {
          rules.push({
            _: userRule,
            users: await Promise.all(peers.users.map((userId) => this.options.managers.getUserInput(userId)))
          });
        }

        if(this.options.allowMiniApps && this.extras[key].has('miniapps')) {
          rules.push({_: botsRule});
        }
      }
    }

    await this.options.managers.setPrivacy(this.options.inputKey, rules);
  }

  private splitPeersByType(peerIds: PeerId[]) {
    const peers = {users: [] as UserId[], chats: [] as ChatId[]};
    peerIds.forEach((peerId) => {
      if(peerId.isAnyChat()) peers.chats.push(peerId.toChatId());
      else peers.users.push(peerId);
    });
    return peers;
  }

  private emit() {
    if(this.destroyed) {
      return;
    }

    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }
}
