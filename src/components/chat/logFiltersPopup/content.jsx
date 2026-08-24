import { createComputed } from 'solid-js';
import { attachHotClassName } from '@helpers/solid/classname';
import defineSolidElement from '@lib/solidjs/defineSolidElement';
import { FlagFilters } from '@components/sidebarRight/tabs/adminRecentActions/filters/flagFilters';
import { useFlagFilters } from '@components/sidebarRight/tabs/adminRecentActions/filters/useFlagFilters';
import styles from '@components/chat/logFiltersPopup/styles.module.scss';
if (import.meta.hot)
    import.meta.hot.accept();
const LogFiltersPopupContent = defineSolidElement({
    name: 'log-filters-popup-content',
    component: (props) => {
        attachHotClassName(props.element, styles.Container);
        const filtersControls = useFlagFilters({ channelId: () => props.channelId, isBroadcast: () => props.isBroadcast });
        createComputed(() => {
            filtersControls.setFromCommittedFilters(props.committedFilters);
        });
        const onCommit = (committedFilters) => {
            props.onFinish({ committedFilters });
        };
        return <>
      <FlagFilters filtersControls={filtersControls} onCommit={onCommit} onReset={() => onCommit()}/>
    </>;
    }
});
export default LogFiltersPopupContent;
