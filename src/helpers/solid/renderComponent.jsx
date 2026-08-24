import { createRoot } from 'solid-js';
import { render } from 'solid-js/web';
export const renderComponent = ({ element, Component, props, middleware, HotReloadGuard }) => {
    const ToRender = HotReloadGuard ?
        () => <HotReloadGuard><Component {...(props || {})}/></HotReloadGuard> :
        () => <Component {...(props || {})}/>;
    const dispose = element ?
        render(() => <ToRender />, element) :
        createRoot((dispose) => { <ToRender />; return dispose; });
    middleware.onDestroy(() => dispose());
};
