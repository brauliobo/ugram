var _a, _b, _c;
import AuthFlowHost from '@/vue/auth/AuthFlowHost.vue';
import { mountVue } from '@/vue/bootstrap';
import { authStateToCardSpec, getAuthTestCardSpec } from '@/vue/auth/authState';
import { navigateAuth } from '@/pages/authFlow';
let activeDispose = (_c = (_b = (_a = import.meta.hot) === null || _a === void 0 ? void 0 : _a.data) === null || _b === void 0 ? void 0 : _b.activeDispose) !== null && _c !== void 0 ? _c : null;
export { authStateToCardSpec };
export function mountAuthFlow(authState) {
    activeDispose === null || activeDispose === void 0 ? void 0 : activeDispose();
    const initialCard = getAuthTestCardSpec(authStateToCardSpec(authState));
    navigateAuth(initialCard);
    const root = document.createElement('div');
    root.id = 'auth-flow-root';
    root.style.display = 'contents';
    document.body.appendChild(root);
    const handle = mountVue({
        component: AuthFlowHost,
        target: root,
        props: { initialCard }
    });
    activeDispose = () => {
        handle.unmount();
        root.remove();
        activeDispose = null;
        if (import.meta.hot)
            import.meta.hot.data.activeDispose = null;
    };
    if (import.meta.hot)
        import.meta.hot.data.activeDispose = activeDispose;
    return activeDispose;
}
export function disposeActiveAuthFlow() {
    activeDispose === null || activeDispose === void 0 ? void 0 : activeDispose();
}
if (import.meta.hot)
    import.meta.hot.accept();
