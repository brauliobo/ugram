import { IconTsx } from '@components/iconTsx';
import styles from '@components/sidebarRight/tabs/adminRecentActions/logEntry.module.scss';
import { formatDate } from '@helpers/date';
import { HeightTransition } from '@helpers/solid/heightTransition';
import { createSignal, Show } from 'solid-js';
export const LogEntry = (props) => {
    const [hasRunningAnimations, setHasRunningAnimations] = createSignal(false);
    return (<div class={styles.Container} onClick={(e) => {
            var _a;
            if (e.target.closest('.interactable'))
                return;
            !hasRunningAnimations() && ((_a = props.onExpandedChange) === null || _a === void 0 ? void 0 : _a.call(props, !props.expanded));
        }}>
      <div class={styles.Header}>
        <div class={styles.Icon}><IconTsx icon={props.icon}/></div>
        <div class={styles.Group}>
          <div class={styles.PeerTitle}>
            <div class={`${styles.PeerTitleText} interactable`} onClick={props.onPeerTitleClick}>
              <div class={styles.PeerTitleTextClickArea}/>
              {props.peerTitle}
            </div>
          </div>
          <HeightTransition onRunningAnimations={value => setHasRunningAnimations(!!value)}>
            <Show when={!props.expanded}>
              <div>
                <div class={styles.Message}>{props.message}</div>
              </div>
            </Show>
          </HeightTransition>
        </div>
        <div class={styles.Date}>
          {formatDate(props.date, { withTime: true, shortMonth: true })}
        </div>
      </div>
      <HeightTransition scale>
        <Show when={props.expanded}>
          <div class={styles.ExpandableContentWrapper}>
            <div class={styles.ExpandableContent}>
              <div class={styles.ExpandableContentTitle} classList={{
            [styles.offset]: props.offsetTitle
        }}>
                {props.message}
              </div>
              <Show when={props.expandableContent}>
                <div class={styles.ExpandableContentSpace}/>
                {props.expandableContent}
              </Show>
            </div>
          </div>
        </Show>
      </HeightTransition>
    </div>);
};
