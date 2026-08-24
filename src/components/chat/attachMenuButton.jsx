import { IconTsx } from '@components/iconTsx';
import { ProgressCircleSVG } from '@components/progressCircleSVG';
import ripple from '@components/ripple';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import { attachHotClassName } from '@helpers/solid/classname';
import defineSolidElement from '@lib/solidjs/defineSolidElement';
import { createEffect, createSignal, onCleanup, Show } from 'solid-js';
import styles from './attachMenuButton.module.scss';
if (import.meta.hot)
    import.meta.hot.accept();
const AttachMenuButton = defineSolidElement({
    name: 'attach-menu-button',
    component: (props) => {
        attachHotClassName(props.element, styles.Container, 'btn-menu-toggle', 'btn-icon');
        ripple(props.element, () => true);
        const [loadingContainer, setLoadingContainer] = createSignal();
        createEffect(() => {
            if (!props.isLoading)
                return;
            props.element.classList.add(styles.disabled);
            onCleanup(() => props.element.classList.remove(styles.disabled));
        });
        // Workaround around a workaround
        createEffect(() => {
            if (!loadingContainer())
                return;
            const clean = attachClickEvent(loadingContainer(), (e) => {
                var _a;
                e.stopPropagation();
                (_a = props.onCancel) === null || _a === void 0 ? void 0 : _a.call(props);
            });
            onCleanup(clean);
        });
        return (<>
        {/* <Transition name='fade' mode="outin">*/}
        <Show when={!props.isLoading}>
          <IconTsx class={`${styles.Icon} button-icon`} classList={{
                [styles.hidden]: props.isLoading
            }} icon={props.isEditing ? 'attach_edit' : 'attach'}/>
        </Show>
        <Show when={props.isLoading}>
          <span ref={setLoadingContainer} class={styles.LoadingContainer}>
            <IconTsx class={`${styles.Icon} ${styles.close} button-icon`} icon='close'/>
            <ProgressCircleSVG class={styles.Loader} progress={props.loadingProgress} strokeThickness={1 / 10} stroke='currentColor' animate/>
          </span>
        </Show>
        {/* </Transition>*/}
      </>);
    }
});
export default AttachMenuButton;
