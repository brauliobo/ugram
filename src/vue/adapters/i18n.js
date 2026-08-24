import I18n from '@lib/langPack';
import rootScope from '@lib/rootScope';
import { subscribeToRootScopeEvent } from '@/vue/adapters/rootScope';
const defaultI18nSource = I18n;
export function createI18nAdapter(source = defaultI18nSource, eventSource = rootScope) {
    const getSnapshot = () => ({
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
            const unsubscribeLanguageChange = subscribeToRootScopeEvent('language_change', (languageCode) => listener({
                reason: 'language_change',
                languageCode,
                snapshot: getSnapshot()
            }), lifecycle, eventSource);
            const unsubscribeLanguageApply = subscribeToRootScopeEvent('language_apply', () => listener({
                reason: 'language_apply',
                snapshot: getSnapshot()
            }), lifecycle, eventSource);
            return () => {
                unsubscribeLanguageChange();
                unsubscribeLanguageApply();
            };
        }
    };
}
