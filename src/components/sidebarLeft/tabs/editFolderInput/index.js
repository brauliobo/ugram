import {mountVueRegion, VueRegionMode} from '@/vue';
import EditFolderInputView from '@components/sidebarLeft/tabs/editFolderInput/EditFolderInput.vue';

const TAG_NAME = 'edit-folder-input';

class EditFolderInput extends HTMLElement {
  constructor() {
    super();
    this.savedProps = {};
    this.controls = {};
    this.vueMount = undefined;
    this.mountHost = undefined;
  }

  get props() {
    return this.savedProps;
  }

  feedProps(nextProps) {
    Object.assign(this.savedProps, nextProps);
    if(nextProps && 'value' in nextProps) {
      this.vueMount?.instance.setValue(nextProps.value);
    }
    return this;
  }

  connectedCallback() {
    this.unmountVue();
    this.mountHost = document.createElement('div');
    this.mountHost.style.display = 'contents';
    this.replaceChildren(this.mountHost);
    this.vueMount = mountVueRegion({
      component: EditFolderInputView,
      mode: VueRegionMode.PURE_VAPOR,
      props: {
        initialValue: this.savedProps.value,
        onInput: (value) => this.savedProps.onInput?.(value)
      },
      target: this.mountHost
    });
    this.controls.inputField = this.vueMount.instance.getInputField();
  }

  disconnectedCallback() {
    this.unmountVue();
  }

  unmountVue() {
    this.vueMount?.unmount();
    this.vueMount = undefined;
    this.controls.inputField = undefined;
    this.mountHost?.remove();
    this.mountHost = undefined;
  }
}

if(!customElements.get(TAG_NAME)) {
  customElements.define(TAG_NAME, EditFolderInput);
}

export default EditFolderInput;
