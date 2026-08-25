import {mountVueRegion, VueRegionMode} from '@/vue';
import PendingSuggestionHost from '@components/sidebarLeft/PendingSuggestionHost.vue';
import createBirthdaySuggestions from '@components/sidebarLeft/birthdaySuggestions';
import {createPendingSuggestionController} from '@components/sidebarLeft/pendingSuggestionController';
import styles from '@components/sidebarLeft/pendingSuggestion.module.scss';

export function renderPendingSuggestion(toElement) {
  toElement.classList.add(styles.container);
  const birthdaySuggestions = createBirthdaySuggestions();
  const controller = createPendingSuggestionController({
    birthdaySuggestions,
    ownsBirthdaySuggestions: true
  });
  const mount = mountVueRegion({
    component: PendingSuggestionHost,
    mode: VueRegionMode.PURE_VAPOR,
    props: {controller},
    target: toElement
  });
  return () => {
    controller.dispose();
    mount.unmount();
  };
}
