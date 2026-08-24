import { createSignal, For, Show } from 'solid-js';
import PopupElement from '@components/popups/indexTsx';
import Row from '@components/rowTsx';
import { createPopup } from '@components/popups/indexTsx';
import styles from '@components/popups/featureDetails.module.scss';
import classNames from '@helpers/string/classNames';
import MediaHeader from '@components/mediaHeader';
export default function showFeatureDetailsPopup(props) {
    const [show, setShow] = createSignal(false);
    const close = () => setShow(false);
    createPopup(() => (<PopupElement class={styles.popup} containerClass={styles.popupContainer} show={show()} onClose={props.onClose} old>
      <PopupElement.Header class={styles.popupHeader}>
        <PopupElement.CloseButton class={styles.popupCloseButton}/>
      </PopupElement.Header>
      <PopupElement.Body>
        <MediaHeader>
          <MediaHeader.Sticker {...props.sticker} onReady={() => setShow(true)}/>
          <Show when={props.title}>
            <MediaHeader.Title>{props.title}</MediaHeader.Title>
          </Show>
          <Show when={props.subtitle}>
            <MediaHeader.Subtitle secondary={props.subtitleSecondary}>{props.subtitle}</MediaHeader.Subtitle>
          </Show>
        </MediaHeader>
        <For each={props.rows}>{({ icon, title, subtitle }) => (<Row class={styles.row}>
            <Row.Icon class={classNames('primary', styles.rowIcon)} icon={icon}/>
            <Row.Title class="text-bold">{title}</Row.Title>
            <Row.Subtitle class={styles.rowSubtitle}>{subtitle}</Row.Subtitle>
          </Row>)}</For>
        <Show when={props.caption}>
          <div class={styles.caption}>
            <Show when={props.caption.title}>
              <div class={styles.captionTitle}>{props.caption.title}</div>
            </Show>
            <Show when={props.caption.subtitle}>
              <div class={styles.captionSubtitle}>{props.caption.subtitle}</div>
            </Show>
          </div>
        </Show>
      </PopupElement.Body>
      <PopupElement.Footer class={styles.popupFooter}>
        <For each={props.buttons}>{(button) => (<PopupElement.FooterButton callback={button.onClick ? () => { var _a; return (_a = button.onClick) === null || _a === void 0 ? void 0 : _a.call(button, close); } : close} cancel={button.isCancel} color={button.isSecondary ? 'secondary' : undefined}>
            {button.text}
          </PopupElement.FooterButton>)}</For>
      </PopupElement.Footer>
    </PopupElement>));
    return close;
}
