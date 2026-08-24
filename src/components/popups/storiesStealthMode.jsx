var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import showFeatureDetailsPopup from '@components/popups/featureDetails';
import { i18n } from '@lib/langPack';
import { useAppConfig } from '@stores/appState';
import { wrapStoriesStealthModeDuration } from '@components/wrappers/wrapDuration';
import usePremium from '@stores/premium';
import PopupPremium from '@components/popups/premium';
import rootScope from '@lib/rootScope';
import tsNow from '@helpers/tsNow';
import { slowModeTimer } from '@components/chat/utils';
import { onCleanup } from 'solid-js';
import createFeatureDetailsIconSticker from '@components/featureDetailsIconSticker';
export default function showStoriesStealthModePopup() {
    return __awaiter(this, arguments, void 0, function* (props = {}) {
        const appConfig = useAppConfig();
        const isPremium = usePremium();
        const stealthMode = yield rootScope.managers.appStoriesManager.getStealthMode();
        const getLeftCooldown = () => (stealthMode.cooldown_until_date || 0) - tsNow(true);
        const getButton = () => {
            if (!isPremium()) {
                return {
                    text: i18n('Stories.StealthMode.Unlock'),
                    onClick: () => {
                        PopupPremium.show({ feature: 'stories' });
                    }
                };
            }
            else if (getLeftCooldown() > 0) {
                const { element, dispose } = slowModeTimer(getLeftCooldown);
                onCleanup(dispose);
                return {
                    text: i18n('Stories.StealthMode.Cooldown', [element])
                };
            }
            else {
                return {
                    text: i18n('Stories.StealthMode.Button'),
                    onClick: () => __awaiter(this, void 0, void 0, function* () {
                        var _a;
                        const needToActivate = (stealthMode.active_until_date || 0) <= tsNow(true);
                        if (needToActivate) {
                            yield rootScope.managers.appStoriesManager.activateStealthMode();
                        }
                        (_a = props.onActivate) === null || _a === void 0 ? void 0 : _a.call(props);
                    })
                };
            }
        };
        showFeatureDetailsPopup({
            rows: [
                {
                    icon: 'backward_5',
                    title: i18n('Stories.StealthMode.Row1.Title'),
                    subtitle: i18n('Stories.StealthMode.Row1.Subtitle', [
                        wrapStoriesStealthModeDuration(appConfig.stories_stealth_past_period)
                    ])
                },
                {
                    icon: 'forward_25',
                    title: i18n('Stories.StealthMode.Row2.Title'),
                    subtitle: i18n('Stories.StealthMode.Row2.Subtitle', [
                        wrapStoriesStealthModeDuration(appConfig.stories_stealth_future_period)
                    ])
                }
            ],
            sticker: {
                element: createFeatureDetailsIconSticker('eye2', 'background-gradient-stories')
            },
            title: i18n('Stories.StealthMode.Title'),
            subtitle: i18n('Stories.StealthMode.Subtitle'),
            get buttons() {
                return [getButton()];
            },
            onClose: props.onClose
        });
    });
}
