import {mountVueRegion, VueRegionMode} from '@/vue';
import SuggestPostPopupContent from './SuggestPostPopupContent.vue';
import {SuggestPostController} from './model';

export function mountSuggestPostPopupE2E(options = {}) {
  const host = document.createElement('div');
  host.style.maxWidth = '420px';
  host.style.margin = '20px auto';
  document.body.append(host);
  const calls = [];
  const controller = new SuggestPostController({
    getAppConfig: () => ({
      stars_suggested_post_amount_min: 5,
      stars_suggested_post_amount_max: 100,
      stars_suggested_post_commission_permille: 700,
      stars_usd_withdraw_rate_x1000: 1300
    }),
    formatTimestamp: () => 'August 26, 15:30',
    initialStars: options.initialStars,
    initialTimestamp: options.initialTimestamp,
    now: () => new Date(2026, 7, 25, 12, 0, 0).getTime(),
    onFinish: (payload) => calls.push(payload),
    showDatePicker: (pickerOptions) => {
      calls.push('date-picker');
      pickerOptions.onPick(Math.floor(new Date(2026, 7, 26, 15, 30, 0).getTime() / 1000));
    }
  });
  controller.rtl = options.rtl;
  const mount = mountVueRegion({component: SuggestPostPopupContent, target: host, props: {controller}, mode: VueRegionMode.PURE_VAPOR});
  window.__suggestPostPopupE2E = {
    calls,
    dispose() {
      mount.unmount();
      controller.destroy();
      host.remove();
    }
  };
}
