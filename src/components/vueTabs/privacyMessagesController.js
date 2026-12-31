import rootScope from '@lib/rootScope';

import backend from '@backend';
export function createMessagesPrivacyManagers() {
    
    const privacyManager = backend.privacy;
    const usersManager = backend.users;
    return {
        getPrivacy: (inputKey) => privacyManager.getPrivacy(inputKey),
        getGlobalPrivacySettings: () => privacyManager.getGlobalPrivacySettings(),
        setGlobalPrivacySettings: (settings) => privacyManager.setGlobalPrivacySettings(settings),
        setPrivacy: (inputKey, rules) => privacyManager.setPrivacy(inputKey, rules),
        getUserInput: (userId) => (usersManager.resolveUserRef || usersManager.getUserInput).call(usersManager, userId),
        getAppConfig: () => backend.session.getAppConfig()
    };
}
