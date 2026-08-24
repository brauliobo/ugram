import rootScope from '@lib/rootScope';
import { createManagerAccess } from '@/vue/adapters';
export function createMessagesPrivacyManagers() {
    const managerAccess = createManagerAccess();
    const privacyManager = managerAccess.get('appPrivacyManager');
    const usersManager = managerAccess.get('appUsersManager');
    return {
        getPrivacy: (inputKey) => privacyManager.getPrivacy(inputKey),
        getGlobalPrivacySettings: () => privacyManager.getGlobalPrivacySettings(),
        setGlobalPrivacySettings: (settings) => privacyManager.setGlobalPrivacySettings(settings),
        setPrivacy: (inputKey, rules) => privacyManager.setPrivacy(inputKey, rules),
        getUserInput: (userId) => usersManager.getUserInput(userId),
        getAppConfig: () => rootScope.managers.apiManager.getAppConfig()
    };
}
