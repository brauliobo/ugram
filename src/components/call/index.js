import MovablePanel from '@helpers/movablePanel';
import PopupElement from '@components/popups';
import {mountVueRegion} from '@/vue';
import PrivateCallPopup from '@/vue/call/PrivateCallPopup.vue';
import '@components/call/call.scss';

const MIN_WIDTH = 400;
const MIN_HEIGHT = 580;
let previousState = {width: MIN_WIDTH, height: MIN_HEIGHT};

export default class PopupCall extends PopupElement {
  constructor(instance) {
    super('popup-call', {
      closable: true,
      withoutOverlay: true
    });
    this.instance = instance;
    this.container.classList.add('night');
    const host = document.createElement('div');
    host.dataset.vueMountOwner = 'private-call-popup';
    this.container.append(host);
    this.mountHandle = mountVueRegion({
      component: PrivateCallPopup,
      props: {
        instance,
        middleware: this.middlewareHelper.get(),
        onClose: () => this.hide(),
        onOpenSettings: async() => {
          const {default: showCallSettingsPopup} = await import('@components/call/settingsPopup');
          showCallSettingsPopup({mode: 'p2p', instance});
        }
      },
      target: host
    });
    this.movablePanel = new MovablePanel({
      listenerSetter: this.listenerSetter,
      movableOptions: {
        element: this.element,
        minHeight: MIN_HEIGHT,
        minWidth: MIN_WIDTH
      },
      previousState
    });
    this.addEventListener('close', () => {
      previousState = this.movablePanel.state;
      this.movablePanel.destroy();
      this.mountHandle.unmount();
      host.remove();
    });
  }

  getCallInstance() {
    return this.instance;
  }
}
