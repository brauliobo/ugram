import {mountVueRegion, VueRegionMode} from '@/vue';
import PendingSuggestionHost from '@components/sidebarLeft/PendingSuggestionHost.vue';
import createBirthdaySuggestions from '@components/sidebarLeft/birthdaySuggestions';
import {createPendingSuggestionController} from '@components/sidebarLeft/pendingSuggestionController';
import styles from '@components/sidebarLeft/pendingSuggestion.module.scss';

const SIDEBAR_VAPOR_HOST_TAG = 'sidebar-vapor-region-host';

function ensureSidebarVaporHost() {
  if(typeof customElements === 'undefined' || customElements.get(SIDEBAR_VAPOR_HOST_TAG)) {
    return;
  }
  customElements.define(SIDEBAR_VAPOR_HOST_TAG, class SidebarVaporRegionHost extends HTMLElement {
    disconnectedCallback() {
      queueMicrotask(() => {
        if(!this.isConnected) {
          this.unmount?.();
        }
      });
    }
  });
}

export function mountSidebarVaporComponent(component, props, className) {
  ensureSidebarVaporHost();
  const host = typeof customElements !== 'undefined' ?
    document.createElement(SIDEBAR_VAPOR_HOST_TAG) :
    document.createElement('div');
  if(className) {
    host.className = className;
  }
  let handle = mountVueRegion({
    component,
    mode: VueRegionMode.PURE_VAPOR,
    props,
    target: host
  });
  host.unmount = () => {
    if(!handle) return;
    const current = handle;
    handle = undefined;
    current.unmount();
  };
  return host;
}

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
