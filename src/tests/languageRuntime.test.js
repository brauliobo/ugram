import {existsSync, readFileSync} from 'node:fs';
import {createLanguageRuntime} from '@lib/languageRuntime';

function createEventSource() {
    const listeners = new Map();
    const subscribeEvent = vi.fn((name, listener) => {
        const eventListeners = listeners.get(name) || new Set();
        eventListeners.add(listener);
        listeners.set(name, eventListeners);
        return vi.fn(() => eventListeners.delete(listener));
    });
    return {
        emit(name, ...args) {
            listeners.get(name)?.forEach((listener) => listener(...args));
        },
        listenerCount(name) {
            return listeners.get(name)?.size || 0;
        },
        subscribeEvent
    };
}

describe('framework-neutral language runtime', () => {
    it('exposes the initial language snapshot synchronously', () => {
        const snapshot = {
            languageCode: 'pt-BR',
            normalizedLanguageCode: 'pt',
            appliedLanguageCode: undefined,
            isRTL: false
        };
        const runtime = createLanguageRuntime({
            getSnapshot: () => snapshot,
            subscribeEvent: createEventSource().subscribeEvent
        });
        expect(runtime.getSnapshot()).toBe(snapshot);
    });

    it('propagates language updates with the current snapshot', () => {
        const eventSource = createEventSource();
        let snapshot = {
            languageCode: 'en',
            normalizedLanguageCode: 'en',
            appliedLanguageCode: 'en',
            isRTL: false
        };
        const runtime = createLanguageRuntime({
            getSnapshot: () => snapshot,
            subscribeEvent: eventSource.subscribeEvent
        });
        const listener = vi.fn();
        runtime.subscribe(listener);
        snapshot = {
            languageCode: 'ar',
            normalizedLanguageCode: 'ar',
            appliedLanguageCode: 'ar',
            isRTL: true
        };
        eventSource.emit('language_change', 'ar');
        eventSource.emit('language_apply');
        expect(listener).toHaveBeenNthCalledWith(1, {
            reason: 'language_change',
            languageCode: 'ar',
            snapshot
        });
        expect(listener).toHaveBeenNthCalledWith(2, {
            reason: 'language_apply',
            snapshot
        });
    });

    it('deduplicates listeners and detaches the event bridge after cleanup', () => {
        const eventSource = createEventSource();
        const runtime = createLanguageRuntime({
            getSnapshot: () => ({languageCode: 'en'}),
            subscribeEvent: eventSource.subscribeEvent
        });
        const listener = vi.fn();
        const unsubscribeFirst = runtime.subscribe(listener);
        const unsubscribeSecond = runtime.subscribe(listener);
        expect(eventSource.subscribeEvent).toHaveBeenCalledTimes(2);
        expect(eventSource.listenerCount('language_change')).toBe(1);
        expect(eventSource.listenerCount('language_apply')).toBe(1);
        eventSource.emit('language_apply');
        expect(listener).toHaveBeenCalledOnce();
        unsubscribeFirst();
        unsubscribeFirst();
        eventSource.emit('language_apply');
        expect(listener).toHaveBeenCalledTimes(2);
        unsubscribeSecond();
        expect(eventSource.listenerCount('language_change')).toBe(0);
        expect(eventSource.listenerCount('language_apply')).toBe(0);
        eventSource.emit('language_apply');
        expect(listener).toHaveBeenCalledTimes(2);
    });

    it('keeps the migrated runtime and Vue boundary free of Solid imports', () => {
        [
            'src/lib/langPack.js',
            'src/lib/languageRuntime.js',
            'src/vue/adapters/i18n.js',
            'src/vue/auth/AuthLanguageButton.vue'
        ].forEach((path) => {
            expect(readFileSync(path, 'utf8')).not.toMatch(/from ['"]solid-js(?:\/[^'"]*)?['"]/);
        });
    });

    it('keeps normalized-language consumers on the neutral runtime boundary', () => {
        [
            'src/stores/peerLanguage.js',
            'src/hooks/usePeerTranslation.js',
            'src/lib/peerTranslationSources.js'
        ].forEach((path) => {
            const source = readFileSync(path, 'utf8');
            expect(source).not.toMatch(/from ['"]solid-js(?:\/[^'"]*)?['"]/);
            expect(source).not.toContain('@helpers/solid/');
            expect(source).not.toContain('I18n.langCodeNormalized()');
        });
        expect(existsSync('src/helpers/solid/useLanguageSnapshot.js')).toBe(false);
    });

    it('keeps the Vue Pug language tab as the only registered surface', () => {
        const registry = readFileSync('src/components/solidJsTabs/tabs.js', 'utf8');
        const component = readFileSync('src/components/vueTabs/LanguageSettingsTab.vue', 'utf8');

        expect(existsSync('src/components/sidebarLeft/tabs/language.jsx')).toBe(false);
        expect(registry).toContain("import('../vueTabs/LanguageSettingsTab.vue')");
        expect(component).toContain('<template lang="pug">');
        expect(component).toContain('data-testid="language-settings"');
        expect(component).toContain('input-test-id="language-search"');
    });
});
