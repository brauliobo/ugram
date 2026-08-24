var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { i18n } from '@lib/langPack';
import rootScope from '@lib/rootScope';
import confirmationPopup from '@components/confirmationPopup';
import { toastNew } from '@components/toast';
export default function showConvertToGigagroupPopup(chatId) {
    return __awaiter(this, void 0, void 0, function* () {
        const features = document.createElement('ul');
        features.classList.add('popup-description-features');
        ['BroadcastGroupConvertFeature1', 'BroadcastGroupConvertFeature2', 'BroadcastGroupConvertFeature3'].forEach((key) => {
            const li = document.createElement('li');
            li.append(i18n(key));
            features.append(li);
        });
        try {
            yield confirmationPopup({
                titleLangKey: 'BroadcastGroupConvertTitle',
                description: features,
                button: { langKey: 'BroadcastGroupConvertAction' }
            });
        }
        catch (_) {
            return;
        }
        try {
            yield confirmationPopup({
                titleLangKey: 'BroadcastGroupConvertWarningTitle',
                descriptionLangKey: 'BroadcastGroupConvertWarning',
                button: { langKey: 'BroadcastGroupConvertAction', isDanger: true }
            });
        }
        catch (_) {
            return;
        }
        const config = yield rootScope.managers.apiManager.getConfig();
        yield rootScope.managers.appChatsManager.convertToGigagroup(chatId);
        toastNew({ langPackKey: 'BroadcastGroupConvertDone', langPackArguments: [config.megagroup_size_max] });
    });
}
