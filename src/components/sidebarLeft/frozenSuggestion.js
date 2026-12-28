import FrozenSuggestion from '@components/sidebarLeft/FrozenSuggestion.vue';
import {mountSidebarVaporComponent} from '@components/sidebarLeft/pendingSuggestion';
import {appStateSource as defaultAppStateSource} from '@stores/appStateSource';

export default function createFrozenSuggestion(options = {}) {
  const stateSource = options.appStateSource || defaultAppStateSource;
  return {
    available: () => !!stateSource.getSnapshot().appConfig?.freeze_since_date,
    component: () => mountSidebarVaporComponent(FrozenSuggestion, {
      collapsed: options.collapsed,
      foldersSidebarSource: options.foldersSidebarSource,
      onActivate: options.onActivate
    })
  };
}
