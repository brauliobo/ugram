import { createSignal } from 'solid-js';
import Icons from '@/icons';
import Scrollable from '@components/scrollable2';
import { IconTsx } from '@components/iconTsx';
import styles from '@components/iconLibrary/iconLibrary.module.scss';
const icons = Object.keys(Icons);
const IconLibrary = () => {
    const [selected, setSelected] = createSignal('');
    const [copied, setCopied] = createSignal(false);
    let timeout = 0;
    const onMouseEnter = (icon) => {
        setSelected(icon);
        setCopied(false);
        self.clearTimeout(timeout);
    };
    const onClick = (icon) => {
        navigator.clipboard.writeText(icon).then(() => {
            setCopied(true);
            self.clearTimeout(timeout);
            timeout = self.setTimeout(() => {
                setCopied(false);
            }, 2000);
        });
    };
    return (<div class={/* @once */styles.Popup}>
      <div class={/* @once */styles.Name}>
        {selected() || 'none'}
        {copied() && ' - Copied!'}
      </div>

      <Scrollable class={/* @once */styles.Scrollable}>
        <div class={/* @once */styles.Grid}>
          {/* @once */icons.map(icon => <IconItem icon={/* @once */icon} onMouseEnter={/* @once */[onMouseEnter, icon]} onClick={/* @once */[onClick, icon]}/>)}
        </div>
      </Scrollable>
    </div>);
};
const IconItem = (props) => {
    return <IconTsx class={/* @once */styles.Icon} icon={/* @once */props.icon} onMouseEnter={/* @once */props.onMouseEnter} onClick={/* @once */props.onClick}/>;
};
export default IconLibrary;
