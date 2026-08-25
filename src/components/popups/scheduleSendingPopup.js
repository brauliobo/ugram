import showDatePickerPopup from '@components/popups/datePicker';
import {hideToast, toastNew} from '@components/toast';
import anchorCallback from '@helpers/dom/anchorCallback';
import I18n from '@lib/langPack';
import rootScope from '@lib/rootScope';
import {SEND_WHEN_ONLINE_TIMESTAMP} from '@appManagers/constants';

const DAY = 86400;
const REPEAT_ITEMS = [
  {value: 0, langKey: 'Never'},
  {value: DAY, langKey: 'Schedule.Repeat.Daily'},
  {value: 7 * DAY, langKey: 'Schedule.Repeat.Weekly'},
  {value: 14 * DAY, langKey: 'Schedule.Repeat.Biweekly'},
  {value: 30 * DAY, langKey: 'Schedule.Repeat.Monthly'},
  {value: 91 * DAY, langKey: 'Schedule.Repeat.Every3Months'},
  {value: 182 * DAY, langKey: 'Schedule.Repeat.Every6Months'},
  {value: 365 * DAY, langKey: 'Schedule.Repeat.Yearly'}
];

export default function showScheduleSendingPopup(options) {
  let repeat = options.initRepeatPeriod || 0;
  let silent = !!options.initSilent;
  showDatePickerPopup({
    addMinutes: options.addMinutes ?? options.initDate === undefined,
    footerActions: options.canSendWhenOnline ? [{
      langKey: 'Schedule.SendWhenOnline',
      callback: () => options.onPick(SEND_WHEN_ONLINE_TIMESTAMP, undefined, silent)
    }] : undefined,
    initDate: options.initDate ?? new Date(),
    onPick: (timestamp) => options.onPick(timestamp, repeat || undefined, silent),
    repeat: {
      initial: repeat,
      items: REPEAT_ITEMS,
      labelLangKey: 'Schedule.Repeat',
      onChange: (value) => repeat = value,
      onOpen: () => {
        if(rootScope.premium) return true;
        toastNew({
          langPackArguments: [anchorCallback(() => {
            hideToast();
            void import('@components/popups/premium').then(({default: PopupPremium}) => PopupPremium.show());
          })],
          langPackKey: 'Schedule.Repeat.PremiumRequired'
        });
        return false;
      }
    },
    silent: options.canSendSilently === false ? undefined : {
      initial: silent,
      label: I18n.format('Chat.Send.WithoutSound', true),
      onChange: (value) => silent = value
    },
    withTime: true
  });
}
