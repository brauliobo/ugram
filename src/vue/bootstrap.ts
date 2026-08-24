import {createApp, type App, type Component} from 'vue';

export type VueMountTarget = HTMLElement;

export type VueMountOptions<Props extends Record<string, unknown> = Record<string, never>> = {
  component: Component;
  target: VueMountTarget;
  props?: Props;
};

export type VueMountHandle = {
  app: App;
  unmount(): void;
};

function assertEmptyTarget(target: VueMountTarget) {
  if(target.hasChildNodes()) {
    throw new Error('Vue mount target must be an empty, dedicated host element');
  }
}

export function mountVue<Props extends Record<string, unknown> = Record<string, never>>(
  options: VueMountOptions<Props>
): VueMountHandle {
  assertEmptyTarget(options.target);

  const app = createApp(options.component, options.props);
  app.mount(options.target);

  return {
    app,
    unmount() {
      app.unmount();
    }
  };
}
