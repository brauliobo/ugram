import formatDuration, {DurationType} from '@helpers/formatDuration';
import {wrapFormattedDuration} from '@components/wrappers/wrapDuration';
import {
  customTimeOptions,
  defaultTimeOptions,
  findMatchingCustomOption
} from '@components/sidebarLeft/tabs/autoDeleteMessages/options';
import type {UiManagers} from '@/vue/adapters/managers';

export type AutoDeleteOption = {
  value: number,
  duration?: number,
  type?: DurationType
};

export type AutoDeleteMessagesManagers = {
  appPrivacyManager: Pick<UiManagers['appPrivacyManager'], 'setDefaultAutoDeletePeriod'>
};

export type AutoDeleteMessagesTabPayload = {
  period: number,
  onSaved: (period: number) => void
};

export type AutoDeleteMessagesControllerOptions = {
  initialPeriod: number,
  saveDefaultPeriod: (period: number) => Promise<unknown>,
  onSaved?: (period: number) => void
};

export type AutoDeleteMessagesController = {
  getInitialPeriod: () => number,
  getPeriod: () => number,
  setPeriod: (period: number) => void,
  hasChanges: () => boolean,
  getOptions: () => AutoDeleteOption[],
  isSaving: () => boolean,
  save: () => Promise<boolean>,
  dispose: () => void
};

function toAutoDeleteOption(option: {value: number, duration: number, type: DurationType}): AutoDeleteOption {
  return {
    value: option.value,
    duration: option.duration,
    type: option.type
  };
}

export function normalizeAutoDeletePeriod(period: number) {
  return findMatchingCustomOption(period)?.value || period;
}

export function createDefaultAutoDeleteOptions(): AutoDeleteOption[] {
  return [
    {value: 0},
    ...defaultTimeOptions.map(toAutoDeleteOption)
  ];
}

export function createCustomAutoDeleteOptions(): AutoDeleteOption[] {
  return customTimeOptions.map(toAutoDeleteOption);
}

function createCustomOption(period: number): AutoDeleteOption {
  const matchingOption = findMatchingCustomOption(period);
  return matchingOption ? toAutoDeleteOption(matchingOption) : {value: period};
}

export function createAutoDeleteOptionValues(period: number): AutoDeleteOption[] {
  const result = createDefaultAutoDeleteOptions();

  for(let i = result.length - 1; i >= 0; i--) {
    const value = result[i].value;

    if(period === value) break;

    if(period > value) {
      result.splice(i + 1, 0, createCustomOption(period));
      break;
    }
  }

  return result;
}

export function getAutoDeleteOptionLabel(option: AutoDeleteOption, offLabel: string) {
  if(option.value === 0) return offLabel;

  if(option.duration !== undefined && option.type !== undefined) {
    return wrapFormattedDuration([{
      duration: option.duration,
      type: option.type
    }], true);
  }

  return wrapFormattedDuration(formatDuration(option.value), true);
}

export function createAutoDeleteMessagesController({
  initialPeriod,
  saveDefaultPeriod,
  onSaved
}: AutoDeleteMessagesControllerOptions): AutoDeleteMessagesController {
  const normalizedInitialPeriod = normalizeAutoDeletePeriod(initialPeriod);
  let period = normalizedInitialPeriod;
  let saving = false;
  let disposed = false;

  return {
    getInitialPeriod: () => normalizedInitialPeriod,
    getPeriod: () => period,

    setPeriod(nextPeriod) {
      if(disposed) return;
      period = nextPeriod;
    },

    hasChanges: () => period !== normalizedInitialPeriod,
    getOptions: () => createAutoDeleteOptionValues(period),
    isSaving: () => saving,

    async save() {
      if(disposed || saving || period === normalizedInitialPeriod) return false;

      saving = true;
      try {
        await saveDefaultPeriod(period);
        onSaved?.(period);
        return true;
      } finally {
        saving = false;
      }
    },

    dispose() {
      disposed = true;
    }
  };
}
