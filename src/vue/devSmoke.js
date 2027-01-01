import {mountVue} from '@/vue/bootstrap';
let mountHandle;
export async function mountVueCoexistenceSmoke() {
    if(!new URLSearchParams(location.search).has('vueSmoke')) {
        return;
    }
    const {default: VueCoexistenceSmoke} = await import('@/vue/CoexistenceSmoke.vue');
    const host = document.createElement('div');
    host.id = 'vue-coexistence-smoke-host';
    host.dataset.vueMountOwner = 'vue';
    document.body.append(host);
    mountHandle = mountVue({
        component: VueCoexistenceSmoke,
        target: host
    });
    window.addEventListener('beforeunload', () => {
        mountHandle === null || mountHandle === void 0 ? void 0 : mountHandle.unmount();
        mountHandle = undefined;
    }, {once: true});
}
