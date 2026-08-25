import { createApp } from 'vue';
function assertEmptyTarget(target) {
    if (target.hasChildNodes()) {
        throw new Error('Vue mount target must be an empty, dedicated host element');
    }
}
export function mountVue(options) {
    assertEmptyTarget(options.target);
    const app = createApp(options.component, options.props);
    const instance = app.mount(options.target);
    return {
        app,
        instance,
        unmount() {
            app.unmount();
        }
    };
}
