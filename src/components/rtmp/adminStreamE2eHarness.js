import {mountVueRegion, VueRegionMode} from '@/vue';
import AdminStreamPopup from '@components/rtmp/AdminStreamPopup.vue';

export function mountAdminStreamE2E() {
  const host = document.createElement('div');
  host.className = 'rtmp-admin-stream-e2e-host';
  document.body.append(host);
  const managers = {
    appGroupCallsManager: {
      fetchRtmpUrl: () => Promise.resolve({
        url: 'rtmp://example.test/live',
        key: 'stream-secret'
      })
    }
  };
  const mountHandle = mountVueRegion({
    component: AdminStreamPopup,
    target: host,
    mode: VueRegionMode.PURE_VAPOR,
    props: {
      peerId: {id: 42},
      managers
    }
  });
  window.__rtmpAdminStreamE2E = {
    destroy() {
      mountHandle.unmount();
      host.remove();
      delete window.__rtmpAdminStreamE2E;
    }
  };
}
