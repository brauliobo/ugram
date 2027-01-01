import {mountVueRegion, VueRegionMode} from '@/vue';
import StoriesRail from '@components/stories/StoriesRail.vue';
import {createStoriesStore} from '@components/stories/store';
import {createStoriesViewer} from '@components/stories/viewer';

export default function StoriesList(props) {
  const host = document.createElement('div');
  host.className = 'stories-list-native';
  const store = createStoriesStore();
  const syncEmptyState = (state) => {
    host.classList.toggle('is-empty', !state?.peers?.length);
  };
  const unsubscribeEmpty = store.subscribe(syncEmptyState);
  const mount = mountVueRegion({
    component: StoriesRail,
    mode: VueRegionMode.PURE_VAPOR,
    target: host,
    props: {
      store,
      onSelect(peer, target) {
        createStoriesViewer({...peer, target});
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
