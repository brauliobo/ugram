import FrozenSuggestion from '@components/sidebarLeft/FrozenSuggestion.vue';
import {mountSidebarVaporComponent} from '@components/sidebarLeft/pendingSuggestion';
import {freezeSource as defaultFreezeSource} from '@stores/sessionConfig';

export default function createFrozenSuggestion(options = {}) {
  const freeze = options.freezeSource || defaultFreezeSource;
  return {
    available: () => !!freeze.getSnapshot(),
    component: () => mountSidebarVaporComponent(FrozenSuggestion, {
      collapsed: options.collapsed,
      foldersSidebarSource: options.foldersSidebarSource,
      onActivate: options.onActivate
    })
  };
}
