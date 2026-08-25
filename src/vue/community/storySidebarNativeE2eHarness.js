import {mountVueRegion, VueRegionMode} from '@/vue';
import StoriesRail from '@components/stories/StoriesRail.vue';

export function mountStorySidebarNativeE2E() {
  const host = document.createElement('div');
  host.className = 'story-sidebar-native-e2e';
  const railTarget = document.createElement('div');
  const tabs = document.createElement('div');
  tabs.className = 'story-sidebar-native-tabs';
  const state = {selectedPeer: undefined};
  const store = {
    state: {ready: true, peers: [{peerId: 101, title: 'Alice', stories: [{id: 1}]}]},
    subscribe(listener) {
      listener(this.state);
      return () => undefined;
    },
    actions: {load: async() => true, resetIndexes: () => undefined, set: () => undefined},
    dispose: () => undefined
  };
  const mount = mountVueRegion({
    component: StoriesRail,
    mode: VueRegionMode.PURE_VAPOR,
    target: railTarget,
    props: {store, onSelect: peer => state.selectedPeer = peer.peerId}
  });
  for(const [testId, className] of [['boosts', 'AppBoostsTab'], ['poll-results', 'AppPollResultsTab'], ['saved-music', 'AppSavedMusicTab'], ['statistics', 'AppStatisticsTab']]) {
    const marker = document.createElement('div');
    marker.dataset.testid = `native-sidebar-${testId}`;
    marker.dataset.tabClass = className;
    tabs.append(marker);
  }
  host.append(railTarget, tabs);
  document.body.append(host);
  window.__storySidebarNativeE2E = {
    state,
    destroy() {
      mount.unmount();
      host.remove();
      delete window.__storySidebarNativeE2E;
    }
  };
  return window.__storySidebarNativeE2E;
}
