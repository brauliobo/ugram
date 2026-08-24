import {VueCoexistenceSmoke, mountVue, type VueMountHandle} from '@/vue';

let mountHandle: VueMountHandle | undefined;

export async function mountVueCoexistenceSmoke() {
  if(!new URLSearchParams(location.search).has('vueSmoke')) {
    return;
  }

  const host = document.createElement('div');
  host.id = 'vue-coexistence-smoke-host';
  host.dataset.vueMountOwner = 'vue';
  document.body.append(host);

  mountHandle = mountVue({
    component: VueCoexistenceSmoke,
    target: host
  });

  window.addEventListener('beforeunload', () => {
    mountHandle?.unmount();
    mountHandle = undefined;
  }, {once: true});
}
