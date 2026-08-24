import type {FormatterArguments, LangPackKey} from '@lib/langPack';
import I18n from '@lib/langPack';
import rootScope from '@lib/rootScope';
import type {AdapterCleanup, AdapterLifecycle} from '@/vue/adapters/lifecycle';
import {subscribeToRootScopeEvent} from '@/vue/adapters/rootScope';
import type {RootScopeEventSource} from '@/vue/adapters/rootScope';

export type I18nSource = {
  format: (key: LangPackKey, plain: true, args?: FormatterArguments) => string,
  getLastRequestedLangCode: () => string,
  getLastRequestedNormalizedLangCode: () => string,
  getLastAppliedLangCode: () => string,
  getIsRTL: () => boolean
};

export type I18nSnapshot = {
  languageCode: string,
  normalizedLanguageCode: string,
  appliedLanguageCode: string,
  isRTL: boolean
};

export type I18nChange = {
  reason: 'language_change' | 'language_apply',
  languageCode?: string,
  snapshot: I18nSnapshot
};

export interface I18nAdapter {
  t(key: LangPackKey, args?: FormatterArguments): string,
  getSnapshot(): I18nSnapshot,
  subscribe(listener: (change: I18nChange) => void, lifecycle: AdapterLifecycle): AdapterCleanup
}

const defaultI18nSource = I18n as unknown as I18nSource;

export function createI18nAdapter(
  source: I18nSource = defaultI18nSource,
  eventSource: RootScopeEventSource = rootScope
): I18nAdapter {
  const getSnapshot = (): I18nSnapshot => ({
    languageCode: source.getLastRequestedLangCode(),
    normalizedLanguageCode: source.getLastRequestedNormalizedLangCode(),
    appliedLanguageCode: source.getLastAppliedLangCode(),
    isRTL: source.getIsRTL()
  });

  return {
    t(key, args) {
      return source.format(key, true, args);
    },

    getSnapshot,

    subscribe(listener, lifecycle) {
      const unsubscribeLanguageChange = subscribeToRootScopeEvent(
        'language_change',
        (languageCode) => listener({
          reason: 'language_change',
          languageCode,
          snapshot: getSnapshot()
        }),
        lifecycle,
        eventSource
      );
      const unsubscribeLanguageApply = subscribeToRootScopeEvent(
        'language_apply',
        () => listener({
          reason: 'language_apply',
          snapshot: getSnapshot()
        }),
        lifecycle,
        eventSource
      );

      return () => {
        unsubscribeLanguageChange();
        unsubscribeLanguageApply();
      };
    }
  };
}
