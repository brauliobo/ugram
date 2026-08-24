import { AppAddMembersTab, AppNotificationsTab, AppPasscodeEnterPasswordTab, AppPasscodeLockTab, AppPrivacyAndSecurityTab, AppUserPermissionsTab } from '@components/solidJsTabs/tabs';
/**
 * To avoid circular imports, other tabs should be assigned elsewhere in the app (they can be assigned in the module of the tab itself)
 */
export const providedTabs = {
    AppPasscodeLockTab,
    AppPasscodeEnterPasswordTab,
    AppNotificationsTab,
    AppAddMembersTab,
    AppPrivacyAndSecurityTab,
    AppUserPermissionsTab
    // Others to be assigned...
};
