import {describe, expect, it, vi} from 'vitest';
import App from '@config/app';
import {AppLangPackManager} from '@appManagers/appLangPackManager';

function createManager(invokeApiSingle) {
    const manager = new AppLangPackManager();
    Object.assign(manager, {
        apiManager: {invokeApiSingle}
    });
    return manager;
}

describe('AppLangPackManager language catalog', () => {
    it('loads and caches the server catalog until explicitly refreshed', async() => {
        const languages = [{_: 'langPackLanguage', lang_code: 'pt-br', name: 'Portuguese (Brazil)', native_name: 'Português (Brasil)'}];
        const invokeApiSingle = vi.fn().mockResolvedValue(languages);
        const manager = createManager(invokeApiSingle);

        await expect(manager.getLanguages()).resolves.toBe(languages);
        await expect(manager.getLanguages()).resolves.toBe(languages);

        expect(invokeApiSingle).toHaveBeenCalledTimes(1);
        expect(invokeApiSingle).toHaveBeenCalledWith('langpack.getLanguages', {lang_pack: App.langPack});

        const refreshed = [{_: 'langPackLanguage', lang_code: 'de', name: 'German', native_name: 'Deutsch'}];
        invokeApiSingle.mockResolvedValueOnce(refreshed);
        await expect(manager.getLanguages(App.langPack, true)).resolves.toBe(refreshed);
        expect(invokeApiSingle).toHaveBeenCalledTimes(2);
    });

    it('caches preview metadata by pack and language and clears it with the catalog', async() => {
        const language = {_: 'langPackLanguage', lang_code: 'es', name: 'Spanish', native_name: 'Español'};
        const invokeApiSingle = vi.fn().mockResolvedValue(language);
        const manager = createManager(invokeApiSingle);

        await manager.getLanguage('es');
        await manager.getLanguage('es');
        expect(invokeApiSingle).toHaveBeenCalledTimes(1);
        expect(invokeApiSingle).toHaveBeenCalledWith('langpack.getLanguage', {
            lang_pack: App.langPack,
            lang_code: 'es'
        });

        manager.clearLanguageCatalogCache();
        await manager.getLanguage('es');
        expect(invokeApiSingle).toHaveBeenCalledTimes(2);
    });

    it('does not retain a failed preview request', async() => {
        const invokeApiSingle = vi.fn()
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce({lang_code: 'fr'});
        const manager = createManager(invokeApiSingle);

        await expect(manager.getLanguage('fr')).rejects.toThrow('offline');
        await expect(manager.getLanguage('fr')).resolves.toEqual({lang_code: 'fr'});
        expect(invokeApiSingle).toHaveBeenCalledTimes(2);
    });
});
