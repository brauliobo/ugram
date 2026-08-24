import type {Component} from 'vue';
import type {LangPackKey} from '@lib/langPack';
import EventListenerBase, {type EventListenerListeners} from '@helpers/eventListenerBase';
import noop from '@helpers/noop';
import {scaffoldVueTab} from '@components/vueTabs/scaffoldVueTab';
import type {SliderSuperTab} from '@components/slider';

type VueTabEventableEvents<Events extends EventListenerListeners> = {
  close: () => void,
  destroy: () => void | Promise<void>,
  destroyAfter: (promise: Promise<void>) => void
} & Events;

export type VueTabEventableInstance<Payload, Events extends EventListenerListeners> = SliderSuperTab & {
  payload: Payload,
  eventListener: EventListenerBase<VueTabEventableEvents<Events>>
};

type VueTabEventableArgs<Payload, Events extends EventListenerListeners> = {
  title: LangPackKey | ((payload: Payload) => LangPackKey),
  getComponentModule: () => Promise<{default: Component}>,
  getComponentProps?: (this: VueTabEventableInstance<Payload, Events>, payload: Payload) => MaybePromise<Record<string, unknown>>,
  onOpenAfterTimeout?: (this: VueTabEventableInstance<Payload, Events>) => void,
  onClose?: (this: VueTabEventableInstance<Payload, Events>) => void,
  onCloseAfterTimeout?: (this: VueTabEventableInstance<Payload, Events>) => void
};

type VueTabEventableClass<Payload, Events extends EventListenerListeners> = new (
  ...args: ConstructorParameters<typeof SliderSuperTab>
) => VueTabEventableInstance<Payload, Events> & {
  init(payload: Payload, overrideTitle?: LangPackKey): Promise<void>
};

export function scaffoldVueTabEventable<Payload = void, Events extends EventListenerListeners = {}>(
  args: VueTabEventableArgs<Payload, Events>
): VueTabEventableClass<Payload, Events> {
  const Scaffolded = scaffoldVueTab(args as unknown as Parameters<typeof scaffoldVueTab>[0]);

  return class extends Scaffolded {
    public eventListener = new EventListenerBase<VueTabEventableEvents<Events>>();

    protected onClose() {
      // @ts-ignore EventListenerBase's variadic generic cannot infer zero-argument events.
      this.eventListener.dispatchEvent('close');
      super.onClose();
    }

    protected onCloseAfterTimeout() {
      super.onCloseAfterTimeout();
      // @ts-ignore EventListenerBase's variadic generic cannot infer zero-argument events.
      const results = this.eventListener.dispatchResultableEvent('destroy');
      // @ts-ignore EventListenerBase's variadic generic cannot infer the event argument tuple.
      this.eventListener.dispatchEvent('destroyAfter', Promise.all(results).then(noop, noop));
      this.eventListener.cleanup();
    }
  } as unknown as VueTabEventableClass<Payload, Events>;
}
