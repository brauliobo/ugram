import {mountVueRegion, VueRegionMode} from '@/vue';
import NewAuthorization from '@components/sidebarLeft/NewAuthorization.vue';
import {createNewAuthorizationController, formatAuthorizationOrigin} from '@components/sidebarLeft/newAuthorizationController';
import styles from '@components/sidebarLeft/newAuthorization.module.scss';

export {formatAuthorizationOrigin};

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
