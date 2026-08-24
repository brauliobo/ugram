import { For, splitProps, untrack } from 'solid-js';
import { i18n } from '@lib/langPack';
import { AvatarNew } from '@components/avatarNew';
import { PeerTitleTsx } from '@components/peerTitleTsx';
import classNames from '@helpers/string/classNames';
import styles from '@components/table.module.scss';
import { NULL_PEER_ID } from '@appManagers/constants';
import Button from '@components/buttonTsx';
import showTooltip from '@components/tooltip';
const keyCellClass = classNames(styles.cell, styles.key);
export default function Table(props) {
    var _a;
    return (<table class={classNames(styles.table, props.boldKey && styles.boldKey, props.class)}>
      <For each={props.content}>
        {([key, value]) => (<tr class={/* @once */styles.row}>
            <td class={classNames(keyCellClass, props.cellClass, props.keyCellClass)}>
              {typeof key === 'string' ? i18n(key) : key}
            </td>
            <td class={classNames(styles.cell, props.cellClass)}>
              <div class={/* @once */styles.value}>
                {value}
              </div>
            </td>
          </tr>)}
      </For>
      {props.footer && (<tr class={/* @once */styles.row}>
          <td class={(_a = props.footerClass) !== null && _a !== void 0 ? _a : classNames(styles.cell, props.cellClass)} colspan={2}>
            {props.footer}
          </td>
        </tr>)}
    </table>);
}
export function TablePeer(props) {
    const avatar = untrack(() => AvatarNew({ peerId: props.peerId, size: 24 }));
    return (<div class={/* @once */styles.peer} onClick={props.onClick}>
      {props.peerId === NULL_PEER_ID ? (<>
          <div class="popup-star-gift-info-anonymous">
            <img src="assets/img/anon_paid_reaction.png" alt="Anonymous"/>
          </div>
          {i18n('StarGiftHiddenUser')}
        </>) : (<>
          {avatar.element}
          <PeerTitleTsx peerId={props.peerId}/>
        </>)}
    </div>);
}
export function TableButton(props) {
    return (<Button {...props} class={/* @once */styles.button}/>);
}
export function TableButtonWithTooltip(props) {
    const [, rest] = splitProps(props, ['tooltipClass', 'tooltipTextElement']);
    return (<Button {...rest} class={classNames(rest.class, styles.button)} onClick={(evt) => {
            var _a;
            (_a = props.onClick) === null || _a === void 0 ? void 0 : _a.call(props, evt);
            if (props.tooltipTextElement)
                showTooltip({
                    element: evt.target,
                    vertical: 'top',
                    container: document.body,
                    class: props.tooltipClass,
                    textElement: props.tooltipTextElement
                });
        }}/>);
}
