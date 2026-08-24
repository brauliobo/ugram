import { useAppConfig } from '@stores/appState';
import usePremium from '@stores/premium';
export const useCreatePollLimits = () => {
    const appConfig = useAppConfig();
    const isPremium = usePremium();
    return {
        maxOptions: () => { var _a; return (_a = appConfig.poll_answers_max) !== null && _a !== void 0 ? _a : 12; },
        countriesMax: () => { var _a; return (_a = appConfig.poll_countries_max) !== null && _a !== void 0 ? _a : 12; },
        closePeriodMax: () => { var _a; return (_a = appConfig.poll_close_period_max) !== null && _a !== void 0 ? _a : 2628000; }, // ~ 1 month
        // Missing from appConfig wtf)
        maxQuestionLength: () => 255,
        maxOptionLength: () => 100,
        maxDescriptionLength: () => { var _a, _b; return isPremium() ? (_a = appConfig.caption_length_limit_premium) !== null && _a !== void 0 ? _a : 4096 : (_b = appConfig.caption_length_limit_default) !== null && _b !== void 0 ? _b : 1024; },
        maxExplanationLength: () => 200
    };
};
