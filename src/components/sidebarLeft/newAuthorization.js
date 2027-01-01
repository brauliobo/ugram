import {mountVueRegion, VueRegionMode} from '@/vue';
import NewAuthorization from '@components/sidebarLeft/NewAuthorization.vue';
import {createNewAuthorizationController} from '@components/sidebarLeft/newAuthorizationController';
import styles from '@components/sidebarLeft/newAuthorization.module.scss';

export function renderNewAuthorization(toElement) {
  toElement.classList.add(styles.container);
  const controller = createNewAuthorizationController();
  const mount = mountVueRegion({
    component: NewAuthorization,
    mode: VueRegionMode.PURE_VAPOR,
    props: {controller},
    target: toElement
  });
  return () => {
    controller.dispose();
    mount.unmount();
  };
}
