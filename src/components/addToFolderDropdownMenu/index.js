import {mountVueRegion, VueRegionMode} from '@/vue';
import AddToFolderDropdownMenuView from '@components/addToFolderDropdownMenu/AddToFolderDropdownMenu.vue';
import styles from '@components/addToFolderDropdownMenu/styles.module.scss';
import {fetchDialogFilters} from '@components/addToFolderDropdownMenu/utils';

const TAG_NAME = 'add-to-folder-dropdown-menu';

class AddToFolderDropdownMenu extends HTMLElement {
  constructor() {
    super();
    this.savedProps = {};
    this.controls = {
      closeTooltip: () => {
        this.vueMount?.instance.closeTooltip?.();
      }
    };
    this.vueMount = undefined;
    this.mountHost = undefined;
  }

  get props() {
    return this.savedProps;
  }

  feedProps(nextProps) {
    Object.assign(this.savedProps, nextProps);
    this.vueMount?.instance.updateProps(nextProps);
    return this;
  }

  connectedCallback() {
    this.classList.add('btn-menu', styles.Container);
    this.unmountVue();
    this.mountHost = document.createElement('div');
    this.mountHost.style.display = 'contents';
    this.replaceChildren(this.mountHost);
    this.vueMount = mountVueRegion({
      component: AddToFolderDropdownMenuView,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        hostElement: this,
        initialProps: {...this.savedProps}
      },
      target: this.mountHost
    });
  }

  disconnectedCallback() {
    this.unmountVue();
  }

  unmountVue() {
    this.vueMount?.unmount();
    this.vueMount = undefined;
    this.mountHost?.remove();
    this.mountHost = undefined;
  }
}

if(!customElements.get(TAG_NAME)) {
  customElements.define(TAG_NAME, AddToFolderDropdownMenu);
}

export {fetchDialogFilters};
export default AddToFolderDropdownMenu;
