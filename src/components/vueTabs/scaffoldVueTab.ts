import type {Component} from 'vue';
import type {LangPackKey} from '@lib/langPack';
import type {InstanceOf} from '@types';
import {mountVue, type VueMountHandle} from '@/vue';
import {SliderSuperTab} from '@components/slider';

type ScaffoldVueTabArgs<Payload> = {
  title: LangPackKey | ((payload: Payload) => LangPackKey),
  getComponentModule: () => Promise<{default: Component}>,
  onOpenAfterTimeout?: (this: InstanceOf<ScaffoldedClass<Payload>>) => void,
  onClose?: (this: InstanceOf<ScaffoldedClass<Payload>>) => void,
  onCloseAfterTimeout?: (this: InstanceOf<ScaffoldedClass<Payload>>) => void
};

type ScaffoldedClass<Payload = void> = new (...args: ConstructorParameters<typeof SliderSuperTab>) => SliderSuperTab & {
  payload: Payload,
  init(payload: Payload, overrideTitle?: LangPackKey): Promise<void>
};

export function scaffoldVueTab<Payload = void>({
  title,
  getComponentModule,
  onOpenAfterTimeout,
  onClose,
  onCloseAfterTimeout
}: ScaffoldVueTabArgs<Payload>): ScaffoldedClass<Payload> {
  return class extends SliderSuperTab {
    public payload: Payload;

    private mountHandle?: VueMountHandle;

    public async init(payload: Payload, overrideTitle?: LangPackKey) {
      this.setTitle(overrideTitle || (typeof title === 'function' ? title(payload) : title));
      this.payload = payload;

      const host = document.createElement('div');
      host.className = 'vue-tab-host';
      host.dataset.vueTabHost = 'true';

      const {default: Component} = await getComponentModule();

      this.mountHandle = mountVue({
        component: Component,
        target: host
      });

      this.scrollable.append(host);
    }

    protected onClose() {
      onClose?.call?.(this);
    }

    protected onCloseAfterTimeout() {
      onCloseAfterTimeout?.call?.(this);
      this.mountHandle?.unmount();
      this.mountHandle = undefined;
      super.onCloseAfterTimeout();
    }

    protected onOpenAfterTimeout() {
      onOpenAfterTimeout?.call?.(this);
    }
  } as ScaffoldedClass<Payload>;
}
