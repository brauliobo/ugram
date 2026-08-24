var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, createMemo, createSignal, Show } from 'solid-js';
import { render } from 'solid-js/web';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import Icon from '@components/icon';
import deferredPromise from '@helpers/cancellablePromise';
import { hlsInstancesByVideo } from '@lib/hls/hlsInstancesByVideo';
import { snapQualityHeight } from '@lib/hls/snapQualityHeight';
import { i18n } from '@lib/langPack';
function QualityLevelsSwitchButton(props) {
    const [qualityLevelsMenuButtons, setQualityLevelsMenuButtons] = createSignal([]);
    const [selectedHeight, setSelectedHeight] = createSignal();
    const [qualityLevelsLoaded, setQualityLevelsLoaded] = createSignal(false);
    const controls = {
        loadQualityLevels: () => __awaiter(this, void 0, void 0, function* () {
            setQualityLevelsLoaded(true);
        }),
        isMenuOpen: () => {
            return qualityLevelsButton().classList.contains('menu-open');
        }
    };
    props.controlsRef(controls);
    // Uncomment during development
    // createEffect(() => {
    //   setQualityLevelsLoaded(true);
    // });
    createEffect(() => {
        if (qualityLevelsLoaded())
            (() => __awaiter(this, void 0, void 0, function* () {
                const options = yield getButtonMenuQualityOptions(props.video, setSelectedHeight);
                setQualityLevelsMenuButtons(options);
            }))();
    });
    createEffect(() => {
        if (qualityLevelsLoaded()) {
            qualityLevelsMenuButtons().forEach((btn) => btn.icon = undefined);
            const selectedMenuButton = qualityLevelsMenuButtons().find((btn) => btn.id === (selectedHeight() || 'auto'));
            if (selectedMenuButton)
                selectedMenuButton.icon = 'check';
        }
    });
    const qualityLevelsButton = createMemo(() => ButtonMenuToggle({
        icon: `settings ${props.skin}__button checkable-button-menu quality-levels-switch-button`,
        buttons: qualityLevelsMenuButtons(),
        direction: 'top-left',
        onOpen: () => {
            var _a;
            (_a = props.onMenuToggle) === null || _a === void 0 ? void 0 : _a.call(props, true);
        },
        onClose: () => {
            var _a;
            (_a = props.onMenuToggle) === null || _a === void 0 ? void 0 : _a.call(props, false);
        }
    }));
    createEffect(() => {
        var _a;
        (_a = qualityLevelsButton()) === null || _a === void 0 ? void 0 : _a.append(HdSvg());
    });
    createEffect(() => {
        var _a, _b, _c;
        const isHd = selectedHeight() === 1080;
        (_b = (_a = qualityLevelsButton()) === null || _a === void 0 ? void 0 : _a.querySelector('.tgico')) === null || _b === void 0 ? void 0 : _b.replaceWith(Icon(isHd ? 'settings_clipped_corner' : 'settings'));
        (_c = qualityLevelsButton()) === null || _c === void 0 ? void 0 : _c.classList.toggle('quality-levels-switch-button--is-hd', isHd);
    });
    return <Show when={qualityLevelsMenuButtons().length > 0}>{qualityLevelsButton()}</Show>;
}
export function createQualityLevelsSwitchButton(props) {
    const element = document.createElement('div');
    let controls;
    const dispose = render(() => (<QualityLevelsSwitchButton controlsRef={(value) => {
            controls = value;
        }} {...props}/>), element);
    return {
        element,
        get controls() {
            return controls;
        },
        dispose
    };
}
export function ButtonMenuItemWithAuxiliaryText(mainText, additionalText) {
    return (<span class="btn-menu-item-with-auxiliary-text">
      {i18n(mainText)}
      <span class="btn-menu-item-auxiliary-text">{additionalText}</span>
    </span>);
}
export function ButtonMenuItemQualityText(height) {
    return ButtonMenuItemWithAuxiliaryText(`Hls.ResolutionHeightName${height}`, `${height}p`);
}
function getButtonMenuQualityOptions(video, onHeightSelect) {
    return __awaiter(this, void 0, void 0, function* () {
        const hls = hlsInstancesByVideo.get(video);
        if (!hls)
            return [];
        const deferredLevels = deferredPromise();
        const { default: Hls } = yield import('hls.js');
        if (hls.levels && hls.levels.length > 0) {
            deferredLevels.resolve(hls.levels);
        }
        else
            hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
                deferredLevels.resolve(data.levels);
            });
        const levels = yield deferredLevels;
        const availableHeights = Array.from(new Set(levels.map((level) => snapQualityHeight(level.height))))
            .sort((a, b) => b - a);
        const qualityButtons = availableHeights.map((height) => {
            const levelsOfThisHeight = levels.filter((level) => snapQualityHeight(level.height) === height)
                .sort((a, b) => a.bitrate - b.bitrate);
            const onClick = () => {
                let optimalLevel = levelsOfThisHeight[0];
                for (const level of levelsOfThisHeight) {
                    if (level.bitrate < hls.bandwidthEstimate)
                        optimalLevel = level;
                }
                const idx = levels.indexOf(optimalLevel);
                hls.currentLevel = idx;
                onHeightSelect(height);
                // hls.autoLevelCapping = idx;
            };
            return {
                id: height,
                emptyIcon: true,
                regularText: ButtonMenuItemQualityText(height),
                onClick
            };
        });
        const result = [
            {
                id: 'auto',
                text: 'Hls.ResolutionHeightAuto',
                emptyIcon: true,
                onClick: () => {
                    hls.currentLevel = -1;
                    onHeightSelect();
                    // hls.autoLevelCapping = -1;
                }
            },
            ...qualityButtons
        ];
        return result;
    });
}
function HdSvg() {
    return (<svg class='quality-levels-switch-button__hd-icon' width="14" height="10" viewBox="0 0 14 10" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="14" height="10" rx="2" fill="currentColor"/>
      <path fill-rule="evenodd" clip-rule="evenodd" d="M3.5 2.5C3.5 2.08579 3.16421 1.75 2.75 1.75C2.33579 1.75 2 2.08579 2 2.5V5V7.5C2 7.91421 2.33579 8.25 2.75 8.25C3.16421 8.25 3.5 7.91421 3.5 7.5V5.75H5V7.5C5 7.91421 5.33579 8.25 5.75 8.25C6.16421 8.25 6.5 7.91421 6.5 7.5V5V2.5C6.5 2.08579 6.16421 1.75 5.75 1.75C5.33579 1.75 5 2.08579 5 2.5V4.25H3.5V2.5ZM8.25 1.75C7.83579 1.75 7.5 2.08579 7.5 2.5V7.5C7.5 7.91421 7.83579 8.25 8.25 8.25H9.75C11.2688 8.25 12.5 7.01878 12.5 5.5V4.5C12.5 2.98122 11.2688 1.75 9.75 1.75H8.25ZM9.75 6.75H9V3.25H9.75C10.4404 3.25 11 3.80964 11 4.5V5.5C11 6.19036 10.4404 6.75 9.75 6.75Z" fill="black"/>
    </svg>);
}
