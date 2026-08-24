import { createEffect, createMemo, createRoot } from 'solid-js';
import { useAppConfig, useAppState } from '@stores/appState';
import { ignoreRestrictionReasons } from '@helpers/restrictions';
export default function useContentSettings() {
    const appConfig = useAppConfig();
    const [appState] = useAppState();
    const contentSettings = createMemo(() => appState.accountContentSettings.value);
    const sensitiveEnabled = createMemo(() => { var _a; return (_a = (contentSettings() && contentSettings().pFlags.sensitive_enabled)) !== null && _a !== void 0 ? _a : false; });
    const sensitiveCanChange = createMemo(() => { var _a; return (_a = (contentSettings() && contentSettings().pFlags.sensitive_can_change)) !== null && _a !== void 0 ? _a : false; });
    const ignoreRestrictionReasons = createMemo(() => { var _a; return (_a = appConfig.ignore_restriction_reasons) !== null && _a !== void 0 ? _a : []; });
    const needAgeVerification = createMemo(() => { var _a; return (_a = appConfig.need_age_video_verification) !== null && _a !== void 0 ? _a : false; });
    const ageVerified = createMemo(() => !!appState.ageVerification);
    return {
        sensitiveEnabled,
        sensitiveCanChange,
        needAgeVerification,
        ageVerified,
        ignoreRestrictionReasons
    };
}
// * handle settings changes
createRoot(() => {
    const contentSettings = useContentSettings();
    createEffect(() => {
        ignoreRestrictionReasons(contentSettings.ignoreRestrictionReasons());
    });
});
