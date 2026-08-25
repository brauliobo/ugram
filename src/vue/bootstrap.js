import {createVaporApp, vaporInteropPlugin} from 'vue';
import VaporRootShell from './VaporRootShell.vue';

export const VueRegionMode = Object.freeze({
  PURE_VAPOR: 'pure-vapor',
  VAPOR_WITH_VDOM: 'vapor-with-vdom'
});

function assertEmptyTarget(target) {
  if(target.hasChildNodes()) {
    throw new Error('Vue mount target must be an empty, dedicated host element');
  }
}

export function createVueRegionApp(options) {
  const mode = options.mode ?? VueRegionMode.PURE_VAPOR;
  const app = createVaporApp(VaporRootShell, {
    component: options.component,
    componentProps: options.props
  });

  switch(mode) {
    case VueRegionMode.PURE_VAPOR:
      return app;
    case VueRegionMode.VAPOR_WITH_VDOM:
      return app.use(vaporInteropPlugin);
    default:
      throw new Error(`Unknown Vue region mode: ${mode}`);
  }
}

export function mountVueRegion(options) {
  assertEmptyTarget(options.target);
  const app = createVueRegionApp(options);
  const shell = app.mount(options.target);
  const instance = shell.getMountedComponent();

  if(instance === undefined || instance === null) {
    app.unmount();
    throw new Error('Vapor root shell did not expose its mounted component');
  }

  return {
    app,
    instance,
    unmount() {
      app.unmount();
    }
  };
}

/**
 * The single VDOM interop boundary for components still being migrated.
 * The actual application root remains the VaporRootShell.
 */
export function mountVue(options) {
  return mountVueRegion({...options, mode: VueRegionMode.VAPOR_WITH_VDOM});
}
