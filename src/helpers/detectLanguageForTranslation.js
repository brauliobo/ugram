var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import detectLanguage from '@lib/tinyld/detect';
import { useAppSettings } from '@stores/appSettings';
import { useAppState } from '@stores/appState';
export default function detectLanguageForTranslation(text) {
    return __awaiter(this, void 0, void 0, function* () {
        const [appSettings] = useAppSettings();
        const [appState] = useAppState();
        if (!text ||
            !appSettings.translations.showInMenu ||
            appState.appConfig.translations_manual_enabled !== 'enabled')
            return;
        const language = yield detectLanguage(text);
        if (!appSettings.translations.doNotTranslate.includes(language)) {
            return language;
        }
    });
}
