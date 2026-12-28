import {mountVueRegion, VueRegionMode} from '@/vue';
import StoriesRail from '@components/stories/StoriesRail.vue';
import {createStoriesStore} from '@components/stories/store';
import {createStoriesViewer} from '@components/stories/viewer';

export default function StoriesList(props) {
  const host = document.createElement('div');
  host.className = 'stories-list-native';
  const store = createStoriesStore(props);
  const syncEmptyState = (state) => {
    host.classList.toggle('is-empty', !state?.peers?.length);
  };
  syncEmptyState(store.state);
  const unsubscribeEmpty = store.subscribe(syncEmptyState);
  const mount = mountVueRegion({
    component: StoriesRail,
    mode: VueRegionMode.PURE_VAPOR,
    target: host,
    props: {
      store,
      onSelect(peer, target) {
        store.actions.resetIndexes();
        store.actions.set({peer});
        createStoriesViewer({
          peers: store.state.peers,
          index: store.state.peers.indexOf(peer),
          target,
          onExit: () => target?.focus?.()
        });
      }
    }
  });
  host.destroy = () => {
    unsubscribeEmpty();
    mount.unmount();
    store.dispose();
    host.remove();
  };
  props.resizeCallback?.(() => undefined);
  return host;
}
