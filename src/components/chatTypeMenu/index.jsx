import { createEffect, createMemo, onCleanup } from 'solid-js';
import { i18n } from '@lib/langPack';
import defineSolidElement from '@lib/solidjs/defineSolidElement';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import styles from '@components/chatTypeMenu/styles.module.scss';
if (import.meta.hot)
    import.meta.hot.accept();
const langKeyMap = {
    'all': 'AllChats',
    'users': 'UsersOnly',
    'groups': 'GroupsOnly',
    'channels': 'ChannelsOnly'
};
const keys = ['all', 'users', 'groups', 'channels'];
const ChatTypeMenu = defineSolidElement({
    name: 'chat-type-menu',
    component: (props) => {
        const selected = createMemo(() => props.selected || 'all');
        const options = keys.map(key => ({
            id: key,
            emptyIcon: true,
            text: langKeyMap[key],
            onClick: () => {
                var _a;
                props.selected = key;
                (_a = props.onChange) === null || _a === void 0 ? void 0 : _a.call(props, key);
            }
        }));
        createEffect(() => {
            const option = options.find(({ id }) => id === selected());
            if (!option)
                return;
            option.icon = 'check';
            onCleanup(() => {
                option.icon = undefined;
            });
        });
        const span = <span class={`primary checkable-button-menu ${styles.ButtonMenu}`} classList={{
                [styles.hidden]: !!props.hidden
            }}>{i18n(langKeyMap[selected()])}</span>;
        const buttonMenu = ButtonMenuToggle({
            container: span,
            buttons: options,
            direction: 'bottom-left',
            onOpen: (_, element) => {
                element.style.bottom = 'unset';
            }
        });
        return <>{buttonMenu}</>;
    }
});
export default ChatTypeMenu;
