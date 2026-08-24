import { createResource } from 'solid-js';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { usePromiseCollector } from '@components/solidJsTabs/promiseCollector';
import { privacyRulesInputKey, MessagesPrivacyOption } from '@components/sidebarLeft/tabs/privacy/messages/config';
import { getUserId } from '@components/sidebarLeft/tabs/privacy/messages/utils';
const useSettings = () => {
    const { rootScope, usePremium } = useHotReloadGuard();
    const promiseCollector = usePromiseCollector();
    const isPremium = usePremium();
    const [privacyRules] = createResource(() => {
        const promise = rootScope.managers.appPrivacyManager.getPrivacy(privacyRulesInputKey);
        promiseCollector.collect(promise);
        return promise;
    });
    const [globalPrivacy] = createResource(() => {
        const promise = rootScope.managers.appPrivacyManager.getGlobalPrivacySettings();
        promiseCollector.collect(promise);
        return promise;
    });
    const isReady = () => privacyRules.state === 'ready' && globalPrivacy.state === 'ready';
    const currentOption = () => {
        if (!isPremium())
            return MessagesPrivacyOption.Everybody;
        if (globalPrivacy().noncontact_peers_paid_stars)
            return MessagesPrivacyOption.Paid;
        if (globalPrivacy().pFlags.new_noncontact_peers_require_premium)
            return MessagesPrivacyOption.ContactsAndPremium;
        return MessagesPrivacyOption.Everybody;
    };
    const currentAllowedUsers = () => {
        var _a, _b, _c;
        return ((_c = (_b = (_a = privacyRules()) === null || _a === void 0 ? void 0 : _a.filter((rule) => rule._ === 'privacyValueAllowUsers')) === null || _b === void 0 ? void 0 : _b.map(rule => rule === null || rule === void 0 ? void 0 : rule.users).flat()) === null || _c === void 0 ? void 0 : _c.map(user => user.toPeerId())) || [];
    };
    const currentAllowedChats = () => {
        var _a, _b, _c, _d;
        return ((_d = (_c = (_b = (_a = privacyRules()) === null || _a === void 0 ? void 0 : _a.find((rule) => rule._ === 'privacyValueAllowChatParticipants')) === null || _b === void 0 ? void 0 : _b.chats) === null || _c === void 0 ? void 0 : _c.map(getUserId)) === null || _d === void 0 ? void 0 : _d.filter((v) => v !== undefined)) || [];
    };
    return {
        isReady,
        globalPrivacy,
        privacyRules,
        currentOption,
        currentAllowedUsers,
        currentAllowedChats
    };
};
export default useSettings;
