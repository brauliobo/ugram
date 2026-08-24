import classNames from '@helpers/string/classNames';
import styles from '@components/stargifts/stargiftBadge.module.scss';
import { rgbIntToHex } from '@helpers/color';
export function StarGiftBadge(props) {
    return (<div class={classNames(styles.badge, props.class)} style={{
            background: props.backdropAttr ?
                `linear-gradient(180deg, ${rgbIntToHex(props.backdropAttr.center_color)} 0%, ${rgbIntToHex(props.backdropAttr.edge_color)} 100%)` :
                undefined
        }}>
      <div class={classNames(styles.text, props.textClass)}>
        {props.children}
      </div>
    </div>);
}
