import { createSelector } from 'solid-js';
import { IS_APPLE } from '@environment/userAgent';
import { IconTsx } from '@components/iconTsx';
import ripple from '@components/ripple';
ripple; // keep
import styles from '@components/sidebarLeft/tabs/passcodeLock/shortcutBuilder.module.scss';
const shortcutKeys = ['Ctrl', 'Alt', 'Shift', 'Meta'];
const ShortcutBuilder = (props) => {
    const isSelected = createSelector(() => props.value, (value, shortcuts) => shortcuts.includes(value));
    const getKeyContent = (key) => {
        if (key === 'Meta') {
            return <IconTsx icon={IS_APPLE ? 'mac_command_key' : 'win_key'}/>;
        }
        return <span>{key}</span>;
    };
    const onKeyClick = (key) => {
        if (props.value.includes(key)) {
            const newValue = props.value.filter((k) => k !== key);
            if (!newValue.length) {
                const indicies = [0, 1, 2, 3].filter((i) => i !== shortcutKeys.indexOf(key));
                newValue.push(shortcutKeys[indicies[Math.floor(Math.random() * indicies.length)]]);
            }
            props.onChange(newValue);
        }
        else {
            props.onChange([...props.value, key]);
        }
    };
    return (<div class={styles.Container} classList={{ [props.class]: !!props.class }}>
      <div class={styles.KeysContainer}>
        {shortcutKeys.map((key, idx, array) => (<button use:ripple class={styles.KeyButton} classList={{
                [styles.selected]: isSelected(key),
                [styles.KeyButtonFirst]: idx === 0,
                [styles.KeyButtonLast]: idx === array.length - 1
            }} onClick={[onKeyClick, key]}>
            {getKeyContent(key)}
          </button>))}
      </div>
      <IconTsx class={styles.PlusIcon} icon="plus"/>
      <div class={styles.TargetKey}>
        {props.key}
      </div>
    </div>);
};
export default ShortcutBuilder;
