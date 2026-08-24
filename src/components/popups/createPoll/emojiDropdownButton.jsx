import cloneDOMRect from '@helpers/dom/cloneDOMRect';
import { attachClassName } from '@helpers/solid/classname';
import { subscribeOn } from '@helpers/solid/subscribeOn';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { createMemo, onCleanup } from 'solid-js';
import { getOverlayRoot } from '@helpers/appWindow';
export const EmojiDropdownButton = (props) => {
    const { createEmojiDropdownButton } = useHotReloadGuard();
    const button = createMemo(() => {
        let emoticonsDropdown;
        const { button } = createEmojiDropdownButton({
            inputField: props.inputField,
            customParentElement: getOverlayRoot,
            onEmoticonsDropdown: (value) => {
                emoticonsDropdown = value;
            },
            getOpenPosition: () => {
                const rect = button.getBoundingClientRect();
                const cloned = cloneDOMRect(rect);
                cloned.top = rect.bottom + 8;
                return cloned;
            }
        });
        attachClassName(button, () => props.class);
        button.tabIndex = -1;
        subscribeOn(emoticonsDropdown)('open', () => {
            var _a;
            (_a = props.onToggle) === null || _a === void 0 ? void 0 : _a.call(props, true);
        });
        subscribeOn(emoticonsDropdown)('close', () => {
            var _a;
            (_a = props.onToggle) === null || _a === void 0 ? void 0 : _a.call(props, false);
        });
        onCleanup(() => {
            var _a;
            (_a = props.onToggle) === null || _a === void 0 ? void 0 : _a.call(props, false);
            emoticonsDropdown === null || emoticonsDropdown === void 0 ? void 0 : emoticonsDropdown.hideAndDestroy();
        });
        return button;
    });
    return (<>{button()}</>);
};
