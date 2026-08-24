import { batch, createComputed, Show } from 'solid-js';
import { Transition } from 'solid-transition-group';
import { IS_MOBILE } from '@environment/userAgent';
import track from '@helpers/solid/track';
import { FlagFilters } from '@components/sidebarRight/tabs/adminRecentActions/filters/flagFilters';
import styles from '@components/sidebarRight/tabs/adminRecentActions/filters/styles.module.scss';
import { useFlagFilters } from '@components/sidebarRight/tabs/adminRecentActions/filters/useFlagFilters';
const focusDelay = 100;
export const Filters = (props) => {
    const filtersControls = useFlagFilters({ channelId: () => props.channelId, isBroadcast: () => props.isBroadcast });
    createComputed(() => {
        track(() => props.open);
        filtersControls.setFromCommittedFilters(props.committedFilters);
    });
    const onReset = () => batch(() => {
        var _a;
        props.onCommit(null);
        (_a = props.onClose) === null || _a === void 0 ? void 0 : _a.call(props);
    });
    const onCommit = (committedFilters) => batch(() => {
        var _a;
        props.onCommit(committedFilters);
        (_a = props.onClose) === null || _a === void 0 ? void 0 : _a.call(props);
    });
    const onInputRef = (el) => {
        if (IS_MOBILE)
            return;
        setTimeout(() => el.focus(), focusDelay);
    };
    return (<>
      <Transition name='fade'>
        <Show when={props.open}>
          <div class={styles.Overlay} onClick={props.onClose}/>
        </Show>
      </Transition>

      <Transition enterActiveClass={styles.ContainerEnterActive} exitActiveClass={styles.ContainerExitActive} enterClass={styles.ContainerEnter} exitToClass={styles.ContainerExitTo}>
        <Show when={props.open}>
          <div class={styles.Container}>
            <div class={styles.ContainerBackdrop}>
              <div class={styles.ContainerBackdropFill}/>
              <div class={styles.ContainerBackdropExtension}/>
            </div>
            <div class={styles.Card}>
              <FlagFilters filtersControls={filtersControls} inputRef={onInputRef} onCommit={onCommit} onReset={onReset} hasSearch/>
            </div>
          </div>
        </Show>
      </Transition>
    </>);
};
