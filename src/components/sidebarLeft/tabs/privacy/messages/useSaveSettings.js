var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import setBooleanFlag from '@helpers/object/setBooleanFlag';
import { logger } from '@lib/logger';
import { useSuperTab } from '@components/solidJsTabs/superTabProvider';
import { MessagesPrivacyOption, defaultPrivacyRules, privacyRulesInputKey } from '@components/sidebarLeft/tabs/privacy/messages/config';
const log = logger('useSaveSettings');
const useSaveSettings = ({ store, globalPrivacy, isPaid, hasChanges, chosenPeersByType }) => {
    const { rootScope } = useHotReloadGuard();
    const [tab] = useSuperTab();
    const saveGlobalSettings = () => {
        var _a;
        const settings = structuredClone(globalPrivacy());
        settings.noncontact_peers_paid_stars = isPaid() ? store.stars : 0;
        (_a = settings.pFlags) !== null && _a !== void 0 ? _a : (settings.pFlags = {});
        setBooleanFlag(settings.pFlags, 'new_noncontact_peers_require_premium', store.option === MessagesPrivacyOption.ContactsAndPremium);
        log('saving settings :>> ', settings);
        const promise = rootScope.managers.appPrivacyManager.setGlobalPrivacySettings(settings);
        tab.payload.onSaved(promise);
        return promise;
    };
    const savePrivacyRules = () => __awaiter(void 0, void 0, void 0, function* () {
        const rules = [];
        const { chats, users } = chosenPeersByType();
        rules.push(...defaultPrivacyRules);
        if (chats.length)
            rules.push({
                _: 'inputPrivacyValueAllowChatParticipants',
                chats
            });
        if (users.length)
            rules.push({
                _: 'inputPrivacyValueAllowUsers',
                users: yield Promise.all(users.map((id) => rootScope.managers.appUsersManager.getUserInput(id)))
            });
        log('saving rules :>> ', rules);
        return rootScope.managers.appPrivacyManager.setPrivacy(privacyRulesInputKey, rules);
    });
    let isSaving = false;
    const saveAllSettings = () => __awaiter(void 0, void 0, void 0, function* () {
        if (isSaving || !hasChanges())
            return;
        isSaving = true;
        try {
            yield Promise.all([
                saveGlobalSettings(),
                isPaid() ? savePrivacyRules() : undefined
            ]);
            tab.close();
        }
        finally {
            isSaving = false; // Idk let the user retry if it somewhy fails)
        }
    });
    return saveAllSettings;
};
export default useSaveSettings;
