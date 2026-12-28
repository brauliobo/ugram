import DatePickerPopup from '@components/popups/DatePickerPopup.vue';
import {normalizeDatePickerOptions} from '@components/popups/popupBatch2Model';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import {VueRegionMode} from '@/vue';
import {earliestSelectableMinuteMs} from '@helpers/date';
import rootScope from '@lib/rootScope';

export const DATE_PICKER_POPUP_KIND = Symbol('date-picker-popup');

export default function showDatePickerPopup(options) {
  const normalized = normalizeDatePickerOptions(options);
  if(options.minTimeDate) {
    const minimum = earliestSelectableMinuteMs(options.minTimeDate.getTime(), Date.now());
    if(normalized.initial.getTime() < minimum) normalized.initial.setTime(minimum);
  }
  const popup = createVuePopup({
    animateApp: options.animateApp,
    className: 'popup-schedule popup-date-picker popup-date-picker-native',
    closable: true,
    layoutComponent: DatePickerPopup,
    layoutProps: {
      options: {
        ...options,
        initDate: normalized.initial,
        maxDate: normalized.maxDate,
        minDate: normalized.minDate
      }
    },
    managers: options.managers || rootScope.managers,
    mode: VueRegionMode.PURE_VAPOR,
    navigation: options.navigation,
    rtl: options.rtl,
    showAvatar: false,
    testId: options.testId || 'date-picker-popup',
    title: 'Calendar'
  });
  popup.kind = DATE_PICKER_POPUP_KIND;
  popup.show();
}
