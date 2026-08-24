import { AppManager } from '@appManagers/manager';
import App from '@config/app';
export class AppLangPackManager extends AppManager {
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
