import { AppManager } from '@appManagers/manager';
import App from '@config/app';
export class AppLangPackManager extends AppManager {
    constructor() {
        super(...arguments);
        this.languageCatalog = undefined;
        this.languageCatalogPack = undefined;
        this.languagePreviews = new Map();
    }

    after() {
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateLangPack: (update) => {
                this.rootScope.dispatchEvent('langpack_update', update);
            },
            updateLangPackTooLong: (update) => {
                this.rootScope.dispatchEvent('langpack_update_too_long', update);
            }
        });
    }
    getLangPack(langCode, langPack, ignoreCache) {
        return this.apiManager.invokeApiCacheable('langpack.getLangPack', {
            lang_code: langCode,
            lang_pack: langPack
        }, { override: ignoreCache });
    }
    getCountriesList(langCode, ignoreCache) {
        return this.apiManager.invokeApiCacheable('help.getCountriesList', {
            lang_code: langCode,
            hash: 0
        }, { override: ignoreCache });
    }
    // Lists the server-supported packs for the current client pack.
    getLanguages(langPack = App.langPack, ignoreCache = false) {
        if (!ignoreCache && this.languageCatalog && this.languageCatalogPack === langPack) {
            return Promise.resolve(this.languageCatalog);
        }
        return this.apiManager.invokeApiSingle('langpack.getLanguages', {
            lang_pack: langPack
        }).then((languages) => {
            this.languageCatalog = languages;
            this.languageCatalogPack = langPack;
            return languages;
        });
    }
    // Loads one pack's metadata before downloading its strings.
    getLanguage(langCode, langPack = App.langPack, ignoreCache = false) {
        const cacheKey = `${langPack}:${langCode}`;
        if (!ignoreCache && this.languagePreviews.has(cacheKey)) {
            return Promise.resolve(this.languagePreviews.get(cacheKey));
        }
        return this.apiManager.invokeApiSingle('langpack.getLanguage', {
            lang_pack: langPack,
            lang_code: langCode
        }).then((language) => {
            this.languagePreviews.set(cacheKey, language);
            return language;
        });
    }
    clearLanguageCatalogCache(langPack) {
        if (langPack === undefined || langPack === this.languageCatalogPack) {
            this.languageCatalog = undefined;
            this.languageCatalogPack = undefined;
        }
        if (langPack === undefined) {
            this.languagePreviews.clear();
            return;
        }
        for (const key of this.languagePreviews.keys()) {
            if (key.startsWith(`${langPack}:`)) {
                this.languagePreviews.delete(key);
            }
        }
    }
    getStrings(langCode, strings) {
        return this.apiManager.invokeApi('langpack.getStrings', {
            lang_pack: App.langPack,
            lang_code: langCode,
            keys: strings
        });
    }
    getDifference(langCode, fromVersion) {
        return this.apiManager.invokeApi('langpack.getDifference', {
            lang_code: langCode,
            from_version: fromVersion,
            lang_pack: App.langPack
        });
    }
}
